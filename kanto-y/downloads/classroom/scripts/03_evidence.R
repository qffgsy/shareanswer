# 东海道线图册。配色灵感来自 JR 东日本。原分析数据不变，运行目录为 KANTO-Y 工程根目录。
# Original, fully reproducible charts for the classroom website. Run from the KANTO-Y project root.
if(.Platform$OS.type=="windows")invisible(Sys.setlocale("LC_CTYPE",".UTF-8"))
source("scripts/common.R",encoding="UTF-8")
suppressPackageStartupMessages(library(ggplot2))
base <- "11_深化研究";dest <- file.path(base,"results");fig <- file.path("12_课堂解读","plots","evidence")
dir.create(fig,recursive=TRUE,showWarnings=FALSE)
cn <- Sys.getenv("KANTO_FONT",if(.Platform$OS.type=="windows")"Microsoft YaHei" else "Noto Sans CJK SC")
ink <- "#30201A"; muted <- "#674B3C"; cool <- "#006E3E"; warm <- "#C9500A"; gold <- "#FF9845"; blue <- "#86532A"
scol <- c("#32843F","#DD610F","#82420D","#005535")
snam <- c(Spring="春",Summer="夏",Autumn="秋",Winter="冬")
sp <- c("OX","NO2","SPM")
pol <- c(OX="Ox",NO2="NO₂",SPM="SPM",PM25="PM₂.₅")
lab <- c(OX="Ox  (ppb)",NO2="NO₂  (ppb)",SPM="SPM  (µg/m³)",PM25="PM₂.₅  (µg/m³)")
theme_set(theme_minimal(base_size=16,base_family=cn)+theme(
 text=element_text(colour=ink),axis.text=element_text(size=12.7,colour=muted),axis.title=element_text(size=13.4,colour=muted),
 plot.background=element_rect(fill="white",colour=NA),panel.grid.minor=element_blank(),
 panel.grid.major.x=element_blank(),panel.grid.major.y=element_line(linewidth=.4,colour="#E0E8E4"),
 panel.spacing=unit(1.4,"lines"),legend.position="bottom",legend.title=element_blank(),
 legend.text=element_text(size=13.5),strip.text=element_text(face="bold",size=15,colour=ink,hjust=0,margin=margin(b=9)),
 plot.margin=margin(15,23,12,15),plot.title.position="plot",plot.caption.position="plot",
 plot.caption=element_text(size=10.5,hjust=0,colour=muted,margin=margin(t=13))))
saveplot <- function(g,id,h=5,w=11.6,credit="日本国立环境研究所（NIES）常时监测数据",period="2022–2024 财政年度"){
 g <- g+labs(caption=paste0("KANTO-Y   /   ",credit,"     ·     ",period,"     ·     R 制图"))
 ragg::agg_png(file.path(fig,paste0(id,".png")),width=w,height=h,units="in",res=175,background="white")
 print(g);invisible(dev.off())
 grDevices::cairo_pdf(file.path(fig,paste0(id,".pdf")),width=w,height=h,family=cn,bg="white")
 print(g);invisible(dev.off())
 cat(id,"\n")
}
gettable <- function(stem){
 path <- file.path(dest,paste0(stem,'.csv'))
 cols <- names(fread(path,nrows=0))
 l <- fread(path,encoding="UTF-8",colClasses=list(character=intersect(c("node_id","station_id","monitor_id","month","peak_bins"),cols)))
 if("season"%in%cols)l[,sn:=factor(snam[season],levels=snam)]
 if("pollutant"%in%cols)l[,metric:=factor(lab[pollutant],levels=lab)]
 l
}
tags <- function(x) sprintf("%.1f",x)
houraxis <- function()scale_x_continuous("日本标准时（小时格）",breaks=c(0,3,6,9,12,15,18,21,23),limits=c(-.4,23.5),expand=c(.01,0))
season_data <- gettable('season_levels')[sample=="eligible"]
season_data[,note:=ifelse(level==max(level),"最高","其他"),by=pollutant]
g <- ggplot(season_data,aes(sn,level))+
 geom_linerange(aes(ymin=p25,ymax=p75),colour="#A6C598",linewidth=3,lineend="round")+
 geom_point(aes(colour=note,shape=note),size=4.1)+
 geom_text(aes(y=p75,label=tags(level)),vjust=-.75,family=cn,fontface="bold",size=5.1,colour=ink)+
 facet_wrap(~metric,nrow=1,scales="free_y")+
 scale_colour_manual(values=c("最高"=warm,"其他"=ink),guide="none")+scale_shape_manual(values=c("最高"=17,"其他"=16),guide="none")+
 scale_y_continuous(limits=c(0,NA),expand=expansion(mult=c(.04,.21)))+labs(x=NULL,y=NULL)
