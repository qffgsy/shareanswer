(() => {
  'use strict';

  const svg = document.getElementById('ky-atlas-map');
  const data = window.KantoY;
  if (!svg || !Array.isArray(data?.rail) || !Array.isArray(data?.lines)) return;

  const colors = {
    trunk: '#ffa367',
    northwest: '#dbc18e',
    northeast: '#d99890'
  };
  const coordinates = pair => Array.isArray(pair) && pair.length >= 2 &&
    pair[0] != null && pair[1] != null && pair[0] !== '' && pair[1] !== '' &&
    Number.isFinite(Number(pair[0])) && Number.isFinite(Number(pair[1]));
  const routes = data.lines.flatMap(feature => {
    const { geometry, properties } = feature || {};
    if (!Array.isArray(geometry?.coordinates) || !Object.hasOwn(colors, properties?.branch)) return [];
    const source = geometry.type === 'LineString' ? [geometry.coordinates] :
      geometry.type === 'MultiLineString' ? geometry.coordinates : [];
    return source
      .filter(line => Array.isArray(line) && line.length >= 2 && line.every(coordinates))
      .map(points => ({ branch: properties.branch, points }));
  });
  const stations = data.rail
    .filter(row => row?.rail_role === 'primary' && coordinates([row.rail_lon, row.rail_lat]))
    .map(row => ({
      id: String(row.node_id).padStart(2, '0'),
      name: row.node_zh || row.rail_station,
      branch: row.branch,
      pair: [Number(row.rail_lon), Number(row.rail_lat)]
    }));
  const labels = {
    '01': { dx: -20, dy: 5 },
    '07': { dx: 25, dy: 10 },
    '10': { dx: 26, dy: 5 },
    '12': { dx: -24, dy: 1 },
    '15': { dx: -20, dy: -3 },
    '18': { dx: 22, dy: 4 }
  };
  if (Object.keys(colors).some(branch => !routes.some(route => route.branch === branch)) ||
      !Object.keys(labels).every(id => stations.some(station => station.id === id))) return;

  const points = [...routes.flatMap(route => route.points), ...stations.map(station => station.pair)];
  const longitudes = points.map(point => Number(point[0]));
  const latitudes = points.map(point => Number(point[1]));
  const minLon = Math.min(...longitudes);
  const maxLon = Math.max(...longitudes);
  const minLat = Math.min(...latitudes);
  const maxLat = Math.max(...latitudes);
  if (maxLon === minLon || maxLat === minLat) return;

  const width = 520;
  const height = 430;
  const centerLon = (minLon + maxLon) / 2;
  const centerLat = (minLat + maxLat) / 2;
  const longitudeFactor = Math.cos(centerLat * Math.PI / 180);
  const scale = Math.min(260 / ((maxLon - minLon) * longitudeFactor), 335 / (maxLat - minLat));
  // Local equirectangular projection, with geographic north at the top.
  const project = ([lon, lat]) => [
    width / 2 + (Number(lon) - centerLon) * longitudeFactor * scale,
    203 - (Number(lat) - centerLat) * scale
  ];
  const create = (name, attributes, contents) => {
    const item = document.createElementNS('http://www.w3.org/2000/svg', name);
    Object.entries(attributes).forEach(([key, value]) => item.setAttribute(key, value));
    if (contents) item.textContent = contents;
    return item;
  };
  const path = (name, d, extra = {}) => create('path', { class: name, d, fill: 'none', ...extra });
  const text = (name, x, y, contents, attributes = {}) =>
    create('text', { class: name, x, y, fill: '#f9eee2', 'font-size': '17', ...attributes }, contents);
  const shape = document.createDocumentFragment();
  shape.append(
    create('title', { id: 'ky-atlas-title' }, '关东平原铁路监测样带'),
    create('desc', { id: 'ky-atlas-description' },
      '北向上方。共用主轴由小田原经横滨和东京抵达大宫，随后分往高崎和宇都宫。细点表示固定铁路节点。')
  );

  const grid = create('g', { class: 'ky-atlas-graticule', 'aria-hidden': 'true' });
  const drawGrid = d => grid.append(path('ky-atlas-grid', d, { stroke: '#737e75', 'stroke-opacity': '.36', 'stroke-width': '1', 'stroke-dasharray': '2 5' }));
  const gridText = (x, y, contents, anchor = 'start') =>
    text('ky-atlas-grid-label', x, y, contents, { fill: '#b6c5ba', 'font-size': '11', 'text-anchor': anchor });
  for (let lat = Math.ceil(minLat * 2) / 2; lat <= maxLat; lat += .5) {
    const [, y] = project([centerLon, lat]);
    drawGrid(`M59 ${y}H478`);
    grid.append(gridText(55, y + 3, `${lat.toFixed(1)}°N`, 'end'));
  }
  for (let lon = Math.floor(minLon * 2) / 2; lon <= Math.ceil(maxLon * 2) / 2; lon += .5) {
    const [x] = project([lon, centerLat]);
    if (x > 78 && x < 470) {
      drawGrid(`M${x} 33V371`);
      grid.append(gridText(x, 404, `${lon.toFixed(1)}°E`, 'middle'));
    }
  }
  shape.append(grid);

  const north = create('g', { class: 'ky-atlas-north', 'aria-hidden': 'true' });
  north.append(
    text('ky-atlas-orientation-label', 471, 36, '北', { 'text-anchor': 'middle', 'font-size': '13' }),
    path('ky-atlas-orientation', 'M471 62V44m-4 5 4-5 4 5', { stroke: '#d1dacd', 'stroke-width': '1.5' })
  );
  const scaleKey = create('g', { class: 'ky-atlas-scale', 'aria-hidden': 'true' });
  const bar = 20 / 111.195 * scale;
  scaleKey.append(
    path('ky-atlas-scale-bar', `M${460 - bar} 399v4h${bar}v-4`, { stroke: '#d1dacd', 'stroke-width': '1.4' }),
    gridText(460, 420, '约 20 km', 'end')
  );
  shape.append(north, scaleKey);

  for (const { branch, points: line } of routes) {
    const d = line.map((point, index) => {
      const [x, y] = project(point);
      return `${index ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`;
    }).join(' ');
    shape.append(path(`ky-atlas-line ky-atlas-${branch}`, d, {
      stroke: colors[branch], 'stroke-width': branch === 'trunk' ? '4.8' : '4',
      'stroke-linecap': 'round', 'stroke-linejoin': 'round'
    }));
  }

  for (const station of stations) {
    const [x, y] = project(station.pair);
    const label = labels[station.id];
    shape.append(create('circle', {
      class: `ky-atlas-node${station.id === '12' ? ' ky-atlas-hub' : ''}`,
      cx: x, cy: y, r: station.id === '12' ? '6.5' : label ? '4.4' : '2.7',
      fill: station.id === '12' ? '#fff3df' : '#182221',
      stroke: colors[station.branch] || '#fff3df', 'stroke-width': label ? '2.1' : '1.4'
    }));
    if (!label) continue;
    const { dx, dy } = label;
    const direction = Math.sign(dx);
    const start = x + direction * 7;
    const end = x + dx - direction * 5;
    shape.append(path('ky-atlas-leader', `M${start} ${y}L${end} ${y + dy - 5}`, {
      stroke: '#b6c5ba', 'stroke-width': '1', 'stroke-linecap': 'round'
    }));
    shape.append(text(`ky-atlas-label${station.id === '12' ? ' ky-atlas-label-hub' : ''}`,
      x + dx, y + dy, station.name, {
        'text-anchor': dx > 0 ? 'start' : 'end', 'font-size': station.id === '12' ? '19' : '16',
        'font-weight': '650'
      }));
  }

  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  svg.setAttribute('width', width);
  svg.setAttribute('height', height);
  svg.setAttribute('aria-labelledby', 'ky-atlas-title ky-atlas-description');
  svg.classList.add('ky-atlas-map');
  svg.replaceChildren(shape);
})();
