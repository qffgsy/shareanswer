# 东海道线图册。配色灵感来自 JR 东日本。原分析数据不变，运行目录为 KANTO-Y 工程根目录。
if (.Platform$OS.type == "windows" && !l10n_info()$"UTF-8") invisible(Sys.setlocale("LC_CTYPE", ".UTF-8"))
source("scripts/common.R", encoding = "UTF-8")
suppressPackageStartupMessages(library(ggplot2))
source("_skill/r-earth-guardian/scripts/plots.R", encoding = "UTF-8")
a <- "03_Diurnal_Pattern"
b <- "04_Machine_Learning"
cd <- "05_Integrated_Analysis"
study <- readRDS(file.path(out, "study.rds"))
rd <- function(d, file) {
  path <- file.path(d, paste0(file, ".csv"))
  id <- intersect(names(fread(path, nrows = 0L)), c("station_id", "node_id", "monitor_id"))
  fread(path, colClasses = list(character = id))
}
themed <- file.path("12_课堂解读","plots","legacy")
dir.create(themed,recursive=TRUE,showWarnings=FALSE)
pal <- c("#007043", "#D45707", "#65320D", "#87AA40", "#FF9845", "#4C5D2D", "#937553")
jtseq <- c("#075333","#297E48","#7BB361","#C8D697","#FFE6BF","#FF9845","#C44B0A","#752908")
theme_set(earth_theme() + theme(plot.title = element_text(face = "bold", size = 16, colour = "#30201A"),
    plot.subtitle = element_text(size = 10, colour = "#674B3C"), plot.margin = margin(10, 16, 10, 12),
    panel.grid.major.y = element_line(colour = "#F0E9DC", linewidth = .25), axis.text = element_text(colour = "#544337"),
    strip.background = element_rect(fill = "#FFF0DE", colour = NA), strip.text = element_text(face = "bold"),
    plot.caption = element_text(size = 8)))
period <- paste0("NIES | Japanese FY ", paste(range(study$years), collapse = "–"), " | JST reporting bins")
save_fig <- function(p, stem, dat, w = 8.4, h = 5.1) {
  p <- p + labs(caption = period)
  fn <- file.path(themed, stem)
  ggsave(paste0(fn, ".png"), p, width = w, height = h, dpi = 300, device = ragg::agg_png, bg = "white")
  ggsave(paste0(fn, ".pdf"), p, width = w, height = h, device = grDevices::cairo_pdf)
  ggsave(paste0(fn, ".svg"), p, width = w, height = h, device = grDevices::svg)
  write_csv(dat, paste0(fn, "_source.csv"))
}
hh <- c(0, 4, 8, 12, 16, 20, 23)
keep <- study$stations[, .(monitor_id, node_id, rail_en)]
u <- merge(rd(out, "monthly_hourly_audit"), keep, by.x = "station_id", by.y = "monitor_id")
u <- u[pollutant %chin% study$features &
       month >= paste0(min(study$years), "-04") & month <= paste0(max(study$years) + 1L, "-03")]
u[, node := paste(node_id, rail_en)]
p <- ggplot(u, aes(month, reorder(node, -as.integer(node_id)), fill = valid_rate)) +
  geom_tile() + facet_wrap(~pollutant, ncol = 2) + scale_fill_gradientn(colours=c("#175431","#6FAC6B","#FFEDD6","#FF9845","#A93A05"),limits = c(0, 1), name = "Valid fraction") +
  scale_x_discrete(breaks = sort(unique(u$month))[seq(1, uniqueN(u$month), by = 6)]) +
  labs(title = "Hourly observation completeness", subtitle = "Selected general stations; denominator is all scheduled hours", x = NULL, y = NULL) +
  theme(axis.text.x = element_text(angle = 45, hjust = 1))
