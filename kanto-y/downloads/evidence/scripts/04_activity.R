# Comparisons are descriptive. No emission factors, exposure estimates or source fractions.
if(.Platform$OS.type=="windows") invisible(Sys.setlocale("LC_CTYPE",".UTF-8"))
source("scripts/common.R",encoding="UTF-8")
base <- "11_深化研究";dest <- file.path(base,"results")
write_result <- function(x,name) write_csv(x,file.path(dest,paste0(name,".csv")))
x <- readRDS(file.path(base,"cache/hour.rds"))
road <- readRDS(file.path(base,"cache/road.rds"))
pair <- merge(x[is.finite(NO2)],road,by=c("node_id","station_id","local_date","hour"))
ensure_key(pair,c("node_id","local_date","hour"))
pair[,gap:=road-NO2]
pair[,district:=fcase(node_id=="01","Odawara",area=="Tokyo","Tokyo",area=="Bay","Bay",default="Other")]
write_result(pair[,.(paired_hours=.N,days=uniqueN(local_date),coverage=.N/(24*1096),gap=mean(gap)),by=.(node_id,station_id,road_id)],"road_pairs")
# Raw common hours, then same calendar month/site/time on both types of dates.
write_result(pair[,.(n=.N,road=mean(road),background=mean(NO2),gap=mean(gap)),by=.(node_id,kind,season,hour)],"road_hourly")
traff <- function(g,model,compare="weekday"){
 # Public holidays take precedence over weekday; weekends exclude Japanese statutory holidays.
 a <- g[kind!="holiday"]
 if(compare=="leisure")a <- copy(g)[,kind:=ifelse(kind=="workday","workday","weekend")]
 strata <- c("node_id","district","season","month","hour","window")
 if(model!="baseline")a <- a[typical_proxy==TRUE]
 if(model=="wind"){
    a <- a[!is.na(dir)]
    strata <- c(strata,"dir","speed")
 }
 u <- a[,.(n=.N,rd=mean(road),bg=mean(NO2),gap=mean(gap)),by=c(strata,"kind")]
 j <- merge(u[kind=="workday"],u[kind=="weekend"],by=strata,suffixes=c("_work","_off"))
 j[,wt:=pmin(n_work,n_off)]
 # Each site-month-hour has equal standing after matching. The wind run additionally weights by shared support.
 r <- j[,.(wd_bg=weighted.mean(bg_work,wt),off_bg=weighted.mean(bg_off,wt),wd_rd=weighted.mean(rd_work,wt),off_rd=weighted.mean(rd_off,wt),
     wd_gap=weighted.mean(gap_work,wt),off_gap=weighted.mean(gap_off,wt),work_hours=sum(n_work),off_hours=sum(n_off),overlap=sum(wt)),
     by=.(node_id,district,season,month,hour,window)]
 r[,c("model","compare"):=.(model,compare)]
 r
}
matched <- rbindlist(list(traff(pair,"baseline"),traff(pair,"ordinary"),traff(pair,"wind"),traff(pair,"baseline","leisure")))
# Hourly city profile: average the site-month-hours, not total road flow. No inferred hourly trip count.
commute <- matched[district%chin%c("Tokyo","Bay","Odawara"),
 .(site_months=.N,months=uniqueN(month),bg_work=mean(wd_bg),bg_off=mean(off_bg),road_work=mean(wd_rd),road_off=mean(off_rd),
   gap_work=mean(wd_gap),gap_off=mean(off_gap),work_hours=sum(work_hours),off_hours=sum(off_hours)),
 by=.(district,hour,model,compare)]
write_result(commute,"commute_profiles")
# Three-hour windows require >=2 comparable hours in each station-month.
win <- matched[window!="other",.(hrs=.N,wd_bg=mean(wd_bg),off_bg=mean(off_bg),wd_rd=mean(wd_rd),off_rd=mean(off_rd),
 wd_gap=mean(wd_gap),off_gap=mean(off_gap),nw=sum(work_hours),ne=sum(off_hours)),
 by=.(model,compare,district,node_id,month,season,window)][hrs>=2]
write_result(win,"road_matched_windows")
mon <- win[district!="Other",.(sites=.N,wd_bg=mean(wd_bg),off_bg=mean(off_bg),wd_rd=mean(wd_rd),off_rd=mean(off_rd),
 wd_gap=mean(wd_gap),off_gap=mean(off_gap),nw=sum(nw),ne=sum(ne)),by=.(model,compare,district,month,season,window)]
mon[,delta:=wd_gap-off_gap]
summary_fn <- function(t,keys) t[,.(months=.N,min_sites=min(sites),bg_work=mean(wd_bg),bg_off=mean(off_bg),road_work=mean(wd_rd),road_off=mean(off_rd),
 gap_work=mean(wd_gap),gap_off=mean(off_gap),diff=mean(delta),q25=quantile(delta,.25),q75=quantile(delta,.75),positive=sum(delta>0),nwork=sum(nw),noff=sum(ne)),by=keys]
