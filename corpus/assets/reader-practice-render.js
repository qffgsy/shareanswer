(() => {
  'use strict';
  const index = window.CORPUS_SENTENCE_PRACTICE;
  const cache = new WeakMap();
  function sentenceRanges(record, chars) {
    if (cache.has(record)) return cache.get(record);
    const ranges = index?.articles?.[record.id];
    let checksum = 2166136261;
    for (const char of chars) checksum = Math.imul(checksum ^ char.codePointAt(0), 16777619);
    let usable = record.genre === '文言文' && Array.isArray(ranges) && ranges.length > 0
      && (checksum >>> 0).toString(16).padStart(8, '0') === index.verification?.[record.id];
    let cursor = 0;
    if (usable) for (const {start,end} of ranges) {
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < cursor || end <= start
          || end > chars.length || chars.slice(cursor,start).join('').trim()) {
        usable = false;
        break;
      }
      cursor = end;
    }
    const verified = usable && !chars.slice(cursor).join('').trim() ? ranges : null;
    cache.set(record, verified);
    return verified;
  }
  function posColor(label) {
    const name = String(label || '').split(/[（(]/u,1)[0];
    if (/用作名词|名词化$|名物化$/.test(name)) return 'nominal';
    if (/用作动词|作动词/.test(name)) return 'verb';
    if (/介词|连词|助词|语气词|发语词|结构成分|结构标记|名词性标记/.test(name)) return 'function';
    if (/代词|名词|专名|人名|地名|朝代名|官名|寺名|年号|称谓/.test(name)) return 'nominal';
    if (/动词|助动性/.test(name)) return 'verb';
    if (/形容词|状态词/.test(name)) return 'adjective';
    if (/数量词|量词|数词|里程单位/.test(name)) return 'number';
    if (/副词/.test(name)) return 'adverb';
    return 'other';
  }
  function sentenceWords(range, chars) {
    const words = [];
    let previous = range.start;
    for (const segment of range.analysis || []) {
      if (!Number.isInteger(segment.start) || segment.start < previous || segment.end > range.end) return [];
      let start = segment.start;
      for (const [form,pos,role] of segment.units) {
        const end = start + Array.from(form).length;
        if (end <= start || end > segment.end || chars.slice(start,end).join('') !== form) return [];
        words.push({start,end,form,pos,role,segment});
        start = end;
      }
      if (start !== segment.end) return [];
      previous = start;
    }
    return words;
  }
  function selections(text, chars, query, focus) {
    const intervals = [];
    if (query) {
      const positions = new Map([[0,0]]);
      let at = 0;
      chars.forEach((char,i) => { at += char.length; positions.set(at,i+1); });
      for (let from=0, hit; (hit = text.indexOf(query,from)) !== -1; from = hit + query.length) {
        const start = positions.get(hit), end = positions.get(hit + query.length);
        if (start !== undefined && end !== undefined) intervals.push({start,end,focus:false});
      }
    }
    if (focus && focus.start < chars.length) {
      intervals.push({start:focus.start,end:Math.min(focus.end,chars.length),focus:true});
    }
    return intervals;
  }
  function appendSearchInk(target, chars, start, end, intervals) {
    const hits = intervals.filter(r => r.start < end && r.end > start);
    const edges = [...new Set([start,end,...hits.flatMap(r=>[Math.max(r.start,start),Math.min(r.end,end)])])].sort((a,b)=>a-b);
    for (let i=0; i+1<edges.length; i++) {
      const at = edges[i];
      const piece = chars.slice(at,edges[i+1]).join('');
      const overlaps = hits.filter(r=>r.start<=at && r.end>at);
      if (!overlaps.length) {
        target.append(document.createTextNode(piece));
        continue;
      }
      const mark = document.createElement('mark');
      if (overlaps.some(r=>r.focus)) mark.className = 'reader-focus';
      mark.textContent = piece;
      target.append(mark);
    }
  }
  function appendSlice(target, chars, start, end, intervals, words) {
    let cursor = start;
    for (const word of words) {
      if (word.start >= end) break;
      const left = Math.max(start,word.start), right = Math.min(end,word.end);
      if (left >= right) continue;
      if (cursor < left) appendSearchInk(target,chars,cursor,left,intervals);
      const span = document.createElement('span');
      span.className = 'pos-ink';
      span.dataset.posColor = posColor(word.pos);
      span.dataset.wordStart = String(word.start);
      appendSearchInk(span,chars,left,right,intervals);
      target.append(span);
      cursor = right;
    }
    if (cursor < end) appendSearchInk(target,chars,cursor,end,intervals);
  }
  function renderBody(target, record, query, makeNote, focus) {
    const chars = Array.from(record.text);
    const ranges = sentenceRanges(record,chars);
    const intervals = selections(record.text,chars,query,focus);
    const notes = [...record.annotations].sort((a,b)=>a.start-b.start);
    const fragment = document.createDocumentFragment();
    let noteIndex = 0;
    function appendRegion(container, start, end, words=[]) {
      if (start === end) return false;
      let cursor = start;
      let hasFreeText = false;
      const plain = (left,right) => {
        if (left >= right) return;
        appendSlice(container,chars,left,right,intervals,words);
        if (chars.slice(left,right).join('').trim()) hasFreeText = true;
      };
      while (noteIndex < notes.length && notes[noteIndex].start < end) {
        const note = notes[noteIndex];
        const left = Math.max(cursor,note.start), right = Math.min(end,note.end);
        if (right <= left) { noteIndex++; continue; }
        plain(cursor,left);
        const button = makeNote(note);
        appendSlice(button,chars,left,right,intervals,words);
        container.append(button);
        cursor = right;
        if (right < note.end) break;
        noteIndex++;
      }
      plain(cursor,end);
      return hasFreeText;
    }
    let end = 0;
    for (const [i,range] of (ranges || []).entries()) {
      appendRegion(fragment,end,range.start);
      const zone = document.createElement('span');
      zone.className = 'sentence-hotspot';
      zone.dataset.sentence = String(i);
      zone.dataset.start = String(range.start);
      zone.dataset.end = String(range.end);
      zone.tabIndex = 0;
      zone.setAttribute('role','group');
      zone.setAttribute('aria-label','第 '+(i+1)+' 句，按回车或空格打开停顿练习');
      if (!appendRegion(zone,range.start,range.end,sentenceWords(range,chars))) {
        const button = document.createElement('button');
        button.className = 'sentence-hotspot-control';
        button.type = 'button';
        button.setAttribute('aria-label','打开第 '+(i+1)+' 句停顿练习');
        zone.append(button);
      }
      fragment.append(zone);
      end = range.end;
    }
    appendRegion(fragment,end,chars.length);
    target.replaceChildren(fragment);
  }
  window.PublicCorpusPractice = {renderBody, posColor, sentenceWords};
})();
