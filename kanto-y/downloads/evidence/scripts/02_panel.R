# Join only same-site, same-hour wind and concentrations. Roadside sites remain a separate contrast.
if(.Platform$OS.type=="windows") invisible(Sys.setlocale("LC_CTYPE",".UTF-8"))
source("scripts/common.R",encoding="UTF-8")
base <- "11_深化研究";dest <- file.path(base,"results")
dir.create(dest,recursive=TRUE,showWarnings=FALSE)
dir.create(file.path(base,"cache"),recursive=TRUE,showWarnings=FALSE)
write_result <- function(x,name) write_csv(x,file.path(dest,paste0(name,".csv")))
h <- readRDS(file.path(out,'hourly_analysis.rds'))
ensure_key(h,c('station_id','local_date','hour','pollutant'))
calendar <- sort(unique(h$local_date))
stopifnot(all(h$hour%in%0:23), all(h$fiscal_year==fiscal_of(calendar)[match(h$local_date,calendar)]),
 min(h$local_date)==as.IDate("2022-04-01"),max(h$local_date)==as.IDate("2025-03-31"))
h <- h[pollutant %chin% c('NO','NO2','OX','SPM','WS','WD','TEMP','HUM')]
write_result(h[,.N,by=.(node_id,station_id,pollutant,qa_flag)],'hourly_flags')
stopifnot(!h[qa_flag!="valid",any(is.finite(value))])
keys <- c("node_id","local_date","hour")
wd <- h[pollutant=="WD",.(node_id,local_date,hour,dir_status=qa_flag)]
x <- dcast(h,node_id+station_id+local_date+hour ~ pollutant,value.var="value")
x <- merge(x,wd,by=keys,all.x=TRUE)
rm(h,wd)
op <- readRDS(file.path(out,"operation_station_days.rds"))
x <- merge(x,op[,.(node_id,local_date,weekday,holiday_flag,traffic_flag,production_transition,typical_proxy)],by=c("node_id","local_date"),all.x=TRUE)
ensure_key(x,keys)
stopifnot(nrow(x)==18*1096*24,!anyNA(x$typical_proxy))
x[,month:=format(calendar,"%Y-%m")[match(local_date,calendar)]]
x[,season:=season_of(calendar)[match(local_date,calendar)]]
x[,fy:=fiscal_of(calendar)[match(local_date,calendar)]]
x[,kind:=fcase(holiday_flag,"holiday",weekday,"workday",default="weekend")]
x[,area:=fcase(node_id%chin%c("01","02","03","04"),"Shonan",node_id%chin%c("05","06"),"Hills",
 node_id%chin%c("07","08"),"Bay",node_id%chin%c("09","10","11"),"Tokyo",node_id=="12","Omiya",
 as.integer(node_id)<16,"Takasaki",default="Utsunomiya")]
# Do not assign a direction for calm, missing or weak winds. From-bearing follows the NIES 16 codes.
x[,wind_status:=fcase(!is.finite(WS),"missing_speed",dir_status=="calm","coded_calm",
           WS<0.5,"below_0.5",!is.finite(WD),"missing_direction",default="directional")]
x[,speed:=fcase(is.na(WS),NA_character_,WS<.5,"very_low",WS<2,"light",WS<4,"medium",default="brisk")]
x[wind_status=="directional",dir:=c("N","E","S","W")[floor(((WD+45)%%360)/90)+1L]]
x[wind_status=="directional",d8:=c("N","NE","E","SE","S","SW","W","NW")[floor(((WD+22.5)%%360)/45)+1L]]
x[wind_status=="directional",port_sector:=fcase(WD>=90 & WD<180,"ESE",WD>=270 & WD<360,"WNW",default="other")]
x[,window:=fcase(hour%between%c(7L,9L),"morning",hour%between%c(12L,14L),"noon",hour%between%c(17L,19L),"evening",hour%between%c(1L,3L),"night",default="other")]
x[,ok3:=is.finite(OX)&is.finite(NO2)&is.finite(SPM)]
write_result(x[,.(planned=.N,OX=sum(!is.na(OX)),NO2=sum(!is.na(NO2)),SPM=sum(!is.na(SPM)),all3=sum(ok3),
 wind_speed=sum(!is.na(WS)),wind_direction=sum(!is.na(WD)),calm_flag=sum(dir_status=="calm",na.rm=TRUE),weak=sum(WS<.5,na.rm=TRUE),
 wind_and_all3=sum(!is.na(dir)&ok3),directional_rate=sum(!is.na(dir)&ok3)/.N),by=.(node_id,station_id,area)],'wind_coverage')
write_result(x[,.N,by=.(node_id,wind_status,ok3)],'wind_exclusions')
print(x[,.(hours=.N,joint=sum(ok3),with_wind=sum(ok3 & !is.na(dir)))])
saveRDS(x,file.path(base,"cache/hour.rds"),compress=FALSE)
rm(x);invisible(gc())
road <- fread('05_Integrated_Analysis/road_control_sites.csv',colClasses="character",encoding="UTF-8")
stopifnot(nrow(road)==15,uniqueN(road$node_id)==15,uniqueN(road$monitor_id)==15)
all_site <- readRDS(file.path(out,"hourly_source.rds"))
rr <- all_site[pollutant=="NO2" & station_id%chin%road$monitor_id & qa_flag=="valid" & is.finite(value),
      .(road_id=station_id,local_date,hour,road=value)]
rm(all_site);invisible(gc())
rr <- merge(rr,road[,.(road_id=monitor_id,node_id,station_id=general_id)],by="road_id")
ensure_key(rr,keys)
saveRDS(rr,file.path(base,"cache/road.rds"),compress=FALSE)
cat(nrow(rr),"quality-qualified roadside hours,",uniqueN(rr$road_id),"road stations\n")
