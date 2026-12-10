(() => {
  'use strict';
  const get = id => document.getElementById('study-' + id);
  const words = window.PUBLIC_RESEARCH_WORDS;
  const review = window.PUBLIC_RESEARCH_REVIEWS;
  const corpus = window.PREVIEW_CORPUS;
  const overview = get('overview');
  if (!words || !review || !Array.isArray(corpus)) {
    overview.textContent = '研究数据暂未载入。请刷新页面或返回教材阅读器。';
    get('form').hidden = true;
    return;
  }

  const nodes = Object.fromEntries([
    'query', 'category', 'secondary', 'document', 'status-filter', 'overview',
    'examples', 'result-list', 'result-status', 'results-heading', 'pages',
    'previous', 'next', 'page-status', 'export'
  ].map(key => [key, get(key)]));
  const label = words.labels;
  const articles = new Map(corpus.flatMap(article => {
    const chars = Array.from(article.text);
    if (words.documents[article.id]?.length !== chars.length || !review.documents[article.id]) return [];
    return [[article.id, { ...article, chars }]];
  }));
  const number = new Intl.NumberFormat('zh-CN');
  const modelNames = ['通义千问', '书生·浦语'];
  const statuses = {
    word: { focus: '优先复核', initial: '待复核初标' },
    reading: { continuous: '可连读', defer: '暂缓分组', proposed: '有拟议停点', mixed: '含待复核停点' },
    activation: { agree: '两模型同类候选', single: '仅一模型提示', disagree: '模型有分歧', pending: '待判', excluded: '常规候选' },
    poetry: { supported: '语境支持', debate: '保留异说', ordinary: '常规或其他句法' },
    cross: { same: '相合', partial: '部分相合', different: '分歧', detail: '细节待对照', open: '暂未判定' }
  };
  const additionalFunctions = {
    ADD: '并列', CONTRAST: '转折', CONCESSION: '让步', CONDITIONAL: '假设', CONDITION: '条件', CAUSE: '原因',
    RESULT: '结果', PURPOSE: '目的', ELABORATION: '解释', TEMPORAL: '时间', COMPARATIVE: '比较',
    QUESTION: '疑问', RHETORICAL: '反问', EXCLAMATION: '感叹', IMPERATIVE: '祈使', CONJECTURE: '推测',
    WISH: '愿望', LIMITATIVE: '限制范围', CHANGE_OF_STATE: '变化', TOPIC_PAUSE: '话题停顿',
    ASSERT: '陈述', PROHIBITION: '禁止', SEQUENCE: '承接', ALTERNATIVE: '选择'
  };
  const functionName = code => label.functions[code] || additionalFunctions[code] || code;
  const gram = record => [
    label.pos[record[2]],
    label.roles[record[3]],
    record[4] && label.pos[record[4]],
    ...record[5].map(code => label.usage[code]),
    ...record[6].map(functionName)
  ].filter(Boolean);
  const text = (article, start, end) => article.chars.slice(start, end).join('');
  const context = (article, start, end) => {
    const clauses = words.documents[article.id].sentences;
    let low = 0;
    let high = clauses.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (clauses[mid][1] <= start) low = mid + 1;
      else high = mid;
    }
    const found = clauses[low];
    return found ? [Math.min(start, found[0]), Math.max(end, found[1])] : [start, end];
  };

  const examples = {
    word: [['使动'], ['宾语前置标记'], ['其 推测']],
    reading: [['陋室铭'], ['何陋之有'], ['予观夫']],
    activation: [['名词作状语'], ['使动'], ['意动']],
    poem: [['凋朱颜'], ['倒装', 'lines'], ['使动']],
    ci: [['凭高'], ['省略', 'lines'], ['形容词名物化']],
    cross: [['疑问'], ['介词'], ['主谓分层']]
  };
  const opts = list => list.map(s => [s, s]);
  const posCategories = [...new Set([
    ...Object.values(label.pos), ...Object.values(label.roles), ...Object.values(label.usage),
    ...Object.values(label.functions), ...Object.values(additionalFunctions)
  ])];
  const modes = {
    word: {
      title: '词性与语法',
      detail: '在词形、语境词性、句法角色与用法标签之间反查。各词位可回到原句。',
      types: opts(posCategories),
      filter: '词性或语法标签',
      statuses: Object.entries(statuses.word)
    },
    reading: {
      title: '句读细读',
      detail: '按底本浏览阅读分段，或查看古文句内停点、分组理由与备选读法。',
      filter: '显示内容',
      types: [['rhythm', '古文句内试读'], ['segments', '阅读分段']],
      statuses: Object.entries(statuses.reading)
    },
    activation: {
      title: '活用初筛',
      detail: '按语法标签查找候选词位，可展开两模型的判断与理由。模型相合仍须结合语境核验。',
      filter: '活用标签',
      types: opts([...new Set(review.activation.flatMap(row => row[4]))]),
      statuses: Object.entries(statuses.activation)
    },
    poem: {
      title: '古诗逐句',
      detail: '按句段浏览诗句分析，或按词位筛选活用、常规古义和保留异说。',
      filter: '语境标签',
      statuses: Object.entries(statuses.poetry),
      genre: '古诗'
    },
    ci: {
      title: '词作逐句',
      detail: '按句段浏览词作分析，或按词位筛选活用、常规古义和保留异说。',
      filter: '语境标签',
      statuses: Object.entries(statuses.poetry),
      genre: '词'
    },
    cross: {
      title: '双模型对照',
      detail: '核对两模型对词性或句读片段的精简判断与论据。可通过原文核实。',
      filter: '对照类型',
      types: [['pos', '词性用法'], ['rhythm', '句内分组']],
      statuses: [...Object.entries(statuses.cross), ['evidence', '有证据分歧']]
    }
  };
  for (const key of ['poem', 'ci']) {
    modes[key].types = opts([...new Set([...articles.values()].filter(a => a.genre === modes[key].genre)
      .flatMap(a => review.documents[a.id].poetry.flatMap(line => line[3].map(item => item[3]))))]);
  }

  const queryParams = new URLSearchParams(location.search);
  let view = Object.hasOwn(modes, queryParams.get('view')) ? queryParams.get('view') : 'word';
  let result = [];
  let page = 0;
  const pageSize = 14;
  function fill(select, options, blank, desired) {
    const mapped = options.map(([value, name]) => new Option(name, value));
    select.replaceChildren(...(blank ? [new Option(blank, '')] : []), ...mapped);
    if ([...select.options].some(option => option.value === desired)) select.value = desired;
  }
  function eligible() {
    return [...articles.values()].filter(a => !modes[view].genre || a.genre === modes[view].genre);
  }
  function isPoetic() { return view === 'poem' || view === 'ci'; }

  function syncControlVisibility() {
    const showPoeticLabels = !isPoetic() || nodes.secondary.value !== 'lines';
    get('category-label').hidden = !showPoeticLabels;
    get('status-filter-label').hidden = !showPoeticLabels || (view === 'reading' && nodes.category.value === 'segments');
  }
  function featured(query, mode) {
    const button = element('button', query);
    button.type = 'button';
    button.addEventListener('click', () => {
      nodes.query.value = query;
      if (isPoetic()) nodes.secondary.value = mode || 'cases';
      nodes.category.selectedIndex = 0;
      nodes['status-filter'].value = '';
      nodes.document.value = '';
      run();
    });
    return button;
  }
  function configure(target, supplied = {}) {
    view = target;
    const meta = modes[view];
    const works = eligible();
    fill(nodes.document, works.map(a => [a.id, a.title]), '全部篇目', supplied.document);
    fill(nodes.category, meta.types, view === 'reading' ? '' : '全部', supplied.category);
    fill(nodes['status-filter'], meta.statuses, '全部状态', supplied.status);
    fill(nodes.secondary, [['cases','按词位'],['lines','按句段']], '', supplied.unit);
    get('secondary-label').hidden = !isPoetic();
    get('category-title').textContent = meta.filter;
    overview.textContent = meta.detail;
    document.querySelectorAll('.study-views button').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.view === view));
    });
    nodes.examples.replaceChildren(element('span', '试一试'), ...examples[view].map(args => featured(...args)));
    syncControlVisibility();
  }

  const normalize = value => String(value || '').normalize('NFKC').replace(/[\p{P}\p{Z}\s]/gu, '').toLowerCase();
  const aliases = {
    倒装: ['倒装','前置','后置','易位','语序'],
    省略: ['省略','补出','承前','省去'],
    使动: ['使动'],
    意动: ['意动'],
    为动: ['为动'],
    动词化: ['用作动词','动词化'],
    既有义: ['既有','古义','常规'],
    古义: ['古义','常规','既有义'],
    通假: ['通假','借作']
  };
  const tagsOf = values => [...new Set(values.filter(Boolean))];

  function options() {
    return {
      document: nodes.document.value, category: nodes.category.value, status: nodes['status-filter'].value,
      unit: nodes.secondary.value, query: nodes.query.value.trim()
    };
  }
  function matchTerms(fields, terms) {
    if (!terms.length) return true;
    const haystacks = fields.filter(Boolean).map(normalize);
    return terms.every(term => (aliases[term] || [term]).some(alias => haystacks.some(field => field.includes(alias))));
  }
  function modelWords(vote, kind) {
    if (!vote?.length) return [];
    return kind === 'pos' ? [label.pos[vote[0]], label.roles[vote[1]], vote[2], vote[3]]
      : kind === 'rhythm' ? [statuses.reading[vote[0]], vote[2], vote[3]]
      : vote;
  }
  function matchingRows(params) {
    const terms = params.query.split(/\s+/).map(normalize).filter(Boolean);
    const scoped = params.document ? [articles.get(params.document)].filter(Boolean) : eligible();
    const out = [];
    function emit(a, start, end, kind, raw, tags, status, extra, wordsOnly = false) {
      const ownText = text(a,start,end);
      const shared = [a.title,a.author,ownText,...tags];
      if (!wordsOnly) {
        const [left,right] = context(a,start,end);
        shared.push(text(a,left,right));
      }
      if (matchTerms([...shared,...extra],terms)) {
        const relevance = terms.reduce((score, term) => score +
          (normalize(ownText) === term ? 3 : tags.some(tag => normalize(tag).includes(term)) ? 2 : 0), 0);
        out.push({ a,start,end,kind,raw,tags,status,relevance });
      }
    }

    if (view === 'activation' || view === 'cross') {
      for (const row of review[view]) {
        const [id,start,end,state,type,votes,notes] = row;
        const a = articles.get(id);
        if (!a || (params.document && id !== params.document)) continue;
        if (view === 'activation') {
          if ((params.category && !type.includes(params.category)) || (params.status && state !== params.status)) continue;
          emit(a,start,end,view,row,type,statuses.activation[state],votes.flatMap(vote => modelWords(vote,view)));
        } else {
          if ((params.category && type !== params.category) ||
              (params.status && (params.status === 'evidence' ? !row[8] : state !== params.status))) continue;
          emit(a,start,end,view,row,[type === 'pos' ? '词性用法' : '句内分组', ...votes.flatMap(vote => modelWords(vote,type).slice(0,-1))],
            statuses.cross[state], [notes,...votes.flatMap(vote => modelWords(vote,type).slice(-1))]);
        }
      }
    } else {
      for (const a of scoped) {
        const document = review.documents[a.id];
        if (view === 'word') {
          for (const token of words.documents[a.id].tokens) {
            const tags = tagsOf(gram(token));
            const status = token[7] ? 'focus' : 'initial';
            if ((params.category && !tags.includes(params.category)) || (params.status && params.status !== status)) continue;
            emit(a,token[0],token[1],'word',token,tags,statuses.word[status],[token[8]],true);
          }
        } else if (view === 'reading') {
          const segmented = params.category === 'segments';
          for (const line of document[segmented ? 'readings' : 'rhythm']) {
            if (!segmented && params.status && params.status !== line[3]) continue;
            emit(a,line[0],line[1],segmented ? 'reading' : 'rhythm',line,[],
              segmented ? '阅读分段' : statuses.reading[line[3]], segmented ? [] : [line[4],...line[5].map(piece => piece[4])]);
          }
        } else {
          const grammarTerm = terms.filter(term => modes[view].types.some(([value]) => normalize(value) === term) || ['使动','意动','为动'].includes(term));
          for (const line of document.poetry) {
            if (params.unit === 'lines') {
              emit(a,line[0],line[1],'line',line,[],modes[view].title,[line[2],...line[3].flatMap(c => c.slice(3,7))]);
              continue;
            }
            for (const item of line[3]) {
              const [start,end,status,category,gloss,reason,alternative] = item;
              if ((params.category && category !== params.category) || (params.status && status !== params.status)) continue;
              if (grammarTerm.some(term => !normalize(category).includes(term))) continue;
              emit(a,start,end,'case',{ item,line },[category],statuses.poetry[status],[gloss,reason,alternative]);
            }
          }
        }
      }
    }
    if (terms.length) out.sort((a,b) => b.relevance - a.relevance);
    return out;
  }

  function element(tag, value, className) {
    const node = document.createElement(tag);
    if (value) node.textContent = value;
    if (className) node.className = className;
    return node;
  }
  function badges(tags) {
    const row = element('div','','study-badges');
    for (const tag of tagsOf(tags)) row.append(element('span',tag));
    return row;
  }
  function markedQuote(a, left, right, start, end) {
    const quote = element('blockquote','','study-quote');
    quote.append(text(a,left,start),element('mark',text(a,start,end)),text(a,end,right));
    return quote;
  }
  function splitQuote(a, left, right, stop) {
    const quote = element('blockquote','','study-quote');
    let last = left;
    for (const p of stop || []) {
      quote.append(text(a,last,p),element('span',' / ','study-boundary'));
      last = p;
    }
    quote.append(text(a,last,right));
    return quote;
  }
  function link(a,start,end) {
    const result = element('a','定位原文');
    result.href = './?' + new URLSearchParams({ document: a.id, at: start, end });
    return result;
  }
  function addParagraph(parent, content, style) {
    if (content) parent.append(element('p',content,style));
  }
  function addPages(parent, notes) {
    if (notes?.length) addParagraph(parent, '释义出处索引 · ' + notes.map(([page,no]) => '第'+page+'页注'+no).join('、'), 'study-note');
  }
  function details(parent, name) {
    const block = element('details');
    block.append(element('summary',name));
    parent.append(block);
    return block;
  }
  function addCase(parent, a, item) {
    const [start,end,status,category,gloss,reason,alternative,references] = item;
    addParagraph(parent,text(a,start,end)+' · '+category+' · '+statuses.poetry[status]);
    addParagraph(parent,gloss && '句中释义 · '+gloss);
    addParagraph(parent,reason);
    addParagraph(parent,alternative && '备选解释 · '+alternative,'study-note');
    addPages(parent,references);
  }
  function addModels(container, row) {
    const kind = row.kind === 'activation' ? 'activation' : row.raw[4];
    const cut = details(container,'查看两模型依据');
    for (const [index,vote] of row.raw[5].entries()) {
      const item = element('div','','study-evidence');
      item.append(element('strong', modelNames[index]));
      if (!vote?.length) addParagraph(item,'未给出可显示的结构化意见。');
      else {
        const description = modelWords(vote,kind);
        addParagraph(item,description.slice(0,-1).filter(Boolean).join(' · '));
        if (kind === 'rhythm') item.append(splitQuote(row.a,row.start,row.end,vote[1]));
        addParagraph(item,description.at(-1));
      }
      if (kind === 'activation') row.raw[6][index].forEach(note => addParagraph(item,note,'study-note'));
      cut.append(item);
    }
    if (row.kind === 'cross') {
      addParagraph(cut,row.raw[6] && '证据对照 · '+row.raw[6],'study-note');
      addPages(cut,row.raw[7]);
    }
  }

  function resultCard(row) {
    const { a,start,end,kind,raw,tags,status } = row;
    const card = element('article','','study-result');
    const name = text(a,start,end).trim();
    card.append(element('h3', ['word','case','activation','cross'].includes(kind) ? name+' · '+a.title : a.title));
    card.append(element('p',[a.author,a.dynasty,a.volume].filter(Boolean).join(' · '),'study-source'));
    if (kind === 'rhythm') {
      card.append(splitQuote(a,start,end,raw[2]));
      addParagraph(card,raw[4]);
      const reasons = details(card,'查看分组理由');
      for (const piece of raw[5]) {
        const body = element('div','','study-evidence');
        body.append(splitQuote(a,piece[0],piece[1],piece[2]));
        addParagraph(body,piece[4]);
        for (const alternate of piece[5]) {
          body.append(splitQuote(a,piece[0],piece[1],alternate[0]));
          addParagraph(body,alternate[1],'study-note');
        }
        reasons.append(body);
      }
    } else if (kind === 'reading') {
      const [left,right] = context(a,start,end);
      card.append(markedQuote(a,left,right,start,end));
    } else if (kind === 'line') {
      card.append(splitQuote(a,start,end,[]));
      addParagraph(card,raw[2]);
      if (raw[3].length) {
        const list = details(card,'查看本句 '+raw[3].length+' 处辨析');
        for (const item of raw[3]) {
          const div = element('div','','study-evidence');
          addCase(div,a,item);
          list.append(div);
        }
      }
    } else {
      const [left,right] = kind === 'case' ? raw.line.slice(0,2) : context(a,start,end);
      card.append(markedQuote(a,left,right,start,end));
      if (kind === 'case') addCase(card,a,raw.item);
      if (kind === 'word') addParagraph(card,raw[8]);
      if (kind === 'activation' || kind === 'cross') addModels(card,row);
    }
    card.append(badges([status,...tags]),link(a,start,end));
    return card;
  }

  function paint(focus = false) {
    const pages = Math.max(1,Math.ceil(result.length / pageSize));
    nodes['result-status'].textContent = '找到 '+number.format(result.length)+' 条';
    nodes.export.disabled = !result.length;
    nodes['result-list'].replaceChildren(...result.slice(page*pageSize,(page+1)*pageSize).map(resultCard));
    if (!result.length) {
      nodes['result-list'].append(element('p','暂无匹配。可缩短关键词，或清空篇目与标签条件。','study-empty'));
    }
    nodes.pages.hidden = pages <= 1;
    nodes['page-status'].textContent = '第 '+(page+1)+' 页 / '+pages+' 页';
    nodes.previous.disabled = page === 0;
    nodes.next.disabled = page >= pages-1;
    if (focus) nodes['results-heading'].focus();
  }
  function run({ focus = false, update = true } = {}) {
    const params = options();
    result = matchingRows(params);
    page = 0;
    syncControlVisibility();
    paint(focus);
    if (!update) return;
    const address = new URL(location.href);
    address.search = '';
    if (view !== 'word') address.searchParams.set('view',view);
    if (params.query) address.searchParams.set('q',params.query);
    if (params.document) address.searchParams.set('document',params.document);
    if (params.category && (view !== 'reading' || params.category !== 'rhythm')) address.searchParams.set('category',params.category);
    if (params.status && !get('status-filter-label').hidden) address.searchParams.set('status',params.status);
    if (isPoetic() && params.unit === 'lines') address.searchParams.set('unit','lines');
    history.replaceState(null,'',address);
  }
  function exportResult() {
    const download = result.map(row => {
      const { a,start,end,kind,tags,status,raw } = row;
      const [left,right] = context(a,start,end);
      const fields = {
        document: a.id, title: a.title, author: a.author, volume: a.volume,
        start, end, offsetUnit: 'Unicode 码点', form: text(a,start,end), sentence: text(a,left,right),
        type: kind, tags, status
      };
      if (kind === 'case') Object.assign(fields,{ gloss:raw.item[4],reason:raw.item[5],alternative:raw.item[6],pages:raw.item[7] });
      if (kind === 'line') Object.assign(fields,{ analysis:raw[2],cases:raw[3].map(([s,e,state,tag,gloss,reason,alternative,pages]) => ({
        start:s,end:e,form:text(a,s,e),status:statuses.poetry[state],tag,gloss,reason,alternative,pages
      })) });
      if (kind === 'word') Object.assign(fields,{ role:label.roles[raw[3]],reason:raw[8] });
      if (kind === 'rhythm') Object.assign(fields,{ lightPauses:raw[2],reason:raw[4] });
      if (kind === 'activation' || kind === 'cross') {
        const type = kind === 'activation' ? kind : raw[4];
        fields.models = modelNames.map((model,i) => ({
          model, judgment: modelWords(raw[5][i],type), ...(type === 'rhythm' ? { lightPauses:raw[5][i]?.[1] || [] } : {})
        }));
      }
      return JSON.stringify(fields);
    });
    const url = URL.createObjectURL(new Blob([download.join('\n')+'\n'],{ type:'application/x-ndjson;charset=utf-8' }));
    const a = element('a');
    a.href = url;
    a.download = modes[view].title+'-公开语料检索.jsonl';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url),5000);
  }

  for (const button of document.querySelectorAll('.study-views button')) {
    button.addEventListener('click',() => {
      const selected = nodes.document.value;
      nodes.query.value = '';
      configure(button.dataset.view,{ document:selected });
      run();
    });
  }
  get('form').addEventListener('submit',event => { event.preventDefault(); run({ focus:true }); });
  for (const field of [nodes.document,nodes.category,nodes.secondary,nodes['status-filter']]) {
    field.addEventListener('change',() => run());
  }
  get('clear').addEventListener('click',() => { nodes.query.value = ''; configure(view); run(); });
  nodes.previous.addEventListener('click',()=> { if (page>0) { page--;paint(true); } });
  nodes.next.addEventListener('click',()=> { if ((page+1)*pageSize<result.length) { page++;paint(true); } });
  nodes.export.addEventListener('click',exportResult);
  nodes.query.value = (queryParams.get('q') || '').slice(0,200);
  configure(view,{
    document: queryParams.get('document'), category: queryParams.get('category'),
    status: queryParams.get('status'), unit: queryParams.get('unit')
  });
  run({ update:false });
})();
