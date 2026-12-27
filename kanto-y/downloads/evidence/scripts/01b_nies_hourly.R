library(data.table)
setDTthreads(min(4L, getDTthreads()))

raw_dir <- file.path("01_Raw_Data", "NIES")
processed_dir <- "02_Processed_Data"
args <- commandArgs(TRUE)
pilot <- "--pilot" %in% args
year_arg <- sub("^--fy=", "", grep("^--fy=", args, value = TRUE))
catalog <- jsonlite::fromJSON(file.path(raw_dir, "catalog-tj.json"))$files
if (length(year_arg)) {
  stopifnot(length(year_arg) == 1L, year_arg %in% c("2022", "2023", "2024"))
  catalog <- catalog[substr(catalog$name, 5L, 8L) == year_arg, ]
}
files <- file.path(raw_dir, catalog$name)
have <- file.exists(files) & file.info(files)$size == catalog$size
if (!pilot && !all(have)) stop("Incomplete hourly archives: ", paste(catalog$name[!have], collapse = ", "))
if (!any(have)) stop("No verified hourly archives")

candidates <- fread(file.path(processed_dir, "station_candidates.csv"),
                    colClasses = list(character = c("node_id", "monitor_id")))
station_ids <- unique(candidates[!is.na(monitor_id) & nzchar(monitor_id) & distance_km <= 10, monitor_id])
stopifnot(length(station_ids) > 0, all(grepl("^[0-9]{8}$", station_ids)))

fields <- data.table(
  file_code = c("01", "02", "03", "04", "05", "06", "10", "12", "21", "22", "23", "24", "25", "26", "42"),
  pollutant = c("SO2", "NO", "NO2", "NOX", "CO", "OX", "SPM", "PM25", "WD", "WS", "TEMP", "HUM", "SUN", "RAIN", "O3"),
  unit_expected = c("PPB", "PPB", "PPB", "PPB", "0.1PPM", "PPB", "UG/M3", "UG/M3", "16DIRC", "0.1M/S", "0.1'C", "%", "0.01MJ", "MM", "PPB"),
  unit = c("ppb", "ppb", "ppb", "ppb", "ppm", "ppb", "ug/m3", "ug/m3", "degree", "m/s", "degC", "percent", "MJ/m2", "mm/h", "ppb"),
  scale = c(1, 1, 1, 1, 0.1, 1, 1, 1, 1, 0.1, 0.1, 1, 0.01, 1, 1)
)

read_hourly_member <- function(path, member, spec) {
  conn <- unz(path, member, open = "rb")
  on.exit(close(conn))
  header <- iconv(readLines(conn, n = 1L, warn = FALSE), from = "CP932", to = "UTF-8")
  hour_labels <- sprintf("%02dh", seq_len(24L))
  stopifnot(length(header) == 1L, endsWith(header, paste(hour_labels, collapse = ",")))
  lines <- readLines(conn, warn = FALSE)
  lines <- lines[nchar(lines, type = "bytes") >= 14L & substr(lines, 6L, 13L) %chin% station_ids]
  if (!length(lines)) return(NULL)
  data <- fread(text = paste(lines, collapse = "\n"), header = FALSE, sep = ",",
                colClasses = list(character = 2:5), showProgress = FALSE)
  stopifnot(ncol(data) == 31L)
  setnames(data, c("fiscal_year", "station_id", "municipal_raw", "raw_item", "raw_unit",
                   "report_month", "report_day", hour_labels))
  data[, raw_unit := iconv(raw_unit, "CP932", "UTF-8")]
  stopifnot(all(data$fiscal_year == as.integer(substring(basename(path), 5L, 8L))))
  data[, calendar_year := fiscal_year + (report_month <= 3L)]
  data[, local_date := as.IDate(sprintf("%04d-%02d-%02d", calendar_year, report_month, report_day), "%Y-%m-%d")]
  padding <- data[is.na(local_date)]
  if (nrow(padding) && any(as.matrix(padding[, ..hour_labels]) != 9998L, na.rm = TRUE)) {
    stop("A non-calendar date has values beyond the official padding code: ", member)
  }
  data <- data[!is.na(local_date)]
  data <- melt(data, id.vars = c("station_id", "local_date", "fiscal_year", "raw_item", "raw_unit"),
               measure.vars = hour_labels, variable.name = "raw_report_hour", value.name = "raw_code",
               variable.factor = FALSE)
  data[, `:=`(raw_report_hour = as.integer(substr(raw_report_hour, 1L, 2L)),
             pollutant = spec$pollutant, unit = spec$unit, source_archive = basename(path))]
  data[, hour := raw_report_hour - 1L]
  unit_match <- gsub("\u2019", "'", data$raw_unit, fixed = TRUE) == spec$unit_expected
  scale_factor <- rep(spec$scale, nrow(data))
  if (spec$pollutant == "RAIN") {
    tenth_mm <- !is.na(data$raw_unit) & data$raw_unit == "0.1MM"
    unit_match[tenth_mm] <- TRUE
    scale_factor[tenth_mm] <- 0.1
  }
  data[, qa_flag := fcase(is.na(raw_code), "blank", raw_code == 9999L, "missing_9999",
                         raw_code == 9998L, "unmeasured_9998", raw_code == 9997L, "error_9997",
                         is.na(unit_match) | !unit_match, "unverified_unit",
                         default = "valid")]
  if (spec$pollutant %chin% c("SO2", "NO", "NO2", "NOX", "CO", "OX", "SPM", "PM25", "O3")) {
    data[qa_flag == "valid" & raw_code < 0L, qa_flag := "negative_pollutant"]
  }
  if (spec$pollutant == "WD") {
    data[qa_flag == "valid" & raw_code == 17L, qa_flag := "calm"]
    data[qa_flag == "valid" & !between(raw_code, 1L, 16L), qa_flag := "invalid_wind_direction"]
  }
  if (spec$pollutant == "HUM") {
    data[qa_flag == "valid" & !between(raw_code, 0L, 100L), qa_flag := "invalid_relative_humidity"]
  }
  if (spec$pollutant %chin% c("WS", "RAIN", "SUN")) {
    data[qa_flag == "valid" & raw_code < 0L, qa_flag := "negative_meteorology"]
  }
  data[, value := fifelse(qa_flag == "valid", raw_code * scale_factor, NA_real_)]
  if (spec$pollutant == "WD") data[qa_flag == "valid", value := (raw_code %% 16L) * 22.5]
  setcolorder(data, c("station_id", "local_date", "hour", "pollutant", "value", "qa_flag"))
  data
}

