(function () {
  'use strict';
  const items = Array.isArray(window.WATER_QUIZ_DATA) ? window.WATER_QUIZ_DATA : [];
  const STORAGE = 'shareanswer-water-quiz-v1';
  const sourceNames = { chemical: '化学法', physical: '物理化学法', 'physical-treatment': '物理法', 'midterm-extra': '期中补充题', biological: '生物法' };
  const $ = id => document.getElementById(id);
  const root = $('questions');
  let storageWorks = true;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORAGE) || '{}') || {}; }
  catch (_) { storageWorks = false; document.body.classList.add('no-storage'); document.querySelector('.private-note').textContent = '当前浏览器无法保存进度'; }
  const params = new URLSearchParams(location.search);
  let source = params.get('source');
  if (!Object.prototype.hasOwnProperty.call(sourceNames, source)) source = 'all';
  const isBio = () => source === 'biological';
  const compact = $('source-compact');
  compact.append(new Option('全部习题', 'all'));
  Object.entries(sourceNames).forEach(([key, name]) => compact.append(new Option(name, key)));
  compact.addEventListener('change', () => chooseSource(compact.value));
  const byId = new Map(items.map(q => [q.id, q]));
  const paperName = n => n ? '练习' + '一二三四'[n - 1] : '全部四卷';
  const papers = [0, 1, 2, 3, 4].map(n => {
    const group = items.filter(q => q.source === 'biological' && (!n || q.paper === n));
    const types = [...new Set(group.map(q => q.section))];
    const btn = node('button', 'paper');
    btn.type = 'button';
    btn.append(node('strong', '', paperName(n)), node('span', '', n ? types.map(t => t.replace('判断改错题', '判断').replace(/题$/, '')).join(' / ') : '六种题型'), node('small', '', group.length + ' 题'));
    btn.addEventListener('click', () => {
      paper = n; section = 'all'; syncLocation(); render();
    });
    $('paper-list').appendChild(btn);
    return { group, types, btn };
  });
  let paper = isBio() && /^[1-4]$/.test(params.get('paper')) ? Number(params.get('paper')) : 0;
  let section = 'all';
  let query = '';
  let lastTypes = '';
  const normalize = value => value.toLocaleLowerCase().normalize('NFKC').replace(/a2\/o/g, 'a2o');
  const searchText = new Map(items.map(q => [q.id, normalize([
    sourceNames[q.source], q.paper ? '生物法' + paperName(q.paper) + ' 生物法习题' : '',
    q.originalNumber ? '原卷' + q.originalNumber : '', q.section + q.number, '第' + q.number + '题', q.prompt, q.answer, q.note, q.courseSource,
    ...(q.table || []).flat(), ...q.options.map(o => o.key + ' ' + o.text)
  ].join(' '))]));

  function syncLocation() {
    const url = new URL(location.href);
    if (source === 'all') url.searchParams.delete('source');
    else url.searchParams.set('source', source);
    if (isBio() && paper) url.searchParams.set('paper', paper);
    else url.searchParams.delete('paper');
    url.hash = '';
    try { history.replaceState(null, '', url); } catch (_) { /* file previews may restrict URL changes */ }
  }
  function reviewNeeded(q) {
    const s = state(q);
    return s.self === 'review' || (q.grading !== 'review' && s.selected && s.selected !== q.correct);
  }
  function graded(q) { return q.grading === 'single' || q.grading === 'judgment'; }

  function state(q) {
    if (!saved[q.id] || typeof saved[q.id] !== 'object') saved[q.id] = {};
    return saved[q.id];
  }
  function persist() {
    if (!storageWorks) return;
    try { localStorage.setItem(STORAGE, JSON.stringify(saved)); }
    catch (_) { storageWorks = false; document.body.classList.add('no-storage'); document.querySelector('.private-note').textContent = '当前浏览器无法保存进度'; }
  }
  function node(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text != null) el.textContent = text;
    return el;
  }
  function updateFilters() {
    document.querySelectorAll('[data-source]').forEach(button => {
      const on = button.dataset.source === source;
      button.classList.toggle('active', on); button.setAttribute('aria-pressed', String(on));
    });
    const bio = isBio();
    document.body.classList.toggle('bio-mode', bio);
    compact.value = source;
    $('bio-toolbar').hidden = $('bio-filter').hidden = $('bio-intro').hidden = !bio;
    $('water-intro').hidden = bio;
    document.querySelector('.hero').setAttribute('aria-labelledby', bio ? 'bio-title' : 'page-title');
    document.querySelector('.footer > a').href = bio ? '#bio-title' : '#page-title';
    document.title = (bio ? '生物法练习（一至四） · 水污染控制工程' : '水处理习题') + ' · ShareAnswer';
    $('study-title').textContent = bio ? '按原卷或题型练习' : '按题型或关键词查找';
    $('search').placeholder = bio ? '搜索题目或解析，如污泥龄、BOD5' : '搜索题目或解析，如污泥龄、混凝';
    $('reset').textContent = bio ? '重置四卷进度' : '重置进度';
    papers.forEach(({btn}, i) => btn.setAttribute('aria-pressed', String(i === paper)));
    const types = bio ? papers[paper].types : [...new Set(items.map(q => q.section))];
    if (lastTypes !== types.join()) {
      $('section-filter').replaceChildren(new Option('全部题型', 'all'), ...types.map(name => new Option(name, name)));
      lastTypes = types.join();
    }
    if (!types.includes(section)) section = 'all';
    $('section-filter').value = section;

  }
  function updateProgress() {
    const group = isBio() ? papers[paper].group : items;
    const completed = group.filter(q => state(q).viewed).length;
    const marked = group.filter(q => graded(q) && state(q).selected);
    const correct = marked.filter(q => state(q).selected === q.correct).length;
    $('progress-label').textContent = isBio() ? '生物法 · ' + (paper ? paperName(paper) + '进度' : '四卷总进度') : '水处理总进度';
    $('completed-count').textContent = completed;
    $('total-count').textContent = ' / ' + group.length;
    $('progress-fill').style.width = (group.length ? completed / group.length * 100 : 0) + '%';
    $('score-summary').textContent = marked.length ? '已作答 ' + marked.length + ' 道计分题，答对 ' + correct + ' 道。' :
      group.some(graded) ? '完成选择或判断题后，这里会记录作答情况。' : '展开解析核对要点，可标记已掌握或再复习。';
  }
  function addComparison(card, q) {
    const table = node('table', 'comparison');
    table.setAttribute('aria-label', q.prompt);
    const head = table.createTHead(), body = table.createTBody();
    q.table.forEach((cells, i) => {
      const row = (i ? body : head).insertRow();
      cells.forEach((value, j) => {
        const cell = node(!i || !j ? 'th' : 'td', '', value);
        if (!i || !j) cell.scope = i ? 'row' : 'col';
        if (i && j) cell.dataset.label = q.table[0][j].includes('MBR') ? 'MBR' : q.table[0][j].replace(' 工艺', '');
        row.appendChild(cell);
      });
    });
    card.appendChild(table);
  }
  function answerBody(text) {
    const container = node('div', 'answer');
    const parts = String(text || '').split(/(https?:\/\/[^\s）)；;，。]+)/g);
    parts.forEach(part => {
      if (/^https?:\/\//.test(part)) {
        const a = node('a', '', part); a.href = part; a.target = '_blank'; a.rel = 'noopener noreferrer'; container.appendChild(a);
      } else container.appendChild(document.createTextNode(part));
    });
    return container;
  }
  function renderCard(q) {
    const s = state(q), card = node('article', 'question');
    card.id = q.id;
    if (q.paper) card.classList.add('bio-question');
    if (q.grading === 'review' && q.paper) card.classList.add('reference-only');
    const meta = node('div', 'question-meta');
    meta.append(node('span', 'index-mark', q.paper ? '生物法 · ' + paperName(q.paper) : sourceNames[q.source] || q.source), node('span', 'tag', q.section), node('span', '', '第 ' + q.number + ' 题'));
    if (q.originalNumber) meta.append(node('span', '', '原卷 ' + q.originalNumber));
    if (q.grading === 'review') meta.append(node('span', 'tag review', '参考题 · 不计分'));
    card.append(meta, node('h3', '', q.prompt));
    if (q.options && q.options.length) {
      const options = node('div', 'options'); options.setAttribute('role', 'group'); options.setAttribute('aria-label', '选择答案');
      q.options.forEach(opt => {
        const btn = node('button', 'option'); btn.type = 'button';
        const selected = s.selected === opt.key;
        if (q.paper && s.revealed && graded(q) && opt.key === q.correct) btn.classList.add('correct-answer');
        if (selected) btn.classList.add('selected');
        if (selected && q.grading !== 'review' && opt.key !== q.correct) btn.classList.add('wrong');
        btn.setAttribute('aria-pressed', String(selected));
        btn.append(node('span', 'key', opt.key), node('span', '', opt.text === opt.key ? (opt.key === '对' ? '判断为正确' : '判断为错误') : opt.text));
        btn.addEventListener('click', () => { s.selected = opt.key; s.viewed = true; if (q.grading !== 'review' || q.paper) s.revealed = true; persist(); renderCardInPlace(q); updateProgress(); });
        options.appendChild(btn);
      });
      card.appendChild(options);
      if (s.selected) {
        let msg = '已选择 ' + s.selected + '。请结合解析自行核对。', style = '';
        if (q.grading !== 'review') {
          const right = s.selected === q.correct;
          msg = right ? '回答正确，查看下方解析。' : '这次选择不正确，可结合下方解析再试。';
          style = right ? ' good' : ' bad';
        }
        const feedback = node('p', 'feedback' + style, msg); feedback.setAttribute('role', 'status'); card.appendChild(feedback);
      }
    }
    const toggle = node('button', 'answer-toggle', s.revealed ? '收起解析 ↑' : '查看答案与解析 ↓');
    toggle.type = 'button'; toggle.setAttribute('aria-expanded', String(!!s.revealed));
    toggle.addEventListener('click', () => { s.revealed = !s.revealed; if (s.revealed) s.viewed = true; persist(); renderCardInPlace(q); updateProgress(); });
    card.appendChild(toggle);
    if (s.revealed) {
      if (q.paper) {
        const solution = node('div', 'answer');
        q.answer.split('\n').forEach((line, i) => {
          const title = !i && !['名词解释', '简答题'].includes(q.section);
          solution.appendChild(node('p', title ? 'key-answer' : '', line));
        });
        card.appendChild(solution);
        if (q.table) addComparison(card, q);
        if (q.note) card.appendChild(node('p', 'assumption', q.note));
        if (q.courseSource) {
          const label = q.courseSource.startsWith('第') ? '相关课件 · ' : '依据 · ';
          card.appendChild(node('p', 'course-reference', label + q.courseSource));
        }
        if (q.links) {
          const refs = node('div', 'reading');
          q.links.forEach(([name, url]) => {
            const link = node('a', '', name + ' ↗');
            link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer';
            refs.appendChild(link);
          });
          card.appendChild(refs);
        }
      } else {
        card.appendChild(answerBody(q.answer));
        if (q.courseSource) card.appendChild(node('p', 'course-reference', '课件参考：' + q.courseSource));
        if (q.note) card.appendChild(answerBody(q.note));
      }
      if (q.grading === 'self' || q.grading === 'review') {
        const group = node('div', 'self-controls'); group.appendChild(node('span', '', '自评：'));
        [['understood', '已掌握'], ['review', '再复习']].forEach(([value, text]) => {
          const btn = node('button', s.self === value ? 'selected' : '', text); btn.type = 'button'; btn.setAttribute('aria-pressed', String(s.self === value));
          btn.addEventListener('click', () => { s.self = value; s.viewed = true; persist(); renderCardInPlace(q); updateProgress(); }); group.appendChild(btn);
        });
        card.appendChild(group);
      }
    }
    return card;
  }
  function renderCardInPlace(q) {
    const old = $(q.id);
    if (!old) return;
    if (isBio() && $('bio-review').checked && !reviewNeeded(q)) {
      const nearbyId = old.nextElementSibling?.id || old.previousElementSibling?.id;
      render();
      if (nearbyId) revealTarget(nearbyId);
      else {
        $('bio-review').focus({preventScroll:true});
        $('bio-toolbar').scrollIntoView({block:'center',behavior:'instant'});
      }
      return;
    }
    const i = [...old.querySelectorAll('button')].indexOf(document.activeElement);
    const next = renderCard(q);
    old.replaceWith(next);
    if (i >= 0) next.querySelectorAll('button')[i]?.focus({preventScroll:true});
  }
  function render() {
    updateFilters(); updateProgress();
    const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
    const scope = isBio() ? papers[paper].group : items;
    const visible = scope.filter(q => {
      if (source !== 'all' && q.source !== source) return false;
      if (section !== 'all' && q.section !== section) return false;
      if (isBio() && $('bio-review').checked && !reviewNeeded(q)) return false;
      return terms.every(term => searchText.get(q.id).includes(term));
    });
    const fragment = document.createDocumentFragment();
    visible.forEach(q => fragment.appendChild(renderCard(q)));
    root.replaceChildren(fragment); $('empty').hidden = !!visible.length;
    $('result-count').textContent = '显示 ' + visible.length + ' 道题，共 ' + scope.length + ' 道';
    $('clear-filters').textContent = isBio() ? '查看生物法全部题目' : '清除筛选';
    $('empty').querySelector('p').textContent = isBio() && $('bio-review').checked ?
      '当前范围内没有匹配的错题或标记为“再复习”的题目。' : '试试更短的关键词，或切换题目分类。';
    if (isBio()) {
      const jump = $('bio-jump');
      jump.replaceChildren(new Option('选择题号', ''), ...visible.map(q =>
        new Option(paperName(q.paper) + ' · ' + q.section + ' ' + q.number, q.id)));
      jump.disabled = !visible.length;
    }
  }
  function revealTarget(id) {
    const target = $(id);
    if (!target) return;
    target.tabIndex = -1;
    target.focus({preventScroll:true});
    target.scrollIntoView({block:'start',behavior:'instant'});
  }
  function goToHash() {
    let id; try { id = decodeURIComponent(location.hash.slice(1)); } catch (_) { return false; }
    const q = byId.get(id);
    if (!q) return false;
    if (q.paper) {
      source = 'biological';
      paper = q.paper;
    } else if (source !== q.source) source = 'all';
    section = 'all'; query = ''; $('search').value = ''; $('bio-review').checked = false;
    state(q).revealed = true;
    render();
    requestAnimationFrame(() => revealTarget(id));
    return true;
  }
  function chooseSource(next) {
    source = next; paper = 0; section = 'all'; $('bio-review').checked = false;
    syncLocation(); render();
  }
  document.querySelectorAll('[data-source]').forEach(button =>
    button.addEventListener('click', () => chooseSource(button.dataset.source)));
  $('section-filter').addEventListener('change', event => { section = event.target.value; render(); });
  $('bio-review').addEventListener('change', () => {
    const below = $('controls').getBoundingClientRect().bottom <= 0;
    render();
    if (below) $('bio-toolbar').scrollIntoView({block:'start', behavior:'instant'});
  });
  $('bio-jump').addEventListener('change', event => {
    const id = event.target.value;
    event.target.value = '';
    if (id) revealTarget(id);
  });
  $('search').addEventListener('input', event => { query = event.target.value; render(); });
  $('clear-search').addEventListener('click', () => { query = ''; $('search').value = ''; render(); $('search').focus(); });
  $('clear-filters').addEventListener('click', () => { query = ''; $('search').value = ''; chooseSource(isBio() ? 'biological' : 'all'); });
  function setRevealed(show) {
    root.querySelectorAll('.question').forEach(card => { state(byId.get(card.id)).revealed = show; });
    persist(); render();
  }
  $('expand-all').addEventListener('click', () => setRevealed(true));
  $('collapse-all').addEventListener('click', () => setRevealed(false));
  $('reset').addEventListener('click', () => {
    if (!window.confirm(isBio() ? '清除本浏览器中生物法四份练习的作答、自评和进度？其他模块不受影响。' : '确定清除这台设备上保存的全部水处理习题作答、自评和进度吗？')) return;
    if (isBio()) papers[0].group.forEach(q => { delete saved[q.id]; });
    else saved = {};
    $('bio-review').checked = false;
    persist(); render();
  });
  window.addEventListener('hashchange', goToHash);
  if (!items.length) { $('result-count').textContent = '题目加载失败，请刷新页面重试。'; return; }
  if (!goToHash()) render();
}());