saveplot(g,"season_levels",4.35)
e <- gettable("ox_high")
d <- melt(e,id.vars="sn",measure.vars=c("median_max","q95"))
g <- ggplot(d,aes(sn,value,fill=variable))+
 geom_col(position=position_dodge(width=.72),width=.64)+geom_text(aes(label=tags(value)),position=position_dodge(width=.72),vjust=-.44,family=cn,size=4.8)+
 scale_fill_manual(values=c(cool,warm),labels=c("日最高值的中位数","日最高值的第 95 百分位"))+
 scale_y_continuous(expand=expansion(mult=c(0,.14)))+labs(x=NULL,y="Ox（ppb）")
saveplot(g,"ox_high",4.7)
d <- gettable('shape_seasons')[pollutant%chin%sp&cluster==2]
d[,caption:=factor(c(OX="Ox   午后高振幅型",NO2="NO₂   晚峰型",SPM="SPM   晚峰型")[pollutant],levels=c("Ox   午后高振幅型","NO₂   晚峰型","SPM   晚峰型"))]
g <- ggplot(d,aes(sn,share))+geom_hline(yintercept=.5,colour="#9AABA4",linetype=2)+
 geom_col(width=.60,fill="#FF9845",colour="#BF4A0B",linewidth=.32)+geom_text(aes(label=sprintf("%.1f%%",100*share)),family=cn,size=4.2,vjust=-.46,colour=ink)+
 facet_wrap(~caption,nrow=1)+ scale_y_continuous(labels=scales::label_percent(),limits=c(0,1),breaks=seq(0,1,.25),expand=c(0,0))+labs(x=NULL,y=NULL)
saveplot(g,"shape_seasons",4.2)
classes <- c("#006B42","#CF5306")
for(pp in c(sp,"PM25")){
 dt <- gettable('shape_curves')[pollutant==pp]
 catlabels <- switch(pp,OX=c("1 类  午后较平缓","2 类  午后起伏大"),NO2=c("1 类  早峰","2 类  晚峰"),SPM=c("1 类  早峰","2 类  晚峰"),PM25=c("1 类  上午峰","2 类  晚峰"))
 peaks <- dt[, .SD[which.max(center_z)],by=cluster]
 g <- ggplot(dt,aes(hour,center_z,colour=factor(cluster),linetype=factor(cluster)))+
   geom_hline(yintercept=0,colour="#859A94",linewidth=.5)+
   geom_line(linewidth=1.35)+geom_point(data=peaks,size=3.5)+
   scale_colour_manual(values=classes,labels=catlabels)+scale_linetype_manual(values=c("solid","42"),labels=catlabels)+houraxis()+
   labs(y=paste0(pol[pp],"   日内标准化浓度"),x="日本标准时（小时格）")
 saveplot(g,paste0("curve_",pp),4.65)
}
d <- gettable("combination_seasons")
d[,type:=factor(B_cluster,levels=1:3,labels=c("1 类   SPM 较低","2 类   NO₂ 偏高","3 类   Ox 与 SPM 偏高"))]
g <- ggplot(d,aes(share,sn,fill=type))+
 geom_col(position=position_stack(reverse=TRUE),width=.72)+
 geom_text(aes(label=ifelse(share>.055,paste0(tags(share*100),"%"),"")),family=cn,position=position_stack(vjust=.5,reverse=TRUE),size=4.5,fontface="bold",colour="white")+
 scale_fill_manual(values=c("#4C4033","#C5570F","#007342"))+
 scale_x_continuous(labels=scales::label_percent(),expand=c(0,0))+
 scale_y_discrete(limits=unname(rev(snam)),labels=unname(rev(snam)))+labs(x=NULL,y=NULL)+theme(panel.grid=element_blank())
saveplot(g,"combination_seasons",4.45)
d <- gettable("shape_combination_links")[pollutant%chin%sp]
d[,type:=factor(B_cluster,levels=1:3,labels=c("组合 1  SPM 较低","组合 2  NO₂ 高、Ox 低","组合 3  Ox 与 SPM 高"))]
d[,band:=factor(paste(pol[pollutant],ifelse(pollutant=="OX",ifelse(cluster==1,"平缓型","起伏型"),ifelse(cluster==1,"早峰型","晚峰型"))),
 levels=rev(c("Ox 平缓型","Ox 起伏型","NO₂ 早峰型","NO₂ 晚峰型","SPM 早峰型","SPM 晚峰型")),labels=rev(c("Ox  1  午后缓峰","Ox  2  午后强峰","NO₂  1  早峰","NO₂  2  晚峰","SPM  1  上午偏高","SPM  2  傍晚偏高")))]