read_hourly_archive <- function(path) {
  members <- unzip(path, list = TRUE)$Name
  selected <- fields[match(sub(".*_([0-9]{2})[.]txt$", "\\1", members, useBytes = TRUE), file_code)]
  include <- grepl("j[0-9]{6}_[0-9]{2}[.]txt$", members, ignore.case = TRUE, useBytes = TRUE) & !is.na(selected$file_code)
  res <- rbindlist(Map(function(member, index) read_hourly_member(path, member, selected[index]),
                       members[include], which(include)))
  cat(basename(path), nrow(res), "station-pollutant hours after candidate/date filter\n")
  res
}

hourly <- rbindlist(lapply(files[have], read_hourly_archive))
keys <- c("station_id", "local_date", "hour", "pollutant")
duplicates <- duplicated(hourly, by = keys) | duplicated(hourly, by = keys, fromLast = TRUE)
output_suffix <- paste0(if (pilot) "_pilot" else "", if (length(year_arg)) paste0("_fy", year_arg) else "")
if (any(duplicates)) {
  duplicate_rows <- hourly[duplicates]
  fwrite(duplicate_rows, file.path(processed_dir, paste0("nies_duplicate_keys", output_suffix, ".csv")))
  # One reported valid instrument may coexist with a missing backup instrument.
  # Conflicting valid observations are retained in the audit and excluded from primary values.
  keep <- duplicate_rows[, {
    nonmissing <- which(qa_flag == "valid")
    if (length(unique(value[nonmissing])) > 1L) {
      out <- copy(.SD[1L])
      out[, `:=`(value = NA_real_, qa_flag = "conflicting_instruments")]
      out
    } else {
      .SD[if (length(nonmissing)) nonmissing[1L] else 1L]
    }
  }, by = keys]
  hourly <- rbindlist(list(hourly[!duplicates], keep), use.names = TRUE)
}
stopifnot(nrow(hourly) > 0L, !anyNA(hourly$local_date), !anyDuplicated(hourly, by = keys),
          range(hourly$hour) == c(0L, 23L), all(hourly$raw_report_hour == hourly$hour + 1L))
setorderv(hourly, keys)
qa <- hourly[, .(hour_records = .N, finite_value_hours = sum(is.finite(value))),
             by = .(station_id, fiscal_year, pollutant, raw_item, raw_unit, unit, qa_flag)]
fwrite(qa, file.path(processed_dir, paste0("nies_hourly_qa", output_suffix, ".csv")))
months <- hourly[, .(reported_hours = .N, valid_value_hours = sum(is.finite(value)),
                    calm_wind_hours = sum(qa_flag == "calm")),
                 by = .(station_id, fiscal_year, month = substring(local_date, 1L, 7L), pollutant)]
months[, month_start := as.IDate(paste0(month, "-01"))]
months[, theoretical_hours := 24L * as.integer(as.IDate(cut(month_start + 32L, breaks = "month")) - month_start)]
months[, `:=`(month_start = NULL,
             valid_value_rate = valid_value_hours / theoretical_hours,
             calm_or_valid_value_rate = (valid_value_hours + calm_wind_hours) / theoretical_hours)]
fwrite(months, file.path(processed_dir, paste0("nies_monthly_qc", output_suffix, ".csv")))
fwrite(fields, file.path(processed_dir, "nies_hourly_units.csv"))
fwrite(hourly[, .(candidate_monitors = uniqueN(station_id), reporting_dates = uniqueN(local_date),
                  station_hours = uniqueN(.SD, by = c("station_id", "local_date", "hour")),
                  station_pollutant_hour_rows = .N, finite_value_hours = sum(is.finite(value))),
              by = .(source_archive, fiscal_year), .SDcols = c("station_id", "local_date", "hour")],
       file.path(processed_dir, paste0("nies_ingest_summary", output_suffix, ".csv")))
target <- file.path(processed_dir, paste0("hourly_source", output_suffix, ".rds"))
saveRDS(hourly, paste0(target, ".part"), compress = "gzip")
stopifnot(file.rename(paste0(target, ".part"), target))
cat(nrow(hourly), "rows,", uniqueN(hourly$station_id), "candidate monitoring stations,",
    nrow(qa), "station-annual QA rows\n")
