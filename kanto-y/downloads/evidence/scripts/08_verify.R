if(.Platform$OS.type=="windows") invisible(Sys.setlocale("LC_CTYPE",".UTF-8"))
source("scripts/common.R",encoding="UTF-8")
b <- "11_深化研究"
read <- function(n,sub="results") fread(file.path(b,sub,paste0(n,".csv")),encoding="UTF-8")
check <- function(message,criteria){
 if(!isTRUE(all(criteria)))stop(message)
 cat("PASS  ",message,"\n")
}
w <- read("wind_coverage")
check("Fixed 18 nodes and 1096 calendar days", c(nrow(w)==18L, all(w$planned==1096L*24L),sum(w$planned)==473472L))
check("Three analytes at same hour and station, directional wind subset",c(sum(w$all3)==459223L,sum(w$wind_and_all3)==389769L))
wind <- read("wind_cells")
check("Same hourly support in all speed and direction cells",c(sum(wind$n)==sum(w$wind_and_all3),anyDuplicated(wind,by=c("node_id","season","dir","speed"))==0L,all(wind$n>=wind$dates)))
qc <- read("profile_cells")
check("No duplicate season profiles, 6432 occupied cells",c(nrow(qc)==6432,anyDuplicated(qc,by=c("node_id","pollutant","season","hour"))==0L,all(is.finite(qc$median)),all(qc$n>0)))
sets <- read("shape_classes")
temp <- read("shape_seasons")[,.(n2=sum(N)),by=.(pollutant,cluster)]
check("Shape totals include 17530 complete SPM days",c(all(merge(sets,temp,by=c("pollutant","cluster"))[,n==n2]),sets[pollutant=="SPM",sum(n)]==17530))
zz <- read("shape_curves")[,.(pk=hour[which.max(center_z)]),by=.(pollutant,cluster)]
check("All eight shape peaks",all(merge(sets,zz,by=c("pollutant","cluster"))[,pk==peak]))
mix <- read("combination_seasons")
check("Shares per season sum to 1 and 19292 station-days",c(all(mix[,abs(sum(share)-1)<1e-9,by=season]$V1),sum(mix$N)==19292L))
check("Benchmark denominator 2160 per method and species",all(read("benchmark_classes")[,sum(n),by=.(algorithm,pollutant)]$V1==2160L))
link <- read("shape_combination_links")
v <- read("shape_combination_v")
check("Linked denominators recomputed separately",all(merge(v,link[,.(m=sum(N)),by=pollutant],by="pollutant")[,m==n]))
zz <- read("season_levels")[sample=="eligible"]
check("Seasonal station medians",c(all(zz$stations==18),all(zz[,sum(n),by=pollutant]$V1==19292),sum(read("ox_high")$n)==14862))
td <- read("paired_branches")[sample=="all"&season=="Summer"&wind_sector=="S"]
check("Both branches, same dates, same sector", c(td$dates==87,td$positive==52,td$negative==26,td$ties==9,td$diff==1))
x <- read("road_contrasts")[district=="Tokyo" & compare=="weekday" & window=="evening"]
check("Tokyo difference-in-differences of hourly station contrasts",c(all(abs(x$diff-(x$road_work-x$bg_work-x$road_off+x$bg_off))<1e-9), x[model=="baseline",round(diff,2)]==1.25,nrow(read("road_pairs"))==15L))
a <- read("road_emissions","inputs")
check("MOE 2024 summary cross-check",c(nrow(a)==12L,a[region=="东京都"&fiscal_year==2024,NOx_t_per_year]==9421L,a[region=="神奈川县"&fiscal_year==2024,PM_t_per_year]==369L))
z <- read("monthly_activity","inputs")
check("36 monthly samples and three provisional port months",c(nrow(z)==36,uniqueN(z$month)==36,sum(z$port_preliminary)==3,sum(z$parking)==1473248))
wh <- read("wharf_activity","inputs")[year==2024]
check("Calendar 2024 wharf statistics", c(abs(sum(wh$teu)-3075369.50)<.01,round(100*wh[code%chin%c("H","M"),sum(teu_fraction)],1)==97.5))
fig <- file.path(b,"plots")
check("21 illustrations, 32 route panels and vector originals",c(length(list.files(fig,"[.]png$"))==21L,length(list.files(file.path(fig,"profiles"),"[.]png$"))==32L,length(list.files(fig,"[.]pdf$"))==22L))
tmp <- read("temperature_shared_humidity")[season=="Summer"&pollutant=="OX"]
check("Temperature contrasts on the same six sites",c(all(tmp$sites==6),round(tmp[sample=="eligible",median],2)==12.35,round(tmp[sample=="humidity",median],2)==5.13))
lofo <- read("leave_fiscal_year")
check("Leave-year-out contrasts",c(nrow(lofo)==40L,all(lofo[contrast=="Tokyo_evening",value]>1),all(lofo[contrast=="Yokohama_bay" & pollutant=="NO2",value]>0),any(lofo[contrast=="Yokohama_bay" & pollutant=="OX",value]<0)))
check("Learning exercises",c(read("shape_seasons")[pollutant=="NO2"&season=="Winter",round(100*sum(N[cluster==2])/sum(N),1)]==61.2,
                      read("wind_contrasts")[sample=="all"&pollutant=="NO2"&contrast=="weak_minus_faster"&months>=24,round(median(diff),2)]==3.72))
suppressPackageStartupMessages(library(ggplot2))
versions <- vapply(c("data.table","ggplot2","ragg","cluster","mclust","rmarkdown","knitr"),
   function(p)if(requireNamespace(p,quietly=TRUE))as.character(packageVersion(p))else "not installed",character(1))
writeLines(c(paste(names(versions),versions),capture.output(sessionInfo())),file.path(b,"sessionInfo.txt"),useBytes=TRUE)
