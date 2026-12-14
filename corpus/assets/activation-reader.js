/* 阅读器按需载入已发布/本地活用层。正文、原注和原考点索引不受改写。 */
(function(host){
  'use strict';
  const engine=host.ActivationQuery;
  const all=host.PREVIEW_CORPUS;
  const parse=engine.createParser(all);
  const scripts=document.currentScript;
  const local=scripts.dataset.edition==='personal';
  const base=new URL('.',scripts.src);
  const files=local?['prose-activation-data.js','poem-activation-data.js','ci-activation-data.js']:
    ['research-review-data.js?v=6e6b6b9100d3','research-prose-data.js?v=8d06e46f747a'];
  let load=null,cache=null,problem='',skip='',refresh=()=>{};
  function attach(file) {
    return new Promise((resolve,reject)=>{
      const s=document.createElement('script');
      s.onload=resolve;
      s.onerror=()=>reject(Error('活用分析暂时未能载入，请刷新后重试。'));
      s.src=new URL(file,base).href;
      document.head.append(s);
    });
  }
  function index() {
    const items=new Map(all.map(a=>[a.id,[]]));
    if(local) {
      for(const batch of [host.CORPUS_PROSE_ACTIVATION,host.CORPUS_POEM_ACTIVATION,host.CORPUS_CI_ACTIVATION])
        for(const a of batch.articles){
          const list=items.get(a.id);
          if(list) for(const segment of a.segments)for(const record of segment.cases)list.push({
            ...engine.fromCase({segment,record}),evidence:record.textbook_notes.map(n=>n.id)
          });
        }
    }else{
      const prose=host.PUBLIC_RESEARCH_PROSE,review=host.PUBLIC_RESEARCH_REVIEWS;
      for(const a of all) {
        const lines=(a.genre==='文言文'?prose.documents[a.id]:(review.documents[a.id]?.poetry||review.poetrySupplements?.[a.id]?.poetry))||[];
        const source={chars:Array.from(a.text)};
        for(const line of lines)for(const item of line[3])items.get(a.id).push({...engine.fromItem(source,line,item),evidence:[]});
      }
    }
    return items;
  }
  // 仅在反查中改写功能性说法。书名、引文和底本原文都不参与近义替换。
  function prepare(query) {
    const input=String(query||'');
    if(!input||/记得|原文|背诵|有一句|哪一篇|哪首诗|的出处/.test(input))return input;
    return input.replace(/《[^》]+》|[“‘「『'"][^”’」』'"]+[”’」』'"]|[^《“‘「『'"]+/gu,s=>{
      if(/^[《“‘「『'"]/.test(s))return s;
      return s.replace(/拿不准|拿捏不准|不太肯定|不大肯定|不敢确定|不敢肯定|没有把握|说不准|估计是|不很确定|揣摩语气/g,'推测')
        .replace(/在?定语(?:和|跟|与)中心(?:语|词)(?:之间|间)?|(?:连接|联结)修饰语(?:与|和|跟)(?:被修饰语|名词)|表示领属/g,'结构助词')
        .replace(/让主谓(?:短语|结构|句子)(?:失去|丧失|不再具有)独立性|主谓短语不独立|主语(?:跟|和|与)谓语之间/g,'取消句子独立性')
        .replace(/把?宾语(?:放|挪|移|提)(?:到|在)(?:谓语|动词)(?:的)?前(?:面|边)?|宾语放在前头/g,'宾语前置')
        .replace(/表(?:示)?前后意思相反|意思一转|话锋一转|转个弯说/g,'表转折')
        .replace(/不光.{0,3}还要|一层进一层|一层比一层深|更进一层/g,'递进')
        .replace(/先后相接|动作前后相接|动作有先后|事情接连发生/g,'承接')
        .replace(/用问句表达肯定|明知故问的语气|无疑而问|反诘/g,'反问');
    });
  }
  const visible=new Map(), analysis=new Map();
  for(const x of host.PREVIEW_EXAM?.entries||[]){
    if(x.external||x.kind!=='analysis'||!x.article_id||!x.term)continue;
    const key=x.article_id+'@'+engine.clean(x.term);
    if(!analysis.has(key))analysis.set(key,[]);
    analysis.get(key).push(x);
  }
  function sourceMap(a){
    if(!visible.has(a.id)){
      const chars=Array.from(a.text),map=[],flat=[];
      chars.forEach((ch,i)=>{
        const part=engine.clean(ch);
        if(part){flat.push(part);for(let j=0;j<part.length;j++)map.push(i);}
      });
      visible.set(a.id,{chars,text:flat.join(''),map});
    }
    return visible.get(a.id);
  }
  function phrases(a,q){
    const {chars,text,map}=sourceMap(a),term=q.term,pattern=engine.clean(q.passage||term),seen=new Set(),list=[];
    if(!term||!pattern||!pattern.includes(term))return list;
    for(let i=text.indexOf(pattern);i!==-1;i=text.indexOf(pattern,i+1)){
      const slots=[];
      for(let j=pattern.indexOf(term);j!==-1;j=pattern.indexOf(term,j+1))slots.push(j);
      for(const j of slots){
        if(q.ordinal&&q.passage&&j!==slots.at(q.ordinal<0?-1:q.ordinal-1))continue;
        const start=map[i+j],end=map[i+j+term.length-1]+1;
        if(seen.has(start)||engine.clean(chars.slice(start,end).join(''))!==term)continue;
        seen.add(start);
        let left=map[i],right=map[i+pattern.length-1]+1;
        while(left>0 && start-left<50 && !/[。？！；\n]/.test(chars[left-1]))left--;
        while(right<chars.length && right-end<50 && !/[。？！；\n]/.test(chars[right]))right++;
        if(/[。？！；]/.test(chars[right]||''))right++;
        list.push({start,end,left,right,example:chars.slice(left,right).join(''),word:chars.slice(start,end).join('')});
      }
    }
    return !q.passage&&q.ordinal?[list.at(q.ordinal<0?-1:q.ordinal-1)].filter(Boolean):list;
  }
  function lookupContext(found,allowed,q,category){
    const byArticle=new Map();
    for(const a of allowed){
      if(!engine.scopeOK(a,q))continue;
      const hits=[];
      for(const {word,start,end,left,example} of phrases(a,q)){
        const anchor= {id:'context:'+a.id+':'+start,article_id:a.id,title:a.title,term:word,hitStart:start,hitEnd:end,
          start:left,end:left+Array.from(example).length,example,external:false,candidate:false};
        const notes=(a.annotations||[]).filter(n=>n.target!=='title'&&n.start<=start&&n.end>=end)
          .sort((x,y)=>(x.end-x.start)-(y.end-y.start));
        const note=notes[0],evidence=local?notes.map(n=>n.id):[];
        // 同句重字必须先能确定词位。带另一处同字的整句分析不得挪用于此处。
        const known=(analysis.get(a.id+'@'+q.term)||[]).filter(x=>{
          const part=engine.clean(x.example),line=engine.clean(example);
          if(!part||!line.includes(part)||part.split(q.term).length!==2)return false;
          const offset=engine.clean(Array.from(example).slice(0,start-left).join('')).length;
          return line.indexOf(part)+part.indexOf(q.term)===offset;
        });
        const row=cache?.get(a.id)?.find(x=>x.start===start&&x.end===end);
        if(known.length)for(const x of known)hits.push({...x,...anchor,id:anchor.id+'-'+x.id,priority:147,
          evidence:[...new Set([...(x.evidence||[]),...evidence])],match_reason:'原句与词位相合'});
        if(row && !known.some(x=>engine.clean(x.meaning)===engine.clean(row.gloss))){
          hits.push({...anchor,pos:'',tags:[row.category,row.phenomenon].filter(Boolean),
            categories:row.category==='常规用法'?['词语释义']:['词语释义','词类活用'],
            meaning:row.gloss,explanation:[row.reason,row.alternative?'备选解释　'+row.alternative:''].filter(Boolean).join('　'),
            basis:'语境复核 · '+engine.states[row.status_code],evidence,priority:143,match_reason:'本句原位置'});
        }
        if(!known.length&&!row&&note){
          const combined=note.start!==start||note.end!==end;
          hits.push({...anchor,id:anchor.id+'-note',pos:'',tags:[],categories:['词语释义'],
            basis:local?'教材原注':'项目释读',meaning:combined?'所注范围为「'+note.term+'」':'本处注释',
            explanation:local?note.text:[note.meaning,note.explanation].filter(Boolean).join('。'),
            evidence,priority:combined?112:141,match_reason:combined?'合注，须结合整段理解':'与词位重合'});
        }else if(!known.length&&!row&&!note)hits.push({...anchor,pos:'',tags:[],categories:[],basis:'原文位置',
          meaning:'暂缺本处释义',explanation:'本句中已定位到该字词。当前记录不足以确定其句中义。',evidence:[],priority:30,match_reason:'仅供原文对照'});
      }
      if(hits.length)byArticle.set(a.id,hits.sort((a,b)=>b.priority-a.priority||a.hitStart-b.hitStart));
    }
    return {...found,byArticle,rows:allowed.filter(a=>byArticle.has(a.id)),external:[],contextActive:true,
      parsed:{...found.parsed,intent:'句中用字',term:q.term,tags:[],categories:[],pos:'',object:'',pattern:[],glosses:[],
        titles:q.titles,unknownTitle:q.unknownTitle,fragment:q.passage,empty_request:false,recognized:engine.describe(q)}};
  }
  function enhance(found,allowed,query,category) {
    if(!query || category && !['词类活用','词语释义'].includes(category))return found;
    const q=parse(query);
    if(!q.inContext && (category==='词语释义' || !q.activation || /虚词|语气|助词|宾语前置|取消独立性|通假字/.test(query) ||
       (q.terms.length && q.terms.every(x=>/^[之其者所而焉矣乎于以乃则也]$/.test(x)) && !/活用|使动|意动|名词作/.test(query))))return found;
    found.analysis=q;
    if(skip===query)return found;
    if(!load){
      load=Promise.all(files.map(attach)).then(()=>{cache=index();}).catch(e=>{problem=e.message;}).finally(()=>refresh());
    }
    if(!cache){found.layerMessage=problem||'正在查找逐词复核记录…';return found;}
    if(q.inContext)return lookupContext(found,allowed,q,category);
    const byArticle=new Map();
    for(const a of allowed) {
      if(!engine.scopeOK(a,q))continue;
      const hits=[];
      for(const row of cache.get(a.id)||[]) {
        if(!engine.matches(row,q)||!engine.freeMatch(row,a,q))continue;
        const tags=[row.category,row.phenomenon].filter(Boolean);
        const hints=engine.hints(row,q);
        hits.push({id:'review:'+a.id+':'+row.start+'-'+row.end,article_id:a.id,title:a.title,term:row.word,
          start:row.sentence_start,end:row.sentence_start+Array.from(row.sentence).length,hitStart:row.start,hitEnd:row.end,
          pos:'',tags,categories:['词类活用'],example:row.sentence,meaning:row.gloss,
          explanation:[row.reason,row.alternative?'备选解释　'+row.alternative:''].filter(Boolean).join('　'),
          basis:'活用复核 · '+engine.states[row.status_code],match_reason:hints.join(' · '),evidence:row.evidence,
          external:false,candidate:false,priority:100+engine.score(row,q)});
      }
      if(hits.length)byArticle.set(a.id,hits.sort((a,b)=>b.priority-a.priority));
    }
    return {...found,layerActive:true,rows:allowed.filter(a=>byArticle.has(a.id)),byArticle,external:[],
      parsed:{...found.parsed,empty_request:false,intent:'全库活用检索',fragment:'',term:q.term,titles:q.titles,unknownTitle:q.unknownTitle,
        categories:['词类活用'],tags:[...q.types,...q.meanings],glosses:q.glosses,pattern:q.pattern,object:'',pos:'',recognized:engine.describe(q)}};
  }
  function banner(element,found,query,genre) {
    const q=found.analysis;
    if(!q)return;
    if(found.contextActive)element.textContent='句中用字　'+engine.describe(q).join(' · ');
    if(found.layerActive)element.textContent='活用复核　'+engine.describe(q).join(' · ');
    if(found.layerMessage) element.textContent=found.layerMessage;
    if(!local && found.layerActive)element.append('　阅读器仅列公开阅读篇目，补充选段可在研究页查看。');
    if(found.layerActive&&engine.withTimeContext(q)){
      const more=q.meanings.includes('时间');
      if(more)element.append('　研究页可另查原标为常规用法的时间词。');
    }
    const params=new URLSearchParams({view:'all-activation',q:query});
    if(['词','古诗','文言文'].includes(genre))params.set('genre',genre);
    const link=document.createElement('a');link.textContent='查全库活用例句';
    link.href=local?'词性与句读研究.html?'+params+'#all-activation':'research.html?'+params;
    element.append('　',link);
    if(cache) {
      const other=document.createElement('button');
      other.className='plainbtn';other.type='button';
      other.textContent=skip===query?'查看活用复核':'改查原考点索引';
      other.onclick=()=>{skip=skip===query?'':query;refresh();};
      element.append('　',other);
    }
  }
  function quote(el,hit) {
    const arr=Array.from(hit.example),start=hit.hitStart-hit.start,end=hit.hitEnd-hit.start;
    const mark=document.createElement('mark');mark.textContent=arr.slice(start,end).join('');
    el.append(arr.slice(0,start).join(''),mark,arr.slice(end).join(''));
  }
  host.ActivationReader={prepare,enhance,banner,quote,onReady:fn=>{refresh=fn;}};
})(window);
