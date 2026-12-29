# 东海道线图册。配色灵感来自 JR 东日本。原分析数据不变，运行目录为 KANTO-Y 工程根目录。
if(.Platform$OS.type=="windows") invisible(Sys.setlocale("LC_CTYPE",".UTF-8"))
source("scripts/common.R",encoding="UTF-8")
suppressPackageStartupMessages(library(ggplot2))
profile <- fread("06_Figures/C_Takasaki_supplement_source.csv",colClasses=list(character="station_id"))
picked <- unique(profile$station_id)
ranked <- fread("02_Processed_Data/takasaki_supplement_coverage.csv",colClasses=list(character="station_id"))[station_id==picked]
stopifnot(length(picked)==1,picked=="10202110",nrow(ranked)>0)
profile <- profile[season != "Annual"]
profile[, season := factor(season, levels = season_levels)]
profile[, pollutant_label := paste0(pollutant, " (", unit, ")")]
season_counts <- unique(profile[, .(season, sample_days)])[order(season)]
season_labels <- setNames(sprintf("%s (n = %s)", season_counts$season, season_counts$sample_days), season_counts$season)
station_label <- if (picked == "10202110") "Daishinden general station" else ranked$monitor_name_romaji[1L]
figure <- ggplot(profile, aes(hour, mean, color = season,linetype=season)) +
  geom_line(linewidth = .8) + scale_linetype_manual(name=NULL,values=c("solid","42","13","4212"),labels=season_labels) +
  facet_wrap(~pollutant_label, nrow = 1L, scales = "free_y") +
  scale_color_manual(values = c("#348641", "#D95105", "#87401A", "#00543D"), labels = season_labels) +
  scale_x_continuous(breaks = seq(0L, 23L, 4L)) +
  labs(title = "Seasonal pollutant profiles at the Takasaki endpoint",
       subtitle = sprintf("%s, %.2f km from Takasaki Station, %s complete station-days",
                          station_label, ranked$distance_km[1L],
                          format(sum(season_counts$sample_days), big.mark = ",")),
       x = "JST reporting-bin index (0–23)", y = "Mean concentration", color = NULL,
       caption = "NIES FY2022–24 confirmed hourly observations | OX, NO2 and SPM only") +
  theme_minimal(base_size = 12) +
  theme(legend.position = "top", panel.grid.minor = element_blank())
ggsave(file.path("12_课堂解读","plots","legacy", "C_Takasaki_supplement.png"), figure, width = 10, height = 4.3, dpi = 300)
ggsave(file.path("12_课堂解读","plots","legacy", "C_Takasaki_supplement.pdf"), figure, width = 10, height = 4.3, device = cairo_pdf)
ggsave(file.path("12_课堂解读","plots","legacy", "C_Takasaki_supplement.svg"), figure, width = 10, height = 4.3, device = grDevices::svg)
write_csv(profile, file.path("12_课堂解读","plots","legacy", "C_Takasaki_supplement_source.csv"))