g <- ggplot(d,aes(type,band))+
 geom_tile(aes(fill=share),colour="white",linewidth=1.2)+
 geom_text(aes(label=paste0(sprintf("%.1f",100*share),"%   (",format(N,big.mark=",",trim=TRUE),")"),colour=share>.44),family=cn,size=4.8)+
 scale_x_discrete(position="top",expand=c(0,0))+scale_y_discrete(expand=c(0,0))+
 scale_colour_manual(values=c(ink,"white"),guide="none")+
 scale_fill_gradientn(colours=c("#FFF8EC","#FFCD9D","#FF9845","#A54110","#662402"),values=c(0,.41,.61,.79,1),limits=c(0,.6),guide="none")+labs(x=NULL,y=NULL)+theme(panel.grid=element_blank())
saveplot(g,"shape_combination_links",5.15)
d <- gettable("road_contrasts")[district=="Tokyo" & model=="baseline" & compare=="weekday"]
d[,win:=factor(window,levels=c("night","morning","noon","evening"),labels=c("凌晨  01–03","早间  07–09","中午  12–14","傍晚  17–19"))]
l <- melt(d,id.vars="win",measure.vars=c("gap_work","gap_off"))
g <- ggplot(l,aes(win,value,fill=variable))+geom_col(width=.57,position=position_dodge(.64))+
 geom_text(aes(label=sprintf("%.2f",value)),family=cn,size=4.65,vjust=-.45,position=position_dodge(.64))+
 scale_fill_manual(values=c(warm,cool),labels=c("工作日","周末"))+scale_y_continuous(expand=expansion(mult=c(0,.14)))+
 labs(y="路边站 − 一般站   NO₂（ppb）",x=NULL)
saveplot(g,"road_contrasts",4.75)
d <- gettable("commute_profiles")[district=="Tokyo"&model=="baseline"&compare=="weekday"]
l <- melt(d,id.vars="hour",measure.vars=c("road_work","bg_work","road_off","bg_off"))
g <- ggplot(l,aes(hour,value,colour=variable,linetype=variable))+
 annotate("rect",xmin=c(6.5,16.5),xmax=c(9.5,19.5),ymin=-Inf,ymax=Inf,fill="#F7EDE2")+
 geom_line(linewidth=1.18)+
 scale_colour_manual(values=c(warm,warm,cool,cool),labels=c("工作日路边站","工作日一般站","周末路边站","周末一般站"))+
 scale_linetype_manual(values=c("solid","42","solid","42"),labels=c("工作日路边站","工作日一般站","周末路边站","周末一般站"))+
 houraxis()+labs(y="NO₂（ppb）")
saveplot(g,"commute_profiles",5.15)
d <- gettable("activity_joint_months")[node_id=="01"&sample=="eligible"]
d[,date:=as.Date(paste0(month,"-01"))]
l <- melt(d,id.vars="date",measure.vars=c("parking_day","NO2"))
l[,mt:=factor(variable,levels=c("parking_day","NO2"),labels=c("热海市营停车场日均使用量（台次 / 日）","小田原一般站 NO₂ 月均值（ppb）"))]
g <- ggplot(l,aes(date,value,colour=mt))+geom_line(linewidth=1.04)+geom_point(size=2.2)+
 facet_wrap(~mt,ncol=1,scales="free_y")+scale_colour_manual(values=c(cool,warm),guide="none")+
 scale_x_date(breaks=seq(as.Date("2022-04-01"),as.Date("2025-03-01"),by="6 months"),date_labels="%Y.%m")+
 labs(x=NULL,y=NULL)
saveplot(g,"atami_months",5.5,credit="热海市《熱海市の観光》、NIES")
d <- gettable("wind_contrasts_season")[node_id=="07"&sample=="all"&contrast=="bay_side_minus_opposite"]
g <- ggplot(d,aes(sn,diff))+
 geom_hline(yintercept=0,linewidth=.55,colour=muted)+
 geom_linerange(aes(ymin=q25,ymax=q75),colour="#89B496",linewidth=2.7,lineend="round")+
 geom_point(size=3.3,colour=warm)+
 geom_text(aes(y=pmax(diff,q75),label=sprintf("%+.1f",diff)),family=cn,size=4.5,vjust=-.71)+
 facet_wrap(~metric,nrow=1,scales="free_y")+scale_y_continuous(expand=expansion(mult=c(.08,.22)))+
 labs(x=NULL,y=NULL)
