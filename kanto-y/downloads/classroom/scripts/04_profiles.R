# 东海道线图册。配色灵感来自 JR 东日本。原分析数据不变，运行目录为 KANTO-Y 工程根目录。
# Equal row height is intentional: keep the short distances near Omiya / Tokyo readable.
# The station order and cumulative km come from the audited rail geometry and are shown on the y axis.
if(.Platform$OS.type=="windows")invisible(Sys.setlocale("LC_CTYPE",".UTF-8"))
source("scripts/common.R",encoding="UTF-8")
suppressPackageStartupMessages(library(ggplot2))
base <- "11_深化研究";dest <- file.path(base,"results");fig <- file.path("12_课堂解读","plots","evidence","profiles")
dir.create(fig,recursive=TRUE,showWarnings=FALSE)
cn <- Sys.getenv("KANTO_FONT",if(.Platform$OS.type=="windows")"Microsoft YaHei" else "Noto Sans CJK SC")
h <- fread(file.path(dest,"profile_cells.csv"),encoding="UTF-8",colClasses=list(character="node_id"))
nodes <- fread(file.path(dest,"station_lookup.csv"),encoding="UTF-8",colClasses=list(character="node_id"))
nodes <- merge(nodes,unique(h[,.(node_id,rail_geometry_km)]),by="node_id")
sl <- c(Spring="春季",Summer="夏季",Autumn="秋季",Winter="冬季")
lab <- c(OX="Ox（ppb）",NO2="NO₂（ppb）",SPM="SPM（µg/m³）",PM25="PM₂.₅（µg/m³）")
dirnames <- c(northwest="高崎方向",northeast="宇都宫方向")
write_csv(h[,.(smallest=min(median),largest=max(median),upper=ceiling(max(median)/5)*5),by=pollutant],file.path("12_课堂解读","results","profile_scale.csv"))
charts <- list()
for(p in names(lab)){
 hi <- ceiling(h[pollutant==p,max(median)]/5)*5
 for(br in names(dirnames))for(s in names(sl)){
   n <- nodes[branch %chin% c("trunk",br)][order(rail_geometry_km)]
   z <- CJ(node_id=n$node_id,hour=0:23)
   z <- merge(z,h[season==s & pollutant==p,.(node_id,hour,median,n)],by=c("node_id","hour"),all.x=TRUE)
   ordered_ids <- n$node_id
   z[,row:=match(node_id,ordered_ids)]
   stopifnot(nrow(z)==360,all(!is.na(z$row)))
   ylabels <- sprintf("%s   %.1f",n$node_zh,n$rail_geometry_km)
   g <- ggplot(z,aes(hour,row))+
     geom_tile(aes(fill=median),width=.973,height=.965)+
     geom_hline(yintercept=12.5,colour="#994118",linewidth=.8)+
     scale_fill_gradientn(colours=c("#075333","#297E48","#7BB361","#C8D697","#FFE6BF","#FF9845","#C44B0A","#752908"),limits=c(0,hi),
       breaks=seq(0,hi,length.out=5),na.value="#E1E3E0",name=lab[p],guide=guide_colourbar(title.position="left",barwidth=unit(13,"cm"),barheight=unit(.38,"cm")))+
     scale_x_continuous(breaks=seq(0,23),labels=sprintf("%02d",0:23),expand=c(0,0))+
     scale_y_continuous(breaks=1:15,labels=ylabels,expand=c(0,0))+
     labs(x="日本标准时（小时格）",y=NULL,title=paste(sl[s],dirnames[br],sep="   /   "),
       subtitle="站名后为距小田原的累计线路里程（km）    ·    行距等宽    ·    棕线以上为支线    ·    灰色表示无数据",
       caption="KANTO-Y   /   日本国立环境研究所（NIES）小时观测中位数     ·     2022–2024 财政年度     ·     R 制图")+
     theme_minimal(base_size=15,base_family=cn)+theme(panel.grid=element_blank(),legend.position="bottom",
      text=element_text(colour="#30201A"),axis.text=element_text(size=12,colour="#543921"),
      axis.title=element_text(size=12,colour="#674B3C"),plot.margin=margin(13,18,8,16),plot.title.position="plot",
      plot.title=element_text(size=18,face="bold"),plot.subtitle=element_text(size=12.5,colour="#674B3C",margin=margin(t=4,b=11)),
      legend.margin=margin(t=3,b=0),legend.title=element_text(size=13.3),plot.caption.position="plot",
      plot.caption=element_text(size=10.3,hjust=0,colour="#674B3C",margin=margin(t=7)))
   stem <- paste(p,br,s,sep="_")
   ragg::agg_png(file.path(fig,paste0(stem,".png")),width=11.9,height=7.2,units="in",res=165,background="white")
   print(g);invisible(dev.off())
   charts[[stem]]<-g
 }
}
grDevices::cairo_pdf(file.path("12_课堂解读","plots","evidence","profiles.pdf"),width=11.9,height=7.2,family=cn,onefile=TRUE)
for(g in charts)print(g)
invisible(dev.off())
cat(length(charts),"profile panels generated\n")