save_fig(p, "QA01_completeness", u, 10, 7.5)
al <- readRDS(file.path(a, "labels.rds"))
prof <- rd(a, "profiles")
lev <- rd(a, "raw_profiles")
for (poll in unique(prof$pollutant)) {
  z <- prof[pollutant == poll]
  z[, facet := paste0("Class ", cluster, " (n=", n, ")")]
  for (kind in c("shape", "observed")) {
    cc <- if (kind == "shape") c("center_z", "q10_z", "q90_z") else c("median", "q10", "q90")
    p <- ggplot(z, aes(hour, .data[[cc[1]]], colour = factor(cluster))) +
      geom_ribbon(aes(ymin = .data[[cc[2]]], ymax = .data[[cc[3]]], fill = factor(cluster)), alpha = .17, colour = NA) +
      geom_line(linewidth = .9) + facet_wrap(~facet, ncol = 3) + scale_x_continuous(breaks = hh) +
      scale_colour_manual(values = pal, guide = "none") + scale_fill_manual(values = pal, guide = "none") +
      labs(title = if (kind == "shape") paste(poll, "diurnal shapes") else paste(poll, "concentrations by shape class"),
        subtitle = "Complete varying station-days; bands show observed 10th–90th percentiles",
        x = "Hour bin (JST)", y = if (kind == "shape") "Within-day z-score" else paste0(poll, " (", units[poll], ")"))
    save_fig(p, paste0(if (kind == "shape") "A01_" else "A02_", poll, "_", kind), z)
  }
  z <- lev[pollutant == poll]
  p <- ggplot(z, aes(hour, value, colour = factor(cluster),linetype=factor(cluster))) + geom_line(linewidth = .95) + scale_linetype_manual(values=c("solid","42","13","4212","61","32","21"),name="Level class") +
    scale_x_continuous(breaks = hh) + scale_colour_manual(values = pal, name = "Level class") +
    labs(title = paste(poll, "clustering in original concentration space"), subtitle = "Arithmetic centers from a separate level-based fit",
      x = "Hour bin (JST)", y = paste0(poll, " (", units[poll], ")"))
  save_fig(p, paste0("A03_", poll, "_levels"), z)
}
s <- al[, .N, by = .(pollutant, season, cluster)]
s[, share := N / sum(N), by = .(pollutant, season)]
s[, season := factor(season, levels = season_levels)]
p <- ggplot(s, aes(season, share, fill = factor(cluster))) + geom_col(width = .7) + facet_wrap(~pollutant) +
  scale_fill_manual(values = pal, name = "Shape class") + scale_y_continuous(labels = scales::label_percent()) +
  labs(title = "Shape-class composition by season", subtitle = "Within each pollutant and season; all eligible station-days", x = NULL, y = "Share")
save_fig(p, "A04_season", s)
sta <- merge(al[, .N, by = .(pollutant, node_id, cluster)], keep, by = "node_id")
sta[, share := N / sum(N), by = .(pollutant, node_id)]
sta[, label := paste(node_id, rail_en)]
p <- ggplot(sta, aes(share, reorder(label, -as.integer(node_id)), fill = factor(cluster))) + geom_col() +
  facet_wrap(~pollutant) + scale_fill_manual(values = pal, name = "Shape class") +
  scale_x_continuous(labels = scales::label_percent()) + labs(title = "Shape composition by node", x = "Within-node share", y = NULL)
save_fig(p, "A05_sites", sta, 10.2, 6.4)
s <- melt(rd(a,"scores"), id.vars = c("k", "pollutant", "chosen"),
  measure.vars = c("wss_fraction", "silhouette", "seed_ari", "ward_ari"), variable.name = "metric")
p <- ggplot(s, aes(k, value, colour = pollutant,linetype=pollutant)) + geom_line() + geom_point(aes(size = chosen)) +
  scale_colour_manual(values = pal) + scale_size_manual(values = c(1.4, 3.2), guide = "none") + facet_wrap(~metric, scales = "free_y") +
  labs(title = "Selecting the number of diurnal shape classes", subtitle = "Larger dots indicate selected K", x = "K", y = NULL)
save_fig(p, "A06_model", s)
x <- rd("06_Figures","A07_date_hour_source")
g <- CJ(local_date = seq(min(x$local_date), max(x$local_date), by = "day"), hour = 0:23)
x <- x[g, on = c("local_date", "hour")]
p <- ggplot(x, aes(as.Date(local_date), hour, fill = value)) + geom_raster() +
  scale_fill_gradientn(colours=jtseq,na.value = "#D9DCE1", name = "Ox (ppb)") + scale_y_continuous(breaks = hh) +
  labs(title = "Observed Ox: date by hour at the junction", subtitle = "Node 12 (Ōmiya); gray denotes gaps", x = NULL, y = "Hour bin (JST)")
