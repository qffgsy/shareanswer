'use strict';
const DATA = window.PREVIEW_CORPUS;
function groupIndex(r){const g=r.genre||'文言文';return g==='文言文'?0:g==='古诗'?1:2}
function occurrences(text,q){const found=[];if(!q)return found;let i=0;while((i=text.indexOf(q,i))!==-1){found.push(i);i+=q.length}return found}
function highlight(node,text,q){if(!q){node.append(document.createTextNode(text));return}let p=0,i;while((i=text.indexOf(q,p))!==-1){node.append(document.createTextNode(text.slice(p,i)));let m=document.createElement('mark');m.textContent=q;node.append(m);p=i+q.length}node.append(document.createTextNode(text.slice(p)))}
const get = id => document.getElementById(id);
const books = window.PREVIEW_VOLUME_ORDER;
const entries = window.PREVIEW_EXAM.entries;
const searchEngine = window.ExamSearch.create({articles: DATA, entries});
const activationReader = window.ActivationReader;
activationReader.onReady(()=>render());
const groups = ['古文', '古诗', '其他形式'];
const filterNames = ['stage', 'volume', 'genre', 'collection'];
const bookOrder = new Map(Object.values(books).flat().map((id, index) => [id, index]));
let activeArticle = null;
let result = null;
let readerFocus = null;

function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function options(id, values) {
  const select = get(id);
  const oldValue = select.value;
  select.length = 1;
  for (const value of new Set(values)) if (value) select.add(new Option(value, value));
  if (Array.from(select.options).some(o => o.value === oldValue)) select.value = oldValue;
}

function refreshBooks() {
  const stage = get('stage').value;
  const inStage = new Set(DATA.filter(a => !stage || stage === a.stage).map(a => a.volume));
  options('volume', Object.keys(books).filter(volume => inStage.has(volume)));
}

function literalSearch(articles, query, mode) {
  const rows = articles.filter(a => {
    if (a.text.includes(query)) return true;
    if (mode === 'text') return false;
    return [a.title, a.author, a.work_source, ...a.annotations.flatMap(n => [n.term, n.meaning, n.explanation])]
      .some(s => s.includes(query));
  });
  return {rows, byArticle:new Map(), external:[], parsed:null};
}

function collectResults() {
  const query = get('query').value.trim();
  const scope = get('searchScope').value;
  const articles = DATA.filter(a => filterNames.every(key => !get(key).value || get(key).value === a[key])
    && (!get('annotatedOnly').checked || a.annotations.length));
  let found;
  if (scope !== 'reverse') {
    found = literalSearch(articles, query, scope);
  } else {
    const category = get('examCategory').value;
    const external = get('includeExternal').checked && !get('annotatedOnly').checked && filterNames.every(id => !get(id).value);
    const canonical=window.KnowledgeRoute?.canonical(query)||query;
    const units=window.KnowledgeRoute?.search(query,articles,{category,external});
    const syntax=units||window.CorpusSyntax?.search(canonical,articles,{catalog:DATA,category});
    if(syntax) found=syntax;
    else {
    found = searchEngine.search(activationReader.prepare(canonical) || category, {
      ids:new Set(articles.map(a=>a.id)), external, candidates:false, fuzzy:get('fuzzySearch').checked
    });
    found=activationReader.enhance(found,articles,canonical,category);
    if (category) {
      for (const [id, hits] of found.byArticle) {
        const filtered = hits.filter(hit => hit.categories.includes(category));
        if (filtered.length) found.byArticle.set(id, filtered);
        else found.byArticle.delete(id);
      }
      found.rows = found.rows.filter(a => found.byArticle.has(a.id));
      found.external = found.external.filter(hit => hit.categories.includes(category));
    } else if (query && !found.parsed.unknownTitle) {
      // An author, work or partial title is also a valid search in the default mode.
      const existing = new Set(found.rows.map(a => a.id));
      for (const a of articles) {
        if (!existing.has(a.id) && [a.title, a.author, a.work_source].some(s => s.includes(query))) {
          found.rows.push(a);
        }
      }
    }
    }
  }
  const score = a => found.byArticle.get(a.id)?.[0]?.priority || 0;
  found.rows.sort((a,b) => groupIndex(a)-groupIndex(b) || score(b)-score(a) || bookOrder.get(a.id)-bookOrder.get(b.id));
  return {...found, query, scope};
}

