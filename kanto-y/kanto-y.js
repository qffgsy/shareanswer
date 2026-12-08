(() => {
  'use strict';
  const data = window.KantoY;
  const byId = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const validNumber = value => value !== '' && value != null && Number.isFinite(Number(value));
  const branchLabel = { trunk: '共用主轴', northwest: '高崎方向', northeast: '宇都宫方向' };
  const typeLabel = { general: '一般局', road: '自排局' };
  const nodeKey = value => String(value ?? '').padStart(2, '0');
  const nodeName = row => row.node_zh || row.node_name_zh || row.rail_station || row.node_id;
  const selected = value => /^(true|1|yes|chosen|selected)$/i.test(value || '');
  const assetURL = asset => asset.url.split('/').map(encodeURIComponent).join('/');
  const primary = (data?.rail || []).filter(row => !/alt/i.test(row.rail_role));
  const fallback = text => `<p class="ky-note">${esc(text)}</p>`;

  function table(caption, columns, rows) {
    if (!rows.length) return fallback('当前筛选没有可列出的条目。');
    const label = esc(caption);
    const heading = columns.map(([, title]) => `<th scope="col">${esc(title)}</th>`).join('');
    const body = rows.map(row => `<tr>${columns.map(([key, , width], index) => {
      const val = esc(row[key] === '' || row[key] == null ? '—' : row[key]);
      const tag = index ? 'td' : 'th';
      return `<${tag}${index ? '' : ' scope="row"'}${width ? ' class="ky-wrap"' : ''}>${val}</${tag}>`;
    }).join('')}</tr>`).join('');
    return `<div class="study-table-region" tabindex="0" aria-label="${label}，可横向滚动" role="region"><table class="study-table"><caption>${label}</caption><thead><tr>${heading}</tr></thead><tbody>${body}</tbody></table></div>`;
  }

  const tableLabels = {
    metric: '覆盖指标', type: '指标类型', distance_km: '距离（km）', threshold_km: '距离上限（km）', max_km: '距离上限（km）',
    denominator: '固定分母', numerator: '纳入节点数', n_nodes: '纳入节点数', n: '数量', nodes: '纳入节点数',
    coverage: '覆盖比例', coverage_pct: '覆盖率（%）', period: '观测期', scenario: '分析口径', branch: '方向', stage: '审计阶段', radius_km: '距离上限（km）', rate: '覆盖率',
    trunk: '共用主轴', northwest: '高崎方向', northeast: '宇都宫方向', reason: '依据', label: '覆盖指标',
    geographic: '地理候选', effective: '有效数据', common: 'A/B 共同', status: '审计状态', years: '财政年度', omiya: '覆盖大宫', geography_ok: '满足地理门槛',
    node_id: '节点', scheduled_dates: '理论节点日', holidays: '法定假日', traffic_dates: '相关交通事件日', production_transition_dates: '生产转换窗', typical_proxy_dates: '普通运行代理日',
    topic: '专题', pollutant: '污染物', algorithm: '算法', cohort: '对照子集', sample_scope: '样本范围', full_n: '全部合格样本', cohort_n: '子集样本',
    full_clusters: '全样本类数', cohort_clusters: '子集类数', cohort_noise: '子集噪声率', ari: 'ARI（含噪声标记）', ari_no_noise: 'ARI（两边均分群）',
  };
  const rawColumns = rows => [...new Set(rows.flatMap(Object.keys))].map(key => [key, tableLabels[key] || key]);
  function coverageTable() {
    if (!data.coverage.length) {
      const rows = data.geography.map(row => ({ ...row, geographic_rate: `${(Number(row.geographic_rate) * 100).toFixed(1)}%` }));
      if (!rows.length) return fallback('当前构建尚未取得正式覆盖率表。');
      const fields = [['distance_limit_km', '距离上限（km）'], ['fixed_denominator', '固定分母'], ['geographic_n', '地理候选节点'], ['geographic_rate', '地理覆盖率'], ['trunk_n', '共用主轴'], ['northwest_n', '高崎方向'], ['northeast_n', '宇都宫方向']];
      return table('一般局地理候选覆盖', fields, rows);
    }
    const stages = { geographic: '地理候选', effective_hourly: '有效小时', AB_common: 'A/B 共同' };
    const rows = data.coverage.map(source => {
      const row = { ...source };
      if ('stage' in row) row.stage = stages[row.stage] || row.stage;
      if (validNumber(row.rate)) row.rate = `${(Number(row.rate) * 100).toFixed(1)}%`;
      for (const key of ['omiya', 'geography_ok']) {
        if (/^(true|false)$/i.test(row[key] || '')) row[key] = selected(row[key]) ? '是' : '否';
      }
      return row;
    });
    return table('正式覆盖率审计', rawColumns(rows), rows);
  }
  function overview() {
    if (!byId('overview-coverage')) return;
    byId('overview-coverage').innerHTML = coverageTable();
    const topics = data.assets.filter(asset => asset.type === 'figures' && asset.group);
    byId('overview-status').textContent = data.coverage.length ?
      (topics.length ? '本页列出 R 工程本次构建提供的审计和分析成果。覆盖率的适用期及口径见表。' : '本页已接入正式覆盖率审计。专题页显示当前构建可提供的分析材料。') :
      (data.geography.length ? '地理候选覆盖已核对。此构建尚未接入有效小时和两专题共同覆盖统计。' : '固定研究节点为 18 个。目前此构建尚未接入正式站点覆盖统计，站点图中的地理候选需继续核对小时记录。');
    if (data.design) {
      const design = data.design;
      const pollutants = design.pollutants.split('/').map(name => pollutantNames[name] || name).join('、');
      const pass = Number(design.ab_nodes) >= 12 && selected(design.geography_ok);
      const status = pass ? '达到主研究的共同覆盖与地理门槛' : '当前口径未通过主研究覆盖门槛';
      const description = [`审计选定 ${design.years.split('/').join('、')} 财政年度，B 共同特征为 ${pollutants}，共 ${design.ab_nodes}/18 个 A/B 共同节点，${status}。`];
      const joint5 = data.coverage.find(row => row.stage === 'AB_common' && Number(row.radius_km) === 5);
      if (joint5 && Number(joint5.nodes) < Number(design.ab_nodes)) {
        description.push(`限制在 5 km 时，共同覆盖为 ${joint5.nodes}/18，高崎方向 ${joint5.northwest} 个。`);
      }
      const includingPM = (data.scenarios || []).find(row => row.years === design.years && row.pollutants === 'OX/NO2/PM25/SPM');
      if (includingPM && Number(includingPM.ab_nodes) < Number(design.ab_nodes)) {
        description.push(`将 PM₂.₅ 加入共同特征后，共同覆盖为 ${includingPM.ab_nodes}/18。`);
      }
      byId('overview-study').textContent = description.join('');
      byId('overview-study').hidden = false;
    }
    const officialMap = data.assets.find(asset => asset.type === 'map' && /audited.*\.png$/i.test(asset.file)) || data.assets.find(asset => asset.type === 'map' && /\.png$/i.test(asset.file));
    const img = officialMap ? assetURL(officialMap) : (data.suppliedFigure ? 'assets/supplied-y.svg' : '');
    byId('overview-map').innerHTML = img ? `<figure class="ky-graphic"><a href="${img}"><img src="${img}" alt="KANTO-Y 审计地图，显示共用主轴、两条北部支线、铁路节点及纳入的测定局"></a><figcaption>${officialMap ? '小组绘制的 Y 形样带与测定局审计图。配对与纳入状态可在地图页逐站查阅。' : '项目提供的节点关系示意图，节点间距为示意。'}</figcaption></figure>` : fallback('当前构建没有可显示的地图。');
    const points = [];
    const shapes = data.results.A;
    if (shapes.length) {
      const groups = [...new Set(shapes.map(row => row.pollutant))];
      const best = groups.map(pollutant => {
        const classes = shapes.filter(row => row.pollutant === pollutant);
        const total = classes.reduce((n, row) => n + Number(row.n), 0).toLocaleString('zh-CN');
        return `${esc(pollutantNames[pollutant] || pollutant)} ${classes.length} 类（日曲线 ${total} 条）`;
      });
      points.push(`专题 A 识别的标准化形态包括 ${best.join('、')}。 <a href="diurnal.html">查看原单位浓度与峰时</a>`);
    }
    const chosen = data.results.B.find(row => selected(row.reference));
    if (chosen) {
      const name = ({ Kmeans: 'K-means', Ward: 'Ward.D2' })[chosen.algorithm] || chosen.algorithm;
      points.push(`专题 B 在同一批 ${Number(chosen.n).toLocaleString('zh-CN')} 个站点日上比较三算法，综合研究以 ${esc(name)} 为参照。 <a href="machine-learning.html">查看三算法评价</a>`);
    }
    if (data.results.C.length) {
      const values = data.results.C.filter(row => validNumber(row.v)).map(row => `${esc(pollutantNames[row.pollutant] || row.pollutant)} ${Number(row.v).toFixed(3)}`);
      if (values.length) points.push(`匹配站点日后，Cramér’s V 为 ${values.join('、')}。 <a href="integrated.html">查看共同样本量与分块区间</a>`);
    }
    if (points.length) {
      byId('overview-result-list').innerHTML = points.map(point => `<li>${point}</li>`).join('');
      byId('overview-results').hidden = false;
    }
  }

  function marker(x, y, row, isRoad, isChosen) {
    const shape = isRoad ? [[x, y - 5], [x - 5, y + 4], [x + 5, y + 4]] : [[x, y - 5], [x + 5, y], [x, y + 5], [x - 5, y]];
    const pointString = shape.map(pt => pt.join(',')).join(' ');
    const classes = `${isRoad ? 'ky-road' : 'ky-monitor'}${isChosen ? ' ky-selected' : ''}`;
    const title = `${row.monitor_name || row.monitor_id} ${typeLabel[row.station_type] || row.station_type}`;
    return `<polygon class="${classes}" points="${pointString}"><title>${esc(title)}</title></polygon>`;
  }

  function interactiveMap() {
    const view = byId('interactive-map');
    if (!view) return;
    const filtered = primary.filter(row => validNumber(row.rail_lat) && validNumber(row.rail_lon));
    if (!filtered.length) {
      view.innerHTML = data.suppliedFigure ? '<figure class="ky-graphic"><img src="assets/supplied-y.svg" alt="18 个节点的共用主轴和北部两支线关系示意"><figcaption>项目提供的节点关系示意图。当前构建尚无可交互铁路坐标。</figcaption></figure>' : fallback('当前构建尚无经核对的铁路节点坐标。');
      return;
    }
    const railLines = data.lines.flatMap(feature => {
      const { type, coordinates } = feature.geometry || {};
      if (!coordinates) return [];
      const lines = type === 'LineString' ? [coordinates] : (type === 'MultiLineString' ? (Array.isArray(coordinates) ? coordinates : Object.values(coordinates)) : []);
      return lines.map(points => ({ points, branch: feature.properties?.branch || 'trunk' }));
    });
    const projectPair = ([longitude, latitude]) => [Number(longitude) * 0.805, Number(latitude)];
    const rawXY = [...filtered.map(row => [row.rail_lon, row.rail_lat]), ...railLines.flatMap(line => line.points)];
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const coord of rawXY) {
      const [x, y] = projectPair(coord);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    const baseWidth = 600, baseHeight = 580;
    const scale = Math.min((baseWidth - 135) / (maxX - minX), (baseHeight - 85) / (maxY - minY));
    const xOffset = (baseWidth - (maxX - minX) * scale) / 2;
    const yOffset = (baseHeight - (maxY - minY) * scale) / 2;
    const position = (x, y) => {
      const [px, py] = projectPair([x, y]);
      return [Number((xOffset + (px - minX) * scale).toFixed(1)), Number((baseHeight - yOffset - (py - minY) * scale).toFixed(1))];
    };
    const form = byId('map-filter'), nodeSelect = byId('node');
    const branchSelect = byId('branch'), typeSelect = byId('station-type');
    const reset = byId('map-reset'), summary = byId('paired-monitor-summary');
    const nodesByKey = new Map(filtered.map(row => [nodeKey(row.node_id), row]));
    const audited = data.audit.filter(row => row.monitor_id && selected(row.chosen));
    const stationRows = [...audited, ...data.candidates];
    const latestByGroup = new Map();
    for (const row of stationRows) {
      const id = [nodeKey(row.node_id), row.station_type].join('/');
      if (!latestByGroup.has(id)) latestByGroup.set(id, row);
    }
    const present = [...latestByGroup.values()];

    function selectionURL(node = nodeSelect.value, branch = branchSelect.value, type = typeSelect.value) {
      const url = new URL(window.location.href);
      for (const [key, value] of [['node', node], ['branch', node ? '' : branch], ['type', type]]) {
        if (value) url.searchParams.set(key, value);
        else url.searchParams.delete(key);
      }
      return url;
    }

    function reportSelection(rail, matching) {
      if (!summary) return;
      summary.hidden = !rail;
      if (!rail) {
        summary.replaceChildren();
        return;
      }
      const paired = matching.find(row => selected(row.chosen));
      const heading = `<h3 id="paired-monitor-title">${esc(nodeName(rail))}｜测定局配对</h3>`;
      const distance = row => validNumber(row.distance_km) ? `${Number(row.distance_km).toFixed(2)} km` : '距离未记载';
      const name = row => `<strong>${esc(row.monitor_name)}</strong>（${esc(row.monitor_id)}）`;
      if (!paired) {
        const candidate = matching[0];
        summary.innerHTML = heading + (candidate
          ? `<p>${name(candidate)}为${esc(typeLabel[candidate.station_type] || candidate.station_type)}地理候选，距参考站 ${esc(candidate.rail_station || rail.rail_station)} ${distance(candidate)}。该局未标为正式配对。</p>`
          : '<p>当前筛选没有该节点的测定局记录。</p>');
        return;
      }
      const years = String(paired.available_years || '').split(/[;/]/).filter(Boolean).map(esc).join('、');
      const details = [['A_valid_days', 'A 有效日'], ['B_valid_days', 'B 有效日'], ['AB_overlap_days', 'A/B 共同有效日']]
        .filter(([key]) => validNumber(paired[key]))
        .map(([key, label]) => `${label} ${Number(paired[key]).toLocaleString('zh-CN')}`).join(' · ');
      const closer = data.candidates.filter(row =>
        nodeKey(row.node_id) === nodeKey(rail.node_id) && row.station_type === 'general' &&
        row.rail_station === paired.rail_station && validNumber(row.distance_km) &&
        Number(row.distance_km) < Number(paired.distance_km))
        .sort((a, b) => Number(a.distance_km) - Number(b.distance_km))[0];
      const reasonLabels = {
        'Eligible alternative, one station per node': '符合条件，正式分析每节点选用一局',
        'At least one pollutant-year below 75% expected hours': '至少一组污染物与财政年度的有效小时不足 75%',
        'At least one fiscal-year/season below 50% shared days': '至少一组财政年度与季节的共同有效日不足 50%',
        'No parsed valid hourly records': '未解析到有效小时记录',
      };
      const excluded = closer && data.audit.find(row => nodeKey(row.node_id) === nodeKey(rail.node_id) && row.monitor_id === closer.monitor_id && row.rail_station === closer.rail_station);
      summary.innerHTML = heading + `<p>正式配对为${name(paired)}，距参考站 ${esc(paired.rail_station || rail.rail_station)} ${distance(paired)}${years ? `，记录涵盖 ${years} 财政年度` : ''}。</p>` +
        (details ? `<p>${details}</p>` : '') +
        (closer ? `<p>附近较近的一般局${name(closer)}距参考站 ${distance(closer)}，${esc(reasonLabels[excluded?.reason] || '本次审计未选为正式配对')}。<a href="methods.html">查看审计口径</a></p>` : '');
    }

    function draw() {
      const branch = branchSelect.value;
      const route = railLines.map(line => `<polyline class="ky-railpath ky-branch-${esc(line.branch)}${branch && line.branch !== branch ? ' ky-inactive' : ''}" points="${line.points.map(([x, y]) => position(x, y).join(',')).join(' ')}"></polyline>`).join('');
      const type = typeSelect.value;
      const node = nodeSelect.value;
      if (reset) reset.disabled = !branch && !type && !node;
      const allowed = filtered.filter(row => (!branch || row.branch === branch) && (!node || nodeKey(row.node_id) === node));
      const activeKeys = new Set(allowed.map(row => nodeKey(row.node_id)));
      const matching = present.filter(row => activeKeys.has(nodeKey(row.node_id)) && (!type || row.station_type === type));
      const seenStation = new Set();
      const alternates = data.rail.filter(row => /alt/i.test(row.rail_role) && node === nodeKey(row.node_id));
      const stops = filtered.map(row => {
        const [x, y] = position(row.rail_lon, row.rail_lat);
        const key = nodeKey(row.node_id), muted = activeKeys.has(key) ? '' : ' ky-inactive';
        const anchor = row.branch === 'northeast' || Number(key) % 2 ? 'start' : 'end';
        const delta = anchor === 'start' ? 8 : -8;
        const target = selectionURL(key).search + window.location.hash;
        return `<a href="${esc(target)}" data-map-node="${key}" class="ky-node-link${muted}"${key === node ? ' aria-current="location"' : ''} aria-label="查看 ${esc(nodeName(row))} 节点"><circle class="ky-node-hit" cx="${x}" cy="${y}" r="9" fill="transparent"></circle><circle class="ky-node" cx="${x}" cy="${y}" r="4"><title>${esc(nodeName(row))} ${esc(row.rail_station)}</title></circle><text class="ky-label" x="${x + delta}" y="${y - 3}" text-anchor="${anchor}">${key} ${esc(nodeName(row))}</text></a>`;
      }).join('');
      const monitors = matching.map(row => {
        if (!validNumber(row.monitor_lon) || !validNumber(row.monitor_lat) || seenStation.has(row.monitor_id)) return '';
        seenStation.add(row.monitor_id);
        const [x, y] = position(row.monitor_lon, row.monitor_lat);
        return marker(x, y, row, row.station_type === 'road', selected(row.chosen));
      }).join('');
      const alternativePoints = alternates.map(row => {
        const [x, y] = position(row.rail_lon, row.rail_lat);
        return `<rect class="ky-alternate" x="${x - 3}" y="${y - 3}" width="6" height="6"><title>${esc(row.rail_station)}（替代参考）</title></rect><text class="ky-label" x="${x + 7}" y="${y + 10}">${esc(nodeName(row))}（替代参考）</text>`;
      }).join('');
      const chosenNode = node && allowed[0];
      const reference = chosenNode && (alternates.find(alt => matching.some(mon => selected(mon.chosen) && mon.rail_station === alt.rail_station)) || chosenNode);
      const circles = reference ? [5, 10].map(km => {
        const [x, y] = position(reference.rail_lon, reference.rail_lat);
        const radius = km * scale / 111.195;
        return `<circle class="ky-distance ky-distance-${km}" cx="${x}" cy="${y}" r="${radius}"><title>${km} km 示意范围</title></circle>`;
      }).join('') : '';
      view.innerHTML = `<figure class="ky-graphic"><svg role="group" aria-labelledby="ky-chart-title" aria-describedby="ky-chart-desc" viewBox="0 0 ${baseWidth} ${baseHeight}" xmlns="http://www.w3.org/2000/svg"><title id="ky-chart-title">关东走廊铁路节点与监测站</title><desc id="ky-chart-desc">北朝上。当前筛选显示 ${allowed.length} 个铁路节点与 ${seenStation.size} 个具有地图坐标的测定局。精确名称、距离与状态见下表。</desc>${circles}${route}${alternativePoints}${monitors}${stops}<text class="ky-label" x="20" y="24">↑ 北</text></svg><figcaption>${route ? '<span class="ky-map-legend"><span class="ky-key-trunk">共用主轴</span><span class="ky-key-west">高崎方向</span><span class="ky-key-east">宇都宫方向</span></span>铁路坐标采用日本国土交通省的铁路地理数据。' : '本次构建仅加载了经核对的节点坐标。'} 深色边框为质量审计选定局。可点选铁路节点查看配对资料。${reference ? `以${esc(nodeName(reference))}为中心的实线与虚线分别示意 5 km、10 km 范围。` : ''}</figcaption></figure>`;
      byId('map-status').textContent = `当前筛选 ${allowed.length} 个铁路节点，${seenStation.size} 个不同的测定局。`;
      reportSelection(chosenNode, matching);
      const display = allowed.flatMap(rail => {
        const options = matching.filter(row => nodeKey(row.node_id) === nodeKey(rail.node_id));
        return (options.length ? options : [{}]).map(row => ({
          node: `${nodeKey(rail.node_id)} · ${nodeName(rail)} / ${row.rail_station || rail.rail_station || ''}`,
          branch: branchLabel[rail.branch] || rail.branch,
          monitor: row.monitor_name ? `${row.monitor_name} (${row.monitor_id})` : '暂无此条件下的记录',
          type: typeLabel[row.station_type] || row.station_type || '',
          distance: validNumber(row.distance_km) ? Number(row.distance_km).toFixed(2) : '',
          status: row.monitor_id ? (selected(row.chosen) ? '审计选定' : '地理候选') : '',
          reason: row.reason || '',
        }));
      });
      byId('station-table').innerHTML = table('当前筛选节点及代表测定局', [['node', '铁路节点'], ['branch', '方向'], ['monitor', '测定局'], ['type', '站型'], ['distance', '距离（km）'], ['status', '状态'], ['reason', '审计说明', true]], display);
    }

    function groupOptions(node) {
      const branch = branchSelect.value;
      const options = filtered.filter(row => !branch || row.branch === branch);
      nodeSelect.innerHTML = '<option value="">全部节点</option>' + options.map(row => `<option value="${nodeKey(row.node_id)}">${esc(nodeName(row))}</option>`).join('');
      if (options.some(row => nodeKey(row.node_id) === node)) nodeSelect.value = node;
    }

    function applySelection({ node = '', branch = '', type = '' } = {}) {
      branchSelect.value = nodesByKey.get(node)?.branch || (Object.hasOwn(branchLabel, branch) ? branch : '');
      typeSelect.value = Object.hasOwn(typeLabel, type) ? type : '';
      groupOptions(node);
    }

    function readLocation() {
      const query = new URLSearchParams(window.location.search);
      applySelection({ node: nodeKey(query.get('node')), branch: query.get('branch'), type: query.get('type') });
      draw();
    }

    function showSelection() {
      const url = selectionURL();
      if (url.href !== window.location.href) history.pushState(null, '', url);
      draw();
    }

    form.hidden = false;
    form.addEventListener('change', event => {
      if (event.target === branchSelect) groupOptions(nodeSelect.value);
      if (event.target === nodeSelect && nodeSelect.value) applySelection({ node: nodeSelect.value, type: typeSelect.value });
      showSelection();
    });
    reset?.addEventListener('click', () => {
      applySelection();
      showSelection();
      branchSelect.focus();
    });
    view.addEventListener('click', event => {
      const link = event.target.closest('a[data-map-node]');
      if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const node = link.dataset.mapNode;
      event.preventDefault();
      applySelection({ node, type: typeSelect.value });
      showSelection();
      view.querySelector('a[aria-current]').focus({ preventScroll: true });
    });
    window.addEventListener('popstate', readLocation);
    readLocation();
  }

  const fileType = { map: '科研地图', figures: '科研图表', report: '研究报告', slide: '汇报课件', notes: '逐页讲稿', learning: '学习与答辩', audit: '数据审计', table: '图源数据', code: 'R 工程' };
  const sizeLabel = bytes => bytes >= 2 ** 20 ? `${(bytes / 2 ** 20).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 2 ** 10))} KB`;
  function downloadList(assets, fallbackText = '当前构建暂无可下载文件。') {
    if (!assets.length) return fallback(fallbackText);
    return `<ul class="study-downloads">${assets.map(asset => `<li><a href="${assetURL(asset)}" download>${esc(asset.file)}</a><p>${esc(fileType[asset.type])} · ${sizeLabel(asset.size)}</p></li>`).join('')}</ul>`;
  }

  function artifactFilters(container) {
    const byUse = [
      ['report', '报告'], ['presentation', '课件与讲稿'], ['code', 'R 工程'],
      ['audit', '数据审计'], ['graphics', '地图与科研图'], ['table', '图源和结果表'], ['learning', '学习与答辩'],
    ];
    const selections = byUse.filter(([key]) => data.assets.some(asset => artifactCategory(asset) === key));
    if (!selections.length) {
      container.innerHTML = downloadList([]);
      return;
    }
    container.innerHTML = `<div class="study-filter"><label for="download-kind">资料类型</label>
      <select id="download-kind"><option value="">所有材料</option>${selections.map(([key, label]) => `<option value="${esc(key)}">${esc(label)}</option>`).join('')}</select>
      <output id="download-count" aria-live="polite"></output></div><div id="download-matches"></div>`;
    const selector = byId('download-kind');
    const order = new Map(byUse.map(([category], index) => [category, index]));
    const visibleAssets = data.assets.slice().sort((a, b) =>
      order.get(artifactCategory(a)) - order.get(artifactCategory(b)) ||
      a.group.localeCompare(b.group) || a.file.localeCompare(b.file, 'zh-CN'));
    const update = () => {
      const visible = visibleAssets.filter(asset => !selector.value || artifactCategory(asset) === selector.value);
      byId('download-matches').innerHTML = downloadList(visible);
      byId('download-count').textContent = `${visible.length} 份`;
    };
    selector.addEventListener('change', update);
    update();
  }

  function artifactCategory(asset) {
    if (['slide', 'notes'].includes(asset.type)) return 'presentation';
    if (['map', 'figures'].includes(asset.type)) return 'graphics';
    return asset.type;
  }

  const pollutantNames = { OX: 'Ox', PM25: 'PM₂.₅', NO2: 'NO₂', SPM: 'SPM', NOX: 'NOx', SO2: 'SO₂', CO: 'CO' };
  const pollutantUnits = { OX: 'ppb', PM25: 'µg/m³', NO2: 'ppb', SPM: 'µg/m³', NOX: 'ppb', SO2: 'ppb', CO: 'ppm' };
  const pollutantsIn = name => Object.keys(pollutantNames).filter(key => new RegExp(`(?:^|[^A-Z0-9])${key}(?:[^A-Z0-9]|$)`, 'i').test(name));
  const figureTitles = {
    shape: '标准化日内形态', raw: '原单位日内浓度', heat: '变化热力图', season: '季节比较', station: '站点比较', stability: '稳定性',
    peak: '峰值与峰时', pca: 'PCA 二维投影', knn: '近邻距离', dendrogram: '层次树状图', grid: '参数网格',
    profile: '浓度剖面', association: '专题关联', wind: '风向与风速', coverage: '研究覆盖', algorithm: '算法比较',
    observed: '原单位日内浓度', levels: '按原量纲分组', sites: '测定局的类别组成', model: '类别数诊断',
    date_hour: '日期与小时浓度', weather: '气象条件对照', comparison: '三算法分类对比',
    ward: '层次树状图', fingerprints: '多污染物浓度特征', reference: '参考算法的浓度分布',
    northwest: '高崎方向的距离—小时剖面', northeast: '宇都宫方向的距离—小时剖面',
    operational: '城市运行日期稳健性',
  };
  const evidenceCaptions = {
    'A07_date_hour.png': '大宫测定局 Ox 日期—小时热图。灰色为缺测，色阶单位为 ppb。',
    'B06_fingerprints.png': '三种算法识别的多污染物浓度特征。按列查看同一污染物在各类别的标准化浓度中位数。',
    'C02_OX_northwest.png': '经大宫转向高崎的 Ox 距离—小时剖面。',
    'C02_OX_northeast.png': '经大宫转向宇都宫的 Ox 距离—小时剖面。',
  };
  function evidenceFigures(container) {
    const files = container.dataset.evidence.split(' ');
    const figures = files.map(file => data.assets.find(asset => asset.type === 'figures' && asset.file === file)).filter(Boolean);
    if (!figures.length) {
      container.innerHTML = fallback('当前构建尚未接入对应科研图。');
      return;
    }
    container.innerHTML = figures.map(figure => {
      const title = evidenceCaptions[figure.file];
      const source = data.assets.find(asset => asset.input === figure.input.replace(/\.png$/i, '_source.csv'));
      const sourceLink = source ? ` <a href="${assetURL(source)}" download>图源 CSV</a>` : '';
      return `<figure class="ky-graphic"><a href="${assetURL(figure)}"><img src="${assetURL(figure)}" alt="${esc(title)}"></a><figcaption>${esc(title)}${sourceLink}</figcaption></figure>`;
    }).join('');
  }
  function plotList(container) {
    const group = container.dataset.group;
    const figures = data.assets.filter(asset => asset.type === 'figures' && asset.group === group && /\.png$/i.test(asset.file));
    if (!figures.length) {
      container.innerHTML = fallback('本次构建未取得此专题的可展示科研图，已取得的前置数据见审计与地图。');
      return;
    }
    const available = [...new Set(figures.flatMap(figure => pollutantsIn(figure.file)))];
    const html = figures.map(figure => {
      const tags = pollutantsIn(figure.file);
      const kind = Object.keys(figureTitles).find(token => figure.file.toLowerCase().includes(token));
      const title = [tags.map(tag => pollutantNames[tag]).join('、'), figureTitles[kind] || figure.file.replace(/\.png$/i, '')].filter(Boolean).join(' · ');
      const source = data.assets.find(asset => asset.input === figure.input.replace(/\.png$/i, '_source.csv'));
      const sourceLink = source ? `<a href="${assetURL(source)}" download>下载图源 CSV</a>` : '';
      return `<figure class="study-figure" data-pollutants="${tags.join(' ')}"><a href="${assetURL(figure)}" aria-label="查看大图：${esc(title)}"><img src="${assetURL(figure)}" loading="lazy" alt="${esc(title)}"></a><figcaption><h3>${esc(title)}</h3><p class="study-source">${sourceLink || esc(figure.file)}</p></figcaption></figure>`;
    }).join('');
    const filter = available.length > 1 ? `<div class="study-filter"><label for="figure-pollutant">污染物</label><select id="figure-pollutant"><option value="">全部图表</option>${available.map(key => `<option value="${key}">${pollutantNames[key]}</option>`).join('')}</select><output id="figure-counter" aria-live="polite"></output></div>` : '';
    container.innerHTML = `${filter}<div class="study-gallery">${html}</div>`;
    if (filter) {
      const select = byId('figure-pollutant');
      const update = () => {
        let count = 0;
        for (const figure of container.querySelectorAll('figure')) {
          figure.hidden = Boolean(select.value && !figure.dataset.pollutants.split(' ').includes(select.value));
          if (!figure.hidden) count++;
        }
        byId('figure-counter').textContent = `显示 ${count} 幅图`;
      };
      select.addEventListener('change', update);
      update();
    }
  }

  function resultTable(container) {
    const group = container.dataset.group;
    const actual = data.results[group];
    if (!actual.length) return;
    const decimal = (value, digits = 3) => validNumber(value) ? Number(value).toFixed(digits) : '';
    const percent = value => validNumber(value) ? `${decimal(Number(value) * 100, 1)}%` : '';
    if (group === 'A') {
      const rows = actual.map(row => ({ ...row,
        pollutant: pollutantNames[row.pollutant] || row.pollutant,
        median_level: `${decimal(row.median_level, 1)} ${pollutantUnits[row.pollutant] || ''}`,
        median_amplitude: `${decimal(row.median_amplitude, 1)} ${pollutantUnits[row.pollutant] || ''}`,
      }));
      container.innerHTML = table('各类日内形态的原单位概况', [['pollutant', '污染物'], ['cluster', '类别'], ['n', '站点日'], ['median_level', '日均的中位数'], ['median_amplitude', '日振幅中位数'], ['unambiguous_peak_days', '单峰值时点的天数']], rows);
    }
    if (group === 'B') {
      const algorithm = value => ({ Kmeans: 'K-means', Ward: 'Ward.D2' })[value] || value;
      const rows = actual.map(row => ({ ...row,
        algorithm: algorithm(row.algorithm), noise: percent(row.noise), common_silhouette: decimal(row.common_silhouette),
        common_CH: decimal(row.common_CH, 1), common_DB: decimal(row.common_DB), median_block_ari: decimal(row.median_block_ari),
        reference: selected(row.reference) ? '纳入综合模块' : '',
      }));
      container.innerHTML = table('同一非噪声子集上的内部指标与分块稳定性', [['algorithm', '算法'], ['n', '共同基准样本'], ['clusters', '类别'], ['noise', '噪声比例'], ['common_n', '同一非噪声子集'], ['common_silhouette', '轮廓系数'], ['common_CH', 'CH'], ['common_DB', 'DB'], ['median_block_ari', '分块 ARI 中位数'], ['reference', '参考算法']], rows);
    }
    if (group === 'C') {
      const rows = actual.map(row => ({ ...row,
        pollutant: pollutantNames[row.pollutant] || row.pollutant,
        v: decimal(row.v), block: `${decimal(row.block_ci_low)}–${decimal(row.block_ci_high)}`,
      }));
      container.innerHTML = table('站点日匹配与分类关联', [['pollutant', 'A 污染物'], ['a_station_days', 'A 站点日'], ['b_station_days', 'B 站点日'], ['overlap', '共同站点日'], ['nonnoise_overlap', '共同且分群的站点日'], ['v', 'Cramér’s V'], ['block', '分块区间']], rows);
    }
  }

  function exercise() {
    const nodeCount = byId('count');
    if (!nodeCount) return;
    const coverage = () => {
      const count = Number(nodeCount.value);
      byId('count-label').textContent = String(count);
      const pct = (count / 18 * 100).toFixed(1);
      byId('coverage-exercise').innerHTML = `<div class="ky-result"><p>练习覆盖率 <output>${pct}%</output>，${count >= 12 ? '达到' : '低于'}最低 12 节点门槛。</p><pre><code>n_eligible &lt;- ${count}\nround(100 * n_eligible / 18, 1)</code></pre></div>`;
    };
    const distance = () => {
      const maxDistance = Number(byId('cutoff').value);
      const possible = new Set(data.candidates.filter(row => row.station_type === 'general' && validNumber(row.distance_km) && Number(row.distance_km) <= maxDistance).map(row => nodeKey(row.node_id)));
      const code = `eligible &lt;- subset(station_candidates,\n  station_type == "general" &amp; distance_km &lt;= ${maxDistance})\nlength(unique(eligible$node_id))`;
      const sentence = data.candidates.length ? `按 ${maxDistance} km 门槛，<output>${possible.size}/18</output> 个节点有一般局地理候选。` : '当前构建尚无候选数据。接入候选表后，可切换距离查看实际计算。';
      byId('distance-exercise').innerHTML = `<div class="ky-result"><p>${sentence}</p><pre><code>${code}</code></pre></div>`;
    };
    nodeCount.addEventListener('input', coverage);
    byId('cutoff').addEventListener('change', distance);
    coverage();
    distance();
  }

  if (!data) return;
  overview();
  interactiveMap();
  exercise();
  if (byId('coverage-table')) byId('coverage-table').innerHTML = coverageTable();
  if (byId('audit-figure')) {
    const asset = data.assets.find(item => /^QA01_.*\.png$/i.test(item.file));
    if (asset) byId('audit-figure').innerHTML = `<figure class="ky-graphic"><a href="${assetURL(asset)}"><img src="${assetURL(asset)}" alt="测定局按污染物与财政年度的小时覆盖情况"></a><figcaption>按财政年度和污染物的有效小时覆盖。具体分母和比例见下载中心。</figcaption></figure>`;
  }
  if (byId('operation-audit')) byId('operation-audit').innerHTML = data.operationAudit.length ? table('运行日期标记汇总', rawColumns(data.operationAudit), data.operationAudit) : fallback('当前构建尚无可展示的运行标记汇总。');
  if (byId('operation-events') && data.operationEvents.length) {
    const aliases = { rail: '铁路异常', road: '道路异常', production_transition: '生产转换' };
    const events = data.operationEvents.map(row => {
      const sources = [row.source_url, row.source_url_secondary].filter(url => /^https:\/\//i.test(url || ''));
      const links = sources.map((url, i) => `<a href="${esc(url)}">官方记录${i + 1}</a>`).join(' · ');
      const date = row.start === row.end ? row.start : `${row.start} 至 ${row.end}`;
      return `<li>${esc(aliases[row.category] || row.category)} · ${esc(date)} · 节点 ${esc(row.node_ids.replace(/\|/g, '、'))}。${esc(row.description)}。 ${links}</li>`;
    }).join('');
    byId('operation-events').innerHTML = `<details><summary>查看已核对的交通与生产事件</summary><ul>${events}</ul></details>`;
  }
  if (byId('b-pm-results') && (data.pm25Sensitivity || []).length) {
    const details = data.pm25Sensitivity;
    const base = details[0];
    const fmt = value => validNumber(value) ? Number(value).toFixed(3) : '';
    const rows = details.map(row => ({
      ...row,
      algorithm: ({ Kmeans: 'K-means', Ward: 'Ward.D2' })[row.algorithm] || row.algorithm,
      ari_all: fmt(row.ari_all), ari_both_nonnoise: fmt(row.ari_both_nonnoise),
    }));
    const pmCols = [['algorithm', '算法'], ['ari_all', 'ARI（含噪声标记）'],
      ['ari_both_nonnoise', 'ARI（两边均分群）'], ['noise_three', '三项输入噪声数'],
      ['noise_four', '四项输入噪声数'], ['noise_switched', '噪声状态改变数']];
    const report = data.assets.find(asset => asset.file === 'PM25_敏感性检验.md');
    byId('b-pm-results').innerHTML =
      `<p>在主分析选定的监测站内，取 ${esc(base.n_shared_sites)} 个站具备 PM₂.₅ 的 ${Number(base.n_shared).toLocaleString('zh-CN')} 个站点日，用同一批样本对照三项和四项输入。主分析覆盖 ${esc(base.n_total_b_sites)} 个节点。</p>` +
      table('加用 PM₂.₅ 前后的聚类一致性', pmCols, rows) +
      (report ? `<p><a href="${assetURL(report)}" download>下载同样本检验说明</a></p>` : '');
    byId('b-pm-study').hidden = false;
  }
  if (byId('wind-peak-offsets')) {
    const windName = { N: '北', E: '东', S: '南', W: '西' };
    const rows = (data.windPeakOffsets || []).filter(row => row.season === 'Summer').map(row => ({ ...row,
      branch: branchLabel[row.branch] || row.branch,
      wind_sector: windName[row.wind_sector] || row.wind_sector,
      interval: `${row.q25} 至 ${row.q75}`,
    }));
    const offsetCols = [['branch', '方向'], ['wind_sector', '风来自'], ['dates', '匹配日期'],
      ['median_offset', '内陆峰时减沿海（小时）'], ['interval', '四分位范围（小时）']];
    if (rows.length) {
      byId('wind-peak-offsets').innerHTML = table('夏季 Ox 唯一峰，同日期与相同来向配对', offsetCols, rows) +
        '<p class="ky-note">正值表示内陆峰较晚。匹配日期数随来向和方向变化。表中的来向为测定局风向扇区。</p>';
    }
  }
  if (byId('operations-sensitivity')) {
    const main = data.operationsSensitivity.filter(row => row.cohort === 'typical_proxy');
    const full = main.find(row => row.algorithm === 'Kmeans' && row.sample_scope === 'all eligible B station-days');
    const ward = main.find(row => row.algorithm === 'Ward' && row.sample_scope === 'same stratified B benchmark');
    const shape = main.filter(row => row.topic === 'A' && row.algorithm === 'Kmeans shape')
      .map(row => row.ari).filter(validNumber).map(Number);
    const summary = [];
    if (shape.length) summary.push(`A 标准化形态的 ARI 为 ${Math.min(...shape).toFixed(3)} 至 ${Math.max(...shape).toFixed(3)}。`);
    if (full && validNumber(full.ari)) summary.push(`B 的 K-means 在所有合格站点日上重拟合，ARI 为 ${Number(full.ari).toFixed(3)}。`);
    if (ward && validNumber(ward.ari)) summary.push(`Ward.D2 在同一分层比较样本的重拟合 ARI 为 ${Number(ward.ari).toFixed(3)}。`);
    if (summary.length) {
      byId('operations-findings').textContent = summary.join('');
      byId('operations-findings').hidden = false;
    }
    const group = { typical_proxy: '普通运行代理（±7 日窗口）', typical_proxy_narrow: '普通运行代理（仅转换当日）' };
    const sampleLabels = { 'all eligible A station-days': 'A 所有合格站点日', 'all eligible B station-days': 'B 所有合格站点日', 'same stratified B benchmark': 'B 同一分层比较样本' };
    const rows = data.operationsSensitivity.map(row => ({ ...row,
      cohort: group[row.cohort] || row.cohort,
      algorithm: ({ Kmeans: 'K-means', Ward: 'Ward.D2', 'Kmeans shape': 'K-means（形态）', 'Kmeans raw_level': 'K-means（原量纲）' })[row.algorithm] || row.algorithm,
      pollutant: row.pollutant.split('/').map(value => pollutantNames[value] || value).join('、'),
      sample_scope: sampleLabels[row.sample_scope] || row.sample_scope,
      cohort_noise: validNumber(row.cohort_noise) ? `${(Number(row.cohort_noise) * 100).toFixed(1)}%` : '',
      ari: validNumber(row.ari) ? Number(row.ari).toFixed(3) : '',
      ari_no_noise: validNumber(row.ari_no_noise) ? Number(row.ari_no_noise).toFixed(3) : '',
    }));
    const file = data.assets.find(asset => asset.file === 'operational_sensitivity.csv');
    const link = file ? `<p><a href="${assetURL(file)}" download>下载完整运行敏感性比较</a></p>` : '';
    const container = byId('operations-sensitivity');
    if (rows.length) {
      const cohorts = [...new Set(rows.map(row => row.cohort))];
      const topics = [...new Set(rows.map(row => row.topic))];
      const options = items => items.map(item => `<option value="${esc(item)}">${esc(item)}</option>`).join('');
      container.innerHTML = `<div class="study-filter">
        <label for="operations-cohort">日期对照</label><select id="operations-cohort">${options(cohorts)}</select>
        <label for="operations-topic">专题</label><select id="operations-topic"><option value="">全部专题</option>${options(topics)}</select>
        <output id="operations-count" aria-live="polite"></output>
        </div><div id="operations-comparison"></div>${link}`;
      const cohort = byId('operations-cohort');
      const topic = byId('operations-topic');
      const update = () => {
        const shown = rows.filter(row => row.cohort === cohort.value && (!topic.value || row.topic === topic.value));
        byId('operations-count').textContent = `${shown.length} 组比较`;
        const columns = [
          ['topic', '专题'], ['algorithm', '算法'], ['pollutant', '污染物'], ['ari', 'ARI（含噪声标记）'],
          ['ari_no_noise', 'ARI（两边均分群）'], ['full_n', '全部合格样本'], ['cohort_n', '子集样本'],
          ['cohort_noise', '子集噪声率'], ['sample_scope', '样本范围'], ['full_clusters', '全样本类数'],
          ['cohort_clusters', '子集类数'],
        ];
        byId('operations-comparison').innerHTML = table('运行日期敏感性比较', columns, shown);
      };
      cohort.addEventListener('change', update);
      topic.addEventListener('change', update);
      update();
    } else container.innerHTML = fallback('当前构建尚无可展示的运行敏感性统计。');
  }
  if (byId('maps')) byId('maps').innerHTML = downloadList(data.assets.filter(asset => asset.type === 'map'));
  if (byId('download-list')) artifactFilters(byId('download-list'));
  document.querySelectorAll('[data-evidence]').forEach(evidenceFigures);
  if (byId('topic-results')) resultTable(byId('topic-results'));
  if (byId('topic-figures')) plotList(byId('topic-figures'));
  if (byId('topic-downloads')) {
    const node = byId('topic-downloads');
    const links = data.assets.filter(asset => asset.group === node.dataset.group && ['report', 'table', 'slide', 'notes'].includes(asset.type));
    if (links.length) node.innerHTML = '<details><summary>本专题下载</summary>' + downloadList(links) + '</details>';
  }
  if (byId('learning-downloads')) byId('learning-downloads').innerHTML = downloadList(data.assets.filter(asset => asset.type === 'learning'));
})();
