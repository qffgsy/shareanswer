(() => {
  'use strict';
  const get = id => document.getElementById('study-' + id);
  const words = window.PUBLIC_RESEARCH_WORDS;
  const review = window.PUBLIC_RESEARCH_REVIEWS;
  const prose = window.PUBLIC_RESEARCH_PROSE;
  const corpus = window.PREVIEW_CORPUS;
  const overview = get('overview');
  if (!words || !review || !Array.isArray(corpus)) {
    overview.textContent = '研究数据暂未载入。请刷新页面或返回教材阅读器。';
    get('form').hidden = true;
    return;
  }

  const nodes = Object.fromEntries([
    'query', 'category', 'secondary', 'genre', 'document', 'status-filter', 'overview',
    'examples', 'result-list', 'result-status', 'results-heading', 'pages',
    'previous', 'next', 'page-status', 'export'
  ].map(key => [key, get(key)]));
  const label = words.labels;
  const articles = new Map(corpus.flatMap(article => {
    const chars = Array.from(article.text);
    if (words.documents[article.id]?.length !== chars.length || !review.documents[article.id]) return [];
    return [[article.id, { ...article, chars }]];
  }));
  const genreLabels = { 文言文: '古文', 古诗: '古诗', 词: '词作' };
  const supplementalArticle = source => ({ ...source, chars: Array.from(source.text), supplemental: true });
  const proseArticles = new Map(Object.keys(prose?.documents || {}).flatMap(id => {
    const supplemental = prose.supplements[id];
    if (supplemental) return [[id,supplementalArticle({...supplemental,genre:'文言文'})]];
    return articles.has(id) ? [[id,articles.get(id)]] : [];
  }));
  const poetryArticles = new Map([
    ...[...articles].filter(([,a]) => a.genre === '古诗' || a.genre === '词'),
    ...Object.entries(review.poetrySupplements || {}).map(([id,a]) => [id,supplementalArticle(a)])
  ]);
  const allActivationArticles = new Map([...proseArticles,...poetryArticles]);
  const aq = window.ActivationQuery;
  const parseActivation = window.ExamSearch?.createActivationParser([...allActivationArticles.values()]);
  const hasUnifiedReview = Boolean(prose && review.textbookNotes && review.poetrySupplements);
  if (!prose) document.querySelector('button[data-view="prose"]').hidden = true;
  if (!hasUnifiedReview) document.querySelector('button[data-view="all-activation"]').hidden = true;
  const number = new Intl.NumberFormat('zh-CN');
  const modelNames = ['通义千问', '书生·浦语'];
  const statuses = {
    word: { focus: '优先复核', initial: '待复核初标', textbook: '据教材订正' },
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
  function reviewLines(article) {
    return article.genre === '文言文' ? prose.documents[article.id] :
      review.documents[article.id]?.poetry || review.poetrySupplements[article.id].poetry;
  }
  const context = (article, start, end) => {
    const clauses = words.documents[article.id]?.sentences || reviewLines(article);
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
    syntax:[['动宾结构'],['古诗中的述宾短语'],['《曹刿论战》中“之”作宾语'],['以“求”为动词的动宾短语']],
    word: [['使动'], ['宾语前置标记'], ['其 推测']],
    reading: [['陋室铭'], ['何陋之有'], ['予观夫']],
    activation: [['名词作状语'], ['使动'], ['意动']],
    'all-activation': [['古诗里表示方向的名词作状语'], ['把……当作……的用法'], ['凋朱颜'],
      ['名词修饰动作，说明在什么地方或朝哪边'], ['《劝学》里哪个“水”字是在说游泳'], ['词作中像某物一样的名词作状语'], ['《小石潭记》修饰“行”的名词']],
    prose: [['不蔓不枝'], ['为动'], ['朝发白帝'], ['使动']],
    poem: [['凋朱颜'], ['倒装', 'lines'], ['使动']],
    ci: [['凭高'], ['省略', 'lines'], ['形容词名物化']],
    cross: [['疑问'], ['介词'], ['主谓分层']]
  };
  const opts = list => list.map(s => [s, s]);
  function reviewTypes(works, includePhenomena = false) {
    const types = new Set();
    for (const article of works) {
      for (const line of reviewLines(article)) {
        for (const item of line[3]) {
          types.add(item[3]);
          if (includePhenomena && item[8]) types.add(item[8]);
        }
      }
    }
    return opts([...types].sort((a,b) => Number(a === '常规用法') - Number(b === '常规用法') || a.localeCompare(b,'zh-CN')));
  }
  const posCategories = [...new Set([
    ...Object.values(label.pos), ...Object.values(label.roles), ...Object.values(label.usage),
    ...Object.values(label.functions), ...Object.values(additionalFunctions)
  ])];
  const modes = {
    syntax:{
      title:'动宾结构',
      detail:'只列人工确认范围的动宾短语。选中宾语时，仍可对照完整短语。词性和活用另行辨析。',
      filter:'宾语特点',types:[['pronoun','代词作宾语'],['long','多字宾语']],statuses:[]
    },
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
    'all-activation': {
      title: '全库活用检索',
      detail: `${number.format(allActivationArticles.size)} 篇古文、古诗和词作。可描述用法，也可指定篇目、原句和字词。按语境支持程度排序，保留异说。`,
      filter: '活用类型',
      types: reviewTypes(allActivationArticles.values()),
      statuses: Object.entries(statuses.poetry)
    },
    prose: {
      title: '古文活用复核',
      detail: prose ? `${number.format(prose.counts.articles)} 篇古文，${number.format(prose.counts.segments)} 个教材句段。可按词位检索用法和句式，也可按句段查看原注与校读依据。` : '古文复核数据暂未载入。',
      filter: '用法或句式',
      types: reviewTypes(proseArticles.values(), true),
      statuses: Object.entries(statuses.poetry),
      genre: '文言文'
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
    modes[key].types = reviewTypes([...poetryArticles.values()].filter(a => a.genre === modes[key].genre));
  }

  const queryParams = new URLSearchParams(location.search);
  const requested = queryParams.get('view');
  let view = Object.hasOwn(modes, requested) && (requested !== 'prose' || prose) &&
    (requested !== 'all-activation' || hasUnifiedReview) ? requested : 'word';
  let currentIntent = null;
  let result = [];
  let page = 0;
  const pageSize = 14;
  function fill(select, options, blank, desired) {
    const mapped = options.map(([value, name]) => new Option(name, value));
    select.replaceChildren(...(blank ? [new Option(blank, '')] : []), ...mapped);
    if ([...select.options].some(option => option.value === desired)) select.value = desired;
  }
  function eligible() {
    if(view==='syntax')return [...articles.values()].filter(a=>!nodes.genre.value||a.genre===nodes.genre.value);
    if (view === 'all-activation') return [...allActivationArticles.values()].filter(a => !nodes.genre.value || a.genre === nodes.genre.value);
    if (view === 'prose') return [...proseArticles.values()];
    if (modes[view].genre) return [...poetryArticles.values()].filter(a => a.genre === modes[view].genre);
    return [...articles.values()];
  }
  function hasReviewUnits() { return view === 'prose' || view === 'poem' || view === 'ci'; }

  function syncControlVisibility() {
    const showLabels = !hasReviewUnits() || nodes.secondary.value !== 'lines';
    get('category-label').hidden = !showLabels;
    get('status-filter-label').hidden = view==='syntax' || !showLabels || (view === 'reading' && nodes.category.value === 'segments');
  }
  function featured(query, mode, category = '') {
    const button = element('button', query);
    button.type = 'button';
    button.addEventListener('click', () => {
      nodes.query.value = query;
      if (hasReviewUnits()) nodes.secondary.value = mode || 'cases';
      if (category) nodes.category.value = category;
      else nodes.category.selectedIndex = 0;
      nodes['status-filter'].value = '';
      nodes.genre.value = '';
      refreshDocuments('');
      run();
    });
    return button;
  }
  function refreshDocuments(selected = nodes.document.value) {
    const showGenre = view === 'all-activation' && !nodes.genre.value;
    fill(nodes.document, eligible().map(a => [a.id, showGenre ? a.title+' · '+genreLabels[a.genre] : a.title]),
      '全部篇目', selected);
  }
  function configure(target, supplied = {}) {
    view = target;
    const meta = modes[view];
    fill(nodes.genre, Object.entries(genreLabels), '全部体裁', supplied.genre);
    get('genre-label').hidden = !['all-activation','syntax'].includes(view);
    refreshDocuments(supplied.document || '');
    fill(nodes.category, meta.types, view === 'reading' ? '' : '全部', supplied.category);
    fill(nodes['status-filter'], meta.statuses, '全部状态', supplied.status);
    fill(nodes.secondary, [['cases','按词位'],['lines','按句段']], '', supplied.unit);
    get('secondary-label').hidden = !hasReviewUnits();
    get('category-title').textContent = meta.filter;
    nodes.query.placeholder = view==='syntax'?'查动宾短语、宾语、篇名或原句':view === 'all-activation' ? '输入字词、原句或用自然语言描述用法' : '字词、用法或释义，多条件以空格分开';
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
      genre: nodes.genre.value, unit: nodes.secondary.value, query: nodes.query.value.trim()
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
  function matchesActivation(article, line, item, intent) {
    return !intent?.active || aq.matches(aq.fromItem(article,line,item),intent);
  }
  function matchingRows(params, intent) {
    if (intent?.unknownTitle) return [];
    const terms = (intent?.active ? intent.fragment : params.query).split(/\s+/).map(normalize).filter(Boolean);
    const scoped = eligible().filter(a => (!params.document || a.id === params.document) &&
      (!intent?.active || aq.scopeOK(a,intent)));
    const out = [];
    function emit(a, start, end, kind, raw, tags, status, extra, wordsOnly = false) {
      const ownText = text(a,start,end);
      const shared = [a.title,a.author,ownText,...tags];
      if (!wordsOnly) {
        const [left,right] = kind === 'case' ? raw.line : context(a,start,end);
        shared.push(text(a,left,right));
      }
      if (matchTerms([...shared,...extra],terms)) {
        const relevance = terms.reduce((score, term) => score +
          (normalize(ownText) === term ? 3 : tags.some(tag => normalize(tag).includes(term)) ? 2 : 0), 0);
        const data=kind==='case' && intent?.active ? aq.fromItem(a,raw.line,raw.item) : null;
        out.push({ a,start,end,kind,raw,tags,status,relevance:relevance+(data?aq.score(data,intent):0),
          queryHints:data?aq.hints(data,intent):[] });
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
            const status = token[9] === 'textbook' ? 'textbook' : token[7] ? 'focus' : 'initial';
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
          const isProse = a.genre === '文言文';
          const grammarTerm = view === 'poem' || view === 'ci' ? terms.filter(term =>
            modes[view].types.some(([value]) => normalize(value) === term) || ['使动','意动','为动'].includes(term)) : [];
          for (const line of reviewLines(a)) {
            if (hasReviewUnits() && params.unit === 'lines') {
              emit(a,line[0],line[1],'line',line,[],modes[view].title,[
                !isProse || line[5] ? line[2] : '', ...line[3].flatMap(c => [...c.slice(3,7),c[8]])
              ]);
              continue;
            }
            for (const item of line[3]) {
              const [start,end,status,category,gloss,reason,alternative] = item;
              const type = tagsOf([category,item[8]]);
              if ((params.category && !type.includes(params.category)) || (params.status && status !== params.status)) continue;
              if (grammarTerm.some(term => !normalize(category).includes(term))) continue;
              if (!matchesActivation(a,line,item,intent)) continue;
              emit(a,start,end,'case',{ item,line },type,statuses.poetry[status],[gloss,reason,alternative]);
            }
          }
        }
      }
    }
    if (terms.length || intent?.active) out.sort((a,b) => b.relevance - a.relevance);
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
    if (a.supplemental) {
      const open = element('button','定位原文');
      open.type = 'button';
      open.addEventListener('click',() => {
        const dialog = get('prose-source');
        get('prose-source-title').textContent = a.title;
        get('prose-source-edition').textContent = [a.author,a.dynasty,a.volume,a.work_source].filter(Boolean).join(' · ');
        const quote = markedQuote(a,0,a.chars.length,start,end);
        get('prose-source-text').replaceChildren(quote);
        dialog.showModal();
        quote.querySelector('mark').scrollIntoView({block:'nearest'});
      });
      return open;
    }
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
  function textbookNotes(article, references) {
    const noteIndex = article.genre === '文言文' ? prose.notes : review.textbookNotes;
    return references.map(ref => {
      const [id,scope] = Array.isArray(ref) ? ref : [ref,''];
      const [term,text,printedPage,originalNumber] = noteIndex[id];
      return {id,term,text,printedPage,originalNumber,scope};
    });
  }
  function addTextbookNotes(parent, article, refs) {
    if (!refs.length) return;
    const block = details(parent,'查看教材原注（'+refs.length+' 条）');
    for (const note of textbookNotes(article,refs)) {
      const item = element('div','','study-evidence');
      item.append(element('strong',[note.term,'第 '+note.printedPage+' 页注 '+note.originalNumber,note.scope].filter(Boolean).join(' · ')));
      addParagraph(item,note.text);
      block.append(item);
    }
  }
  function addCase(parent, a, item) {
    const [start,end,status,category,gloss,reason,alternative,references] = item;
    addParagraph(parent,text(a,start,end)+' · '+category+' · '+statuses.poetry[status]);
    addParagraph(parent,gloss && '句中释义 · '+gloss);
    addParagraph(parent,reason);
    addParagraph(parent,alternative && '备选解释 · '+alternative,'study-note');
    if (a.genre === '文言文' || review.textbookNotes) addTextbookNotes(parent,a,references);
    else addPages(parent,references);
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
    if(kind==='syntax'){
      const h=raw;
      card.dataset.scopeReviewed='phrase';
      card.dataset.document=a.id;card.dataset.start=start;card.dataset.end=end;
      card.append(element('h3',h.form+'　'+(a.title.startsWith('《')?a.title:'《'+a.title+'》')),
        element('p',[a.author,a.volume,genreLabels[a.genre]].filter(Boolean).join(' · '),'study-source'),
        markedQuote(a,h.start,h.end,start,end));
      const split=element('p',undefined,'study-vo');
      split.append(element('span','动词　'+h.verb),element('span','宾语　'+h.object));
      card.append(split);
      addParagraph(card,h.phraseNote);
      const noteDb=(a.genre==='文言文'?prose.notes:review.textbookNotes)||{};
      const refs=h.noteRefs.filter(([id])=>Object.hasOwn(noteDb,id)).map(([id])=>id);
      if(refs.length)addTextbookNotes(card,a,refs);
      for(const [id,p,n] of h.noteRefs)if(!refs.includes(id))addParagraph(card,'对照教材第 '+p+' 页注 '+n+'。本页解说由项目整理。','study-note');
      card.append(badges([status,...tags]),link(a,start,end));
      return card;
    }
    const name = text(a,start,end).trim();
    card.append(element('h3', ['word','case','activation','cross'].includes(kind) ? name+' · '+a.title : a.title));
    card.append(element('p',[view === 'all-activation' ? genreLabels[a.genre] : '',a.author,a.dynasty,a.volume]
      .filter(Boolean).join(' · '),'study-source'));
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
      if (a.genre === '文言文') {
        addTextbookNotes(card,a,raw[4]);
        const analysis = details(card,raw[5] ? '本句校读说明' : '千问逐句意见 · 待核');
        addParagraph(analysis,raw[2]);
        if (raw[6].length) {
          const cite = element('a',raw[6][0]);
          cite.href = raw[6][1];
          cite.target = '_blank';
          cite.rel = 'noopener noreferrer';
          analysis.append(cite);
        }
      } else addParagraph(card,raw[2]);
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
    if(row.queryHints?.length) addParagraph(card,'匹配依据　'+row.queryHints.join(' · '),'study-note');
    card.append(badges([status,...tags]),link(a,start,end));
    return card;
  }

  function paint(focus = false) {
    const pages = Math.max(1,Math.ceil(result.length / pageSize));
    const totals = new Map();
    if (view === 'all-activation'||view==='syntax') {
      for (const row of result) totals.set(row.a.genre,(totals.get(row.a.genre) || 0) + 1);
    }
    const breakdown = Object.entries(genreLabels).filter(([genre]) => totals.has(genre))
      .map(([genre,label]) => label+' '+number.format(totals.get(genre))+' 条');
    nodes['result-status'].textContent = ['找到 '+number.format(result.length)+' 条',...(totals.size>1?breakdown:[])].join(' · ');
    if(view==='all-activation' && result.length){
      const counts=new Map();
      for(const r of result)counts.set(r.status,(counts.get(r.status)||0)+1);
      nodes['result-status'].textContent+='　'+Object.values(aq.states).filter(k=>counts.has(k)).map(k=>k+' '+counts.get(k)).join(' · ');
    }
    nodes.export.disabled = !result.length;
    nodes['result-list'].replaceChildren(...result.slice(page*pageSize,(page+1)*pageSize).map(resultCard));
    if (!result.length) {
      const hint=view==='syntax'?'试查“动宾结构”，或清空篇名和筛选条件。':get('related-time')?.childElementCount ? '未找到符合条件的活用词位。可展开上方常规用法，对照原句和释义。' : currentIntent?.unknownTitle ? '书名没有对应的篇目。请检查篇名或版本。' :
        currentIntent?.passage || currentIntent?.terms?.length ? '没有词位同时满足原文、用法与筛选条件。可以先查原句，核对这个字的词界和原注。' :
        '暂无匹配。可缩短关键词，或清空篇目与标签条件。';
      nodes['result-list'].append(element('p',hint,'study-empty'));
      if(currentIntent?.passage && !currentIntent.unknownTitle) {
        // 明确区分严格词位命中和仅在正文中找到的片段，不纳入计数、导出和评测。
        const lines=eligible().filter(a=>(!nodes.document.value||a.id===nodes.document.value)&&aq.scopeOK(a,currentIntent))
          .flatMap(a=>reviewLines(a).filter(line=>normalize(text(a,line[0],line[1])).includes(normalize(currentIntent.passage)))
          .map(line=>({a,line})));
        if(lines.length){
          const other=details(nodes['result-list'],'核对原句（'+lines.length+' 个句段，不计入词位命中）');
          for(const {a,line} of lines.slice(0,8)){
            const block=element('div','','study-evidence');
            block.append(element('strong',a.title),element('p',text(a,line[0],line[1])));
            if(a.genre==='文言文')addTextbookNotes(block,a,line[4]);
            block.append(link(a,line[0],line[1]));other.append(block);
          }
          if(lines.length>8)other.append(element('p','只列前 8 个句段，可指定篇目缩小范围。','study-note'));
        }
      }
    }
    nodes.pages.hidden = pages <= 1;
    nodes['page-status'].textContent = '第 '+(page+1)+' 页 / '+pages+' 页';
    nodes.previous.disabled = page === 0;
    nodes.next.disabled = page >= pages-1;
    if (focus) nodes['results-heading'].focus();
  }
  function run({ focus = false, update = true } = {}) {
    let params = options();
    if(view==='word'&&!params.category&&!params.status&&window.CorpusSyntax?.recognize(params.query)){
      configure('syntax',{document:params.document});params=options();update=true;
    }
    const semantic = view==='all-activation' || (hasReviewUnits() && params.unit==='cases');
    const intent = semantic && params.query ? parseActivation?.(params.query) : null;
    currentIntent=intent;
    const inferred = get('intent');
    const conditions=aq.describe(intent);
    inferred.hidden = !conditions.length;
    inferred.textContent=conditions.length?'识别条件　'+conditions.join(' · '):'';
    if (intent?.sourcePos) inferred.textContent+='。原词性为检索推定，须结合原注和上下文复核。';
    if(view==='syntax'){
      const scope=eligible().filter(a=>!params.document||a.id===params.document);
      const batch=window.CorpusSyntax?.search(params.query,scope,{catalog:[...articles.values()],explicit:true,role:params.category});
      result=batch?batch.rows.flatMap(a=>batch.byArticle.get(a.id).map(h=>({
        a,start:h.hitStart,end:h.hitEnd,kind:'syntax',raw:h,tags:[h.isPronoun?'代词宾语':'动宾结构'],status:'动宾范围已核'
      }))):[];
      inferred.hidden=false;
      inferred.textContent=batch?.syntax.message||'尚未载入已核范围，暂不显示结果。';
    }else result = matchingRows(params, intent);
    let related=get('related-time');
    if(!related){
      related=element('div');
      related.id='study-related-time';
      nodes['result-list'].before(related);
    }
    related.replaceChildren();
    if(semantic && !params.status && !params.category && aq.withTimeContext(intent)){
      const records=[];
      for(const a of eligible()){
        if((params.document && a.id!==params.document) || !aq.scopeOK(a,intent))continue;
        for(const line of reviewLines(a))for(const item of line[3]){
          if(item[2]!=='ordinary')continue;
          const r=aq.fromItem(a,line,item);
          if(aq.timeContext(r,a,intent))records.push({a,start:r.start,end:r.end,kind:'case',raw:{item,line},
            tags:tagsOf([item[3],item[8]]),status:statuses.poetry.ordinary,queryHints:['按时间功能参看，保留原判类']});
        }
      }
      if(records.length){
        const d=details(related,'另查时间用法（'+records.length+' 处常规用法，不计入命中与导出）');
        d.addEventListener('toggle',()=>{
          if(d.open&&!d.dataset.loaded){d.dataset.loaded='1';d.append(...records.map(resultCard));}
        });
      }
    }
    if (semantic && intent?.active && !intent.status && (params.status==='supported' ||
        !params.status && result.some(x=>x.raw.item[2]==='debate'))){
      const toggle=element('button',params.status==='supported'?'恢复全部状态':'仅看语境支持');
      toggle.type='button';
      toggle.onclick=()=>{nodes['status-filter'].value=params.status?'':'supported';run();};
      inferred.append('　',toggle);
    }
    page = 0;
    syncControlVisibility();
    paint(focus);
    if (!update) return;
    const address = new URL(location.href);
    address.search = '';
    if (view !== 'word') address.searchParams.set('view',view);
    if (['syntax','all-activation'].includes(view) && params.genre) address.searchParams.set('genre',params.genre);
    if (params.query) address.searchParams.set('q',params.query);
    if (params.document) address.searchParams.set('document',params.document);
    if (params.category && (view !== 'reading' || params.category !== 'rhythm')) address.searchParams.set('category',params.category);
    if (params.status && !get('status-filter-label').hidden) address.searchParams.set('status',params.status);
    if (hasReviewUnits() && params.unit === 'lines') address.searchParams.set('unit','lines');
    if(location.protocol!=='file:') history.replaceState(null,'',address);
  }
  function exportResult() {
    const download = result.map(row => {
      const { a,start,end,kind,tags,status,raw } = row;
      const [left,right] = kind==='syntax'?[raw.start,raw.end]:kind === 'case' ? raw.line : kind === 'line' ? raw : context(a,start,end);
      const fields = {
        document: a.id, title: a.title, author: a.author, volume: a.volume,
        start, end, offsetUnit: 'Unicode 码点', form: text(a,start,end), sentence: text(a,left,right),
        type: kind, tags, status
      };
      if(kind==='syntax'){
        const noteDb=(a.genre==='文言文'?prose.notes:review.textbookNotes)||{};
        return JSON.stringify({...fields,genre:a.genre,manualScope:'动宾短语范围',unit:'左闭右开',phrase:raw.form,
          relation:raw.relation,head:raw.verb,object:raw.object,projectExplanation:raw.phraseNote,
          contextStart:left,contextEnd:right,textbookLocators:raw.noteRefs,
          textbookNotes:textbookNotes(a,raw.noteRefs.filter(([id])=>Object.hasOwn(noteDb,id)).map(([id])=>id))});
      }
      const evidence = (refs, phenomenon) => {
        if (a.genre === '文言文') return {textbookNotes:textbookNotes(a,refs),phenomenon};
        if (!review.textbookNotes) return {pages:refs};
        const notes = textbookNotes(a,refs);
        return {textbookNotes:notes,pages:notes.map(note => [note.printedPage,note.originalNumber])};
      };
      if (kind === 'case' || kind === 'line') fields.genre = a.genre;
      if(kind==='case' && currentIntent?.active) Object.assign(fields,{query:currentIntent.raw,queryConditions:aq.describe(currentIntent),queryHints:row.queryHints||[]});
      if (kind === 'case') Object.assign(fields,{ gloss:raw.item[4],reason:raw.item[5],alternative:raw.item[6],...evidence(raw.item[7],raw.item[8]) });
      if (kind === 'line') {
        Object.assign(fields,{ analysis:raw[2],cases:raw[3].map(([s,e,state,tag,gloss,reason,alternative,refs,phenomenon]) => ({
          start:s,end:e,form:text(a,s,e),status:statuses.poetry[state],tag,gloss,reason,alternative,...evidence(refs,phenomenon)
        })) });
        if (a.genre === '文言文') Object.assign(fields,{ textbookNotes:textbookNotes(a,raw[4]),
          analysisSource:raw[5] ? '本句校读说明' : '千问逐句意见 · 待核', citation:raw[6] });
      }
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
  nodes.genre.addEventListener('change',() => { refreshDocuments(); run(); });
  for (const field of [nodes.document,nodes.category,nodes.secondary,nodes['status-filter']]) {
    field.addEventListener('change',() => run());
  }
  get('clear').addEventListener('click',() => { nodes.query.value = ''; configure(view); run(); });
  nodes.previous.addEventListener('click',()=> { if (page>0) { page--;paint(true); } });
  nodes.next.addEventListener('click',()=> { if ((page+1)*pageSize<result.length) { page++;paint(true); } });
  nodes.export.addEventListener('click',exportResult);
  nodes.query.value = (queryParams.get('q') || '').slice(0,200);
  configure(view,{
    genre: queryParams.get('genre'),
    document: queryParams.get('document'), category: queryParams.get('category'),
    status: queryParams.get('status'), unit: queryParams.get('unit')
  });
  run({ update:false });
})();
