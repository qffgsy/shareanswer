# Equal-station seasonal distributions, wind windows, and paired contrasts.
if(.Platform$OS.type=="windows") invisible(Sys.setlocale("LC_CTYPE",".UTF-8"))
source("scripts/common.R",encoding="UTF-8")
base <- "11_深化研究";dest <- file.path(base,"results")
write_result <- function(x,name) write_csv(x,file.path(dest,paste0(name,".csv")))
x <- readRDS(file.path(base,"cache/hour.rds"))
p <- c("OX","NO2","SPM")
x[,rest:=as.integer(kind!="workday")]
# One common set of daily means. Compute the median of each station's day means, then the 18-station median.
b <- readRDS("04_Machine_Learning/models.rds")$ref
op <- readRDS(file.path(out,"operation_station_days.rds"))
b <- merge(b,op[,.(node_id,local_date,typical_proxy)],by=c("node_id","local_date"))
stopifnot(nrow(b)==19292,all(complete.cases(b[,..p])))
seasons <- function(d,cohort){
 d1 <- melt(d[,c("node_id","local_date","season",p),with=FALSE],
      measure.vars=p,variable.name="pollutant",value.name="level",variable.factor=FALSE)
 q <- d1[,.(n=.N,station_median=median(level)),by=.(season,pollutant,node_id)]
 z <- q[,.(n=sum(n),stations=.N,level=median(station_median),
        p25=quantile(station_median,.25),p75=quantile(station_median,.75)),by=.(season,pollutant)]
 z[,sample:=cohort]
 z
}
# Sensitivity to requiring all 24 readings on all three species.
perfect <- x[ok3==TRUE,.(hours=.N,OX=mean(OX),NO2=mean(NO2),SPM=mean(SPM)),by=.(node_id,local_date,season)][hours==24]
ss <- rbindlist(list(seasons(b,"eligible"),seasons(b[typical_proxy==TRUE],"ordinary"),seasons(perfect,"all24")))
stopifnot(all(ss$stations==18))
write_result(ss,"season_levels")
print(ss[sample=="eligible"])
write_result(melt(b[,c("node_id","local_date","season",p),with=FALSE],measure.vars=p,variable.name="pollutant")[
 ,.(n=.N,level=median(value)),by=.(node_id,season,pollutant)],"station_seasons")
# Hourly compass maps are descriptive. n counts station-hours, sectors use the documented half-open intervals.
v <- x[ok3 & !is.na(dir)]
wind <- v[,.(n=.N,dates=uniqueN(local_date),OX=median(OX),NO2=median(NO2),SPM=median(SPM),ws=median(WS)),
          by=.(node_id,season,dir,speed)]
write_result(wind,"wind_cells")
write_result(v[,.(n=.N,dates=uniqueN(local_date),OX=median(OX),NO2=median(NO2),SPM=median(SPM),ws=median(WS)),
 by=.(node_id,season,d8)],"wind_octants")