s <- summary_fn(mon,c("model","compare","district","window"))
write_result(s,"road_contrasts")
write_result(summary_fn(mon,c("model","compare","district","window","season")),"road_contrasts_season")
print(s[district=="Tokyo" & compare=="weekday" & window%in%c("morning","evening","noon"),.(model,window,months,bg_work,bg_off,gap_work,gap_off,diff)])
print(s[district=="Odawara" & model=="baseline" & compare=="leisure",.(window,bg_work,bg_off,gap_work,gap_off)])
# Co-located pollutant windows on the same set of general-site hours, including NO to help interpret chemistry.
z <- x[ok3 & area%chin%c("Tokyo","Bay","Shonan") & is.finite(NO)]
genprofiles <- z[,.(n=.N,OX=mean(OX),NO2=mean(NO2),SPM=mean(SPM),NO=mean(NO)),by=.(node_id,area,season,kind,hour)]
write_result(genprofiles,"activity_species_hourly")
write_result(z[,.(n=.N,OX=mean(OX),NO2=mean(NO2),SPM=mean(SPM),NO=mean(NO)),by=.(node_id,area,kind,hour)],"activity_species_full")
# How do window levels differ on workdays vs non-holiday weekends? Match site, month, hour, then equal station weights.
h <- z[kind!="holiday" & window!="other",.(n=.N,OX=mean(OX),NO2=mean(NO2),SPM=mean(SPM),NO=mean(NO)),by=.(node_id,area,month,kind,hour,window)]
h1 <- merge(h[kind=="workday"],h[kind=="weekend"],by=c("node_id","area","month","hour","window"),suffixes=c("_work","_off"))
write_result(h1[,lapply(.SD,mean),by=.(area,window),.SDcols=patterns("^(NO|OX|SPM|NO2)_")],"activity_species_windows")
# Monthly exposure proxies. Annual/monthly totals are divided by calendar days, never replicated as hourly predictors.
activity <- fread(file.path(base,"inputs/monthly_activity.csv"))
for(v in c("parking","calls","teu","freight_t"))activity[,(paste0(v,"_day")):=get(v)/days]
stopifnot(nrow(activity)==36,uniqueN(activity$month)==36)
activity[,c("mo","fy"):=.(substr(month,6,7),as.integer(substr(month,1,4))-as.integer(substr(month,6,7)<"04"))]
# Monthly signal uses the original 18-valid-hour-per-pollutant days. No daily imputation.
b <- readRDS("04_Machine_Learning/models.rds")$ref[node_id%in%c("01","07")]
op <- readRDS(file.path(out,"operation_station_days.rds"))
b <- merge(b,op[,.(node_id,local_date,typical_proxy)],by=c("node_id","local_date"))
b[,month:=format(local_date,"%Y-%m")]
q <- function(b,tag)b[,.(valid_days=.N,OX=mean(OX),NO2=mean(NO2),SPM=mean(SPM),sample=tag),by=.(node_id,month)]
aq <- rbind(q(b,"eligible"),q(b[typical_proxy==TRUE],"ordinary"))
m <- merge(aq,activity,by="month")
stopifnot(nrow(m)==144,min(m$valid_days)>=15)
write_result(m,"activity_joint_months")
# Rank correlations and partial rank correlation, adjusting calendar month and fiscal year. No p-value on 36 repeated months.
resid_rank <- function(u,d) residuals(lm(rank(u,ties.method="average")~factor(mo)+factor(fy),data=d))
partial <- function(d,v,pp)cor(resid_rank(d[[v]],d),resid_rank(d[[pp]],d))
comb <- list()
for (nv in c("01","07"))for(v in (if(nv=="01") "parking_day" else c("calls_day","freight_t_day","teu_day"))) for(pp in c("OX","NO2","SPM")){
 for (tag in c("eligible","ordinary","confirmed_only")){
    d <- if(tag=="confirmed_only")m[node_id==nv & sample=="eligible" & port_preliminary==0] else m[node_id==nv & sample==tag]
    if(tag=="confirmed_only"&&nv=="01")next
    leave <- sapply(d$month,function(a)partial(d[month!=a],v,pp))
    comb[[length(comb)+1L]]<-data.table(node_id=nv,indicator=v,pollutant=pp,sample=tag,n=nrow(d),
      raw=cor(d[[v]],d[[pp]],method="spearman"),adjusted=partial(d,v,pp),drop_one_low=min(leave),drop_one_high=max(leave))
 }
}
outcor <- rbindlist(comb)
write_result(outcor,"activity_ranks")
print(outcor[sample=="eligible",.(indicator,pollutant,raw,adjusted,drop_one_low,drop_one_high)])
