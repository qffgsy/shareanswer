/* 精确查询已有项目释读。篇内位置为 Unicode 码点，左闭右开。 */
(function (host) {
  'use strict';
  const lib=host.KnowledgeUnits;
  if (!lib) return;
  const docs=host.PREVIEW_CORPUS;
  const book=new Map(docs.map(d=>[d.id,d]));
  const explanations=new Map(host.PREVIEW_EXAM.entries.map(x=>[x.id,x]));
  const text=new Map(), registry=new Map(), groups=new Map(), all=new Map(), aliases=new Map();
  const clean=s=>String(s||'').toLowerCase().replace(/[\s，、。！!？?：:；;（）()]/gu,'');
  const title=s=>clean(s).replace(/[《》〈〉「」]/g,'');
  const form=s=>clean(s).replace(/["“”「」『』‘’']/g,'');
  const titleList=Array.from(new Set(docs.map(d=>d.title))).sort((a,b)=>b.length-a.length);
  const chapters=new Set(titleList.map(title));
  const chars=d=>{if(!text.has(d.id))text.set(d.id,Array.from(d.text));return text.get(d.id);};
  const short=(k)=>k.slice(0,3);
  const cat={D04:'特殊句式',D05:'词语释义',D06:'虚词功能',D07:'逻辑关系',D08:'语气',D09:'修辞手法'};
  const pos6=['','助词','助词','代词','代词','代词','介词','连词'];
  const more={
    'D04.01':['者……也','用名词作谓语表示判断','表示判断的句子','用名词判断身份'],
    'D04.02':['被动','表被动','被动语态','受事作主语','主语是受事','表示被动的句子'],
    'D04.03':['省略了成分的句子','省略宾语','省略主语','省略了宾语','缺省句'],
    'D04.04':['宾语提前','宾语放在动词前面','宾语挪到动词之前','宾语放在介词前面','倒装的宾语','宾语前置句','何……之有'],
    'D04.05':['定语放在名词后面','修饰语放在名词后面','定语后置句'],
    'D04.06':['介词短语后置','状语后置句','介宾结构后置'],
    'D05.02':['古今意思不同','古义和今义不同','古今含义不同'],
    'D06.01':['主谓之间的之','取消句子独立性','取消独立性','取独','表示领属','表示所属','定中助词'],
    'D06.02':['句末语气词','句末语气助词','句末助词'],
    'D06.06':['介词','作介词','当介词'], 'D06.07':['连词','作连词','当连词'],
    'D07.02':['顺承','承接','顺承复句','先后相接'], 'D07.03':['递进','层层深入'],
    'D07.04':['转折','意思一转','话锋一转','有点像但是的词','表示但是','前后意思相反'],
    'D07.05':['因果','原因和结果','表原因'], 'D07.06':['假设','假设条件'], 'D07.08':['让步'],
    'D08.03':['反诘','反诘语气','反诘句','用问句强调肯定或否定','用疑问表达肯定'],
    'D08.04':['感叹','感慨语气','赞叹语气'], 'D08.05':['劝告语气','商量语气','命令语气'],
    'D08.06':['揣测','猜测','推断语气','表示猜测但不太确定','不太确定的猜测','推测的语气','语气不太肯定']
  };
  for (const [k,p] of Object.entries(lib.points)){
    registry.set(k,p);
    const batch=short(k);
    if(!groups.has(batch))groups.set(batch,[]);
    groups.get(batch).push(k);
    for(const phrase of [p.name,...p.aliases,...(more[k]||[])]){
      const token=clean(phrase);
      if(token.length>1)aliases.set(token,k);
    }
  }
  const terms=Array.from(aliases.keys()).sort((a,b)=>b.length-a.length);
  function add(r) {
    const d=book.get(r.article_id),p=registry.get(r.key);
    if(!p||!d)return;
    const ch=chars(d);
    if(!(0<=r.start && r.start<=r.focus_start && r.focus_start<r.focus_end && r.focus_end<=r.end &&
         r.end<=ch.length && ch.slice(r.start,r.end).join('')===r.text && ch.slice(r.focus_start,r.focus_end).join('')===r.focus))
      throw new Error('释读位置与底本不符 '+r.article_id+' '+r.start);
    if(!r.pending&&!r.source&&!explanations.has(r.source_id))throw new Error('释读缺少来源 '+r.source_id);
    if(!all.has(r.key))all.set(r.key,[]);
    all.get(r.key).push(r);
  }
  for(const r of lib.items)add(r);
  let loaded=false;
  function optional() {
    if(loaded||!lib.tokens)return;
    loaded=true;
    for(const [key,article_id,start,end,t,pos,sub] of lib.tokens){
      add({key,article_id,start,end,text:t,focus_start:start,focus_end:end,focus:t,sub,pending:true,posDraft:true,
           reason:'词性初标提示该用法，尚未逐句确认。请对照原文核查。'});
    }
  }
  const shortTitle=s=>s.replace(/^《|》$/g,'');
  function scope(query){
    let s=String(query||'').trim(), titles=[],genre='',stage='';
    s=s.replace(/《论语》十二章/g,'《论语十二章》');
    s=s.replace(/《(?:[^《》]|《[^》]*》)+》/gu,x=>{titles.push(shortTitle(x));return ''});
    if(!titles.length && !aliases.has(clean(s))){
      s=s.replace(/^(?:请|帮我|给我|查一下|查找|搜一下|搜索|找出|找|在|查)+(?=.{2,})/u,'');
      const match=titleList.find(x=>s.startsWith(x)&&s.length>x.length&&/^(?:中|里|的|有|哪些|哪句|[，：\s])/.test(s.slice(x.length)));
      if(match){titles.push(match);s=s.slice(match.length)}
    }
    const unknownTitle=titles.find(v=>!chapters.has(title(v)))||'';
    if(aliases.has(clean(s)))return {s:clean(s),titles,unknownTitle,genre,stage};
    s=s.replace(/^(请|帮我|给我|能否|能不能|试着|搜一搜|查一下|找一下|找一找|找出|查找|搜索|检索|搜|查|举出|看看|有没有|给出|列出|在|找|举|看|一些|几个|所有)+/u,'');
    s=s.replace(/(高中|初中)/u,v=>{stage=v;return ''});
    s=s.replace(/古诗文|文言文|古文|古诗|诗歌|(?<![名动形副助代连介量虚数实疑问])词作|宋词/u,v=>{
      genre=v==='古诗文'?'':/古文|文言文/.test(v)?'文言文':/词/.test(v)?'词':'古诗';return '';
    });
    return {s:clean(s).replace(/^(?:中|里|的|之中|当中|哪些|有没有|有哪几处|有哪些|找出|找|有|从中|能找到)+(?=.{2})/u,''),titles,unknownTitle,genre,stage};
  }
  function canonical(raw) {
    const exact=aliases.get(clean(raw));
    if(!exact || !['D01','D02','D03'].includes(short(exact)))return raw;
    return registry.get(exact).name;
  }
  function parse(raw){
    if(!raw||raw.length>220||/记得|印象中|原文片段|背诵|有一句|的出处|词类活用|名词作|使动|意动|为动用法|(?<!是)不是|不包括|排除|不表示|不要|不属于|不算|不作|非被动|区别|区分|对比|比较一下|有何不同|不含|除了|但不含/.test(raw))return null;
    const sc=scope(raw);let s=sc.s,q=form(s),word='',kind='',pattern='',role='',focus=false;
    if(!s)return null;
    let key=aliases.get(s),constraint='',needle='',flavor='',explicit=!!key;
    if(!key) {
      const quotes=[...s.matchAll(/[“「『"‘']([^”」』"’']+)[”」』"’']/gu)].map(m=>m[1]);
      if(quotes.length>1)return null;
      if(quotes.length){
        const v=quotes[0];
        if(/^(但是|然而|可是|却|大概|恐怕|想必|的|如果|假如|即使|难道|而且|因为|所以)$/.test(v) && /表示|译|意思|相当|像|类似|理解为/.test(s))flavor=v;
        else if(/[…\.]{2,}/.test(v))pattern=v;
        else if(/含|带有|出现|带着/.test(s)||Array.from(v).length>2)needle=v;
        else word=v;
      }
      const named=q.match(/^(.{2,15}?)(?:中|里面|里)?的([之其于以而者也焉乎矣何斯])(?:是|作|算|属于|是不是|用作)/u);
      if(named){needle=named[1];word=named[2];}
      if(/(?:表|表示|是)(?:推测|反问)(?:语气)?(?:的)?语气(?:助)?词/.test(q)){key=q.includes('推测')?'D08.06':'D08.03';role='助词'}
      else if(/^(?:为[.…]+所[.…]*|为所)(?:的|格式|结构|被动|被动句|句式|是什么句式|例句|有哪些|句子|用法|例子)*$/u.test(q)){key='D04.02';pattern='为…所'}
      else if(/何[.…]*之有|之有结构/.test(q)){key='D04.04';pattern='何…之有'}
      else if(/(?:为|被).{0,3}所.{0,5}被动/.test(q)){key='D04.02';pattern='为…所'}
      else if(/代词.{0,3}其$|^其(?:字)?(?:用?作|是|充当|当)(?:了)?代词/.test(q)&&!/疑问|指示/.test(q)){key='D06.03';word='其'}
      else if(/(?:连接定语|结构作用).{0,20}(?:取消|倒装)|结构作用/.test(q))key='D06.01';
      else if(/兼有|或/.test(q)&&/语气助词/.test(q))key='D06.02';
      else if(/(?:取消|失去|丧失|取[消独]|消除).{0,9}独立性|主谓之间的之|取独/.test(q)){key='D06.01';constraint='sub'}
      else if(/表领属|定语和中心语|定语与中心语|连接定语|所属关系|(?:译为|翻译成|相当于|译成)的(?:的)?(?:虚词|词|助词|之)/.test(q)){key='D06.01';constraint='gen'}
      else if(/(?:表(?:示)?原因|原因义|引出原因).{0,4}介词|介词.{0,5}(?:表(?:示)?原因|引出原因)/.test(q)){key='D06.06';constraint='cause';}
      else if(/疑问代词.{0,6}(?:宾前|前置)/.test(q)){key='D04.04';constraint='qfront';}
      else if(/否定句.{0,8}(?:宾前|前置)/.test(q)){key='D04.04';constraint='negfront';}
      else if(/省去|省略了|上下文.{0,5}补出|省掉/.test(q)&&!/用法|活用/.test(q))key='D04.03';
      else if(/古代.{0,9}现代.{0,9}(不同|不一样|有区别)|古今.{0,8}(不同|不一样)/.test(q))key='D05.02';
      else if(/借.{0,12}(同音|近音)|同音.{0,5}字.{0,5}(代替|替代)/.test(q))key='D05.03';
      else if(/指称.{0,12}(人称|说话人|听话人)/.test(q))key='D06.03';
      else if(/近指|远指/.test(q))key='D06.04';
      else if(/询问.{0,8}(处所|人事)/.test(q))key='D06.05';
      else if(/(?:介词短语|介宾.{0,3}|介词词组).{0,12}后面/.test(q)){key='D04.06';if(word?.includes('/'))word='';if(needle.includes('/'))needle='';}
      else if(/(?:前一句|前面).{0,10}(?:预期|意思).{0,5}相反/.test(q))key='D07.04';
      else if(/原因.{0,3}结果|因果/.test(q))key='D07.05';
      else if(/先假定|假定.{0,9}(情况|条件)|如果.{0,5}那么/.test(q))key='D07.06';
      else if(/先承认|即使.{0,12}(仍然|还是|坚持|成立)/.test(q))key='D07.08';
      else if(/(?:问句|发问).{0,18}(肯定|否定)|答案.{0,6}明知/.test(q))key='D08.03';
      else if(/抒发.{0,20}(悲叹|强烈)|表达强烈感情/.test(q))key='D08.04';
      else if(/命令.{0,12}(请求|禁止)|请求.{0,8}(劝告|命令)/.test(q))key='D08.05';
      else if(/表示猜测|揣度|推测|揣测|猜测|不太确定|想必|不太肯定|大概|恐怕|估计是/.test(q))key='D08.06';
      else if(/表示被动|表被动|被动标志|承受动作|主语.{0,4}(?:承受|受事)|被动用法/.test(q))key='D04.02';
      else if(/宾语.{0,8}(?:放|挪|移|提|跑|摆|在).{0,8}(?:动词|谓语|介词).{0,3}前/.test(q))key='D04.04';
      else if(/修饰.{0,6}(?:放|置|移|在).{0,6}名词.{0,3}后/.test(q))key='D04.05';
      else if(/介[宾词].{0,7}(?:放|置|在).{0,5}(?:动词|形容词|谓语).{0,4}后/.test(q))key='D04.06';
      else if(/表(?:示)?[“”]?转折|意思一转|话锋一转|像(?:现代汉语)?但是|相当于但是|前后(?:意思|语义)相反/.test(q))key='D07.04';
      else if(/反诘|反问|无疑而问|用问句表达肯定/.test(q))key='D08.03';
      else if(/形容|当作|把.{0,6}看作/.test(q)&&!q.includes('形容词之后'))return null;
      else if(flavor) key=({'的':'D06.01','如果':'D07.06','假如':'D07.06','即使':'D07.08','难道':'D08.03','而且':'D07.03','因为':'D07.05','所以':'D07.05'})[flavor]||'D07.04';
      else {
        const stripped=q.replace(/(?:表(?:示|达)?|的|词语|有哪些|有哪些词|有点像|行使|带有|例子|举例|例句|用法|是什么|哪些|语法功能|能不能|找出|找|请问|作为|用作|充当|担任|作|了|一个|什么|怎么|可以)/g,'');
        const match=terms.find(v=>['D04','D05','D06','D07','D08','D09'].includes(short(aliases.get(v))) && (q.includes(v)||stripped.includes(v)));
        if(match)key=aliases.get(match);
        if(!key&&/连接.{0,6}(动作|分句)/.test(q))key='D06.07';
        if(!key&&/一句比一句|更进一层|进一层/.test(q))key='D07.03';
        if(!key&&/动作先后|先后相接|先发生.{0,9}接着/.test(q))key='D07.02';
      }
    }
    if(!key && /(?:是什么|属于什么|属于哪种|是哪种|什么)(?:特殊)?句式$/.test(q)){
      const span=q.replace(/(?:是什么|属于什么|属于哪种|是哪种|什么)(?:特殊)?句式$/u,'');
      if(span.length>=3){
        const keys=[...all.keys()].filter(k=>k.startsWith('D04')&&all.get(k).some(v=>!v.pending&&form(v.text)===span));
        if(keys.length===1){key=keys[0];needle=span;word='';}
      }
    }
    if(!key||!registry.has(key))return null;
    if(['D01','D02','D03'].includes(short(key))&&(lib.tokens||['D01.02','D02.03','D02.08'].includes(key)||key.startsWith('D03')))return null;
    if(key==='D06.01' && s.includes('连接定语'))constraint='gen';
    if(/^D06\.0[67]$/.test(key)&&/介词结构|介词短语|介词词组|介宾|倒装/.test(q))return null;
    if(/先(?:感叹|说谓语).{1,10}再说/.test(q)&&registry.has('D04.07'))key='D04.07';
    if(!explicit&&!word&&!needle&&!pattern&&!flavor&&!constraint){
      const token=q.match(/^(?:把|在|用|让)?([其之以而于者也所乎矣焉为乃则遂故何谁或斯虽且与见]|自非|得无|然则)(?:字)?(?:在|是|表|作|用|做|充|当|作为|表示|用作|的|属于|怎么|起|作了)/u)
         || q.match(/(?:的|是|用作|作为)([其之以而于者也所乎矣焉为乃则遂故何谁斯虽且与见]|自非|得无|然则)(?:字|的用法|有哪些|的例句|的句子)?$/u);
      if(token)word=token[1];
    }
    if(!explicit && !word && !needle){
      const n=q.match(/(?:含有|含|出现了|带有)([之其者也矣乎于以而何斯虽焉遂乃则为见])(?:字|且|的|并|又|表)/);
      if(n)needle=n[1];
    }
    if(key==='D06.01'){
      if(/领属|所属|译成的|翻译成的|相当于的|连接定语|定中/.test(q)||flavor==='的')constraint='gen';
      if(/取独|独立性|主谓之间的之/.test(q))constraint='sub';
    }
    if(!explicit && /主语|宾语|动词|形容词|修饰/.test(q) && /^D06/.test(key) && /作(?:主语|宾语|谓语|状语)|的宾语|的主语|活用/.test(q))return null;
    if(/复句|相联分句|前后分句/.test(q))kind='clause';
    if(/宾语前置标志|宾语前置的标志|宾前标志|标志词|被动标志|被动的虚词|哪些字|哪个字|虚词|副词$|(?:的|作|表|用)(?:副词|代词|连词|介词|助词)|关系词|关联词|连接词|的词(?:$|语|有哪些)/.test(q))focus=true;
    if(/句子|举例说明|整句|原句|完整|例句|哪些句|分句/.test(q))focus=false;
    if(!explicit && !constraint && !key.startsWith('D06')&&(!key.startsWith('D04')||focus)&&!/或|连接定语/.test(q))role=(q.match(/副词|代词|助词|连词|介词|叹词/)||[])[0]||'';
    if(!/句中或句末/.test(q)&&/句末|语末/.test(q))constraint='final';
    if(/(?:为|被)动词|名词作|名作状|作为动词|动词用法|名词活用/.test(q))return null;
    if(!key.startsWith('D06')&&/语气(?:助)?词/.test(q))role='助词';
    if(key==='D04.04'&&/宾语前置的?标志/.test(q))constraint='marker';
    if((word||role)&&/表示|用作|表|用法|语气|的其$|的之$/.test(q)&&!/句子|整句|原句|例句|哪些句|分句|结构|句式|宾语前置|被动句/.test(q))focus=true;
    return {...sc,key,focus,role,word,needle,kind,pattern,constraint,flavor,raw,q};
  }

  function example(d,v){
    const body=chars(d);let l=v.start,u=v.end;
    const split=/[。！？；\n]/u;
    while(l>0&&v.start-l<40&&!split.test(body[l-1]))--l;
    while(u<body.length&&u-v.end<40&&!split.test(body[u])&&!split.test(body[u-1]))++u;
    if(split.test(body[u]||'')&&!split.test(body[u-1]))++u;
    if(/[”’」』]/u.test(body[u]||''))++u;
    while(l<v.start&&/[\s”’」』]/.test(body[l]))++l;
    return {start:l,end:u,example:body.slice(l,u).join('')};
  }
  const cat2={'D05.01':'一词多义','D05.02':'古今异义','D05.03':'通用字与通假','D04.08':'固定结构'};
  function search(raw,articles,options={}){
    const pair=String(raw).match(/(推测|反问|感叹|祈使|转折|递进|承接|假设|让步|因果)(?:语气|关系)?(?:还是|或者|或是|或|和)(推测|反问|感叹|祈使|转折|递进|承接|假设|让步|因果)(?:语气|关系)?/u);
    if(pair && !options.single && pair[1]!==pair[2]){
      const runs=pair.slice(1).map(name=>search(raw.replace(pair[0],name),articles,{...options,single:true}));
      if(runs.every(Boolean)){
        const byArticle=new Map(),external=[],keys=[];
        for(const r of runs){
          keys.push(r.aligned.key);
          for(const [id,arr] of r.byArticle)byArticle.set(id,[...(byArticle.get(id)||[]),...arr]);
          for(const x of r.external)if(!external.some(v=>v.id===x.id))external.push(x);
        }
        const parsed={...runs[0].parsed,raw,tags:pair.slice(1)};
        return {byArticle,external,rows:articles.filter(d=>byArticle.has(d.id)),parsed,aligned:{key:keys.join('|'),
          total:runs[0].aligned.total+runs[1].aligned.total,pending:runs[0].aligned.pending+runs[1].aligned.pending,
          message:runs.map((v,i)=>pair[i+1]+' '+v.aligned.total+' 处').join(' · ')}};
      }
    }
    const plan=parse(raw);
    if(!plan)return null;
    const {key:k,word,needle,role,titles,genre,stage,unknownTitle,pattern,constraint,kind}=plan;
    const p=registry.get(k),group=short(k),category=cat[group]||p.group;
    const local=!!lib.tokens;
    // Existing personal dictionaries carry a wider scope than the demonstration examples.
    if(local && ['D05.01','D05.02','D05.03'].includes(k) && !options.candidates)return null;
    if(!all.has(k)&&!local&&k==='D05.01')return null;
    if(options.candidates)optional();
    const allowed=new Set(articles.filter(d=>(!titles.length||titles.some(t=>title(d.title)===title(t)))&&
      (!genre||genre===d.genre)&&(!stage||d.stage===stage)).map(d=>d.id));
    const byArticle=new Map(),external=[],seen=new Set();
    const targetWord=plan.focus && ['D04','D07','D08'].includes(group);
    let pending=0,total=0;
    for(const v of all.get(k)||[]){
      if(!allowed.has(v.article_id)||v.pending&&!options.candidates)continue;
      const d=book.get(v.article_id),o=v.source||explanations.get(v.source_id)||{};
      const visible=!v.pending;
      const tags=Array.from(new Set([p.name,...(visible?o.tags||[]:[])]));
      const categories=Array.from(new Set([category,cat2[k],...(o.categories||[])].filter(Boolean)));
      if(options.category&&!categories.includes(options.category))continue;
      if(kind==='clause'&&v.within)continue;
      const label=group==='D06'?pos6[Number(k.slice(-2))]:o.pos||'';
      if((targetWord||word||role)&&v.spanOnly)continue;
      if(role&&role!==label)continue;
      if(word&&v.focus!==word&&!(word==='为'&&v.focus==='为所'))continue;
      if(constraint==='cause' && !/因为|原因|由于/.test(o.meaning||''))continue;
      if(constraint==='gen'&&!(o.meaning==='的'||v.posDraft&&v.sub==='GENITIVE'))continue;
      if(constraint==='sub'&&!(o.tags||[]).includes('取消句子独立性'))continue;
      if(constraint==='final'&&!/^[。！？；，：”’\n]/u.test(chars(d)[v.end]||'。'))continue;
      if(pattern){
        let left=0,ok=true;
        for(const part of pattern.split(/[.…]+/).filter(Boolean)){
          const at=v.text.indexOf(part,left);
          if(at<0){ok=false;break}
          left=at+part.length;
        }
        if(!ok)continue;
      }
      if(k==='D04.04'&&(targetWord||constraint==='marker')&&/标志/.test(plan.q)&&!(o.tags||[]).includes('宾语前置标志'))continue;
      if(k==='D04.03'&&/省略(?:了)?主语/.test(plan.q)&&!v.reason?.includes('主语'))continue;
      if(k==='D04.03'&&/省略(?:了)?宾语/.test(plan.q)&&v.pending&&!v.reason?.includes('宾语'))continue;
      const context=example(d,v);
      if(constraint==='qfront'&&!(v.focus==='谁'||/^何/.test(v.text)))continue;
      if(constraint==='negfront'&&!/^(?:[未不莫毋弗勿无]|.{1,4}[未莫毋弗勿])(?:吾|我|自|之|余|己|尔|汝|是)/.test(v.text))continue;
      if(needle&&!form(['D04','D07','D08','D09'].includes(group)?v.text:context.example).includes(form(needle)))continue;
      if(needle&&word&&needle.includes(word)){
        const pos=v.focus_start-context.start;let ok=false;
        const excerpt=Array.from(context.example);
        for(let i=0;i<=pos;i++)if(i+Array.from(needle).length>pos&&excerpt.slice(i,i+Array.from(needle).length).join('')===needle){ok=true;break}
        if(!ok)continue;
      }
      const hitStart=targetWord?v.focus_start:v.start,hitEnd=targetWord?v.focus_end:v.end;
      const id='unit:'+k+':'+v.article_id+':'+hitStart+'-'+hitEnd;
      if(seen.has(id))continue;
      seen.add(id);
      const term=targetWord?v.focus:v.text;
      const isSpan=!targetWord&&['D04','D07','D08','D09'].includes(group);
      const basis=v.posDraft?'词性初标':v.pending?'模型辨析':o.basis||'项目释读';
      let meaning=v.pending?'':o.meaning||'',explanation=v.pending?v.reason:o.explanation;
      if(!v.pending&&v.source_id==='gloss-WY030-212')meaning=v.text==='去'?'离开':'国都';
      if(isSpan)meaning=p.name;
      if(targetWord&&v.focus==='为所')meaning='表示被动';
      if(!v.pending&&v.source_id==='sense-24'&&k==='D06.06')explanation='“为”与“所”配合，标示被动。“若属”指动作的承受者。';
      if(v.alternative)explanation+=' 备选解释：'+v.alternative;
      const x={id,article_id:d.id,title:d.title,term,pos:isSpan?'':label,meaning,explanation,basis,kind:'analysis',external:false,
        tags,categories,evidence:v.evidence||[],priority:v.pending?(v.posDraft?10:40):140,...context,
        hitStart,hitEnd,aligned:k,sourceId:v.source_id||'',candidate:!!v.pending,
        match_reason:(v.pending?'待核验 · ':'')+(targetWord?'提示词':v.within?'词组关系':p.unit)+' · '+p.name,
        review_status:v.pending?'仅供复核':'',unitStart:v.start,unitEnd:v.end};
      if(!byArticle.has(d.id))byArticle.set(d.id,[]);
      byArticle.get(d.id).push(x);total++;if(v.pending)pending++;
    }
    for(const hits of byArticle.values())hits.sort((x,y)=>y.priority-x.priority||x.hitStart-y.hitStart);
    if(options.external&&!titles.length&&!genre&&!stage&&!word&&!needle&&!pattern&&!role&&!targetWord&&['D04.04','D08.03'].includes(k)){
      const ext=explanations.get('external-lunyu-zihan');
      if(ext?.external&&(!options.category||ext.categories.includes(options.category)))external.push(ext);
    }
    const parsed={raw,intent:'知识点检索',object:'',pos:role,term:word,tags:[p.name],categories:[category],titles,
       unknownTitle,glosses:[],pattern:[],fragment:'',empty_request:false};
    const scope=[...titles.map(t=>'《'+t+'》'),stage,genre,word,needle,role].filter(Boolean).join(' · ');
    const unit=targetWord?'提示词':({'D04':'结构','D06':'词位','D07':'语境','D08':'语境'})[group]||p.unit;
    const message=[p.name,scope,unit+' '+total+' 处',pending?'其中 '+pending+' 处待核验':'',
      unknownTitle?'未收录《'+unknownTitle+'》':'',!total?(!local&&!all.has(k)?'公开版暂无已核对的对应例证':'当前条件下没有已收录的对应例证'):''].filter(Boolean).join(' · ');
    return {aligned:{key:k,total,pending,message},parsed,byArticle,rows:articles.filter(x=>byArticle.has(x.id)),external};
  }
  function controls(refresh){
    const select=document.getElementById('knowledgePicker');
    if(!select)return;
    for(const [g,keys] of groups){
      const opt=document.createElement('optgroup');opt.label=registry.get(keys[0]).group;
      for(const k of keys){
        const p=registry.get(k);
        if(!lib.tokens&&['D01','D02'].includes(g)&&k!=='D01.02')continue;
        if(!lib.tokens&&!['D01','D02','D03'].includes(g)&&!all.has(k))continue;
        const draft=!['D01','D02','D03'].includes(g)&&!(all.get(k)||[]).some(v=>!v.pending)&&!['D05.01','D05.02','D05.03'].includes(k);
        if(draft&&!lib.tokens)continue;
        const option=new Option(p.name+(draft?'（待审）':''),k);
        option.dataset.draft=draft?'1':'0';opt.append(option);
      }
      if(opt.children.length)select.append(opt);
    }
    select.addEventListener('change',()=>{
      const opt=select.selectedOptions[0];
      if(!opt?.value)return;
      document.getElementById('query').value=registry.get(opt.value).name;
      document.getElementById('examCategory').value='';
      const toggle=document.getElementById('includeCandidates');
      if(toggle)toggle.checked=opt.dataset.draft==='1';
      const only=document.getElementById('syntax-reviewed');if(only)only.checked=false;
      select.selectedIndex=0;refresh();
    });
  }
  host.KnowledgeRoute={search,canonical,parse,controls};
})(window);
