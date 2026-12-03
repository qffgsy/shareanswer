root <- "."
if (.Platform$OS.type == "windows" && !l10n_info()$"UTF-8") invisible(Sys.setlocale("LC_CTYPE", ".UTF-8"))

verify_one_row <- function(data, keys) {
  stopifnot(all(keys %in% names(data)))
  stopifnot(!anyNA(data[keys]), !anyDuplicated(data[keys]))
  invisible(TRUE)
}

coverage_from_candidates <- function(candidates, radius_km) {
  stopifnot(length(radius_km) == 1L, radius_km %in% c(5, 10))
  stopifnot(all(c("node_id", "station_type", "distance_km") %in% names(candidates)))
  eligible <- subset(candidates, station_type == "general" & distance_km <= radius_km)
  ids <- sort(unique(eligible$node_id))
  data.frame(radius_km, nodes = length(ids), denominator = 18L,
             coverage = length(ids) / 18L, node_ids = paste(ids, collapse = ", "))
}

diurnal_shape <- function(hour, value) {
  stopifnot(length(hour) == length(value), !anyDuplicated(hour))
  order_hour <- order(hour)
  if (!identical(as.integer(hour[order_hour]), 0:23)) return(NULL)
  sequence <- value[order_hour]
  if (any(!is.finite(sequence)) || diff(range(sequence)) <= sqrt(.Machine$double.eps)) return(NULL)
  data.frame(hour = 0:23, concentration = sequence, shape = as.numeric(scale(sequence)))
}

prepare_clusters <- function(analysis, features) {
  fields <- paste0("daily_mean_", features)
  stopifnot(all(c("B", fields) %in% names(analysis)))
  verify_one_row(analysis, c("station_id", "local_date"))
  included <- which(analysis$B %in% TRUE)
  raw <- as.matrix(analysis[included, fields, drop = FALSE])
  stopifnot(nrow(raw) >= 3L, all(is.finite(raw)), all(apply(raw, 2L, sd) > 0))
  list(raw = raw, z = scale(raw), keys = analysis[included, c("station_id", "local_date")])
}

summarize_link <- function(a, b) {
  keys <- c("station_id", "local_date")
  verify_one_row(a, keys)
  verify_one_row(b, keys)
  joined <- merge(a[c(keys, "cluster_A")], b[c(keys, "cluster_B")], by = keys)
  ct <- table(joined$cluster_A, joined$cluster_B)
  list(n_A = nrow(a), n_B = nrow(b), n_AB = nrow(joined), count = ct,
       row_fraction = if (length(ct)) prop.table(ct, margin = 1L) else ct)
}

fpath <- file.path(root, "02_Processed_Data", "station_candidates.csv")
if (file.exists(fpath)) {
  candidates <- read.csv(fpath, colClasses = c(node_id = "character"), encoding = "UTF-8")
  print(rbind(coverage_from_candidates(candidates, 5), coverage_from_candidates(candidates, 10)), row.names = FALSE)
} else {
  message("地理候选表尚未生成。先运行科研工程的空间审计步骤。")
}

fpath <- file.path(root, "02_Processed_Data", "daily_analysis.csv")
study_path <- file.path(root, "02_Processed_Data", "study.rds")
if (file.exists(fpath) && file.exists(study_path)) {
  study <- readRDS(study_path)
  daily <- read.csv(fpath, colClasses = c(station_id = "character", node_id = "character"), fileEncoding = "UTF-8-BOM")
  verify_one_row(daily, c("station_id", "local_date"))
  print(with(daily, table(A, B, useNA = "ifany")))
  if (isTRUE(study$pass)) {
    vectors <- prepare_clusters(daily, study$features)
    print(head(cbind(mean_scaled = colMeans(vectors$z), sd_scaled = apply(vectors$z, 2, sd))))
  } else {
    message("共同覆盖未达项目门槛。练习报告 A/B 日样本交集，等待通过后再复算聚类特征。")
  }
}

a_path <- file.path(root, "03_Diurnal_Pattern", "labels.csv")
b_path <- file.path(root, "04_Machine_Learning", "reference_labels.csv")
hourly_path <- file.path(root, "02_Processed_Data", "hourly_analysis.rds")
if (file.exists(a_path)) {
  a_labels <- read.csv(a_path, colClasses = c(station_id = "character"), fileEncoding = "UTF-8-BOM")
  if (nrow(a_labels) && file.exists(hourly_path)) {
    example <- a_labels[1L, ]
    hourly <- readRDS(hourly_path)
    wanted <- which(hourly$station_id == example$station_id &
                    as.Date(hourly$local_date) == as.Date(example$local_date) &
                    hourly$pollutant == example$pollutant)
    original <- diurnal_shape(hourly$hour[wanted], hourly$value[wanted])
    shifted <- diurnal_shape(hourly$hour[wanted], hourly$value[wanted] + 10)
    stopifnot(!is.null(original), isTRUE(all.equal(original$shape, shifted$shape)))
    print(example[c("station_id", "local_date", "pollutant")], row.names = FALSE)
    print(head(original, 4L), row.names = FALSE)
  }
  if (nrow(a_labels) && file.exists(b_path)) {
    a <- subset(a_labels, pollutant == a_labels$pollutant[1L])
    b <- read.csv(b_path, colClasses = c(station_id = "character"), fileEncoding = "UTF-8-BOM")
    a$cluster_A <- a$cluster
    b$cluster_B <- b$B_cluster
    print(summarize_link(a, b)[c("n_A", "n_B", "n_AB", "row_fraction")])
  }
}

operation_path <- file.path(root, "02_Processed_Data", "operation_station_days.csv")
daily_path <- file.path(root, "02_Processed_Data", "daily_analysis.csv")
comparison_path <- file.path(root, "05_Integrated_Analysis", "operational_sensitivity.csv")

if (file.exists(operation_path) && file.exists(daily_path)) {
  flags <- read.csv(operation_path, colClasses = c(node_id = "character"), fileEncoding = "UTF-8-BOM")
  eligible <- read.csv(daily_path, colClasses = c(node_id = "character"), fileEncoding = "UTF-8-BOM")
  op_keys <- c("node_id", "local_date")
  verify_one_row(flags, op_keys)
  verify_one_row(eligible, op_keys)
  op_columns <- c(op_keys, "holiday_flag", "traffic_flag", "production_transition", "typical_proxy")
  audited <- merge(eligible[eligible$AB %in% TRUE, op_keys], flags[op_columns], by = op_keys, all.x = TRUE)
  stopifnot(!anyNA(audited[op_columns]), all(audited$typical_proxy ==
    !(audited$holiday_flag | audited$traffic_flag | audited$production_transition)))
  print(data.frame(eligible_station_days = nrow(audited),
                   typical_proxy_station_days = sum(audited$typical_proxy),
                   removed_station_days = sum(!audited$typical_proxy)), row.names = FALSE)
}

if (file.exists(comparison_path)) {
  comparison <- read.csv(comparison_path, fileEncoding = "UTF-8-BOM")
  model <- subset(comparison, cohort == "typical_proxy_narrow" & topic == "B")
  print(model[c("algorithm", "sample_scope", "cohort_n", "ari", "ari_no_noise")], row.names = FALSE)
}

