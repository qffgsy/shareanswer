# KANTO-Y 数据字典

## 主键和计划分母

| 对象 | 唯一键 | 一行的含义 |
|---|---|---|
| station_candidates.csv | node_id + rail_station + monitor_id | 一处铁路参考与附近官方测站；可能保留地理空行 |
| station_audit.csv | 同候选表 | 同一候选及其财政年小时率、A/B共同有效性、采用原因 |
| selected_stations.csv | node_id；monitor_id 也唯一 | 最终匹配的一处代表监测站 |
| hourly_source.rds | station_id + local_date + hour + pollutant | 一个 NIES 指标小时；原报时 raw_report_hour 与 raw_code 保留 |
| hourly_analysis.rds | 同小时表 | 最终主分析测站和年度的小时指标 |
| daily_analysis.csv / .rds | station_id + local_date | 选定站每个计划日；含缺测和纳入状态 |
| operation_station_days.csv | node_id + local_date | 固定 18 节点的外部活动旗标 |
| A 的 labels.rds | station_id + local_date + pollutant | 一条完整且有变化的单指标形态，含原浓度分区 |
| B 的参考标签 | station_id + local_date | 符合每日阈值且按实际参考模型使用的日 |
| C 的关联频数表 | pollutant + cluster + B_cluster | A 类中与 B 类成功连接的计数和行比例 |

ID 保留文本。年度按日本 4 月至次年 3 月，2022–2024 年度合计 1,096 个计划日期。local_date 是 NIES 日本当地报告日。三个键变量负责概念对齐，记录仍保留来源的小时标记和测定窗的不确定性。日内分析格 hour 为 raw_report_hour 一对一重编号，物理时间解释见 NIES 测定值说明。

## 核心字段

| 字段 | 含义 |
|---|---|
| distance_km | 铁路参考坐标至候选测定局坐标的 WGS84 椭球大地距离 |
| rail_geometry_km | 自小田原起沿已匹配铁路几何累计距离；含连接修整 |
| fiscal_year / season | 报告财政年度；春 3–5、夏 6–8、秋 9–11、冬 12–2 月。财政年内分季以实际日历为分母 |
| raw_code / qa_flag | 原档值或缺测码，及规范化后质量类别。9997 错误，9998 未监测或表格填充，9999 缺测 |
| value / unit | 指标数值和统一单位，代码见 nies_hourly_units.csv。Ox 和 NO₂ 为 ppb，PM₂.₅ 与 SPM 为 µg/m³。温度 °C，风速 m/s，风向为来向，雨量为该小时 mm |
| raw_hours / valid_hours / expected_hours | 实际存在记录数、可用记录数、计划小时数，各自独立 |
| hours_… / varied_… | 单站日给定污染物的有效小时数；完整24小时且极差大于数值容差 |
| daily_mean_… | 至少 18 有效小时后的探索性日均 |
| A、B、AB | A 的 Ox/NO₂ 完整有变化日、B 各主特征可求日均、两者交集。A 各单污染物结果可使用其独立合格日 |
| peak_hour / peak_ties | 单日首个达到全天最大值的时段格、达到同一最大值的格数。峰时差仅用唯一峰 |
| distance bands | ≤5 km 为优先档，>5 至 10 km 为扩展档，超过 10 km 退出主匹配 |
| typical_proxy | 法定祝休、登记交通异常和川崎生产调整窗口都未触发 |
| typical_proxy_narrow | 缩窄至已证实停产当日，交通和祝日口径不变 |
| n / row_percent | 样本数；当前 A 类已连接日期中给定 B 类所占比例 |
| ari / ari_no_noise | 调整兰德指数；涉及 DBSCAN 时另给两次拟合均非噪声的共同日期 |
| V | Cramér’s V 按非噪声列联表；区间按财政年季节分层重抽 14 天网络日期块 |

时变检测限、仪器更换和分钟窗字段并非每条 NIES 小时记录都有。未把原档的有效零值转缺测，缺测也未替换为零。全部原档与完整可用值保存在本地。NO、NOx 与 NO₂ 的冗余通过不同时作为主特征处理。气象缺测按对应分析窗口记录，不为减少缺测而借用其他站同小时值。

[数据说明](https://tenbou.nies.go.jp/download/explain_data.html) · [测定值说明](https://tenbou.nies.go.jp/download/explain_values.html) · [下载及注明出处](https://tenbou.nies.go.jp/download/index.html)
