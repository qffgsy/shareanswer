# Cross-validate the hourly source and quantify sensitivity to direction, station and meteorology.
if(.Platform$OS.type=="windows") invisible(Sys.setlocale("LC_CTYPE",".UTF-8"))
source("scripts/common.R",encoding="UTF-8")
base <- "11_深化研究";dest <- file.path(base,"results")
wr <- function(x,name) write_csv(x,file.path(dest,paste0(name,".csv")))
x <- readRDS(file.path(base,"cache/hour.rds"))
r <- readRDS(file.path(base,"cache/road.rds"))
pair <- merge(x[is.finite(NO2)],r,by=c("node_id","station_id","local_date","hour"))
# Pairing aims at a monitor contrast, not a population estimate. Require actual same-site wind on the general side.
a <- pair[!is.na(dir) & (area=="Tokyo"|node_id=="01") & window%chin%c("morning","evening","noon")]
a[,place:=ifelse(area=="Tokyo","Tokyo","Odawara")]
a[place=="Tokyo" & holiday_flag==TRUE,kind:="excluded"]
a[place=="Odawara" & holiday_flag==TRUE,kind:="weekend"]
a <- a[kind!="excluded"]
a[,gap:=road-NO2]
u <- a[,.(n=.N,gap=mean(gap),rd=mean(road),bg=mean(NO2)),by=.(node_id,place,month,season,window,hour,dir,speed,kind)]
m <- merge(u[kind=="workday"],u[kind=="weekend"],by=c("node_id","place","month","season","window","hour","dir","speed"),suffixes=c("_w","_r"))
m[,w:=pmin(n_w,n_r)]
summ <- function(q)q[,.(n1=sum(n_w),n0=sum(n_r),support=sum(w),months=uniqueN(month),
           work=weighted.mean(gap_w,w),rest=weighted.mean(gap_r,w),diff=weighted.mean(gap_w-gap_r,w),
           general_diff=weighted.mean(bg_w-bg_r,w),road_diff=weighted.mean(rd_w-rd_r,w)),by=.(place,window,dir)]
wr(summ(m),"traffic_by_wind")
print(summ(m)[window=="evening",.(place,dir,months,support,work,rest,diff)])
# Official national road bureau, Ishibashi plaza chart, printed page 2 (PDF page 3); visually checked bars and PDF labels.
toll <- data.table(year=2022:2024,normal=c(8880L,8460L,8560L),rest=c(12560L,12540L,12600L))
toll[,ratio:=rest/normal]
wr(toll,"ishibashi_flow")
# Summer sunny days are episodic. Distinguish pooled network typical values from a high percentile on a station-day basis.
daily <- x[ok3==TRUE,.(n=.N,mx=max(OX)),by=.(node_id,local_date,season)]
r1 <- daily[n==24,.(site_days=.N,median_max=median(mx),q90=quantile(mx,.90),q95=quantile(mx,.95)),by=.(season,node_id)]
wr(r1,"ox_high_sites")
wr(r1[,.(n=sum(site_days),nsite=.N,median_max=median(median_max),q90=median(q90),q95=median(q95)),by=season],"ox_high")
# Paired reading of directional contrasts with port records. Each point is one month, never count a day twice for a monthly association.
ws <- fread(file.path(dest,"wind_contrast_months.csv"),colClasses=list(character="node_id"))
ym <- fread(file.path(dest,"activity_joint_months.csv"),colClasses=list(character="node_id"))
ym <- ym[node_id=="07"&sample=="eligible"]
ww <- merge(ws[node_id=="07" & contrast=="bay_side_minus_opposite" & sample=="all"],ym[,.(month,calls_day,teu_day,freight_t_day,port_preliminary,mo,fy)],by="month")
partial <- function(z,dd)resid(lm(rank(z)~factor(mo)+factor(fy),data=dd))
one <- function(d,p,k) {
 e <- d[pollutant==p]
 data.table(pollutant=p,variable=k,n=nrow(e),rho=cor(e[[k]],e$difference,method="spearman"),
           adjusted=cor(partial(e[[k]],e),partial(e$difference,e)))
}
test <- rbindlist(lapply(c("all","confirmed"),function(tag){
 frame <- if(tag=="confirmed")ww[port_preliminary==0] else ww
 rbindlist(lapply(c("calls_day","teu_day","freight_t_day"),function(v)rbindlist(lapply(c('NO2','OX','SPM'),function(p)one(frame,p,v)))))[,sample:=tag]
}))
print(test[pollutant=="NO2"])
wr(test,"port_direction_activity")
# Replicate every point of the original 8 branch profiles directly from eligible hourly records.
src <- readRDS(file.path(out,"hourly_analysis.rds"))
profiles <- src[is.finite(value)&pollutant%chin%c("OX","NO2","SPM","PM25")]
cal <- sort(unique(profiles$local_date))
profiles[,season:=season_of(cal)[match(local_date,cal)]]
a <- profiles[,.(n=.N,level=median(value)),by=.(node_id,pollutant,hour,season)]
u <- fread("05_Integrated_Analysis/route_hours.csv",colClasses=list(character="node_id"))
by <- c("node_id","pollutant","season","hour")
z <- merge(a,u,by=by)
stopifnot(nrow(z)==nrow(u),nrow(z)==nrow(a),all(z$n.x==z$n.y),max(abs(z$median-z$level))<1e-7)
cat(nrow(z),"profile cells cross-checked\n")
# The browser reads node, not raster colour. Missing PM2.5 rows stay missing.
wr(u[order(pollutant,season,node_id,hour)],"profile_cells")
s <- fread("02_Processed_Data/selected_stations.csv",encoding="UTF-8",colClasses=list(character=c("node_id","monitor_id")))
wr(s[order(node_id),.(node_id,node_zh,monitor_id,monitor_name,branch,monitor_lat,monitor_lon,distance_km)],"station_lookup")
wr(fread("05_Integrated_Analysis/route_peaks.csv",colClasses=list(character="node_id")),"profile_peaks")
wr(fread("04_Machine_Learning/cluster_profiles.csv"),"benchmark_classes")
capture.output(sessionInfo(),file=file.path(dest,"sessionInfo.txt"))