saveplot(g,"port_wind",4.3)
d <- gettable("wind_contrasts")[sample=="all"&contrast=="weak_minus_faster"&months>=24]
lookup <- gettable("station_lookup")
d[,site:=factor(lookup$node_zh[match(node_id,lookup$node_id)],levels=rev(lookup$node_zh))]
g <- ggplot(d,aes(diff,site))+
 geom_vline(xintercept=0,colour=muted,linewidth=.6)+geom_segment(aes(x=q25,xend=q75,yend=site),colour="#91B88B",linewidth=1.4)+
 geom_point(aes(shape=diff>=0,colour=diff>=0),size=3.1)+
 facet_wrap(~metric,nrow=1,scales="free_x")+
 scale_colour_manual(values=c(cool,warm),guide="none")+scale_shape_manual(values=c(16,17),guide="none")+
 labs(x="较弱风 − 较强风的浓度差",y=NULL)+theme(panel.grid.major.y=element_line(linewidth=.32,colour="#DFE4DC"))
saveplot(g,"wind_contrasts",7.3)
d <- gettable("paired_branch_dates")[sample=="all"&season=="Summer"&wind_sector=="S"]
d[,contrast:=factor(sign(between),levels=c(-1,0,1),labels=c("高崎方向较早","两方向相同","高崎方向较晚"))]
z <- d[,.N,by=contrast]
g <- ggplot(z,aes(contrast,N,fill=contrast))+geom_col(width=.47)+
 geom_text(aes(label=paste0(N," 天")),vjust=-.45,size=5,family=cn,colour=ink)+
 scale_y_continuous(expand=expansion(mult=c(0,.18)))+scale_fill_manual(values=c(cool,"#939987",warm),guide="none")+labs(y="共同日期数",x=NULL)
saveplot(g,"branch_dates",4.05)
d <- gettable("activity_ranks")[sample=="eligible"]
d[,what:=factor(indicator,levels=c("parking_day","calls_day","freight_t_day","teu_day"),labels=c("热海停车","入港船次","货物吨数","标准箱量"))]
g <- ggplot(d,aes(adjusted,what))+
 geom_vline(xintercept=0,colour=muted)+
 geom_segment(aes(x=drop_one_low,xend=drop_one_high,yend=what),linewidth=1.65,colour="#CDC7A5")+
 geom_point(aes(colour=adjusted>0),size=3.5)+scale_colour_manual(values=c(cool,warm),guide="none")+
 scale_x_continuous(limits=c(-.55,.55),breaks=c(-.5,0,.5))+facet_wrap(~metric,nrow=1,labeller=labeller(metric=setNames(pol,lab)))+
 scale_y_discrete(limits=rev(levels(d$what)))+labs(x="去除月份与财政年度差异后的秩相关系数",y=NULL)
saveplot(g,"activity_ranks",4.25,credit="热海市、横滨市港湾局、NIES")

# Different denominators are explicit in the two panel headers.
t <- gettable("traffic_by_wind")[(place=="Odawara"&window=="noon")|(place=="Tokyo"&window=="evening")]
t[,location:=ifelse(place=="Tokyo","东京核心区 17–19｜工作日减周末","小田原 12–14｜工作日减周末及祝日")]
t[,wind_from:=factor(dir,levels=c("N","E","S","W"),labels=c("北风","东风","南风","西风"))]
g <- ggplot(t,aes(wind_from,diff))+
 geom_hline(yintercept=0,colour=muted,linewidth=.6)+
 geom_segment(aes(xend=wind_from,y=0,yend=diff),colour="#94BB83",linewidth=1.6)+
 geom_point(size=3.8,colour=cool)+
 geom_text(aes(label=sprintf("%+.2f",diff),y=diff+ifelse(diff>=0,.29,-.30)),family=cn,size=4.6,colour=ink)+
 geom_text(aes(label=paste0("权重 ",support),y=-1.27),family=cn,size=3.7,colour=muted)+
 scale_y_continuous(breaks=-1:3,limits=c(-1.45,3.15))+facet_wrap(~location,nrow=1)+
 labs(x=NULL,y="两类日期的路边增量之差（NO₂，ppb）")
saveplot(g,"traffic_wind",4.9)

