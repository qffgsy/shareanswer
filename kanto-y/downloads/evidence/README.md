# KANTO-Y 深化研究复现说明

研究期为 2022-04-01 至 2025-03-31，采用日本标准时间。铁路节点用于组织采样位置。浓度、排放清单、交通断面和月度港口统计的分母不同，不能彼此代换。

## 从哪里开始

- 直接打开 `11_深化研究/research.html` 阅读报告。图已内嵌，可离线浏览。
- `11_深化研究/plots/profiles.pdf` 汇集四季、四个指标、两条支线的 32 幅 R 剖面。PNG 位图分存于 `plots/profiles/`。`plots/` 包含另 21 张图及矢量 PDF。
- `11_深化研究/results/` 为分析结果。`inputs/` 保存外部官方资料索引、月度统计、码头和机动车排放估算表；不分发原始 NIES 小时档案或政府网站整份资料。
- 所有命令都在解压后同时包含 `scripts` 和 `11_深化研究` 这两个文件夹的根目录运行。请在新目录解压，避免改动现有分析。
- 图表与代码精简包可从现成的汇总表开始重绘。若要从监测原档重新聚类，请用完整 R 工程。

## 路径一　从随附结果表重绘

需要 R、data.table、ggplot2、ragg、scales、knitr、rmarkdown 和 Pandoc，版本见 `11_深化研究/sessionInfo.txt`。Windows 默认使用微软雅黑，其他平台可通过环境变量 `KANTO_FONT` 指定已安装的中文字体。若系统不能自动发现 Pandoc，可设置 `KANTO_PANDOC_DIR`。站点中文名称采用 UTF-8。

```sh
Rscript --vanilla 11_深化研究/run_deep.R --figures-only
```

加上 `--no-report` 可在不安装 Pandoc 的机器上只重绘、检查数据和图件。R Markdown 原稿是 `11_深化研究/report.Rmd`。不同字体、系统和绘图库可能改变栅格像素与 PDF 元数据，应核对数据表、标题与图面。`logs/08_verify.log` 写出本次校验结果。

## 路径二　从原始观测重新建模

本步骤使用完整 R 工程。先按根目录原 README 准备首轮分析所需依赖、Python 3.11 及以上版本和 curl，并在符合官方使用要求的前提下从 NIES 取得小时监测档案。首轮入口会按缓存状态决定是否需要下载。若已有与研究期一致、通过质控的中间文件，可跳到第二条。

```sh
Rscript --vanilla scripts/run_all.R
Rscript --vanilla 11_深化研究/run_deep.R
```

第二条使用 `02_Processed_Data` 的小时及日数据、运行日历，首轮日曲线标签、三算法模型与空间分析结果。它重拟合 SPM 日曲线，并沿用首轮已发布的其他指标标签。没有生成模拟站点或补造小时值。完整工程下载包以首轮公开代码和表格为基础。重新下载取决于官方站点、年份及目录结构是否仍可用。

## 独立刷新外部资料

需要 Python、pypdf 和 openpyxl。如不刷新，直接使用包内经核验的 `inputs/*.csv` 即可。下载脚本将官方文件缓存在 `11_深化研究/raw`，不会向任何服务提交个人资料。

```sh
python 11_深化研究/scripts/00_public.py
python 11_深化研究/scripts/00_indicators.py
```

核对 `inputs/official_materials.csv` 中的官方链接、大小与 SHA-256。日历年、财政年禁止混用。横滨港 2025 年 1–3 月使用月报暂定值，保留 `port_preliminary` 标记和 33 个月复算。石桥收费站读图数据在 `05_crosschecks.R` 中注明了页码，三个交通年份不作为 36 个独立的月度观测。

## 代码与表格索引

| 脚本 | 关键结果及其含义 |
|---|---|
| 01_shapes.R 与 shape_functions.R | shape_classes 为四个指标各自的峰形。cluster 是该指标内的编号。combination_classes 中的 B_cluster 是全体日均组合编号。shape_combination_links 分行求比，不能按整表求比。 |
| 02_panel.R | wind_coverage 给出同站三指标共同有效小时和风场可用量。road_pairs 只配对有相同小时的道路站和一般局。 |
| 03_season_wind.R | season_levels 为等权站点统计。wind_cells 为原始分层中位数。wind_contrasts 为配对差。paired_branches 只比较两支线共同日期。 |
| 04_activity.R | road_contrasts 先求路边局减一般局，再比较工作日与周末。activity_ranks 给出秩相关和逐月剔除范围。 |
| 05_crosschecks.R | 逐格对照原小时记录与剖面，检查 6,432 组中位数及样本数。traffic_by_wind 用匹配支持量加权。 |
| 08_context.R | temperature_sites 匹配同站同年月小时和来风条件。temperature_shared_humidity 限定相同站点。leave_fiscal_year 逐次拿掉一个财政年。 |
| 06_figures.R、07_profiles.R | 从事实表生成 21 张统计图、32 幅剖面及 PDF。 |
| 08_verify.R | 检查关键分母、站点、时段、组合、图数和课堂练习。 |

编号为 01–18 的站点和纯数字测定局编号应以字符读取，以免丢掉开头的 0。`hour` 是 0–23 报告小时格，`season` 为 Spring、Summer、Autumn、Winter。`light` 指 0.5 至不足 2 米/秒，`medium` 指 2 至不足 4，`brisk` 指至少 4。来向为风吹来的方向。`ordinary` 指依照外部事件日历构造的常态运行代理子集。`min2` 要求同一配对小组两侧各至少 2 个小时。`drop_one_low/high` 是逐月剔除后的最小、最大值。

## 课堂复算

```r
library(data.table)
z <- fread("11_深化研究/results/shape_seasons.csv")
z[pollutant=="NO2" & season=="Winter", round(100*sum(N[cluster==2])/sum(N),1)]
w <- fread("11_深化研究/results/wind_contrasts.csv")
w[sample=="all" & pollutant=="NO2" & contrast=="weak_minus_faster" & months>=24,
  .(sites=.N, positive=sum(diff>0), median_ppb=round(median(diff),2))]
```

应分别得到 61.2% 与 17 站、17 站正差、+3.72 ppb。第一项是曲线类别比例，第二项是配对后的浓度差。两者都不估计污染排放份额。