function evidenceText(hit) {
  return [hit.basis, hit.term, hit.pos, ...hit.tags, hit.meaning, hit.example, hit.explanation,hit.aligned?'原文第 '+(hit.hitStart+1)+'–'+hit.hitEnd+' 字（含标点）':'']
    .filter(Boolean).join(' · ');
}

function evidenceCard(hit) {
  const card = node('div', undefined, 'sense-card');
  const fragment = hit.id.startsWith('fragment:');
  const title = fragment ? (hit.approximate ? '近似原句' : '原文命中') :
    [hit.term, hit.pos, hit.meaning].filter(Boolean).join(' · ');
  const quote=node('blockquote');
  if (Number.isInteger(hit.hitStart)) activationReader.quote(quote,hit);
  else quote.textContent=hit.example;
  card.append(node('h4',title),quote);
  if(hit.scopeReviewed)card.append(node('p',hit.phraseNote));
  else if(!fragment)card.append(node('p',hit.explanation));
  const source = hit.external ? '课外例证《'+hit.title+'》' : hit.basis;
  card.append(node('small', [source, ...hit.tags, hit.match_reason].filter(Boolean).join(' · ')));
  if(hit.scopeReviewed||hit.aligned){
    if(hit.scopeReviewed)card.dataset.scopeReviewed='phrase';
    if(hit.aligned)card.dataset.knowledge=hit.aligned;
    const focus=node('button','定位原文','plainbtn');
    focus.type='button';
    focus.onclick=()=>{
      if(!activeArticle || activeArticle.id!==hit.article_id)return;
      readerFocus={id:hit.article_id,start:hit.hitStart,end:hit.hitEnd,syntax:true};
      get('text').replaceChildren();get('notesList').replaceChildren();
      renderBody(activeArticle,'');
      get('text').querySelector('.reader-focus')?.scrollIntoView({block:'center'});
    };
    const link=node('a','查看研究记录');
    link.href='research.html?'+new URLSearchParams({view:'syntax',document:hit.article_id,q:hit.form});
    const actions=node('div',undefined,'toolbar');
    actions.append(focus);if(hit.scopeReviewed)actions.append(link);card.append(actions);
  }
  return card;
}

function openGloss(article, note) {
  get('noteTitle').textContent = note.term;
  get('noteContent').textContent = note.meaning + '。' + note.explanation;
  get('noteSource').textContent = '项目释读 · 《' + article.title + '》 · ' + article.volume;
  get('noteDialog').showModal();
}

function renderBody(article, query) {
  const body = get('text');
  const makeNote = note => {
    const button = node('button', undefined, 'ann');
    button.type = 'button';
    button.dataset.noteId = note.id;
    button.setAttribute('aria-label', '查看“' + note.term + '”的项目释读');
    button.onclick = () => openGloss(article, note);
    return button;
  };
  for (const note of article.annotations) {
    const item = node('li');
    const link = node('button', note.term);
    link.type = 'button';
    link.onclick = () => openGloss(article, note);
    item.append(link, node('p', note.meaning + '。' + note.explanation));
    get('notesList').append(item);
  }
  const renderer = window.PublicCorpusPractice;
  if (renderer) {
    renderer.renderBody(body, article, query, makeNote,
      readerFocus?.id === article.id ? readerFocus : null);
    return;
  }
  const chars = Array.from(article.text);
  let cursor = 0;
  for (const note of article.annotations) {
    highlight(body, chars.slice(cursor, note.start).join(''), query);
    const button = makeNote(note);
    highlight(button, chars.slice(note.start, note.end).join(''), query);
    body.append(button);
    cursor = note.end;
  }
  highlight(body, chars.slice(cursor).join(''), query);
}

