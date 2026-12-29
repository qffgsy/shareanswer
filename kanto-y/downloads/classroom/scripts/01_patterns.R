# 从项目根目录运行。保留原始聚类，给原有站日增加可重叠的形态标记。
if(.Platform$OS.type=="windows") invisible(Sys.setlocale("LC_CTYPE",".UTF-8"))
source("scripts/common.R",encoding="UTF-8")
root <- "12_课堂解读"
dest <- file.path(root,"results")
dir.create(dest,showWarnings=FALSE,recursive=TRUE)
old <- "11_深化研究/results"
load_old <- function(name,...) fread(file.path(old,paste0(name,".csv")),encoding="UTF-8",...)
save_tbl <- function(t,nm) write_csv(t,file.path(dest,paste0(nm,".csv")))
pol <- c("OX","NO2","SPM")
ch <- list(character=c("station_id","node_id"))
a <- rbindlist(list(readRDS("03_Diurnal_Pattern/labels.rds")[pollutant%chin%pol],
                     load_old("spm_labels",colClasses=ch)),use.names=TRUE)
b <- fread("04_Machine_Learning/reference_labels.csv",colClasses=ch)
a[,local_date:=as.IDate(local_date)]
b[,local_date:=as.IDate(local_date)]
keys <- c("station_id","node_id","local_date","season")
ensure_key(a,c("station_id","local_date","pollutant"));ensure_key(b,c("station_id","local_date"))
stopifnot(nrow(b)==19292,all(b$B_algorithm=="Kmeans"),all(complete.cases(b[,..pol])))
if(!file.exists("11_深化研究/cache/hour.rds")) stop("Run 11_深化研究/scripts/02_panel.R after building the audited hourly data.")
hh <- readRDS("11_深化研究/cache/hour.rds")
ensure_key(hh,c("station_id","local_date","hour"))
stopifnot(nrow(hh)==473472L,all(hh$hour%in%0:23))
days <- unique(hh[,.(station_id,node_id,local_date,season,typical_proxy)])
ensure_key(days,c("station_id","local_date"))
b <- merge(b,days,by=keys,all.x=TRUE)
stopifnot(!anyNA(b$typical_proxy))
x <- melt(hh,id.vars=c(keys,"hour","typical_proxy"),measure.vars=pol,
          variable.name="pollutant",variable.factor=FALSE)
w <- dcast(x,station_id+node_id+local_date+season+typical_proxy+pollutant~hour,value.var="value")
w <- merge(w,a[,c(keys,"pollutant","cluster","daily_mean","amplitude"),with=FALSE],by=c(keys,"pollutant"),all.x=TRUE)
w <- merge(w,b[,c(keys,"B_cluster"),with=FALSE],by=keys,all.x=TRUE)
raw <- as.matrix(w[,as.character(0:23),with=FALSE])
rmax <- function(m) do.call(pmax,as.data.table(m))
rmin <- function(m) do.call(pmin,as.data.table(m))
ok <- complete.cases(raw)
varies <- ok & rmax(raw)>rmin(raw)
stopifnot(all(varies==!is.na(w$cluster)),sum(varies)==nrow(a))
w[,`:=`(valid24=ok,varying=varies)]
save_tbl(w[,.(station_days=.N,incomplete=sum(!valid24),constant=sum(valid24 & !varying),
  shape=sum(varying),paired=sum(varying & !is.na(B_cluster))),by=pollutant],"eligibility")
w <- w[varying==TRUE];raw <- raw[varies,,drop=FALSE]
stopifnot(max(abs(rowMeans(raw)-w$daily_mean))<1e-8,all(rmax(raw)-rmin(raw)==w$amplitude))
# 居中三小时均值，只使用当天有完整左右邻点的时格。括号内的列名即 JST 0–23 时格。
s <- (raw[,1:22]+raw[,2:23]+raw[,3:24])/3
colnames(s) <- as.character(1:22)
pick <- function(m,hrs) m[,as.character(hrs),drop=FALSE]
w[,`:=`(dawn=rowMeans(pick(raw,1:3)),noon=rowMeans(pick(raw,12:14)),late=rowMeans(pick(raw,22:23)),
         rise1=rowMeans(pick(raw,18:19)),rise2=rowMeans(pick(raw,20:21)),am=rmax(pick(s,5:10)),
         pm=rmax(pick(s,16:21)),aft=rmax(pick(s,12:16)),smax=rmax(s))]
