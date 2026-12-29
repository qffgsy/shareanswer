# 在项目根目录运行。只读取已汇总的 CSV，图中线段均连接相邻时格的统计值。
if(.Platform$OS.type=="windows") invisible(Sys.setlocale("LC_CTYPE",".UTF-8"))
suppressPackageStartupMessages({library(data.table);library(ggplot2)})
base <- "12_课堂解读"; dest <- file.path(base,"results"); fig <- file.path(base,"plots")
dir.create(fig,recursive=TRUE,showWarnings=FALSE)
cn <- Sys.getenv("KANTO_FONT",if(.Platform$OS.type=="windows")"Microsoft YaHei" else "Noto Sans CJK SC")
ink <- "#30201A"; muted <- "#674B3C"; green <- "#006A40"; orange <- "#C84D05"; jt <- "#FF9845"
pol <- c(OX="Ox",NO2="NO₂",SPM="SPM")
units_cn <- c(OX="Ox  /  ppb",NO2="NO₂  /  ppb",SPM="SPM  /  µg/m³")
readtbl <- function(nm,...) fread(file.path(dest,paste0(nm,".csv")),encoding="UTF-8",...)
theme_set(theme_minimal(base_family=cn,base_size=15)+theme(
 text=element_text(colour=ink),axis.text=element_text(colour=muted,size=12),axis.title=element_text(colour=muted,size=12.5),
 panel.grid.minor=element_blank(), panel.grid.major.x=element_blank(),panel.grid.major.y=element_line(colour="#DAE4DE",linewidth=.4),
 axis.line.x=element_line(colour="#A4B9AE",linewidth=.35),panel.spacing=grid::unit(1.32,"lines"),
 strip.text=element_text(size=14.7,hjust=0,face="bold",colour=ink,margin=margin(4,0,7,0)),
 strip.text.y.left=element_text(angle=0,hjust=1,size=13.3,margin=margin(r=10)),
 legend.position="bottom",legend.title=element_blank(),legend.text=element_text(size=12.5),
 plot.caption.position="plot",plot.caption=element_text(hjust=0,size=10.5,colour=muted,margin=margin(t=9)),
 plot.background=element_rect(fill="white",colour=NA),plot.margin=margin(10,20,9,12)))
saveplot <- function(g,id,height,subtitle,width=11.8){
 g <- g+labs(caption=paste0(subtitle,"\n日本国立环境研究所（NIES）常时监测数据   /   2022–2024 财政年度   /   KANTO-Y 小组 R 制图"))
 ragg::agg_png(file.path(fig,paste0(id,".png")),width=width,height=height,res=180,units="in",background="white")
 print(g);invisible(dev.off())
 grDevices::cairo_pdf(file.path(fig,paste0(id,".pdf")),width=width,height=height,family=cn,bg="white")
 print(g);invisible(dev.off())
}
nfmt <- function(x) format(x,big.mark=",",trim=TRUE,scientific=FALSE)
xhours <- function(br=c(0,6,12,18,23)) scale_x_continuous(breaks=br,limits=c(0,23),expand=expansion(mult=c(.018,.02)))
pattern <- readtbl("pattern_profiles")
exnames <- c(morning_high="早高峰高值",evening="晚峰",double="早晚双峰",night_rise="夜间持续抬升",flat="全天相对平稳",afternoon="午后光化学氧化剂峰")
pattern[,facetname:=paste0(pol[pollutant],"   ",exnames[pattern],"   ·   ",nfmt(n)," 站日")]
pattern[,facetname:=factor(facetname,levels=unique(facetname))]
pattern[,key:=factor(pollutant,levels=names(pol),labels=units_cn)]
window_lines <- function(d) {
 ggplot(d,aes(hour,median))+
 geom_ribbon(aes(ymin=q25,ymax=q75),fill=scales::alpha(jt,.37))+
 geom_line(linewidth=1.15,colour=orange)+
 geom_point(aes(y=median),colour=orange,size=1.3)+
 expand_limits(y=0)+
 scale_y_continuous(n.breaks=4,expand=expansion(mult=c(0,.09)))+
 xhours()+labs(x="日本标准时间（JST）时格",y=NULL)
}
g <- window_lines(pattern)+facet_wrap(vars(facetname),ncol=2,scales="free_y")
saveplot(g,"pattern_profiles",8.4,"实线为逐时中位数，色带为中间 50% 的观察值。各图纵轴独立，NO₂ 和 Ox 用 ppb，SPM 用 µg/m³。")
d <- readtbl("fig14_shapes")
nm <- c(OX1="午后缓峰",OX2="午后强峰",NO21="早峰",NO22="晚峰",SPM1="清晨至上午偏高",SPM2="傍晚至夜间偏高")
d[,label:=paste0(pol[pollutant],"  ",cluster," 类    ",nm[paste0(pollutant,cluster)],"    ·   中心峰 ",hour[which.max(center_z)]," 格"),by=.(pollutant,cluster)]
d[,label:=factor(label,levels=unique(label[order(match(pollutant,names(pol)),cluster)]))]
p <- d[, .SD[which.max(center_z)],by=.(pollutant,cluster)]
d[,upper:=max(q75),by=pollutant]
g <- window_lines(d)+geom_blank(aes(y=upper))+geom_point(data=p,shape=21,fill=green,size=3.8,colour="white",stroke=.65)+
 facet_wrap(vars(label),ncol=2,scales="free_y")+theme(strip.text=element_text(size=13.8))