function showArticle(article) {
  activeArticle = article || null;
  get('text').replaceChildren();
  get('notesList').replaceChildren();
  get('message').textContent = '';
  get('annotationsDetails').open = false;
  const notes = article?.annotations || [];
  get('scope').hidden = !notes.length;
  get('annotationsDetails').hidden = !notes.length;
  get('annotationsSummary').textContent = '本篇项目释读（' + notes.length + '）';
  get('copy').disabled = get('download').disabled = !article;
  get('title').textContent = article?.title || (result.external.length ? '请查看下方课外例证' : '没有匹配篇目');
  get('meta').textContent = article ? [article.author, article.dynasty, article.volume, article.genre].join(' · ') : '';
  get('sourceDetails').textContent = article ? '篇目来源　' + article.work_source : '';
  const matches = get('matchedExamples');
  matches.replaceChildren();
  const hits = result.byArticle.get(article?.id) || [];
  matches.hidden = !hits.length;
  if (hits.length) {
    matches.append(node('h3', '本篇匹配依据'));
    for (const hit of hits) matches.append(evidenceCard(hit));
  }
  if(article && (result.syntax||result.aligned) && hits[0]){
    const focus=hits.find(h=>readerFocus?.id===article.id&&h.hitStart===readerFocus.start&&h.hitEnd===readerFocus.end)||hits[0];
    readerFocus={id:article.id,start:focus.hitStart,end:focus.hitEnd,syntax:true};
  }else if(readerFocus?.syntax) readerFocus=null;
  if (article) renderBody(article, result.scope === 'reverse' ? (result.parsed?.fragment || '') : result.query);
  window.dispatchEvent(new CustomEvent('corpus:article', {detail: article || null}));
  for(const button of get('list').querySelectorAll('button')) {
    const selected = button.dataset.id === article?.id;
    button.classList.toggle('active', selected);
    if (selected) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
  }
}

function snippet(article) {
  const hit = result.byArticle.get(article.id)?.[0];
  if (hit) return (hit.approximate ? '近似 · ' : '') + hit.example.slice(0, 62);
  const at = article.text.indexOf(result.query);
  if (at < 0) return '篇目信息或释读命中';
  const start = Math.max(0, at - 8);
  return (start ? '…' : '') + article.text.slice(start, at + result.query.length + 16).replace(/\n/g, ' ');
}

function render(preferredId) {
  result = collectResults();
  const counts = groups.map((_,i) => result.rows.filter(a => groupIndex(a) === i).length);
  const list = document.createDocumentFragment();
  let group = -1;
  for (const a of result.rows) {
    const index = groupIndex(a);
    if (index !== group) {
      list.append(node('h3', groups[index] + '（' + counts[index] + '）', 'result-group'));
      group = index;
    }
    const button = node('button', a.title);
    button.type = 'button';
    button.dataset.id = a.id;
    button.append(node('small', a.volume + ' · ' + a.genre));
    if (result.query) button.append(node('span', snippet(a), 'result-snippet'));
    button.onclick = () => showArticle(a);
    list.append(button);
  }
  get('list').replaceChildren(list);
  get('status').textContent = '找到 ' + result.rows.length + ' 篇　' + groups.map((g,i)=>g+' '+counts[i]).join(' · ');
  get('reversePanel').hidden = result.scope !== 'reverse';
  const p = result.parsed;
  const interpretation = get('queryInterpretation');
  interpretation.textContent = p && (result.query || get('examCategory').value) ?
    [p.intent, p.unknownTitle ? '未收录《'+p.unknownTitle+'》' : p.titles.join('、'), ...p.tags, ...p.glosses, ...p.categories].filter(Boolean).join(' · ') : '';
  if (result.aligned) interpretation.textContent=result.aligned.message;
  else if (result.syntax) {
    interpretation.textContent=result.syntax.message+' ';
    const check=node('a','按篇目与宾语筛选');
    const params=new URLSearchParams({view:'syntax',q:result.query});
    if(get('genre').value)params.set('genre',get('genre').value);
    check.href='research.html?'+params;interpretation.append(check);
  }else if (p && result.analysis) activationReader.banner(interpretation,result,result.query,get('genre').value);
  else if (p && get('examCategory').value==='词类活用') {
    const link=node('a','查全库活用例句');
    const params=new URLSearchParams({view:'all-activation'});
    if(result.query)params.set('q',result.query);
    if(get('genre').value)params.set('genre',get('genre').value);
    link.href='research.html?'+params; interpretation.append('　',link);
  }
  const outside = get('externalExamples');
  outside.replaceChildren();
  if (result.external.length) {
    outside.append(node('h3','课外例证'));
    for (const hit of result.external) outside.append(evidenceCard(hit));
  }
  get('exportResults').disabled = !result.rows.length && !result.external.length;
  get('exportMessage').textContent = '';
  showArticle(result.rows.find(a=>a.id===preferredId) || result.rows[0]);
}

function fullText(a) {
  const lines = [a.title, [a.author, a.dynasty, a.volume, a.genre].join(' · '), a.work_source, '', a.text];
  if (a.annotations.length) {
    lines.push('', '【项目释读】');
    for (const n of a.annotations) lines.push(n.term + '　' + n.meaning + '。' + n.explanation);
  }
  return lines.join('\n');
}