q <- function(v,p) as.numeric(quantile(v,p,type=7))
# 同站、同季、同一污染物。基于全样本确定门槛后，常态日沿用该门槛。
w[,`:=`(flat_cut=q(amplitude,.1),am_cut=q(am,.75)),by=.(station_id,season,pollutant)]
w[,flat:=amplitude<=flat_cut]
w[,keyid:=.I]
flags <- c("morning","morning_high","evening","double","night_rise","flat","afternoon")
mark <- function(d,f){
 d[,delta:=pmax(1,amplitude*f)]
 d[,`:=`(morning=!flat & am-pmax(dawn,noon)>=delta-1e-9,
          evening=!flat & pm-pmax(noon,late)>=delta-1e-9,
          night_rise=!flat & rise1<rise2 & rise2<late & late-pmax(rise1,noon)>=delta-1e-9,
          afternoon=!flat & aft==smax & aft-pmax(dawn,late)>=delta-1e-9)]
 d[,`:=`(morning_high=morning & am>am_cut,double=morning & evening)]
 invisible(NULL)
}
tab <- function(d,by,what){
 z <- d[,c(list(n=.N),lapply(.SD,sum)),by=by,.SDcols=flags]
 z <- melt(z,id.vars=c(by,"n"),variable.name="pattern",value.name="count",variable.factor=FALSE)
 z[,`:=`(share=count/n,sample=what)]
 z
}
sens <- list()
for(f in c(.15,.25,.20)){
 mark(w,f)
 sens[[as.character(f)]] <- rbindlist(list(tab(w,"pollutant","full"),tab(w[typical_proxy==TRUE],"pollutant","typical_proxy")))[,fraction:=f]
}
save_tbl(rbindlist(sens),"pattern_sensitivity")
save_tbl(tab(w,"pollutant","full"),"pattern_totals")
save_tbl(tab(w,c("pollutant","season"),"full"),"pattern_seasons")
save_tbl(tab(w,c("pollutant","cluster"),"full"),"pattern_classes")
paired <- w[!is.na(B_cluster)]
save_tbl(tab(paired,c("pollutant","B_cluster"),"paired"),"pattern_combinations")
# 原图 14 按行与按列各计算一次，确保分母明确。
links <- paired[,.N,by=.(pollutant,cluster,B_cluster)][order(pollutant,cluster,B_cluster)]
links[,`:=`(shape_n=sum(N),p_combo_given_shape=N/sum(N)),by=.(pollutant,cluster)]
links[,`:=`(combo_n=sum(N),p_shape_given_combo=N/sum(N)),by=.(pollutant,B_cluster)]
matched <- merge(links,load_old("shape_combination_links")[pollutant%in%pol],by=c("pollutant","cluster","B_cluster","N"))
stopifnot(nrow(matched)==18L,max(abs(matched$share-matched$p_combo_given_shape))<1e-10)
save_tbl(links,"fig14_two_ways")
# 各组合中每个污染物的原单位时格中位数，按该污染物的完整站日计算。
hourly_summary <- function(ix) {
 m <- raw[ix,,drop=FALSE]
 data.table(hour=0:23,n=length(ix),median=apply(m,2,median),q25=apply(m,2,q,.25),q75=apply(m,2,q,.75))
}
cur <- paired[,hourly_summary(keyid),by=.(pollutant,B_cluster)][order(pollutant,B_cluster,hour)]
save_tbl(cur,"fig14_combinations")
cen <- load_old("shape_curves")[pollutant%chin%pol]
cent <- w[,hourly_summary(keyid),by=.(pollutant,cluster)]
chk <- merge(cent,cen,by=c("pollutant","cluster","hour","n","median"))
stopifnot(nrow(chk)==144)
save_tbl(chk[,.(pollutant,cluster,hour,n,center_z,median,q25,q75)][order(pollutant,cluster,hour)],"fig14_shapes")
# 同一站日可命中多条规则。剖面由真实观察值聚合，不挑选“好看”的单日。
sel <- data.table(pollutant=c("NO2","NO2","NO2","SPM","SPM","OX"),
                  pattern=c("morning_high","evening","double","night_rise","flat","afternoon"))
examples <- rbindlist(lapply(seq_len(nrow(sel)),function(j){
 pp <- sel$pollutant[j];tag <- sel$pattern[j]
 ix <- which(w$pollutant==pp & w[[tag]])
 hourly_summary(ix)[,`:=`(pollutant=pp,pattern=tag)]
}))
save_tbl(examples,"pattern_profiles")
# 给出单日峰格的时间分布。并列日把一天的权重平分，以免人为偏向较早时格。
hit <- raw==rmax(raw)
weights <- hit/rowSums(hit)
stopifnot(all(abs(rowSums(weights)-1)<1e-10))
peak_bins <- w[,.(hour=0:23,n=.N,tied=sum(rowSums(hit[keyid,,drop=FALSE])>1),
                weighted_days=colSums(weights[keyid,,drop=FALSE]),share=colMeans(weights[keyid,,drop=FALSE])),
               by=.(pollutant,cluster)]
