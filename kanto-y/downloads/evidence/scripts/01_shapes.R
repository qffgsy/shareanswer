# Run from KANTO-Y/. This extension leaves the previously published labels unchanged.
if(.Platform$OS.type=="windows") invisible(Sys.setlocale("LC_CTYPE",".UTF-8"))
source("scripts/common.R",encoding="UTF-8")
base <- "11_深化研究"; dest <- file.path(base,"results")
dir.create(dest,showWarnings=FALSE,recursive=TRUE)
source(file.path(base,"scripts/shape_functions.R"),encoding="UTF-8")
save_table <- function(d,fn) write_csv(d,file.path(dest,paste0(fn,".csv")))
study <- readRDS(file.path(out,"study.rds"))
stopifnot(isTRUE(study$pass))
pilot <- FALSE
keys <- c("station_id","local_date")
days <- readRDS(file.path(out,"daily_analysis.rds"))
op <- readRDS(file.path(out,"operation_station_days.rds"))
all_x <- readRDS(file.path(out,"hourly_analysis.rds"))[pollutant=="SPM"]
ensure_key(all_x,c(keys,"hour"))
all_x <- merge(all_x,op[,.(node_id,local_date,typical_proxy,typical_proxy_narrow)],by=c("node_id","local_date"),all.x=TRUE)
stopifnot(!anyNA(all_x$typical_proxy),!anyNA(all_x$typical_proxy_narrow))
sensitive <- list()
for(set in c("full","typical_proxy","typical_proxy_narrow")){
 x <- if(set=="full") copy(all_x) else all_x[get(set)==TRUE]
 cat("Fitting SPM: ",set,nrow(x),"\n")
 fit <- run_shape("SPM",4L)
 if(set=="full"){
   full <- fit
   for(nm in names(full))save_table(full[[nm]],paste0("spm_",nm))
 }
 z <- merge(full$labels[,.(station_id,local_date,orig=cluster)],fit$labels[,.(station_id,local_date,sub=cluster)],by=keys)
 stopifnot(nrow(z)==nrow(fit$labels))
 sensitive[[set]]<-data.table(sample=set,n=nrow(z),selected_k=fit$scores[chosen==TRUE,k],ari=ari(z$orig,z$sub))
 save_table(fit$scores,paste0("grid_",set))
 print(sensitive[[set]])
}
save_table(rbindlist(sensitive),"spm_sensitivity")
labels <- rbindlist(list(readRDS("03_Diurnal_Pattern/labels.rds"),full$labels))
profiles <- rbindlist(list(fread("03_Diurnal_Pattern/profiles.csv"),full$profiles))
ensure_key(labels,c(keys,"pollutant"))
shape_summary <- merge(labels[,.(n=.N,level=median(daily_mean),amplitude=median(amplitude),one_peak=sum(peak_ties==1)),by=.(pollutant,cluster)],
 profiles[,.(peak=paste(hour[center_z==max(center_z)],collapse="/"),trough=paste(hour[center_z==min(center_z)],collapse="/"),early=median[hour==6],midday=median[hour==13],evening=median[hour==19]),by=.(pollutant,cluster)],by=c("pollutant","cluster"))
print(shape_summary)
save_table(shape_summary,"shape_classes")
save_table(profiles,"shape_curves")
save_table(labels[,.N,by=.(pollutant,cluster,season)][,share:=N/sum(N),by=.(season,pollutant)][order(pollutant,season,cluster)],"shape_seasons")
b <- readRDS("04_Machine_Learning/models.rds")$ref
ensure_key(b,keys)
save_table(b[,.N,by=.(B_cluster,season)][,share:=N/sum(N),by=season][order(season,B_cluster)],"combination_seasons")
save_table(b[,.(n=.N,OX=median(OX),NO2=median(NO2),SPM=median(SPM)),by=B_cluster][order(B_cluster)],"combination_classes")
xtra <- merge(labels,b[,.(station_id,local_date,B_cluster)],by=keys)
v <- xtra[,{
 cc <- boot_v(copy(.SD)); .(n=.N,V=v_stat(table(cluster,B_cluster)),lo=cc[1],hi=cc[2])
},by=pollutant]
old <- fread("05_Integrated_Analysis/association_effects.csv")
stopifnot(all(abs(merge(v,old,by="pollutant")[,V-v])<1e-8))
save_table(v,"shape_combination_v")
save_table(xtra[,.N,by=.(pollutant,cluster,B_cluster)][,share:=N/sum(N),by=.(pollutant,cluster)][order(pollutant,cluster,B_cluster)],"shape_combination_links")
print(v)