function saveText(filename, content) {
  const url = URL.createObjectURL(new Blob(['\uFEFF',content], {type:'text/plain;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.replace(/[<>:"/\\|?*\u0000-\u001f]/gu,'_') + '.txt';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url), 1500);
}

function exportResults() {
  const criteria = [get('searchScope').selectedOptions[0].textContent,
    ...filterNames.map(id=>get(id).value), get('annotatedOnly').checked ? '有项目释读' : ''];
  if (result.scope === 'reverse') criteria.push(get('examCategory').value);
  const lines = ['初高中古诗文语料库 · 检索结果', '检索　' + (result.query || '全部'), '范围　'+criteria.filter(Boolean).join(' · '),
    '匹配篇目　' + result.rows.length];
  for (const [index, name] of groups.entries()) {
    const selected = result.rows.filter(a=>groupIndex(a)===index);
    if (!selected.length) continue;
    lines.push('', '【'+name+'】 共'+selected.length+'篇');
    for (const a of selected) {
      lines.push('', fullText(a));
      const hits = result.byArticle.get(a.id) || [];
      if (hits.length) lines.push('【检索依据】', ...hits.map(evidenceText));
    }
  }
  if (result.external.length) {
    lines.push('', '【课外例证】', ...result.external.map(x=>'《'+x.title+'》 '+evidenceText(x)));
  }
  saveText('语料库搜索_'+(result.query.slice(0,24)||'全部')+'_'+result.rows.length+'篇', lines.join('\n'));
  get('exportMessage').textContent = '已生成 ' + result.rows.length + ' 篇的检索结果。';
}

options('stage', ['初中','高中']);
refreshBooks();
options('genre', DATA.map(a=>a.genre));
options('collection', DATA.map(a=>a.collection));
options('examCategory', searchEngine.entries.flatMap(x=>x.categories));
get('headline').textContent = DATA.length + ' 篇古诗文 · 按初高中教材册次、原文片段与语法功能检索';
get('query').addEventListener('input', ()=>render());
for (const id of [...filterNames, 'searchScope','examCategory','fuzzySearch','includeExternal','annotatedOnly']) {
  get(id).addEventListener('change', ()=>{
    if (id === 'stage') refreshBooks();
    render();
  });
}
for (const button of document.querySelectorAll('[data-query]')) {
  button.onclick = ()=>{
    get('query').value = button.dataset.query;
    get('searchScope').value = 'reverse';
    get('examCategory').value = '';
    render();
  };
}
get('clear').onclick = ()=>{
  get('query').value = '';
  for (const id of filterNames) get(id).value = '';
  get('examCategory').value = '';
  get('searchScope').value = 'reverse';
  get('fuzzySearch').checked = get('includeExternal').checked = true;
  get('annotatedOnly').checked = false;
  refreshBooks();
  render();
};
get('closeNote').onclick = ()=>get('noteDialog').close();
get('copy').onclick = async ()=>{
  if (!activeArticle) return;
  try {
    await navigator.clipboard.writeText(activeArticle.text);
    get('message').textContent = '已复制正文。';
  } catch {
    const range = document.createRange();
    range.selectNodeContents(get('text'));
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    get('message').textContent = '已选中正文，可使用系统复制。';
  }
};
get('download').onclick = ()=>{ if (activeArticle) saveText(activeArticle.title, fullText(activeArticle)); };
get('exportResults').onclick = exportResults;
const params = new URLSearchParams(location.search);
const initialId = params.get('document');
const at = params.get('at');
const limit = params.get('end');
if (initialId && at !== null && /^\d+$/.test(at)) {
  const start = Number(at), end = limit !== null && /^\d+$/.test(limit) ? Number(limit) : start+1;
  if (Number.isSafeInteger(start) && Number.isSafeInteger(end) && end > start) readerFocus = {id: initialId, start, end};
}
if (params.get('volume') in books) get('volume').value = params.get('volume');
get('query').value = params.get('q') || '';
window.PublicCorpusReader = {
  current: () => activeArticle,
  refresh() {
    showArticle(activeArticle);
    if (readerFocus) requestAnimationFrame(() =>
      get('text').querySelector('.reader-focus')?.scrollIntoView({block:'center'}));
  },
};
window.KnowledgeRoute?.controls(()=>render());
render(initialId);