write_result(x[ok3 & is.finite(WS),.(n=.N,OX=median(OX),NO2=median(NO2),SPM=median(SPM)),by=.(node_id,season,speed)],"speed_observed")
# Within one site, compare only mutually supported month x hour x work/rest x (speed or direction) cells.
# Overlap weight = min(n1,n0) in each cell. Summarise to station months before any network comparisons.
contrast <- function(h,tag,exposure,positive,negative,control,sample,minimum=1L){
 h <- h[get(exposure) %chin% c(positive,negative)]
 h[,arm:=get(exposure)==positive]
 strata <- c("node_id","month","season","hour","rest",control)
 agg <- h[,.(n=.N,OX=mean(OX),NO2=mean(NO2),SPM=mean(SPM)),by=c(strata,"arm")]
 m <- merge(agg[arm==TRUE & n>=minimum],agg[arm==FALSE & n>=minimum],by=strata,suffixes=c("_a","_b"))
 m[,w:=pmin(n_a,n_b)]
 z <- rbindlist(lapply(p,function(pp) {
   var1 <- paste0(pp,"_a");var0 <- paste0(pp,"_b")
   m[,.(pollutant=pp,first=weighted.mean(get(var1),w),second=weighted.mean(get(var0),w),
        n1=sum(n_a),n0=sum(n_b),overlap_weight=sum(w),cells=.N),by=.(node_id,season,month)]
 }))
 z[,difference:=first-second]
 z[,c("contrast","sample","min_each"):=.(tag,sample,minimum)]
 z
}
all_contrasts <- rbindlist(lapply(c("all","ordinary","min2"),function(subset){
 w <- if(subset=="ordinary")v[typical_proxy==TRUE] else copy(v)
 w[,slow:=ifelse(WS<2,"slow","faster")]
 cnt <- if(subset=="min2")2L else 1L
 rbindlist(list(contrast(w,"south_minus_north","dir","S","N","speed",subset,cnt),
  contrast(w,"weak_minus_faster","slow","slow","faster","dir",subset,cnt),
  contrast(w[node_id%in%c("07","08")],"bay_side_minus_opposite","port_sector","ESE","WNW","speed",subset,cnt)))
}))
summarize <- function(z,keys){
 z[,.(months=.N,first=mean(first),second=mean(second),diff=mean(difference),q25=quantile(difference,.25),
     q75=quantile(difference,.75),n1=sum(n1),n0=sum(n0),cells=sum(cells),overlap_weight=sum(overlap_weight)),by=keys]
}
ids <- c("node_id","contrast","pollutant","sample","min_each")
s <- summarize(all_contrasts,ids)
write_result(all_contrasts,"wind_contrast_months")
write_result(s,"wind_contrasts")
write_result(summarize(all_contrasts,c(ids,"season")),"wind_contrasts_season")
print(s[sample=="all" & node_id=="07",.(contrast,pollutant,months,diff,n1,n0)])
state <- s[contrast=="weak_minus_faster" & months>=24,.(sites=.N,up=sum(diff>0),median=median(diff),range_min=min(diff),range_max=max(diff)),by=.(sample,pollutant)]
print(state)
write_result(state,"speed_contrast_network")
# A branch-to-branch contrast needs dates shared by both branches. Match same coastal reference, same wind, and data day.
l <- readRDS('03_Diurnal_Pattern/labels.rds')[pollutant=="OX" & peak_ties==1]
d <- readRDS('03_Diurnal_Pattern/weather_daily.rds')
z <- merge(l,d[!is.na(wind_sector),.(station_id,local_date,wind_sector)],by=c("station_id","local_date"))
z <- merge(z,op[,.(node_id,local_date,typical_proxy)],by=c("node_id","local_date"))
match_both <- function(sub,isOrd){
 if(isOrd)sub <- sub[typical_proxy==TRUE]
 sub <- sub[node_id%in%sprintf("%02d",c(1:5,13:18))]
 sub[,part:=fcase(as.integer(node_id)<=5,"coast",as.integer(node_id)<=15,"NW",default="NE")]
 # Use a common coastal set for both directions; daily median of every inland/coastal difference.
 f <- merge(sub[part=="coast",.(season,local_date,wind_sector,coast=node_id,hc=peak_hour)],
            sub[part!="coast",.(season,local_date,wind_sector,part,inn=node_id,hi=peak_hour)],
            by=c("season","local_date","wind_sector"),allow.cartesian=TRUE)
 f[,delta:=(hi-hc+12)%%24-12]
 g <- f[,.(offset=median(delta),pairs=.N),by=.(season,local_date,wind_sector,part)]
 old <- fread("05_Integrated_Analysis/weather_peak_offsets.csv")
 if(!isOrd){
  check <- g[,.(dates2=.N,offset2=median(offset)),by=.(season,wind_sector,branch=ifelse(part=="NW","northwest","northeast"))]
  tt <- merge(old,check,by=c("season","wind_sector","branch"))
  stopifnot(nrow(tt)==nrow(old),all(tt$dates==tt$dates2),max(abs(tt$median_offset-tt$offset2))<1e-9)
 }
 joint <- dcast(g,season+local_date+wind_sector~part,value.var="offset")
 joint <- joint[!is.na(NW)&!is.na(NE)]
 # A date can supply more than one wind sector, but is counted once inside each sector.
 joint[,between:=NW-NE]
 joint[,sample:=if(isOrd)"ordinary" else "all"]
 joint
}
m <- rbind(match_both(z,FALSE),match_both(z,TRUE))
write_result(m,"paired_branch_dates")
med <- m[,.(dates=.N,nw=median(NW),ne=median(NE),diff=median(between),q25=quantile(between,.25),q75=quantile(between,.75),
    positive=sum(between>0),negative=sum(between<0),ties=sum(between==0)),by=.(sample,season,wind_sector)]
write_result(med,"paired_branches")
print(med[season=="Summer" & wind_sector=="S"])
