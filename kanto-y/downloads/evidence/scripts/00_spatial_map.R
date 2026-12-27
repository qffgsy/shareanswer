if (.Platform$OS.type == "windows" && !l10n_info()[["UTF-8"]]) {
  invisible(Sys.setlocale("LC_CTYPE", ".UTF-8"))
}
args <- commandArgs(trailingOnly = TRUE)
root <- if (length(args)) args[1] else "."
raw <- file.path(root, "01_Raw_Data", "spatial")
processed <- file.path(root, "02_Processed_Data")
figures <- file.path(root, "06_Figures")
dir.create(figures, recursive = TRUE, showWarnings = FALSE)
read <- function(name, colClasses = NA) read.csv(file.path(processed, name), colClasses = colClasses, fileEncoding = "UTF-8")
rail <- read("rail_nodes.csv", c(node_id = "character"))
route <- read("kanto_y_rail_geometry.csv")
candidates <- read("station_candidates.csv", c(node_id = "character", monitor_id = "character"))
main <- subset(rail, rail_role == "primary")
options <- subset(rail, rail_role == "alternate")
nearest <- subset(candidates, is.finite(distance_km) & station_type == "general")
nearest <- nearest[order(nearest$distance_km), ]
nearest <- nearest[!duplicated(nearest$node_id), ]
nearest <- nearest[order(nearest$node_id), ]
write.csv(nearest, file.path(processed, "nearest_general_reference.csv"), row.names = FALSE, fileEncoding = "UTF-8", na = "")

land_path <- file.path(raw, "ne_50m_admin_0_countries.geojson")
land <- NULL
if (file.exists(land_path) && file.size(land_path) > 500000L) {
  shp <- jsonlite::fromJSON(land_path, simplifyVector = FALSE)$features
  japan <- Filter(function(feature) feature$properties$ADM0_A3 == "JPN", shp)
  stopifnot(length(japan) == 1)
  jgeo <- japan[[1]]$geometry
  areas <- if (jgeo$type == "Polygon") list(jgeo$coordinates) else jgeo$coordinates
  land <- lapply(areas, function(region) matrix(unlist(region[[1L]]), ncol = 2L, byrow = TRUE))
}

# The visual uses a local equirectangular display around 36° N. Candidate
# admission uses the ellipsoidal WGS84 distances computed in 00_spatial.R.
xscale <- cos(36 * pi / 180) * 111.195
yscale <- 111.195
to_x <- function(lon) (lon - 139.5) * xscale
to_y <- function(lat) (lat - 35.9) * yscale
colors <- c(trunk = "#1F4C72", northwest = "#B85219", northeast = "#00775E")
labels <- data.frame(node_id = main$node_id,
  dx = c(-4, -8, -6, -6, 9, -7, 7, -7, 7, -7, 7, -6, -7, -7, -7, 7, 7, 7),
  dy = c(-4, 8, 16, -7, -1, 3, 4, 1, -3, 1, 4, -3, 4, 5, 1, -4, 3, 0))
font <- if (.Platform$OS.type == "windows") "Microsoft YaHei" else "sans"

