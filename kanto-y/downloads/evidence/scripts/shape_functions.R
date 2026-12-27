# Unmodified model and block-bootstrap functions from 03_Diurnal_Pattern/run_A.R and 05_Integrated_Analysis/run_C.R.
fit_k <- function(mat, k, offset, starts = 14L) {
  set.seed(seed + offset)
  kmeans(mat, k, iter.max = 500L, nstart = starts, algorithm = "Lloyd")
}
scale_rows <- function(m) {
  d <- m - rowMeans(m)
  sd <- sqrt(rowSums(d^2) / (ncol(m) - 1L))
  d / sd
}
qtl <- function(v, p) unname(quantile(v, p))
run_shape <- function(p, pi) {
  w <- dcast(x[pollutant == p], station_id + local_date ~ hour, value.var = "value")
  for (hour_col in setdiff(as.character(0:23), names(w))) w[, (hour_col) := NA_real_]
  setorder(w, station_id, local_date)
  raw <- as.matrix(w[, as.character(0:23), with = FALSE])
  keep <- which(complete.cases(raw))
  keep <- keep[apply(raw[keep, , drop = FALSE], 1, function(z) diff(range(z))) > sqrt(.Machine$double.eps)]
  if (length(keep) < 35L) stop("Insufficient complete, varying days in ", p)
  meta <- days[w[keep, ..keys], on = keys, .(station_id, local_date, node_id, season, fiscal_year)]
  meta[, day_type := ifelse(as.POSIXlt(local_date)$wday %in% c(0L, 6L), "Weekend", "Weekday")]
  holidays <- fread(file.path(out, "japan_public_holidays.csv"))
  meta[local_date %in% date_key(holidays$local_date), day_type := "Public holiday"]
  raw <- raw[keep, , drop = FALSE]
  z <- scale_rows(raw)
  rows <- sample_by(meta, c("station_id", "season"), 22L, pi)
  d <- dist(z[rows, , drop = FALSE])
  ward <- hclust(d, "ward.D2")
  grid <- if (pilot) 2:4 else 2:7
  fits <- lapply(grid, function(k) fit_k(z, k, 100L * pi + k))
  scores <- rbindlist(lapply(seq_along(grid), function(i) {
    fit <- fits[[i]]
    k <- grid[i]
    others <- lapply(c(31L, 67L), function(s) fit_k(z, k, 100L * pi + k + s, 8L)$cluster)
    data.table(k = k, wss_fraction = fit$tot.withinss / fit$totss,
               silhouette = mean(cluster::silhouette(fit$cluster[rows], d)[, 3]),
               minimum_cluster_share = cluster_size(fit$cluster),
               seed_ari = median(vapply(others, function(other) ari(other, fit$cluster), 0)),
               ward_ari = ari(cutree(ward, k), fit$cluster[rows]), silhouette_n = length(rows))
  }))
  chord <- approx(c(1, max(grid)), c(1, tail(scores$wss_fraction, 1)), xout = grid)$y
  elbow <- grid[which.max(chord - scores$wss_fraction)]
  scores[, score := silhouette + .075 * fcoalesce(seed_ari, 0) + .025 / (1 + abs(k - elbow))]
  candidates <- scores[minimum_cluster_share >= .05]
  if (!nrow(candidates)) candidates <- scores
  k <- candidates[score >= max(score) - .01, min(k)]
  selected_k <- k
  scores[, c("chosen", "elbow_k", "pollutant") := .(selected_k == k, elbow, p)]
  fm <- fits[[match(k, grid)]]
  lab <- adjust_clusters(fm$cluster, max.col(fm$centers, ties.method = "first"))
  level_fit <- fit_k(raw, k, 1000L + pi)
  meta[, c("pollutant", "cluster", "raw_level_cluster", "daily_mean", "peak_value",
           "peak_hour", "peak_ties", "amplitude") := .(
    p, lab, adjust_clusters(level_fit$cluster, rowMeans(level_fit$centers)), rowMeans(raw),
    apply(raw, 1, max), max.col(raw, ties.method = "first") - 1L,
    rowSums(raw == apply(raw, 1, max)), apply(raw, 1, function(a) diff(range(a))))]
  month <- format(meta$local_date, "%Y-%m")
  month_id <- match(month, sort(unique(month)))
  blocks <- list(early_months = which(month_id <= max(month_id) / 4),
      late_months = which(month_id > 3 * max(month_id) / 4),
      station_block = which(meta$node_id %chin% study$stations$node_id[seq(1, nrow(study$stations), by = 4)]))
  stability <- rbindlist(lapply(seq_along(blocks), function(i) {
    test <- blocks[[i]]
    train <- setdiff(seq_len(nrow(z)), test)
    agree <- if (length(test) < 10L || length(train) < 30L) NA_real_ else {
      m <- fit_k(z[train, , drop = FALSE], k, 10000L + 50L * pi + i)
      ari(lab[test], nearest_center(z[test, , drop = FALSE], m$centers))
    }
    data.table(pollutant = p, block = names(blocks)[i], n = length(test), ari = agree)
  }))
  profiles <- rbindlist(lapply(sort(unique(lab)), function(g) rbindlist(lapply(0:23, function(h) {
    v <- raw[lab == g, h + 1L]
    data.table(pollutant = p, cluster = g, hour = h, n = length(v),
        center_z = mean(z[lab == g, h + 1L]), q10_z = qtl(z[lab == g, h + 1L], .1),
        q90_z = qtl(z[lab == g, h + 1L], .9), median = median(v), q10 = qtl(v, .1), q90 = qtl(v, .9))
  }))))
  lev <- rbindlist(lapply(sort(unique(meta$raw_level_cluster)), function(g) {
    u <- raw[meta$raw_level_cluster == g, , drop = FALSE]
    data.table(pollutant = p, cluster = g, hour = 0:23, value = colMeans(u), n = nrow(u))
  }))
  list(labels = meta, profiles = profiles, scores = scores, stability = stability, raw_profiles = lev)
}
v_stat <- function(tb) {
  tb <- tb[rowSums(tb) > 0, colSums(tb) > 0, drop = FALSE]
  if (nrow(tb) < 2L || ncol(tb) < 2L) return(NA_real_)
  expected <- outer(rowSums(tb), colSums(tb)) / sum(tb)
  sqrt(sum((tb - expected)^2 / expected) / (sum(tb) * min(dim(tb) - 1L)))
}
boot_v <- function(t) {
  # Whole-network fortnight resampling within each fiscal-year/season.
  tb <- table(t$cluster, t$B_cluster)
  t[, block := as.integer(local_date - min(local_date)) %/% 14L, by = .(fiscal_year, season)]
  b <- t[, .(n = .N), by = .(fiscal_year, season, block, cluster, B_cluster)]
  bb <- split(b, interaction(b$fiscal_year, b$season, drop = TRUE))
  to_vec <- function(a) {
    vv <- numeric(length(tb))
    i <- match(a$cluster, rownames(tb)) + (match(a$B_cluster, colnames(tb)) - 1L) * nrow(tb)
    vv[i] <- a$n
    vv
  }
  mats <- lapply(bb, function(q) vapply(split(q, q$block), to_vec, numeric(length(tb))))
  set.seed(seed + 88L)
  v <- replicate(250L, {
    counts <- Reduce("+", lapply(mats, function(m) rowSums(m[, sample.int(ncol(m), replace = TRUE), drop = FALSE])))
    v_stat(matrix(counts, nrow(tb)))
  })
  if (all(is.na(v))) c(NA_real_, NA_real_) else unname(quantile(v, c(.025, .975), na.rm = TRUE))
}