saveplot(g,"fig14_shapes",8.45,"绿点标示标准化中心的峰格。橙线与浅带是原单位的中位数和四分位区间。Ox、NO₂ 用 ppb，SPM 用 µg/m³。")
d <- readtbl("fig14_combinations")
d[,species:=factor(pollutant,levels=names(pol),labels=units_cn)]
d[,comb:=factor(B_cluster,levels=1:3,labels=c("组合 1   SPM 较低","组合 2   NO₂ 高、Ox 低","组合 3   Ox 与 SPM 高"))]
g <- window_lines(d)+facet_grid(rows=vars(species),cols=vars(comb),scales="free_y",switch="y")+
 geom_text(data=unique(d[,.(species,comb,n)]),aes(x=.5,y=Inf,label=paste0(nfmt(n)," 站日")),vjust=1.25,hjust=0,
           colour=muted,size=3.65,family=cn)+
 theme(strip.text.x=element_text(size=13.2),panel.spacing.x=grid::unit(.85,"lines"))
saveplot(g,"fig14_combinations",7.4,"同一行共用纵轴。橙线为逐时中位数，色带为四分位区间。站日数只计该项有完整日曲线且能配对的日期。")
d <- readtbl("cohigh")
d[,label:=paste(pol[pollutant1],"+",pol[pollutant2])]
d[,label:=factor(label,levels=rev(c("Ox + SPM","NO₂ + SPM","Ox + NO₂")))]
d[,kind:=factor(basis=="pooled",levels=c(FALSE,TRUE),labels=c("按站点和季节分组（小时值再分时格）","全走廊统一门槛"))]
d[,unitname:=factor(unit,levels=c("day","hour"),labels=c("同一站日   /   19,292 个站日","同一站时   /   459,223 个站时"))]
d[,y:=as.numeric(label)+ifelse(basis=="pooled",.148,-.148)]
g <- ggplot(d,aes(x=100*share,y=y,colour=kind))+
 geom_segment(aes(x=0,xend=100*share,yend=y),linewidth=1.6)+geom_point(size=3.3)+
 geom_text(aes(label=sprintf("%.2f%%",100*share)),hjust=-.2,size=4.3,family=cn,show.legend=FALSE)+
 scale_colour_manual(values=c(orange,green),breaks=rev(levels(d$kind)))+
 scale_y_continuous(breaks=1:3,labels=levels(d$label),limits=c(.5,3.5),expand=expansion(mult=0))+
 scale_x_continuous(breaks=seq(0,12,3),limits=c(-.15,13.7),labels=function(v) paste0(v,"%"),expand=expansion(mult=0))+
 facet_wrap(vars(unitname),ncol=2)+labs(x="两项都超过各自第 75 百分位的比例",y=NULL)+
 theme(panel.grid.major.x=element_line(colour="#DEE8E1"),panel.grid.major.y=element_blank(),axis.line.x=element_blank(),
       axis.text.y=element_text(size=13,colour=ink),legend.key.width=grid::unit(1.4,"cm"))
saveplot(g,"cohigh",4.95,"分母为三项都有数据的全部合格站日或站时。同一条记录可以计入多对。超过分位数只表示相对偏高。")
d <- readtbl("five_nodes",colClasses=list(character="node_id"))
d[,node:=factor(node_id,levels=c("01","10","12","15","18"),labels=c("沿海\n小田原","核心区\n东京","分岔点\n大宫","西北支线\n高崎","东北支线\n宇都宫"))]
d[,species:=factor(pollutant,levels=names(pol),labels=units_cn)]
d[,seas:=factor(season,levels=c("Summer","Winter"),labels=c("夏季","冬季"))]
g <- ggplot(d,aes(hour,median,colour=seas,linetype=seas))+
 geom_line(linewidth=1)+geom_point(data=d[peak==TRUE],size=2.1)+
 facet_grid(rows=vars(species),cols=vars(node),scales="free_y",switch="y")+
 scale_colour_manual(values=c(orange,green))+scale_linetype_manual(values=c("solid","42"))+
 expand_limits(y=0)+scale_y_continuous(n.breaks=4,expand=expansion(mult=c(0,.09)))+
 xhours(c(0,6,12,18,23))+labs(y=NULL,x="日本标准时间（JST）时格")+
 theme(panel.spacing.x=grid::unit(.72,"lines"),legend.key.width=grid::unit(1.2,"cm"),
       strip.text.x=element_text(hjust=.5,size=13.8),axis.text.x=element_text(size=10.6))
saveplot(g,"five_nodes",6.95,"点标出各节点逐时中位数的最高格，并列全部标出。大宫以后分为两支，高崎和宇都宫互不串联。",12.3)
cat("Rendered 5 original PNG/PDF pairs.\n")