draw <- function(selected = NULL) {
  is_final <- !is.null(selected)
  old <- par(mar = c(6.0, 4.0, 4.9, 1.1), family = font, xaxs = "i", yaxs = "i", bg = "white")
  on.exit(par(old))
  plot.new()
  plot.window(xlim = c(-61, 73), ylim = c(-79, 84), asp = 1)
  lim <- par("usr")
  rect(lim[1L], lim[3L], lim[2L], lim[4L], border = NA, col = if (length(land)) "#EBF3F8" else "#F7FAFC")
  for (poly in land) polygon(to_x(poly[, 1]), to_y(poly[, 2]), col = "#F9F7EF", border = "#C1C8C6", lwd = 0.7)
  for (d in seq(139, 140, 0.25)) abline(v = to_x(d), col = "#DCE5EC", lwd = 0.8)
  for (d in seq(35.25, 36.5, 0.25)) abline(h = to_y(d), col = "#DCE5EC", lwd = 0.8)
  symbols(to_x(main$rail_lon), to_y(main$rail_lat), circles = rep(10, nrow(main)), inches = FALSE,
          add = TRUE, fg = "#7591A675", bg = NA, lwd = 0.7)
  symbols(to_x(main$rail_lon), to_y(main$rail_lat), circles = rep(5, nrow(main)), inches = FALSE,
          add = TRUE, fg = "#7591A6A0", bg = NA, lwd = 0.8)
  for (radius in c(5, 10)) {
    symbols(to_x(options$rail_lon), to_y(options$rail_lat), circles = rep(radius, nrow(options)), inches = FALSE,
            add = TRUE, fg = "#71569770", bg = NA, lty = 2, lwd = 0.7)
  }
  for (seg in split(route, interaction(route$branch, route$leg))) {
    lines(to_x(seg$rail_lon), to_y(seg$rail_lat), col = colors[seg$branch[1]], lwd = 3.0)
  }
  unique_monitors <- candidates[!duplicated(candidates$monitor_id) & is.finite(candidates$monitor_lat), ]
  road <- subset(unique_monitors, station_type == "road")
  general <- subset(unique_monitors, station_type == "general")
  points(to_x(road$monitor_lon), to_y(road$monitor_lat), col = "#8D5154A0", pch = 2, cex = 0.55)
  points(to_x(general$monitor_lon), to_y(general$monitor_lat), col = "#586B7EA0", pch = 20, cex = 0.65)
  if (is_final && nrow(selected)) {
    segments(to_x(selected$rail_lon), to_y(selected$rail_lat), to_x(selected$monitor_lon), to_y(selected$monitor_lat),
             col = "#08726F", lty = 2, lwd = 1.2)
    points(to_x(selected$monitor_lon), to_y(selected$monitor_lat), col = "#064E4B", bg = "#9BE2CB", pch = 22, cex = 1.0)
  }
  chosen_reference <- if (is_final) paste(selected$node_id, selected$rail_station) else character()
  shown <- if (is_final) paste(main$node_id, main$rail_station) %in% chosen_reference | main$node_id %in% selected$node_id else rep(TRUE, nrow(main))
  points(to_x(main$rail_lon), to_y(main$rail_lat), bg = ifelse(shown, "white", "#F2A8A6"), col = "#1C344C", pch = 21, cex = 0.86, lwd = 1.3)
  points(to_x(options$rail_lon), to_y(options$rail_lat), col = "#563A7C", bg = "white", pch = 23, cex = 0.75)
  text(to_x(options$rail_lon[1]) - 2, to_y(options$rail_lat[1]) + 2,
       paste(options$rail_station[1], options$rail_en[1]), col = "#563A7C", cex = 0.57, adj = c(1, 0.5))
  text(to_x(options$rail_lon[2]) + 4, to_y(options$rail_lat[2]) + 4,
       paste(options$rail_station[2], options$rail_en[2]), col = "#563A7C", cex = 0.57, adj = c(0, 0.5))
  omiya <- main$node_id == "12"
  points(to_x(main$rail_lon[omiya]), to_y(main$rail_lat[omiya]), bg = if (shown[omiya]) "#F9D97E" else "#F2A8A6", col = "#16314A", pch = 21, cex = 1.20, lwd = 1.5)
  tx <- to_x(main$rail_lon) + labels$dx
  ty <- to_y(main$rail_lat) + labels$dy
  segments(to_x(main$rail_lon), to_y(main$rail_lat), tx, ty, col = "#7A8790", lwd = 0.7)
  west_labels <- labels$dx < 0
  label_names <- paste(main$rail_station, main$rail_en)
  text(tx[west_labels], ty[west_labels], label_names[west_labels], cex = 0.72, col = "#1D3142", adj = c(1.05, 0.5))
  text(tx[!west_labels], ty[!west_labels], label_names[!west_labels], cex = 0.72, col = "#1D3142", adj = c(-0.05, 0.5))
  if (length(land)) {
    text(to_x(139.89), to_y(35.47), "東京湾  Tokyo Bay", cex = 0.72, col = "#54748D")
    text(to_x(139.53), to_y(35.25), "相模湾  Sagami Bay", cex = 0.72, col = "#54748D")
  }
  arrows(74, 63, 74, 75, length = 0.10, lwd = 1.1, col = "#17334B")
  text(74, 78, "N", cex = 0.78, col = "#17334B")
  segments(-67, -69, -47, -69, lwd = 2, col = "#243947")
  segments(c(-67, -47), -70, c(-67, -47), -68, lwd = 1, col = "#243947")
  text(-57, -65, "20 km", cex = 0.69, col = "#243947")
  axis(1, at = to_x(seq(139, 140, 0.25)), labels = paste0(seq(139, 140, 0.25), "°E"), cex.axis = 0.7, col.axis = "#536A7D", tck = -0.012)
  axis(2, at = to_y(seq(35.25, 36.5, 0.25)), labels = paste0(seq(35.25, 36.5, 0.25), "°N"), cex.axis = 0.7, col.axis = "#536A7D", las = 1, tck = -0.012)
  box(col = "#A7B7C3")
  title("KANTO-Y  |  关东平原 Y 形铁路研究样带", line = 2.78, cex.main = 1.34, adj = 0, col.main = "#142D44")
  subtitle <- if (is_final) sprintf("共同有效测定局 %d / 18 节点（经小时数据审计）", length(unique(selected$node_id))) else "固定 18 个铁路节点｜一般局地理覆盖 18 / 18（5 km）"
  mtext(subtitle, side = 3, line = 0.99, cex = 0.85, adj = 0, col = "#475D71")
  legend("topleft", inset = c(0.015, 0.020), legend = c("湘南—大宫 共用主轴", "高崎方向", "宇都宫方向", "5 / 10 km 参考范围", "替代参考范围"),
         col = c(unname(colors), "#7591A6", "#715697"), lty = c(1, 1, 1, 1, 2), lwd = c(3, 3, 3, 0.8, 0.8), cex = 0.79,
         bg = "white", box.col = "#B5C0C9", seg.len = 1.4, x.intersp = 0.62)
  legend("bottomright", inset = c(0.015, 0.020), legend = c("铁路节点", "替代车站", "一般局候选", "自排局（单列）", if (is_final) c("最终一般局", "共同数据缺失节点")),
         pch = c(21, 23, 20, 2, if (is_final) c(22, 21)), pt.bg = c("white", "white", NA, NA, if (is_final) c("#9BE2CB", "#F2A8A6")),
         col = c("#233E54", "#563A7C", "#586B7E", "#8D5154", if (is_final) c("#064E4B", "#1C344C")), pt.cex = c(0.9, 0.9, 0.85, 0.8, if (is_final) c(0.9, 0.9)),
         bg = "white", box.col = "#B5C0C9", cex = 0.75, y.intersp = 0.95)
  mtext("数据取自日本国土交通省 国土数値情報 N02（2024）与国立环境研究所测定局属性（2022–2024 财政年度）",
        side = 1, line = 3.45, adj = 0, cex = 0.72, col = "#475D71")
  mtext(paste("铁路是空间取样参照。候选局的站型和位置源于 NIES 属性登记。", if (length(land)) "底图采用 Natural Earth 1∶5000 万数据。"),
        side = 1, line = 4.61, adj = 0, cex = 0.72, col = "#475D71")
}

export <- function(stem, selected = NULL) {
  ragg::agg_png(file.path(figures, paste0(stem, ".png")), width = 8.7, height = 9.7, units = "in", res = 300)
  draw(selected)
  dev.off()
  if (capabilities("cairo")) {
    cairo_pdf(file.path(figures, paste0(stem, ".pdf")), width = 8.7, height = 9.7, family = font)
    draw(selected)
    dev.off()
    svg(file.path(figures, paste0(stem, ".svg")), width = 8.7, height = 9.7, family = font)
    draw(selected)
    dev.off()
  }
}
export("M0_Y_corridor")
if (file.exists(file.path(processed, "station_audit.csv"))) {
  audit <- read("station_audit.csv", c(node_id = "character", monitor_id = "character"))
  if (all(c("chosen", "monitor_lon", "monitor_lat", "rail_lon", "rail_lat") %in% names(audit))) {
    selection <- subset(audit, tolower(as.character(chosen)) %in% c("true", "1", "yes"))
    export("M0_Y_corridor_audited", selection)
  }
}
