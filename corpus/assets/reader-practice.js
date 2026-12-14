(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const data = window.CORPUS_SENTENCE_PRACTICE;
  const body = $('text');
  const adapter = window.PublicCorpusPractice;
  const reader = window.PublicCorpusReader;
  if (!data?.articles || !body || !adapter || !reader) return;
  const workspace = document.createElement('div');
  workspace.className = 'public-reader-tools';
  workspace.innerHTML = `<p id="sentencePracticeHint" class="sentence-practice-hint" hidden>点击原句练习句内停顿。带虚线的词句可直接打开项目释读。</p>
<div id="sentencePosGuide" class="sentence-pos-guide" hidden>
  <label><input id="sentencePosToggle" type="checkbox" checked> 词性分色</label>
  <div id="sentencePosLegend" class="sentence-pos-legend" aria-label="词性配色">
    <span data-pos-color="nominal">名词、代词</span><span data-pos-color="verb">动词、助动词</span><span data-pos-color="adjective">形容词</span><span data-pos-color="number">数词、量词</span><span data-pos-color="adverb">副词</span><span data-pos-color="function">介词、连词、助词</span><span data-pos-color="other">其他或未定</span>
  </div>
</div>
`;
  const researchLink = document.createElement('a');
  researchLink.className = 'reader-research-link';
  researchLink.textContent = '在研究页查看本篇';
  researchLink.hidden = true;
  workspace.append(researchLink);
  body.before(workspace);
  document.body.insertAdjacentHTML('beforeend', `<section id="sentencePractice" class="sentence-practice" aria-labelledby="sentencePracticeTitle" hidden>
  <div class="sentence-practice-heading"><h3 id="sentencePracticeTitle" tabindex="-1">句内停顿练习</h3><button id="sentencePracticeClose" class="plainbtn" type="button" aria-label="关闭句内停顿练习">关闭</button></div>
  <p id="sentencePracticeOriginal" class="sentence-practice-original"></p>
  <details id="sentenceStructure" class="sentence-structure" hidden>
    <summary>词性与句型结构</summary>
    <p class="sentence-practice-status">点词查看词性、句法角色和分析依据。</p>
    <div id="sentenceStructureWords" class="sentence-structure-words" aria-label="本句词项"></div>
    <div id="sentenceStructureRoleButtons" class="sentence-structure-roles" aria-label="本语段已标注的句法角色" hidden></div>
    <p id="sentenceStructureRoles" class="sentence-practice-status" role="status"></p>
    <div id="sentenceStructureDetail" class="sentence-structure-detail" aria-live="polite"></div>
  </details>
  <p id="sentencePracticePrompt" class="sentence-practice-status">点两字之间的圆点添加停顿，再点一次取消。</p>
  <div id="sentencePracticeMarks" class="sentence-practice-marks" aria-label="标记句内停顿"></div>
  <div class="sentence-practice-actions">
    <button id="sentencePracticeCheck" class="plainbtn" type="button">核对断法</button>
    <button id="sentencePracticeReset" class="plainbtn" type="button">重做</button>
    <button id="sentencePracticeReport" class="plainbtn" type="button">记录本句意见</button>
  </div>
  <section id="sentencePracticeAnswer" hidden><h4 id="sentencePracticeAnswerTitle"></h4><p id="sentencePracticeAnswerText" class="sentence-practice-original"></p><p id="sentencePracticeResult" class="sentence-practice-status" role="status"></p><details id="sentencePracticeAnalysis" hidden><summary>本句词性与组读依据</summary><ul id="sentencePracticeAnalysisList"></ul></details></section>
  <form id="sentencePracticeForm" hidden>
    <label for="sentencePracticeNote">指出问题或说明理由</label>
    <textarea id="sentencePracticeNote" rows="2" maxlength="2000" required></textarea>
    <label class="sentence-practice-checkbox"><input id="sentencePracticeReplace" type="checkbox"> 将我选择的停点设为本句参考</label>
    <button class="plainbtn" type="submit">保存到本机</button>
  </form>
  <div class="sentence-practice-actions"><span id="sentencePracticeReviewState" class="sentence-practice-status" role="status"></span><button id="sentencePracticeExport" class="plainbtn" type="button" hidden>导出本机意见</button></div>
</section>
`);
  const panel = $('sentencePractice');
  const title = $('sentencePracticeTitle'), marks = $('sentencePracticeMarks');
  const answerArea = $('sentencePracticeAnswer'), form = $('sentencePracticeForm');
  const posGuide = $('sentencePosGuide'), posToggle = $('sentencePosToggle'), posLegend = $('sentencePosLegend');
  const structure = $('sentenceStructure'), structureWords = $('sentenceStructureWords');
  const roleButtons = $('sentenceStructureRoleButtons'), structureRoles = $('sentenceStructureRoles');
  const structureDetail = $('sentenceStructureDetail');
  const coreRoles = new Set(['主语','谓语','宾语','第二宾语','定语','状语','补语','处所成分']);
  const reviewState = $('sentencePracticeReviewState'), exportButton = $('sentencePracticeExport');
  const STORAGE = 'shareanswer:corpus:sentence-practice:v1';
  try {
    posToggle.checked = localStorage.getItem(STORAGE+':colors') !== '0';
  } catch {}
  const sourceNames = {fine:'逐句细读',initial:'全库初标',consensus:'双模型同判',pending:'停点待核'};
  const ordered = values => [...values].sort((a,b) => a-b);
  let record, active, chosen = new Set(), trigger, storageAvailable = true;
  let words = [];
  const reviews = [];
  try {
    for(let i=0;i<localStorage.length;i++) {
      const key = localStorage.key(i);
      if(!key?.startsWith(STORAGE+':')) continue;
      try {
        const saved = JSON.parse(localStorage.getItem(key));
        if(saved?.id && saved.article_id && saved.status === 'human_reviewed') reviews.push(saved);
      } catch {}
    }
    reviews.sort((a,b)=>a.created_at.localeCompare(b.created_at));
  } catch { storageAvailable = false; }

  function showHelp(next, node) {
    const zones = [...node.querySelectorAll('.sentence-hotspot')];
    const hint = $('sentencePracticeHint');
    hint.hidden = zones.length === 0;
    const id = next?.id;
    workspace.hidden = !id;
    researchLink.hidden = !id;
    if (id) researchLink.href = 'research.html?' + new URLSearchParams({document:id,view:'word'});
    posGuide.hidden = !node.querySelector('.pos-ink');
    updatePosColor();
    if (zones.length) hint.textContent = '点原句练习停顿。开启词性分色后，点词查看句法角色。';
    const restored = active && id === record?.id && zones.find(z => +z.dataset.start === active.start && +z.dataset.end === active.end);
    if (restored) {
      trigger = restored;
      restored.dataset.active = 'true';
    } else if (active) close(false);
    record = next;
  }
  function updatePosColor() {
    body.classList.toggle('pos-colors',!posGuide.hidden && posToggle.checked);
    posLegend.hidden = !posToggle.checked;
  }
  posToggle.addEventListener('change',() => {
    updatePosColor();
    try { localStorage.setItem(STORAGE+':colors',posToggle.checked?'1':'0'); } catch {}
  });
  function sentenceFrom(zone) {
    const entry = data.articles[record?.id]?.[Number(zone.dataset.sentence)];
    if (!entry || entry.start !== +zone.dataset.start || entry.end !== +zone.dataset.end) return null;
    return entry;
  }
  function verifyFresh(ch) {
    return active && record && ch.article_id === record.id && ch.text_sha256 === data.article_hashes[record.id]
      && ch.start === active.start && ch.end === active.end && ch.text === $('sentencePracticeOriginal').textContent;
  }
  function recentCorrection() {
    const allowed = new Set(active.gaps);
    return reviews.findLast(r => verifyFresh(r) && Array.isArray(r.corrected_offsets)
      && r.corrected_offsets.every(at => allowed.has(at)));
  }
  function matchingReportCount() {
    return reviews.filter(verifyFresh).length;
  }
  function paintReviewState(message) {
    const count = matchingReportCount();
    reviewState.textContent = message || (count ? '本句已登记 '+count+' 条本机意见。' : '');
    exportButton.hidden = !reviews.length;
  }
  function close(restoreFocus) {
    if (trigger) {
      delete trigger.dataset.active;
      if (restoreFocus && trigger.isConnected) trigger.focus({preventScroll:true});
    }
    trigger = null;
    active = null;
    panel.hidden = true;
  }
  function markRole(words, segment, role) {
    for (const button of roleButtons.querySelectorAll('button')) {
      button.setAttribute('aria-pressed',String(button.dataset.role===role));
    }
    const hits = new Set(words.filter(w=>w.segment===segment && w.role===role).map(w=>String(w.start)));
    for (const button of structureWords.querySelectorAll('button')) {
      button.classList.toggle('role-match',hits.has(button.dataset.wordStart));
    }
    structureRoles.textContent = role ? '本语段标为'+role+'的词 '+words.filter(w=>hits.has(String(w.start))).map(w=>w.form).join('、') : '';
  }
  function showStructureWord(word) {
    if (!word) return;
    for(const button of structureWords.querySelectorAll('button')){
      button.setAttribute('aria-pressed',String(Number(button.dataset.wordStart)===word.start));
    }
    const fields = document.createElement('dl');
    for (const [label,value] of [['所选词项',word.form],['语境词性',word.pos||'待判断'],['句法角色',word.role||'该字段未单列，见本语段说明']]) {
      const key = document.createElement('dt'), cell = document.createElement('dd');
      key.textContent=label;
      cell.textContent=value;
      fields.append(key,cell);
    }
    const explanation=document.createElement('p'), provenance=document.createElement('small');
    const correction=word.segment.corrected_terms?.find(t=>t.start===word.start&&t.end===word.end);
    explanation.textContent=correction?.reason||word.segment.reason;
    provenance.textContent=correction?'本词据教材订正 · 停顿另行复核':word.segment.source==='fine' && data.approved_pilots?.[record.id]?.status==='reviewed'
      ? '已认可的逐句细读'
      : (sourceNames[word.segment.source]||'词性初标')+' · 待复核';
    structureDetail.replaceChildren(fields,explanation,provenance);
    const evidence = word.segment.support?.find(item=>item.start===word.start&&item.end===word.end);
    if(evidence){
      const detail=document.createElement('p');
      detail.textContent=evidence.fields.map(f=>f.display+'（'+f.source+'）').join('、')+'。'+(evidence.reason||'');
      structureDetail.append(detail);
    }
    const roles = [...new Set(words.filter(w=>w.segment===word.segment && coreRoles.has(w.role)).map(w=>w.role))];
    roleButtons.replaceChildren(...roles.map(role=>{
      const button = document.createElement('button');
      button.type='button';
      button.className='plainbtn';
      button.dataset.role=role;
      button.textContent=role;
      button.setAttribute('aria-pressed','false');
      button.addEventListener('click',()=>markRole(words,word.segment,button.getAttribute('aria-pressed')==='true'?'':role));
      return button;
    }));
    roleButtons.hidden=!roles.length;
    markRole(words,word.segment,'');
  }
  function drawStructure(chars, initiallySelected) {
    words = adapter.sentenceWords(active,chars);
    structure.hidden=!words.length;
    structure.open=Number.isInteger(initiallySelected) && words.some(w=>w.start===initiallySelected);
    structureWords.replaceChildren();
    structureDetail.replaceChildren();
    structureRoles.textContent='';
    roleButtons.hidden=true;
    if(!words.length)return;
    let cursor=active.start;
    for(const word of words){
      if(cursor<word.start)structureWords.append(document.createTextNode(chars.slice(cursor,word.start).join('')));
      const button=document.createElement('button');
      button.type='button';
      button.textContent=word.form;
      button.className='sentence-structure-word';
      button.dataset.wordStart=String(word.start);
      button.dataset.posColor=adapter.posColor(word.pos);
      button.setAttribute('aria-label',word.form+'，'+(word.pos||'词性待判断'));
      button.setAttribute('aria-pressed','false');
      button.addEventListener('click',()=>showStructureWord(word));
      structureWords.append(button);
      cursor=word.end;
    }
    if(cursor<active.end)structureWords.append(document.createTextNode(chars.slice(cursor,active.end).join('')));
    const selected=words.find(w=>w.start===initiallySelected);
    if(selected)showStructureWord(selected);
  }
  function open(zone, wordStart) {
    const sentence = sentenceFrom(zone);
    if (!sentence) return;
    if (trigger === zone && !panel.hidden) {
      const word = words.find(w=>w.start===wordStart);
      if(word){
        structure.open=true;
        showStructureWord(word);
        title.focus({preventScroll:true});
      } else close(false);
      return;
    }
    close(false);
    active = sentence;
    trigger = zone;
    trigger.dataset.active = 'true';
    chosen = new Set();
    const chars = Array.from(record.text);
    title.textContent = '句内停顿 · '+record.title+' 第 '+(Number(zone.dataset.sentence)+1)+' 句';
    $('sentencePracticeOriginal').textContent = chars.slice(active.start, active.end).join('');
    drawStructure(chars,wordStart);
    const detail = $('sentencePracticeAnalysis'), list = $('sentencePracticeAnalysisList');
    const segments = active.analysis || [];
    list.replaceChildren(...segments.map(seg => {
      const item = document.createElement('li');
      const roles = document.createElement('b');
      roles.textContent = seg.units.map(([word,pos,role])=>word+'（'+[pos,role].filter(Boolean).join(' · ')+'）').join(' ');
      item.append(roles,document.createTextNode(' '+seg.reason));
      if (sourceNames[seg.source]) {
        const provenance = document.createElement('small');
        provenance.className = 'sentence-practice-provenance';
        provenance.textContent = sourceNames[seg.source];
        item.append(provenance);
      }
      for (const evidence of seg.support || []) {
        const line = document.createElement('small');
        line.className = 'sentence-practice-provenance';
        const interpreted = evidence.fields.map(f => f.display+'（'+f.source+'）').join('、');
        line.textContent = '「'+evidence.form+'」'+interpreted+'。'+(evidence.reason || '');
        item.append(line);
      }
      return item;
    }));
    detail.hidden = !segments.length;
    detail.open = false;
    const selectable = new Set(active.gaps);
    marks.replaceChildren();
    for(let at=active.start;at<active.end;at++) {
      if(selectable.has(at)) {
        const point = document.createElement('button');
        point.type = 'button';
        point.className = 'sentence-practice-gap';
        point.dataset.at = String(at);
        point.setAttribute('aria-pressed','false');
        point.setAttribute('aria-label', '在“'+chars[at-1]+'”和“'+chars[at]+'”之间标停顿，全文位置 '+at);
        marks.append(point);
      }
      marks.append(document.createTextNode(chars[at]));
    }
    marks.hidden = !selectable.size;
    $('sentencePracticePrompt').textContent = selectable.size
      ? '点两字之间的圆点添加停顿，再点一次取消。'
      : '这一句没有可选的句内停点，可直接查看参考。';
    $('sentencePracticeReset').disabled = !selectable.size;
    answerArea.hidden = form.hidden = true;
    form.reset();
    paintReviewState();
    panel.hidden = false;
    title.focus({preventScroll:true});
  }
  function activated(event) {
    const hit = event.target.closest('.sentence-hotspot');
    if (!hit || !body.contains(hit)) return;
    const control = event.target.closest('button,a,input,textarea,select,summary,[contenteditable]');
    if (control && !control.classList.contains('sentence-hotspot-control')) return;
    if (event.type === 'keydown') {
      if (event.target !== hit || !['Enter',' '].includes(event.key)) return;
      event.preventDefault();
    } else if (getSelection()?.type === 'Range') return;
    const tint=body.classList.contains('pos-colors') && event.target.closest('.pos-ink');
    open(hit,tint?Number(tint.dataset.wordStart):undefined);
  }
  body.addEventListener('click', activated);
  body.addEventListener('keydown', activated);
  $('sentencePracticeClose').addEventListener('click',() => close(true));
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') {event.preventDefault();close(true);}
  });
  marks.addEventListener('click', event => {
    const button = event.target.closest('.sentence-practice-gap');
    if (!button || !active) return;
    const at = Number(button.dataset.at);
    if (chosen.has(at)) chosen.delete(at);
    else chosen.add(at);
    button.setAttribute('aria-pressed',String(chosen.has(at)));
    if (!answerArea.hidden) showAnswer();
  });
  $('sentencePracticeReset').addEventListener('click',() => {
    chosen.clear();
    for (const button of marks.querySelectorAll('button')) button.setAttribute('aria-pressed','false');
    answerArea.hidden = true;
    title.focus();
  });

  function showAnswer() {
    if (!active) return;
    const correction = recentCorrection();
    const approved = data.approved_pilots?.[record.id];
    const offsets = new Set(correction?.corrected_offsets || active.answer);
    const tentative = correction ? [] : active.uncovered;
    const chars = Array.from(record.text);
    const rendered = [];
    for (let i=active.start;i<active.end;i++) {
      if (offsets.has(i)) rendered.push('／');
      rendered.push(chars[i]);
    }
    $('sentencePracticeAnswerTitle').textContent = correction ? '本机自订参考' : approved ? '已认可的试点断法' : 'AI 参考断法';
    $('sentencePracticeAnswerText').textContent = rendered.join('');
    const missing = [...offsets].filter(at => !chosen.has(at)).length;
    const extra = [...chosen].filter(at => !offsets.has(at) && !tentative.some(([a,b]) => a<at && at<b)).length;
    let result;
    if (!active.gaps.length) {
      result = '这一处按底本呈现，无可选的句内停点。';
    } else if(tentative.length) {
      result = '参考还缺 '+tentative.length+' 个片段，这些片段暂不计对错。';
      if (missing || extra) result += ' 可对照部分少标 '+missing+' 处，多标 '+extra+' 处。';
      else if (active.gaps.some(at => !tentative.some(([a,b]) => a<at && at<b))) result += ' 可对照部分与参考一致。';
    } else {
      result = missing || extra ? '与参考相比少标 '+missing+' 处，多标 '+extra+' 处。' : '与本句参考一致。';
    }
    if (correction) result += ' 本机意见 '+correction.note;
    else if (approved) result += ' 本句采用项目负责人认可的试点方案。';
    else if (active.source==='consensus') result += ' 部分片段采用双模型同判的读法。';
    else if (sourceNames[active.source]) result += ' 参考来源 '+sourceNames[active.source]+'。';
    $('sentencePracticeResult').textContent = result;
    answerArea.hidden = false;
  }
  $('sentencePracticeCheck').addEventListener('click',() => {
    showAnswer();
    if(!answerArea.hidden) answerArea.scrollIntoView({block:'nearest'});
  });
  $('sentencePracticeReport').addEventListener('click',() => {
    form.hidden = !form.hidden;
    if (!form.hidden) $('sentencePracticeNote').focus();
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const note = $('sentencePracticeNote').value.trim();
    if (!active || !note) return;
    const replace = $('sentencePracticeReplace').checked;
    const id = globalThis.crypto?.randomUUID?.() ?? Date.now()+'-'+Math.random().toString(36).slice(2);
    const review = {
      id, created_at:new Date().toISOString(), status:'human_reviewed', reviewer:'本地用户',
      decision:replace?'corrected':'reported', article_id:record.id, title:record.title,
      text_sha256:data.article_hashes[record.id], start:active.start,end:active.end,
      text:$('sentencePracticeOriginal').textContent,
      ai_offsets:active.answer.slice(), ai_uncovered:active.uncovered, ai_source:active.source,
      ai_batch:data.source_hashes, pilot_approval:data.approved_pilots?.[record.id] || null,
      corrected_offsets:replace?ordered(chosen):null, note
    };
    reviews.push(review);
    try {localStorage.setItem(STORAGE+':'+review.id,JSON.stringify(review));storageAvailable=true;}
    catch {storageAvailable=false;}
    form.reset();
    form.hidden = true;
    paintReviewState((replace?'已保存在本机，当前浏览器会采用你提交的停点。':'意见已记录在当前浏览器。')+
      (storageAvailable?'':'浏览器存储不可用，请导出本次复核。'));
    showAnswer();
    $('sentencePracticeReport').focus({preventScroll:true});
  });
  exportButton.addEventListener('click',() => {
    const payload = {schema_version:1, kind:'sentence_practice_reviews', records:reviews};
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json;charset=utf-8'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = '句内停顿_本机意见.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  });
  window.addEventListener('corpus:article',event => showHelp(event.detail,body));
  reader.refresh();
})();
