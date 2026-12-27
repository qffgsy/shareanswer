(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const controls = byId('reading-controls');
  const data = window.KantoY;
  if (!controls || !data) return;

  const fields = controls.elements;
  const coverageStages = [
    ['geographic', '地理候选'],
    ['effective_hourly', '有效小时'],
    ['AB_common', '两项研究共同'],
  ];
  const formatCount = new Intl.NumberFormat('zh-CN');
  const validNumber = value => value != null && value !== '' && Number.isFinite(Number(value));
  const prettyAlgorithm = name => ({ Kmeans: 'K-means', Ward: 'Ward.D2' })[name] || name;
  const offset = value => `${Number(value) > 0 ? '+' : ''}${Number(value).toFixed(2)} 小时`;
  const unavailable = links => ({
    claim: '当前版本没有这项结果',
    context: '可继续查阅研究中的原始图表和研究方法。',
    metrics: [],
    links,
  });
  const chosenResult = value => /^(true|1|yes|chosen|selected)$/i.test(value);

  function describeCoverage(radius) {
    const links = [['查看高崎测定局配对', 'map.html?node=15'], ['查看完整审计表', '#overview-coverage-title']];
    const rows = (data.coverage || []).filter(row => String(row.radius_km) === radius);
    const common = rows.find(row => row.stage === 'AB_common');
    if (!common || ![common.nodes, common.denominator, common.northwest].every(validNumber)) return unavailable(links);
    const metrics = coverageStages.flatMap(([stage, label]) => {
      const row = rows.find(entry => entry.stage === stage);
      return row && validNumber(row.nodes) && validNumber(row.denominator)
        ? [[label, `${row.nodes}/${row.denominator}`]]
        : [];
    });
    const claim = `${radius} km 内，两项研究共同覆盖 ${common.nodes}/${common.denominator} 个节点`;
    const context = chosenResult(common.geography_ok)
      ? `高崎方向有 ${common.northwest} 个共同节点，此距离上限下两项研究共同覆盖通过地理门槛。`
      : `高崎方向有 ${common.northwest} 个共同节点，此距离上限下两项研究共同覆盖未通过地理门槛。地理候选还需经过小时和站点日两轮核查。`;
    return { claim, context, metrics, links };
  }

  function describeDiurnal() {
    const links = [['看小时热图与日内曲线', 'diurnal.html'], ['查看原单位统计', 'diurnal.html#topic-results']];
    const rows = (data.results?.A || []).filter(row => row.pollutant === 'OX' && validNumber(row.n));
    if (!rows.length) return unavailable(links);
    const total = rows.reduce((sum, row) => sum + Number(row.n), 0);
    return {
      claim: `Ox 的日内曲线分为 ${rows.length} 种典型形态`,
      metrics: [['合格站点日', formatCount.format(total)], ['日内观测窗口', '24 小时']],
      context: '先对每个站点日的曲线做标准化，让相似的峰谷形状归在一起。再回到原单位，比较各类日均浓度与振幅。',
      links,
    };
  }

  function describeAlgorithms() {
    const links = [['核对三算法结果表', 'machine-learning.html#topic-results'], ['查看算法与噪声解读', 'machine-learning.html']];
    const rows = data.results?.B || [];
    const best = key => rows.filter(row => validNumber(row[key]))
      .reduce((winner, row) => !winner || Number(row[key]) > Number(winner[key]) ? row : winner, null);
    const compact = best('common_silhouette');
    const stable = best('median_block_ari');
    if (!compact || !stable) return unavailable(links);
    const adopted = rows.find(row => chosenResult(row.reference));
    const pair = (row, key) => `${prettyAlgorithm(row.algorithm)} ${Number(row[key]).toFixed(3)}`;
    const sample = validNumber(compact.common_n)
      ? `轮廓系数取自同一批 ${formatCount.format(compact.common_n)} 个非噪声站点日。`
      : '轮廓系数在共同非噪声子集上比较。';
    return {
      claim: compact.algorithm === stable.algorithm
        ? `${prettyAlgorithm(compact.algorithm)} 在两项指标上都居首`
        : `${prettyAlgorithm(compact.algorithm)} 的轮廓系数最高，${prettyAlgorithm(stable.algorithm)} 的分块稳定性最高`,
      metrics: [['最高轮廓系数', pair(compact, 'common_silhouette')], ['最高分块 ARI 中位数', pair(stable, 'median_block_ari')]],
      context: `${sample}分块 ARI 衡量重拟合后的分组一致性。${adopted ? `综合分析采用 ${prettyAlgorithm(adopted.algorithm)} 作参照。` : ''}`,
      links,
    };
  }

  function describeBranches() {
    const links = [['比较不同季节和风向', 'integrated.html#wind-evidence'], ['查看双支线时空剖面', 'integrated.html#profiles']];
    const rows = (data.windPeakOffsets || []).filter(row => row.season === 'Summer' && row.wind_sector === 'S');
    const names = [['northwest', '高崎相对沿海'], ['northeast', '宇都宫相对沿海']];
    const metrics = names.flatMap(([branch, label]) => {
      const row = rows.find(entry => entry.branch === branch);
      return row && validNumber(row.median_offset) ? [[label, offset(row.median_offset)]] : [];
    });
    if (!metrics.length) return unavailable(links);
    const crossing = rows.length === 2 && rows.every(row => validNumber(row.q25) && validNumber(row.q75) &&
      Number(row.q25) < 0 && Number(row.q75) > 0);
    return {
      claim: '夏季偏南风条件下的同日峰时差中位数',
      metrics,
      context: `正值表示同一天的内陆 Ox 峰时晚于沿海。${crossing ? '两个方向的四分位区间均跨过 0。' : ''}峰时错位本身不足以判定污染物输送路径。`,
      links,
    };
  }

  const answers = {
    coverage: describeCoverage, diurnal: describeDiurnal, algorithms: describeAlgorithms, branches: describeBranches,
  };

  function update() {
    const focus = fields.focus.value;
    const answer = answers[focus](fields.km.value);
    byId('reading-distance').hidden = focus !== 'coverage';
    byId('reading-claim').textContent = answer.claim;
    byId('reading-context').textContent = answer.context;
    byId('reading-metrics').replaceChildren(...answer.metrics.map(([label, value]) => {
      const item = document.createElement('div');
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = label;
      dd.textContent = value;
      item.append(dt, dd);
      return item;
    }));
    byId('reading-links').replaceChildren(...answer.links.map(([label, href]) => {
      const link = document.createElement('a');
      link.href = href;
      link.textContent = label;
      return link;
    }));
  }

  function restore() {
    const params = new URLSearchParams(location.search);
    const focus = params.get('focus');
    fields.focus.value = Object.hasOwn(answers, focus) ? focus : 'coverage';
    fields.km.value = params.get('km') === '10' ? '10' : '5';
    update();
  }

  controls.addEventListener('change', () => {
    update();
    const url = new URL(location.href);
    url.searchParams.set('focus', fields.focus.value);
    url.searchParams.set('km', fields.km.value);
    if (location.protocol !== 'file:' && url.href !== location.href) history.pushState(null, '', url);
  });
  window.addEventListener('popstate', restore);
  restore();
  byId('reading-fallback').hidden = true;
  controls.hidden = false;
})();
