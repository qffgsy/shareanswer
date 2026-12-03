# KANTO-Y  专题 B 逐页讲稿

建议按课堂时长弹性安排。正文页标题常驻，数据图和关键解读按单击分步出现。

## 第 1 页 关东平原多污染物 组合模式识别

请听众想象两个同样高颗粒物的日子，一个伴随较高 Ox，另一个伴随较高 NO₂。用多污染物的组合描述空气状态，比只报一个污染指标更能看见这些差异。

证据定位　NASA/JSC Earth Science & Remote Sensing Unit，国际空间站实拍。https://eol.jsc.nasa.gov/Collections/EarthObservatory/articles/TurningontheLightsinTokyo.htm

## 第 2 页 三种算法使用同一批站点日

这个专题的核心是公平对照。三个算法面对相同数据和缩放空间。之后看到不同的分类数量或边缘样本，差异能够追溯到算法和参数。

证据定位　04_Machine_Learning/run_B.R。原始监测数据 https://tenbou.nies.go.jp/download/index.html

沿线引入　从湘南沿海到东京核心区和大宫以北，先用同一批有效站点日固定比较条件。日均组合分类用来识别污染物共同偏高或偏低的情形。

## 第 3 页 从湘南到高崎和宇都宫的固定样带

请先从小田原沿主轴指向大宫，再分别指向高崎和宇都宫。讲到大矶、大船、上野时，强调测定局可跨市界匹配。替代参考车站仍在原来的节点分母里。

证据定位　02_Processed_Data/station_audit.csv。原始监测数据 https://tenbou.nies.go.jp/download/index.html。铁路几何 https://nlftp.mlit.go.jp/ksj/gml/datalist/KsjTmplt-N02-2024.html

## 第 4 页 半径扩至 10 km 后，A/B 覆盖 18 个节点

地理覆盖只关心距离及站型。有效小时覆盖还要求选定污染物和财政年度每站至少 75% 有效小时。最后一级还要求每个年度和季节至少有一半共同有效日。覆盖率按固定 18 个铁路节点算。采用三项主污染物保留高崎，加入 PM₂.₅ 后四项共同覆盖 17 个节点。

证据定位　02_Processed_Data/coverage_summary.csv、coverage_options.csv。原始监测数据 https://tenbou.nies.go.jp/download/index.html

## 第 5 页 用同一张日均浓度矩阵比较三算法

这不是合规日均口径。18 个小时是本项目探索性质量规则。缩放后的分数服务于距离计算，类指纹仍回到原单位。

证据定位　04_Machine_Learning/run_B.R。原始监测数据 https://tenbou.nies.go.jp/download/index.html

## 第 6 页 在同一张 PCA 图上比较三种划分

一次只讲一个面板。K-means 按类中心划区，Ward 逐级合并，DBSCAN 以邻域密度分组。PCA 低维投影只展示结果，拟合仍使用完整特征。

证据定位　04_Machine_Learning/run_B.R。原始监测数据 https://tenbou.nies.go.jp/download/index.html

## 第 7 页 K-means 与 Ward 选出的类数不同

指出横轴的候选类数和每条曲线的选点，再讲 2,160 条完整共同输入与下一页共同非噪声评分的区别。K-means 和 Ward 的最优 K 分别为 3 与 2。

证据定位　06_Figures/B02_k_grid_source.csv；https://tenbou.nies.go.jp/download/index.html

## 第 8 页 轮廓系数与分块稳定性给出不同排名

先说明样本是三算法共享的，轮廓比较统一使用 DBSCAN 非噪声站点日。综合研究选用 K-means。DBSCAN 的轮廓系数较高，最小类只占非噪声样本的 0.39%，参考算法还考虑最小类规模、分块稳定性和归类范围。

证据定位　04_Machine_Learning/algorithms.csv、block_stability.csv。原始监测数据 https://tenbou.nies.go.jp/download/index.html

## 第 9 页 DBSCAN 的邻域尺度需要参数检验

从近邻距离的弯折开始讲，然后展示周边参数的类数和噪声比分布。DBSCAN 的阈值不能靠图上一个理想拐点机械决定。K-means 与 Ward 的 K 选择见项目评价表。

证据定位　04_Machine_Learning/run_B.R。原始监测数据 https://tenbou.nies.go.jp/download/index.html

## 第 10 页 用浓度指纹解释多污染物类型

标准化数值和原单位同时提供解读。先讨论哪个污染物升降最明显，再回到量纲实际的浓度分布。类别是描述性空气状态，来源机制需要独立证据。

证据定位　04_Machine_Learning/cluster_profiles.csv。原始监测数据 https://tenbou.nies.go.jp/download/index.html

## 第 11 页 Ward 树的截断层决定类别数

树状图不是分类优劣的直接证据。它帮助观察在不同截断水平下类别如何出现或消失，并提醒听众层次聚类全量计算的内存限制。

证据定位　04_Machine_Learning/run_B.R。原始监测数据 https://tenbou.nies.go.jp/download/index.html

## 第 12 页 按已登记事件界定常态运行样本

介绍 M0.1 的目的。举两项例子。2023 年 8 月 5 日大船事故引发线路中断。2023 年 9 月 16 日川崎京浜停产涉及炼铁炼钢上工序及热轧。事件窗口按已核实的日期和地理范围设置，低污染日照常保留。无事件标记仅是常态运行代理口径。

证据定位　00_Literature/operational_events.csv。原始监测数据 https://tenbou.nies.go.jp/download/index.html。日本内阁府祝日 https://www8.cao.go.jp/chosei/shukujitsu/gaiyou.html

## 第 13 页 Ward 对常态运行筛选更敏感

调整兰德指数 1 表示同类关系完全一致。Ox 形态的 ARI 为 0.992。专题 B 相同分层样本下，DBSCAN 含噪声为 0.951，双方均非噪声站点日上为 1.000。Ward 为 -0.083，在同一基准上对这项事件排除敏感。川崎生产调整做前后七天和仅停产日的两种标记。常态代理样本依赖已查到的事件记录。

证据定位　05_Integrated_Analysis/operational_sensitivity.csv。原始监测数据 https://tenbou.nies.go.jp/download/index.html

## 第 14 页 按研究目的选择参考算法

收束在不同算法适合的问题上。轮廓、类数和噪声率各有分母，任何一个数都不能单独决定哪种算法适用。

证据定位　04_Machine_Learning/run_B.R。原始监测数据 https://tenbou.nies.go.jp/download/index.html

