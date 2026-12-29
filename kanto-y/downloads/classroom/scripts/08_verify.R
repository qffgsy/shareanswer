if(.Platform$OS.type=="windows") invisible(Sys.setlocale("LC_CTYPE",".UTF-8"))
suppressPackageStartupMessages(library(data.table))
base <- "12_课堂解读"
rd <- function(n) fread(file.path(base,"results",paste0(n,".csv")),encoding="UTF-8")
audit <- character(0)
check <- function(test,what){
 if(!isTRUE(all(test)))stop(what)
 audit <<- c(audit,paste("PASS",what))
}
x <- rd("fig14_two_ways")
check(nrow(x)==18L && !anyDuplicated(x,by=c("pollutant","cluster","B_cluster")),"18 unique cells for Figure 14")
check(x[,abs(sum(p_combo_given_shape)-1)<1e-8,by=.(pollutant,cluster)]$V1,"Row shares add to one")
check(x[,abs(sum(p_shape_given_combo)-1)<1e-8,by=.(pollutant,B_cluster)]$V1,"Reverse shares add to one by analyte and combination")
check(x[,all(sum(N)==shape_n),by=.(pollutant,cluster)]$V1,"All six row denominators")
check(x[,all(sum(N)==combo_n),by=.(pollutant,B_cluster)]$V1,"All nine reverse denominators")
z <- x[pollutant=="NO2" & cluster==2 & B_cluster==2]
check(identical(round(100*z$N/c(z$shape_n,z$combo_n),1),c(22.5,72.0)),"Reading exercise reproduces the two percentages")
e <- rd("eligibility")
check(e$incomplete+e$constant+e$shape==19728L,"Eligibility accounting")
check(merge(e,x[,.(pair_n=sum(N)),by=pollutant],by="pollutant")[,paired==pair_n],"Paired totals agree")
check(all(e[match(c("OX","NO2","SPM"),pollutant),paired]==c(16047,15982,17350)),"Variable-specific denominators")
for(n in c("pattern_profiles","fig14_shapes","fig14_combinations","five_nodes")){
 v <- rd(n)
 check(setequal(v$hour,0:23) && all(is.finite(v$median)) && all(v$n>0),paste(n,"supports all 24 bins"))
 if("q25"%in%names(v))check(v$q25<=v$median & v$median<=v$q75,paste(n,"interquartile bounds"))
}
a <- rd("algorithm_audit")
check(a[eligible==TRUE][which.max(reference_score),algorithm]=="Kmeans" && a[which.max(reference_score),algorithm]=="DBSCAN","Selection with and without the minimum group-size check")
check(a[algorithm=="DBSCAN",smallest==8 & unassigned==88 & min_share<.025 & noise<=.45],"DBSCAN minimum group and noise thresholds")
check(a[algorithm=="Kmeans",round(median_block_ari,3)==.968],"Kmeans median block ARI")
p <- rd("pattern_totals")
check(p[pollutant=="NO2" & pattern=="double",count==1778 & n==16146],"NO2 double-peak counts")
ps <- rd("pattern_sensitivity")
check(ps[pollutant=="NO2" & pattern=="double" & sample=="typical_proxy" & fraction==.2,count==1720 & n==15181],"Operational subset sensitivity")
co <- rd("cohigh_sensitivity")
check(nrow(co)==72 && max(abs(co$both/co$n-co$share))<1e-12,"Pair-specific observed co-high counts, two units and three cutoffs")
win <- co[,.SD[which.max(share)],by=.(unit,basis,cutoff,sample)]
check(nrow(win)==24 && all(win$pollutant2=="SPM") && all(win$pollutant1==ifelse(win$basis=="pooled","OX","NO2")),"Pair rankings under every threshold and sample")
check(all(abs(rd("individual_peaks")[,sum(share),by=.(pollutant,cluster)]$V1-1)<1e-10),"Equal allocation to tied daily peaks")
for(n in c("pattern_profiles","fig14_shapes","fig14_combinations","five_nodes","cohigh")){
 paths <- file.path(base,"plots",paste0(n,c(".png",".pdf")))
 check(all(file.size(paths)>5000),paste(n,"PNG and vector PDF"))
}
writeLines(audit,file.path(base,"checks.txt"))
cat(paste(audit,collapse="\n"),"\n")