save_fig(p, "A07_date_hour", x, 9.5, 4.7)
ww <- file.path(a, "weather_daily.rds")
if (file.exists(ww)) {
  weather <- merge(al, readRDS(ww), by = c("station_id", "local_date"))[pollutant == "OX"]
  w <- melt(weather[, .(station_id, local_date, cluster, temperature, wind_speed)],
      id.vars = c("station_id", "local_date", "cluster"), variable.name = "metric", na.rm = TRUE)
  levels(w$metric) <- c("Daily temperature (°C)", "Daily wind speed (m/s)")
  p <- ggplot(w, aes(factor(cluster), value, fill = factor(cluster))) +
    geom_boxplot(outlier.alpha = .15) + facet_wrap(~metric, scales = "free_y") +
    scale_fill_manual(values = pal, guide = "none") +
    labs(title = "Weather across Ox shape classes", subtitle = "Station-days with at least 18 valid hours for each variable", x = "Ox class", y = NULL)
  if (nrow(w)) save_fig(p, "A08_weather", w)
  rose <- weather[!is.na(wind_sector), .N, by = .(cluster, wind_sector)]
  rose[, share := N / sum(N), by = cluster]
  rose[, wind_sector := factor(wind_sector, levels = c("N", "E", "S", "W"))]
  p <- ggplot(rose, aes(wind_sector, share, fill = factor(cluster))) +
    geom_col(width = .95) + coord_polar(start = -pi / 4) + facet_wrap(~cluster) +
    scale_fill_manual(values = pal, guide = "none") + scale_y_continuous(labels = scales::label_percent()) +
    labs(title = "Afternoon wind direction by Ox shape class",
      subtitle = "Frequency among resolved directions; calm and unresolved days excluded", x = NULL, y = NULL)
  if (nrow(rose)) save_fig(p, "A09_wind", rose)
}
pc <- rd(b, "pca_scores")
pv <- rd(b, "pca_variance")
pc[, label := ifelse(cluster == 0L, "Noise", paste("Class", cluster))]
pc_cols <- c(setNames(rep(pal,length.out=uniqueN(pc[label != "Noise", label])),sort(unique(pc[label != "Noise",label]))),
             Noise = "#A4ABB2")
p <- ggplot(pc, aes(PC1, PC2, colour = label)) + geom_point(alpha = .65, size = .9) +
  facet_wrap(~algorithm) + scale_colour_manual(values = pc_cols, name = NULL) +
  labs(title = "Three algorithms in a common PCA view", subtitle = paste0(nrow(pc[algorithm == "Kmeans"]),
       " identical benchmark station-days; PCA used for display"),
    x = paste0("PC1 (", pct(pv$variance[1]), ")"), y = paste0("PC2 (", pct(pv$variance[2]), ")"))
save_fig(p, "B01_comparison", pc, 10, 4.9)
s <- rd(b,"k_grid")
p <- ggplot(s, aes(k, silhouette, colour = algorithm,linetype=algorithm)) + geom_line() + geom_point(aes(shape = chosen), size = 2.7) +
  scale_colour_manual(values = pal) + labs(title = "K-means and Ward: shared K grid", x = "K", y = "Mean silhouette")
save_fig(p,"B02_k_grid",s)
s <- rd(b,"dbscan_knn")
p <- ggplot(s, aes(rank, distance, colour = factor(min_pts),linetype=factor(min_pts))) + geom_line()+scale_linetype_discrete(name="minPts") + scale_colour_manual(values = pal) +
  labs(title = "DBSCAN nearest-neighbor distances", subtitle = "Candidate eps levels are quantiles of each curve",
    x = "Sorted station-days", y = "Distance to minPts − 1 neighbor", colour = "minPts")
save_fig(p,"B03_knn",s)
s <- rd(b,"dbscan_grid")
p <- ggplot(s, aes(eps, noise, colour = factor(clusters))) + geom_line(aes(group = min_pts), colour = "#9FADB8") +
  geom_point(aes(shape = chosen), size = 3) + scale_colour_manual(values=grDevices::colorRampPalette(c("#005835","#72AA57","#FF9845","#B73B04","#55230B"))(uniqueN(s$clusters))) + facet_wrap(~min_pts, scales = "free_x") +
  scale_y_continuous(labels = scales::label_percent()) +
  labs(title = "DBSCAN sensitivity to eps and minPts", x = "eps", y = "Noise share", colour = "Clusters")
save_fig(p,"B04_dbscan_grid",s)
# Recreate the saved Ward tree directly from the published merge pairs and heights.
w_tree <- rd("06_Figures","B05_ward_source")
tree_order <- function(i) if(i<0) -i else c(tree_order(w_tree$left[i]), tree_order(w_tree$right[i]))
tree <- structure(list(merge=as.matrix(w_tree[,.(left,right)]),height=w_tree$merge_height,
  order=tree_order(nrow(w_tree)),method="ward.D2",dist.method="euclidean",call=quote(hclust(d,method="ward.D2"))), class="hclust")
