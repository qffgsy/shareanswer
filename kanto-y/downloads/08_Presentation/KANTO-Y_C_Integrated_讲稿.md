# KANTO-Y  综合研究 逐页讲稿

建议按课堂时长弹性安排。正文页标题常驻，数据图和关键解读按单击分步出现。

## 第 1 页 关东平原 Y 形走廊 大气污染模式与昼夜时空分异

我们把同一个污染日放在两种观察尺度下。一种看 24 小时的节律，另一种看多污染物组合。沿从湘南到东京再分向高崎、宇都宫的样带，这两种结果如何相遇？

证据定位　NASA/JSC Earth Science & Remote Sensing Unit，国际空间站实拍。https://eol.jsc.nasa.gov/Collections/EarthObservatory/articles/TurningontheLightsinTokyo.htm

## 第 2 页 用共同站点日连接两项研究

告诉听众这部分回答的是两套分类的关系与空间变化。两套结果各有分析分母，只有通过键连接才进入交叉分析。

证据定位　02_Processed_Data/processing_counts.csv。原始监测数据 https://tenbou.nies.go.jp/download/index.html

沿线引入　东海道线的直通走廊把湘南、东京核心区和大宫接在一起。把两项研究落实到相同站点日后，再追问 Y 形两翼的峰时是否沿空间发生变化。

## 第 3 页 从湘南到高崎和宇都宫的固定样带

请先从小田原沿主轴指向大宫，再分别指向高崎和宇都宫。讲到大矶、大船、上野时，强调测定局可跨市界匹配。替代参考车站仍在原来的节点分母里。

证据定位　02_Processed_Data/station_audit.csv。原始监测数据 https://tenbou.nies.go.jp/download/index.html。铁路几何 https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N02-2024.html

## 第 4 页 东海道线如何启发 Y 形样带

让听众沿主轴从小田原走到大宫，再在此分岔。说明括号中的车站是同一节点的替代参考，示意线刻画直通走廊的空间组织，实测坐标和覆盖以审计地图为准。

证据定位　KANTO-Y 小组提供的 Y.svg。02_Processed_Data/station_audit.csv。JR 东日本直通运行技术报告 https://www.jreast.co.jp/id/development/tech/pdf_52/tech-52-55-60.pdf#page=1

## 第 5 页 半径扩至 10 km 后，A/B 覆盖 18 个节点

地理覆盖只关心距离及站型。有效小时覆盖还要求选定污染物和财政年度每站至少 75% 有效小时。最后一级还要求每个年度和季节至少有一半共同有效日。覆盖率按固定 18 个铁路节点算。采用三项主污染物保留高崎，加入 PM₂.₅ 后四项共同覆盖 17 个节点。

证据定位　02_Processed_Data/coverage_summary.csv、coverage_options.csv。原始监测数据 https://tenbou.nies.go.jp/download/index.html

## 第 6 页 用同一测定局与日期连接两套分类

先说明没有跨日期、跨站点匹配，然后强调两套模型从同一批浓度数据提取信息。排除共享污染物敏感性给出有用界限。

证据定位　05_Integrated_Analysis/association_effects.csv、shared_input_sensitivity.csv。原始监测数据 https://tenbou.nies.go.jp/download/index.html

## 第 7 页 日内形态与多污染物组合的关联

每一行以该形态类的配对日为分母。Cramér’s V 度量关联大小。按两周整网分块，Ox 的 95% 区间为 0.145 至 0.203。从基准特征中去掉 Ox 后，V 由 0.150 变为 0.129。请将共享输入作为解释的一部分。

证据定位　05_Integrated_Analysis/association_effects.csv、shared_input_sensitivity.csv。原始监测数据 https://tenbou.nies.go.jp/download/index.html

## 第 8 页 高崎与宇都宫方向的 Ox 时间剖面

以小时中位数计算的夏季峰时为 小田原 13/14/15 时，大宫 13/14 时，高崎 15 时，宇都宫 13 时。其中保留并列峰时。把大宫当作两方向共有的地理参照。两张图显示同一段主轴，整体统计只计一次。

证据定位　05_Integrated_Analysis/route_hours.csv、route_peaks.csv。原始监测数据 https://tenbou.nies.go.jp/download/index.html

## 第 9 页 两条支线的 NO₂ 时间剖面

先定位核心区和两条支线，再读峰时与色阶。样带有空间顺序，但铁路不承载污染来源结论。复峰和日际变动应和季节分层结果一起看。

证据定位　05_Integrated_Analysis/route_hours.csv、route_peaks.csv。原始监测数据 https://tenbou.nies.go.jp/download/index.html

## 第 10 页 高崎独立测定局的全年平均 Ox 曲线在 14 时达峰

全样本平均曲线的 Ox 峰在 14 时，分季平均曲线可以读到春夏 15 时、秋冬 14 时。指出面板各污染物不同单位，并把这项独立补充与主网络同日风向检验区分。

证据定位　02_Processed_Data/takasaki_supplement_peaks.csv；06_Figures/C_Takasaki_supplement_source.csv；https://tenbou.nies.go.jp/download/index.html

## 第 11 页 按已登记事件界定常态运行样本

介绍 M0.1 的目的。举两项例子。2023 年 8 月 5 日大船事故引发线路中断。2023 年 9 月 16 日川崎京浜停产涉及炼铁炼钢上工序及热轧。事件窗口按已核实的日期和地理范围设置，低污染日照常保留。无事件标记仅是常态运行代理口径。

证据定位　00_Literature/operational_events.csv。原始监测数据 https://tenbou.nies.go.jp/download/index.html。日本内阁府祝日 https://www8.cao.go.jp/chosei/shukujitsu/gaiyou.html

## 第 12 页 完整样本与常态运行子集重新聚类

调整兰德指数 1 表示同类关系完全一致。Ox 形态的 ARI 为 0.992。专题 B 相同分层样本下，DBSCAN 含噪声为 0.951，双方均非噪声站点日上为 1.000。Ward 为 -0.083，在同一基准上对这项事件排除敏感。川崎生产调整做前后七天和仅停产日的两种标记。常态代理样本依赖已查到的事件记录。

证据定位　05_Integrated_Analysis/operational_sensitivity.csv。原始监测数据 https://tenbou.nies.go.jp/download/index.html

## 第 13 页 夏季偏南风时，两支线的峰时差四分位区间均跨零

这里使用共时风向关联。先在各日期对匹配站点的峰时差取中位数，再汇总日期分布。南向来风描述来向，区域输送还需区域气象和轨迹证据。

证据定位　05_Integrated_Analysis/weather_peak_offsets.csv、matched_lag.R。原始监测数据 https://tenbou.nies.go.jp/download/index.html

## 第 14 页 从观测证据到解释边界

结束时回答开头的问题。两套分类能够相互补充，也因共享污染物和共时气象产生关联。按课程提交范围选一条主线，综合分析可帮助答辩。

证据定位　05_Integrated_Analysis/run_C.R。原始监测数据 https://tenbou.nies.go.jp/download/index.html