u <- gettable("road_contrasts_season")[model=="baseline"&compare=="weekday"&district=="Tokyo"&window=="evening"]
u <- melt(u,id.vars="sn",measure.vars=c("road_work","bg_work","diff"),variable.name="type",value.name="level")
u[,metric:=factor(type,levels=c("bg_work","road_work","diff"),
 labels=c("工作日一般局","工作日路边局","路边增量：工作日减周末"))]
g <- ggplot(u,aes(sn,level))+
 geom_col(aes(fill=metric),width=.60)+scale_fill_manual(values=c(cool,blue,warm),guide="none")+
 geom_text(aes(label=sprintf("%.2f",level)),vjust=-.62,family=cn,size=4.5,colour=ink)+
 scale_y_continuous(expand=expansion(mult=c(0,.18)))+facet_wrap(~metric,nrow=1,scales="free_y")+
 labs(x=NULL,y="东京核心区 17–19 时段 NO₂（ppb）")
saveplot(g,"commute_season",4.5)

v <- fread(file.path(base,"inputs/wharf_activity.csv"),encoding="UTF-8")[year==2024 & code!="R"]
stopifnot(abs(sum(v$teu_fraction)-1)<1e-8)
v[,port:=factor(code,levels=c("other","D","H","M"),labels=c("其他设施","大黑","本牧","南本牧"))]
g <- ggplot(v,aes(teu_fraction*100,port))+
 geom_col(width=.58,fill=cool)+
 geom_text(aes(label=sprintf("%.2f%%",teu_fraction*100)),hjust=-.12,size=4.8,colour=ink,family=cn)+
 scale_x_continuous(expand=c(0,0),limits=c(0,64),breaks=seq(0,60,15))+
 theme(panel.grid.major.x=element_line(colour="#E0E8E4"),panel.grid.major.y=element_blank())+
 labs(x="各码头占横滨港集装箱吞吐量的比例（按标准箱折算）",y=NULL,
      caption="KANTO-Y   /   横滨市港湾局分码头开放统计     ·     2024 自然年     ·     R 制图")
saveplot(g,"wharf_share",3.95,credit="横滨市港湾局分码头开放统计",period="2024 自然年")

# The policy area is much larger than a measurement site. Match fiscal years, not sampling hours.
v <- fread(file.path(base,"inputs/road_emissions.csv"),encoding="UTF-8")[region%chin%c("东京都","神奈川县")]
e <- melt(v,id.vars=c("region","fiscal_year"),variable.name="pollutant",value.name="level")
e[,type:=factor(pollutant,levels=c("NOx_t_per_year","PM_t_per_year"),labels=c("机动车氮氧化物  NOₓ","机动车颗粒物  PM"))]
g <- ggplot(e,aes(factor(fiscal_year),level,fill=region))+
 geom_col(width=.75,position=position_dodge(width=.80))+
 geom_text(aes(label=format(level,big.mark=",",trim=TRUE)),position=position_dodge(width=.80),vjust=-.58,colour=ink,size=4.2,family=cn)+
 scale_fill_manual(values=c("东京都"=cool,"神奈川县"=warm),breaks=c("东京都","神奈川县"))+
 scale_y_continuous(labels=function(x)format(x,big.mark=",",trim=TRUE),expand=expansion(mult=c(0,.18)))+
 facet_wrap(~type,nrow=1,scales="free_y")+labs(x="财政年度",y="对策地区排放估算量（吨/年）")
saveplot(g,"road_emissions",4.9,credit="日本环境省   自动车排放总量削减进展")

e <- gettable("temperature_sites")[season=="Summer"&sample=="eligible"&months>=6&pollutant%chin%sp]
e[,site:=factor(lookup$node_zh[match(node_id,lookup$node_id)],levels=rev(lookup$node_zh))]
g <- ggplot(e,aes(diff,site))+
 geom_vline(xintercept=0,colour="#9EABA6",linewidth=.6)+
 geom_segment(aes(x=0,xend=diff,yend=site),linewidth=1.25,colour="#92B784")+
 geom_point(aes(colour=diff>0,shape=diff>0),size=3.8)+
 scale_colour_manual(values=c(cool,warm),guide="none")+scale_shape_manual(values=c(16,17),guide="none")+
 theme(panel.grid.major.x=element_line(colour="#DEE6E3",linewidth=.35),panel.grid.major.y=element_blank())+
 scale_x_continuous(expand=expansion(mult=c(.1,.13)))+
 facet_wrap(~metric,nrow=1,scales="free_x")+labs(x="夏季午后较暖时段减较凉时段的浓度差",y=NULL)
saveplot(g,"temperature_sites",4.62)
