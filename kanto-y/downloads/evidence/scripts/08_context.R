# Exploratory cross-checks. Avoid translating proxy activity into local emission rates.
if(.Platform$OS.type=="windows")invisible(Sys.setlocale("LC_CTYPE",".UTF-8"))
source("scripts/common.R",encoding="UTF-8")
b <- "11_深化研究"; r <- file.path(b,"results")
grab <- function(n) fread(file.path(r,paste0(n,".csv")),encoding="UTF-8",colClasses=list(character="node_id"))
save_result <- function(d,n) write_csv(d,file.path(r,paste0(n,".csv")))
FY <- function(m)as.integer(substr(m,1,4))-as.integer(substr(m,6,7)<"04")
panel <- readRDS(file.path(b,"cache/hour.rds"))
# Define the cut once without seeing exposure differences. Keep exact median ties out.
ap <- panel[hour%between%c(12L,16L) & ok3==TRUE & !is.na(dir) & is.finite(TEMP)]
ap[,cut:=median(TEMP),by=.(node_id,month,hour)]
ap[,hot:=fcase(TEMP>cut,TRUE,TEMP<cut,FALSE,default=NA)]
ap[,work:=kind=="workday"]
ap[,humid:=fcase(!is.finite(HUM),NA_character_,HUM<50,"drier",HUM<75,"mid",default="humid")]
stopifnot(all(ap$TEMP<=55&ap$TEMP>= -30),all(ap[is.finite(HUM),HUM%between%c(0,100)]))
print(ap[,.(records=.N,temp_stations=uniqueN(station_id),ties=sum(is.na(hot)))])
check_warm <- function(z,group){
 keys <- c("node_id","month","season","hour","work","dir","speed",if(group=="humidity") "humid")
 if(group=="humidity")z<-z[!is.na(humid)]
 if(group=="ordinary")z<-z[typical_proxy==TRUE]
 cell <- z[!is.na(hot),.(n=.N,OX=mean(OX),NO2=mean(NO2),SPM=mean(SPM),TEMP=mean(TEMP)),by=c(keys,"hot")]
 pair <- merge(cell[hot==TRUE],cell[hot==FALSE],by=keys,suffixes=c("_w","_c"))
 pair[,wt:=pmin(n_w,n_c)]
 tab <- rbindlist(lapply(c("TEMP","OX","NO2","SPM"),function(v){
   left=paste0(v,"_w");right=paste0(v,"_c")
   pair[,.(pollutant=v,above=weighted.mean(get(left),wt),below=weighted.mean(get(right),wt),
         support=sum(wt),n_warm=sum(n_w),n_cool=sum(n_c)),by=.(node_id,month,season)]
 }))
 tab[,c("sample","difference"):=.(group,above-below)]
 tab
}
m <- rbindlist(lapply(c("eligible","ordinary","humidity"),function(x)check_warm(ap,x)))
site <- m[,.(months=.N,above=mean(above),below=mean(below),diff=mean(difference),support=sum(support),
             n_warm=sum(n_warm),n_cool=sum(n_cool)),by=.(node_id,pollutant,season,sample)]
# Annual-season summary requires >=6 comparable months out of the possible 9 for the station.
summer <- site[months>=6,.(sites=.N,positive=sum(diff>0),median=median(diff),
    p25=quantile(diff,.25),p75=quantile(diff,.75),max=max(diff),min=min(diff),support=sum(support),
    warm_hours=sum(n_warm),cool_hours=sum(n_cool)),by=.(pollutant,season,sample)]
save_result(m,"temperature_months")
save_result(site,"temperature_sites")
save_result(summer,"temperature_seasons")
eligible_humidity <- site[months>=6 & sample=="humidity",.(node_id,season,pollutant)]
same <- merge(site[months>=6],eligible_humidity,by=c("node_id","season","pollutant"))
same <- same[,.(sites=.N,median=median(diff),support=sum(support)),by=.(pollutant,season,sample)]
save_result(same,"temperature_shared_humidity")
print(summer[season=="Summer",.(sample,pollutant,sites,positive,median,support)])
# Fixed station set under leave-one-fiscal-year-out. Keep every other sample rule unchanged.
wind <- grab("wind_contrast_months")[sample=="all"]
wind[,fy:=FY(month)]
keepers <- grab("wind_contrasts")[contrast=="weak_minus_faster"&sample=="all"&months>=24,unique(node_id)]
road <- grab("road_matched_windows")[model=="baseline"]
road[,fy:=FY(month)]
both <- fread(file.path(r,"paired_branch_dates.csv"))[sample=="all"&season=="Summer"&wind_sector=="S"]
both[,fy:=FY(as.character(local_date))]
kind_row <- function(what,da,pp="NO2")data.table(contrast=what,pollutant=pp,n=length(da),value=mean(da))
cross <- rbindlist(lapply(c(0L,2022:2024),function(drop){
 w<-wind[fy!=drop]; z<-road[fy!=drop]; s<-both[fy!=drop]
 take_time<-function(g,tag){
   gap<-g[,.(difference=mean(wd_gap-off_gap)),by=month]
   kind_row(tag,gap$difference)
 }
 q<-rbindlist(list(
   w[contrast=="weak_minus_faster" & node_id%in%keepers,.(difference=mean(difference)),by=.(pollutant,node_id)][,
     .(contrast="weak_minus_faster",n=.N,value=median(difference)),by=pollutant],
   w[node_id=="07"&contrast=="bay_side_minus_opposite",.(contrast="Yokohama_bay",n=.N,value=mean(difference)),by=pollutant],
   take_time(z[district=="Tokyo"&window=="evening"&compare=="weekday"],"Tokyo_evening"),
   take_time(z[district=="Tokyo"&window=="noon"&compare=="weekday"],"Tokyo_noon"),
   take_time(z[district=="Odawara"&window=="noon"&compare=="leisure"],"Odawara_noon"),
   s[,.(contrast="NW_minus_NE",pollutant="Ox_peak_hours",n=.N,value=median(between))]),use.names=TRUE)
 q[,excluded_fy:=if(drop==0L)"none" else as.character(drop)]
 q
}))
stopifnot(all(cross[contrast=="weak_minus_faster",n]==17))
save_result(cross,"leave_fiscal_year")
print(dcast(cross,contrast+pollutant~excluded_fy,value.var="value"))
