if (.Platform$OS.type == "windows" && !l10n_info()$"UTF-8") invisible(Sys.setlocale("LC_CTYPE", ".UTF-8"))
source("scripts/common.R", encoding = "UTF-8")
suppressPackageStartupMessages(library(ggplot2))

target <- c("OX", "NO2", "SPM")
candidates <- load_candidates()[node_id == "15" & station_type == "general" & distance_km <= 10]
candidates <- candidates[order(distance_km)]
candidates <- unique(candidates, by = "monitor_id")
stopifnot(nrow(candidates) > 0L)

hour <- readRDS(file.path(out, "hourly_source.rds"))[
  station_id %chin% candidates$monitor_id & pollutant %chin% c(target, "PM25"),
  .(station_id, fiscal_year, local_date, hour, pollutant, value)]
year <- data.table(fiscal_year = 2022:2024, possible_hours = c(8760L, 8784L, 8760L))
audit <- hour[, .(valid_hours = sum(is.finite(value))), by = .(station_id, fiscal_year, pollutant)]
audit <- merge(CJ(station_id = candidates$monitor_id, fiscal_year = year$fiscal_year, pollutant = c(target, "PM25")),
               audit, all.x = TRUE, by = c("station_id", "fiscal_year", "pollutant"))
audit[is.na(valid_hours), valid_hours := 0L]
audit <- merge(audit, year, by = "fiscal_year")
audit[, valid_rate := valid_hours / possible_hours]
audit <- merge(audit, candidates[, .(monitor_id, monitor_name, distance_km)],
               by.x = "station_id", by.y = "monitor_id")
write_csv(audit, file.path(out, "takasaki_supplement_coverage.csv"))

qualified <- audit[pollutant %chin% target, .(hour_threshold_pass = all(valid_rate >= 0.75)), by = station_id]
ranked <- candidates[monitor_id %chin% qualified[hour_threshold_pass == TRUE, station_id]]
if (!nrow(ranked)) stop("No Takasaki candidate meets the three-pollutant annual-hour gate")

hour <- hour[station_id %chin% ranked$monitor_id & pollutant %chin% target]
complete <- hour[, .(valid_hours = sum(is.finite(value))), by = .(station_id, local_date, pollutant)]
complete <- complete[, .(complete_day = sum(valid_hours == 24L) == length(target)), by = .(station_id, local_date)]
calendar <- CJ(station_id = ranked$monitor_id,
               local_date = as.IDate(seq(as.Date("2022-04-01"), as.Date("2025-03-31"), by = "day")))
calendar <- merge(calendar, complete, by = c("station_id", "local_date"), all.x = TRUE)
calendar[is.na(complete_day), complete_day := FALSE]
calendar[, `:=`(fiscal_year = fiscal_of(local_date), season = season_of(local_date))]
season_qc <- calendar[, .(complete_days = sum(complete_day), possible_days = .N,
                          complete_fraction = mean(complete_day)), by = .(station_id, fiscal_year, season)]
ranked <- ranked[monitor_id %chin% season_qc[, .(passed = all(complete_fraction >= .50)), by = station_id][passed == TRUE, station_id]]
if (!nrow(ranked)) stop("No Takasaki candidate meets the seasonal complete-day threshold")

picked <- ranked$monitor_id[1L]
season_qc[, selected := station_id == picked]
write_csv(season_qc, file.path(out, "takasaki_supplement_seasonal_qc.csv"))
analytic <- merge(hour[station_id == picked], calendar[station_id == picked & complete_day, .(station_id, local_date, season)],
                  by = c("station_id", "local_date"))
summarize_profile <- function(data) {
  data[, .(mean = mean(value), q25 = as.numeric(quantile(value, 0.25)), median = median(value),
           q75 = as.numeric(quantile(value, 0.75)), sample_days = uniqueN(local_date)),
       by = .(station_id, pollutant, season, hour)]
}
profile <- rbindlist(list(summarize_profile(analytic), summarize_profile(copy(analytic)[, season := "Annual"])))
profile[, unit := unname(units[pollutant])]
peak <- profile[, {
  peak_hour <- sort(hour[mean >= max(mean) - sqrt(.Machine$double.eps)])
  .(peak_bin = peak_hour[1L], tied_peak_bins = paste(peak_hour, collapse = ";"), peak_mean = max(mean),
    daily_span = max(mean) - min(mean), sample_days = sample_days[1L])
}, by = .(station_id, pollutant, season, unit)]
write_csv(profile, file.path(out, "takasaki_supplement_profile.csv"))
write_csv(peak, file.path(out, "takasaki_supplement_peaks.csv"))

profile <- profile[season != "Annual"]
profile[, season := factor(season, levels = season_levels)]
profile[, pollutant_label := paste0(pollutant, " (", unit, ")")]
season_counts <- unique(profile[, .(season, sample_days)])[order(season)]
season_labels <- setNames(sprintf("%s (n = %s)", season_counts$season, season_counts$sample_days), season_counts$season)
station_label <- if (picked == "10202110") "Daishinden general station" else ranked$monitor_name_romaji[1L]
figure <- ggplot(profile, aes(hour, mean, color = season)) +
  geom_line(linewidth = .7) +
  facet_wrap(~pollutant_label, nrow = 1L, scales = "free_y") +
  scale_color_manual(values = c("#14866D", "#D65E00", "#9C4875", "#185B9F"), labels = season_labels) +
  scale_x_continuous(breaks = seq(0L, 23L, 4L)) +
  labs(title = "Seasonal pollutant profiles at the Takasaki endpoint",
       subtitle = sprintf("%s, %.2f km from Takasaki Station, %s complete station-days",
                          station_label, ranked$distance_km[1L],
                          format(uniqueN(analytic$local_date), big.mark = ",")),
       x = "JST reporting-bin index (0–23)", y = "Mean concentration", color = NULL,
       caption = "NIES FY2022–24 confirmed hourly observations | OX, NO2 and SPM only") +
  theme_minimal(base_size = 12) +
  theme(legend.position = "top", panel.grid.minor = element_blank())
ggsave(file.path("06_Figures", "C_Takasaki_supplement.png"), figure, width = 10, height = 4.3, dpi = 300)
ggsave(file.path("06_Figures", "C_Takasaki_supplement.pdf"), figure, width = 10, height = 4.3, device = cairo_pdf)
ggsave(file.path("06_Figures", "C_Takasaki_supplement.svg"), figure, width = 10, height = 4.3, device = grDevices::svg)
write_csv(profile, file.path("06_Figures", "C_Takasaki_supplement_source.csv"))

cat("Takasaki supplementary site:", picked, ranked$monitor_name[1L], "distance km",
    ranked$distance_km[1L], "complete days", uniqueN(analytic$local_date), "\n")
print(peak[season == "Annual"])
