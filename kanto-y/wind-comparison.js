(() => {
  'use strict';

  const section = document.getElementById('wind-evidence');
  if (!section) return;

  const branches = new Map([['northwest', '高崎方向'], ['northeast', '宇都宫方向']]);
  const numeric = value => value == null || String(value).trim() === '' ? NaN : Number(value);
  const rows = (window.KantoY?.windPeakOffsets || []).filter(row => branches.has(row.branch)).map(row => ({
    season: row.season,
    sector: row.wind_sector,
    branch: row.branch,
    dates: numeric(row.dates),
    pairDays: numeric(row.pair_days),
    median: numeric(row.median_offset),
    low: numeric(row.q25),
    high: numeric(row.q75),
  })).filter(row => [row.dates, row.pairDays, row.median, row.low, row.high].every(Number.isFinite)
    && row.dates > 0 && row.pairDays >= row.dates && row.low <= row.median && row.median <= row.high);

  const picker = section.querySelector('#wind-picker');
  const season = section.querySelector('#wind-season');
  const direction = section.querySelector('#wind-direction');
  const summary = section.querySelector('#wind-summary');
  const comparison = section.querySelector('#wind-branch-comparison');
  summary.hidden = false;

  if (!rows.length) {
    summary.textContent = '本次构建没有可展示的峰时差汇总。';
    return;
  }

  const range = Math.max(...rows.flatMap(row => [Math.abs(row.low), Math.abs(row.high)]));
  const limit = Math.max(2, Math.ceil(range / 2) * 2);
  const decimals = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 3 });
  const medians = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
  const counts = new Intl.NumberFormat('zh-CN');
  const signed = (value, format = decimals) => (value > 0 ? '+' : value < 0 ? '−' : '') + format.format(Math.abs(value));
  const plotWidth = 440;
  const plotInset = 20;
  const x = value => plotInset + (value + limit) / (2 * limit) * (plotWidth - 2 * plotInset);
  const ticks = [-limit, -(limit / 2), 0, limit / 2, limit];
  const drawTicks = `<div class="ky-wind-ticks" aria-hidden="true">${ticks.map(tick => `<span style="left:${100 * x(tick) / plotWidth}%">${signed(tick)}</span>`).join('')}</div>`;

  function intervalPlot(row) {
    const low = x(row.low);
    const high = x(row.high);
    const middle = x(row.median);
    return `<svg class="ky-wind-plot" viewBox="0 0 ${plotWidth} 26" aria-hidden="true" focusable="false">
      <path d="M${plotInset} 13H${plotWidth - plotInset}"></path>
      <path class="ky-wind-origin" d="M${x(0)} 2V24"></path>
      <path class="ky-wind-range" d="M${low} 13H${high}M${low} 8V18M${high} 8V18"></path>
      <circle cx="${middle}" cy="13" r="4.5"></circle>
    </svg>`;
  }

  function displayBranch(branch, label, row) {
    if (!row) return `<li><h3>${label}</h3><p class="ky-note">此方向没有可展示的匹配记录。</p></li>`;
    return `<li class="ky-wind-${branch}">
      <div class="ky-wind-row-heading"><h3>${label}</h3><p>${counts.format(row.dates)} 个匹配日期 · ${counts.format(row.pairDays)} 个站点配对日</p></div>
      ${intervalPlot(row)}
      <p class="ky-wind-values">中位数 <strong>${signed(row.median, medians)}</strong> 小时 · 四分位范围 <strong>${signed(row.low)} 至 ${signed(row.high)}</strong> 小时</p>
    </li>`;
  }

  function update() {
    const matching = new Map(rows.filter(row => row.season === season.value && row.sector === direction.value)
      .map(row => [row.branch, row]));
    const caption = `${season.selectedOptions[0].textContent} · ${direction.selectedOptions[0].textContent}风`;
    const allAvailable = matching.size === branches.size;
    const hitsZero = [...matching.values()].filter(row => row.low <= 0 && row.high >= 0).length;
    const zeroText = ['两条支线的四分位范围均未包含零。', '一条支线的四分位范围包含零。', '两条支线的四分位范围均包含零。'];
    summary.textContent = `${caption}。${allAvailable ? zeroText[hitsZero] : '可比较的方向见下方结果。'}`;
    comparison.innerHTML = `<ul class="ky-wind-branches">${[...branches].map(([branch, label]) => displayBranch(branch, label, matching.get(branch))).join('')}</ul>${matching.size ? drawTicks + '<p class="ky-wind-scale" aria-hidden="true">峰时差（小时）</p>' : ''}`;
  }

  picker.addEventListener('change', update);
  picker.hidden = false;
  comparison.hidden = false;
  update();
})();