stopifnot(identical(sort(tree$order),seq_len(nrow(w_tree)+1L)))
bm <- list(reference=rd(b,"reference_basis")$algorithm[1])
grDevices::png(file.path(themed,"B05_ward.png"), width=2180,height=1280,res=300)
plot(tree, labels=FALSE, hang=-1, col="#C55708", col.main="#30201A", col.axis="#654D36", main="Ward.D2 dendrogram", xlab="Benchmark station-days", sub=period)
invisible(dev.off())
for (ext in c("pdf", "svg")) {
  dev <- if (ext == "pdf") cairo_pdf else grDevices::svg
  dev(file.path(themed, paste0("B05_ward.",ext)), width=8.4,height=5)
  plot(tree, labels=FALSE, hang=-1, col="#C55708", col.main="#30201A", col.axis="#654D36", main="Ward.D2 dendrogram", xlab="Benchmark station-days", sub=period)
  invisible(dev.off())
}
write_csv(data.table(node=seq_len(nrow(tree$merge)), left=tree$merge[,1], right=tree$merge[,2], merge_height=tree$height),
          file.path(themed,"B05_ward_source.csv"))
s <- rd(b,"cluster_profiles")
s[, class := ifelse(cluster == 0, "Noise", paste("Class",cluster))]
p <- ggplot(s, aes(pollutant, class, fill = median_z)) + geom_tile(colour = "white") +
  geom_text(aes(label = sprintf("%.2f", median_z)), size = 3) + facet_wrap(~algorithm) +
  scale_fill_gradient2(low = "#82B792", mid = "#FFFFFF", high = "#FF9845", name = "Median z") +
  labs(title = "Pollutant fingerprints in benchmark clusters", subtitle = "Z-scores use the shared benchmark matrix", x = NULL, y = NULL)
save_fig(p,"B06_fingerprints",s,9.5,5)
s <- s[algorithm == bm$reference]
p <- ggplot(s, aes(factor(cluster), median, colour = factor(cluster))) +
  geom_pointrange(aes(ymin=q25,ymax=q75), linewidth=.6) + facet_wrap(~paste(pollutant,unit), scales="free_y") +
  scale_colour_manual(values=pal,guide="none") + labs(title=paste("Reference:",bm$reference),
    subtitle="Original concentrations: medians and interquartile ranges", x="Class (0 = noise)",y=NULL)
save_fig(p,"B07_reference",s)
s <- rd(cd,"association")
p <- ggplot(s, aes(factor(B_cluster), factor(cluster), fill = row_percent)) +
  geom_tile(colour = "white") + geom_text(aes(label = paste0(round(100 * row_percent), "%\n", n)), size = 3.15) +
  facet_wrap(~pollutant, scales = "free") +
  scale_fill_gradient(low = "#FFFAF0", high = "#FF9845", limits = c(0, 1), labels = scales::label_percent()) +
  labs(title = "Diurnal shapes × multi-pollutant patterns", subtitle = "Counts and within-shape shares on matched station-days",
    x = "B classes (0 = noise)", y = "A shape classes", fill = "Row share")
save_fig(p,"C01_association",s,10,5.4)
rh <- rd(cd,"route_hours")
rh[, season := factor(season, levels = season_levels)]
for (pol in unique(rh$pollutant)) for (br in c("northwest", "northeast")) {
  s <- rh[pollutant == pol & branch %chin% c("trunk", br)]
  lim <- range(rh[pollutant == pol, median])
  p <- ggplot(s, aes(hour, rail_geometry_km, colour = median)) +
    geom_point(shape = 15, size = 2.55) + facet_wrap(~season, ncol = 2) +
    scale_colour_gradientn(colours=jtseq,limits = lim, name = units[pol]) + scale_x_continuous(breaks = hh) +
    labs(title = paste(pol, "|", if (br == "northwest") "Takasaki branch" else "Utsunomiya branch"),
      subtitle = "Seasonal hourly medians; distances along the mapped conventional railway geometry",
      x = "Hour bin (JST)", y = "Distance from Odawara (km)")
  save_fig(p,paste0("C02_",pol,"_",br),s,8.5,6.2)
}
s <- rd(cd,"operational_sensitivity")[cohort=="typical_proxy"]
s[, label := ifelse(topic == "A", paste(pollutant, algorithm), paste(algorithm,
   ifelse(grepl("^all", sample_scope), "(full B)", "(benchmark)")))]
p <- ggplot(s, aes(ari, reorder(label, ari), colour = topic)) + geom_point(size = 3.2) +
  scale_colour_manual(values=pal,guide="none") +
  labs(title = "Clustering stability after operational flags are excluded",
    subtitle = "Refits compared on identical retained station-days; DBSCAN noise counts as a status",
    x = "Adjusted Rand index", y = NULL)
save_fig(p,"C03_operational",s,9,5.5)