save_tbl(peak_bins,"individual_peaks")
timing <- function(by,group) {
 w[,{
   profile <- apply(raw[keyid,,drop=FALSE],2,median)
   vote <- colMeans(weights[keyid,,drop=FALSE])
   .(scope=group,n=.N,median_peaks=paste(which(profile==max(profile))-1L,collapse="/"),
     median_max=max(profile),median_min=min(profile),mode=paste(which(vote==max(vote))-1L,collapse="/"),
     mode_share=max(vote),early_share=sum(vote[6:11]),afternoon_share=sum(vote[13:17]),
     evening_share=sum(vote[18:23]))
 },by=by]
}
save_tbl(rbindlist(list(timing("pollutant","all"),timing(c("pollutant","season"),"season"),
  timing(c("pollutant","cluster"),"shape")),fill=TRUE),"peak_timing")
places <- c("01","10","12","15","18")
cut <- load_old("profile_cells",colClasses=list(character="node_id"))[node_id%chin%places & pollutant%chin%pol & season%chin%c("Summer","Winter")]
ensure_key(cut,c("node_id","pollutant","season","hour"));stopifnot(nrow(cut)==720,all(cut$n>0))
cut[,peak:=median==max(median),by=.(node_id,pollutant,season)]
save_tbl(cut[order(pollutant,node_id,season,hour)],"five_nodes")
save_tbl(cut[peak==TRUE,.(bins=paste(sort(hour),collapse="/"),value=median[1],min_n=min(n)),
 by=.(node_id,rail_station,pollutant,season)][order(pollutant,season,node_id)],"five_peaks")
# 同时偏高：相同的两个数列在相同观测单元上均严格高于各自第 75 百分位。
# 日均值只使用原 K-means 的 19,292 个站日。小时值限三项同在，避免各对分母不同。
h <- hh[ok3==TRUE,c(keys,"hour","typical_proxy",pol),with=FALSE]
stopifnot(nrow(h)==459223L,all(complete.cases(h[,..pol])))
pairs <- list(c("OX","SPM"),c("NO2","SPM"),c("OX","NO2"))
joint <- function(d,unit,by,cutoff=.75){
 z <- copy(d)
 rel <- if(length(by)) paste(by,collapse="+") else "pooled"
 if(!length(by)) {z[,one:=1L];by <- "one"}
 z[, (pol):=lapply(.SD,function(v) v>q(v,cutoff)),by=by,.SDcols=pol]
 calc <- function(g,sample){
  rbindlist(lapply(pairs,function(p){
   u <- g[[p[1]]];v <- g[[p[2]]]
   data.table(unit=unit,basis=rel,cutoff=cutoff,sample=sample,pollutant1=p[1],pollutant2=p[2],n=nrow(g),
              n1=sum(u),n2=sum(v),both=sum(u&v),share=mean(u&v),cond_2_given_1=sum(u&v)/sum(u),
              cond_1_given_2=sum(u&v)/sum(v))
  }))
 }
 rbindlist(list(calc(z,"full"),calc(z[typical_proxy==TRUE],"typical_proxy")))
}
co <- rbindlist(lapply(c(.75,.70,.80),function(p) rbindlist(list(
  joint(b,"day",NULL,p),joint(b,"day",c("station_id","season"),p),
  joint(h,"hour",NULL,p),joint(h,"hour",c("station_id","season","hour"),p)))))
save_tbl(co,"cohigh_sensitivity")
save_tbl(co[sample=="full" & cutoff==.75],"cohigh")
# 独立复算参考资格。DBSCAN 内部调参和最终算法资格是两步。
metrics <- fread("04_Machine_Learning/algorithms.csv")
blocks <- fread("04_Machine_Learning/block_stability.csv")
comp <- merge(metrics,blocks[,.(folds=.N,recalc_ari=median(ari_all)),by=algorithm],by="algorithm")
comp[,`:=`(nonnoise=round(n*(1-noise)),unassigned=round(n*noise),score=common_silhouette+.20*recalc_ari-.65*noise)]
comp[,smallest:=round(nonnoise*min_share)]
comp[,eligible:=clusters>=2L & min_share>=.025 & noise<=.45 & is.finite(score)]
stopifnot(all(comp$folds==5),all(comp$common_n==2072),all(comp$n==2160),
          all(abs(comp$score-comp$reference_score)<1e-10),all(abs(comp$median_block_ari-comp$recalc_ari)<1e-10),
          comp[eligible==TRUE][which.max(score),algorithm]=="Kmeans",comp[algorithm=="DBSCAN",smallest]==8)
save_tbl(comp[,.(algorithm,n,common_n,clusters,common_silhouette,nonnoise,smallest,min_share,unassigned,noise,
                 folds,median_block_ari,reference_score,eligible,reference)],"algorithm_audit")
print(w[,.N,by=.(pollutant,cluster)])
print(co[sample=="full" & cutoff==.75,.(unit,basis,pollutant1,pollutant2,n,both,share)])
cat("Complete. All six original shape classes and all 18 cells of Figure 14 matched.\n")
