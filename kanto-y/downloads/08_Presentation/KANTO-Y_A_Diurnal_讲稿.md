# KANTO-Y  专题 A 逐页讲稿

建议按课堂时长弹性安排。正文页标题常驻，数据图和关键解读按单击分步出现。

## 第 1 页 关东平原大气污染 24 小时形态聚类

从一个自然问题打开报告。同一座城市的一天，不同污染物会在什么时刻出现浓度峰值？今天沿着太平洋沿岸到关东内陆的 Y 形样带，用站点日曲线回答这个问题。

证据定位　NASA/JSC Earth Science & Remote Sensing Unit，国际空间站实拍。https://eol.jsc.nasa.gov/Collections/EarthObservatory/articles/TurningontheLightsinTokyo.htm

## 第 2 页 Ox 的两类曲线都在午后达峰

讲清楚今天回答的是反复出现的日内形态。把形态分类与原单位统计配起来，才能看见模式和浓度幅度同时变化的情形。

证据定位　02_Processed_Data/processing_counts.csv。原始监测数据 https://tenbou.nies.go.jp/download/index.html

沿线引入　从东海道线的湘南沿海段到东京，再到大宫分岔，两条内陆支线提供同一框架下的比较。这里先看一天内的曲线，再问各地是否反复出现相似形态。

## 第 3 页 从湘南到高崎和宇都宫的固定样带

请先从小田原沿主轴指向大宫，再分别指向高崎和宇都宫。讲到大矶、大船、上野时，强调测定局可跨市界匹配。替代参考车站仍在原来的节点分母里。

证据定位　02_Processed_Data/station_audit.csv。原始监测数据 https://tenbou.nies.go.jp/download/index.html。铁路几何 https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N02-2024.html

## 第 4 页 半径扩至 10 km 后，A/B 覆盖 18 个节点

地理覆盖只关心距离及站型。有效小时覆盖还要求选定污染物和财政年度每站至少 75% 有效小时。最后一级还要求每个年度和季节至少有一半共同有效日。覆盖率按固定 18 个铁路节点算。采用三项主污染物保留高崎，加入 PM₂.₅ 后四项共同覆盖 17 个节点。

证据定位　02_Processed_Data/coverage_summary.csv、coverage_options.csv。原始监测数据 https://tenbou.nies.go.jp/download/index.html

## 第 5 页 一天 24 小时形成一条曲线

先讲 24 个小时对应 24 个特征，再讲标准化的意义。中心化移除当天均值，缩放降低幅度差异的权重。日均、振幅和峰时单独保留。

证据定位　03_Diurnal_Pattern/run_A.R。原始监测数据 https://tenbou.nies.go.jp/download/index.html

## 第 6 页 在大宫，把每天的 Ox 浓度放回日历

先指出大宫在 Y 形样带的位置，再沿横轴看不同季节，沿纵轴看一日之内的高值时段。缺测格保持灰色。随后区分原始观测浓度与为聚类做过逐日标准化的曲线。

证据定位　06_Figures/A07_date_hour_source.csv；02_Processed_Data/station_audit.csv；https://tenbou.nies.go.jp/download/index.html

## 第 7 页 Ox 的 2 种标准化日内形态

先读曲线中心的峰顶。第 1 类 13 时，第 2 类 14 时。这些峰顶体现类别典型时序，个别站点日可能发生平峰或复峰。Ox 是日本监测的光化学氧化剂项目。

证据定位　03_Diurnal_Pattern/profiles.csv。原始监测数据 https://tenbou.nies.go.jp/download/index.html

## 第 8 页 把两类形态还原到 Ox 浓度

提醒听众图的纵轴发生变化。报告实际强度时请用原单位及同一类别的振幅范围。这里没有从 K-means 标签推断排放源。

证据定位　03_Diurnal_Pattern/profiles.csv。原始监测数据 https://tenbou.nies.go.jp/download/index.html

## 第 9 页 NO₂ 和 PM₂.₅ 的峰时各有特征

请先看二氧化氮的曲线，再看细颗粒物。类编号在污染物之间没有对应关系。把同类峰值理解成相同机制之前，需结合原浓度、天气与独立来源资料。

证据定位　03_Diurnal_Pattern/run_A.R。原始监测数据 https://tenbou.nies.go.jp/download/index.html

## 第 10 页 四季的类别比例以有效站点日计算

强调相对频率不能代替浓度强度。若一条曲线在某季节多见，进一步翻看站点明细和风、温信息。

证据定位　05_Integrated_Analysis/site_season_share.csv。原始监测数据 https://tenbou.nies.go.jp/download/index.html

## 第 11 页 不同日内峰形伴随不同气象条件

把图、天气、季节三件事分开讲。先报有数据子样本，再解释图示差异。天气与浓度可共同响应边界层和季节，单变量箱线图不提供因果方向。

证据定位　05_Integrated_Analysis/weather_summary.csv。原始监测数据 https://tenbou.nies.go.jp/download/index.html

## 第 12 页 各节点的日内类别构成

沿样带顺序看每个节点。先从 Ox 在相邻节点间的占比入手，再查看 NO₂ 和补充用的 PM₂.₅。站点日较少时，优先查数据审计。

证据定位　05_Integrated_Analysis/site_season_share.csv。原始监测数据 https://tenbou.nies.go.jp/download/index.html

## 第 13 页 按已登记事件界定常态运行样本

介绍 M0.1 的目的。举两项例子。2023 年 8 月 5 日大船事故引发线路中断。2023 年 9 月 16 日川崎京浜停产涉及炼铁炼钢上工序及热轧。事件窗口按已核实的日期和地理范围设置，低污染日照常保留。无事件标记仅是常态运行代理口径。

证据定位　00_Literature/operational_events.csv。原始监测数据 https://tenbou.nies.go.jp/download/index.html。日本内阁府祝日 https://www8.cao.go.jp/chosei/shukujitsu/gaiyou.html

## 第 14 页 排除已知事件后，Ox 形态分组接近原结果

调整兰德指数 1 表示同类关系完全一致。Ox 形态的 ARI 为 0.992。专题 B 相同分层样本下，DBSCAN 含噪声为 0.951，双方均非噪声站点日上为 1.000。Ward 为 -0.083，在同一基准上对这项事件排除敏感。川崎生产调整做前后七天和仅停产日的两种标记。常态代理样本依赖已查到的事件记录。

证据定位　05_Integrated_Analysis/operational_sensitivity.csv。原始监测数据 https://tenbou.nies.go.jp/download/index.html

## 第 15 页 如何读一条典型日内曲线

用一句话收尾。沿样带的观测支持识别几种反复出现的日内曲线，解释类别的浓度、地理与气象含义须回看真实样本及其不确定性。

证据定位　03_Diurnal_Pattern/run_A.R。原始监测数据 https://tenbou.nies.go.jp/download/index.html

