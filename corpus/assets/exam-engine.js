(function (global) {
  'use strict';
  const norm = s => String(s || '').normalize('NFKC').replace(/[\p{P}\p{Z}\s]/gu, '').toLowerCase();
  const unique = a => [...new Set(a)];
  const CATEGORY_ALIASES = [
    ['词语释义', ['词语释义', '实词释义', '解释字词', '词义解释']],
    ['一词多义', ['一词多义', '一字多义', '一字多意', '一词多意', '多个意思', '多种意思']],
    ['古今异义', ['古今异义', '古今异意', '古今意思不同', '古今意思不一样', '以前和现在意思不同']],
    ['读音字形', ['读音字形', '读音', '多音字', '怎么读', '字形', '读法']],
    ['通用字与通假', ['通假字', '通用字', '通借字', '通用字与通假']],
    ['词类活用', ['词类活用', '词性活用']],
    ['虚词功能', ['虚词功能', '虚词用法']],
    ['语气', ['语气']], ['逻辑关系', ['逻辑关系']],
    ['特殊句式', ['特殊句式', '特殊句型']],
    ['固定结构', ['固定结构', '固定搭配', '固定句式']],
    ['指代与省略', ['指代与省略', '指的谁', '指什么人', '指代对象']],
    ['文句理解与翻译', ['重点句翻译', '句子翻译', '文句翻译', '翻译考点']],
    ['文化常识', ['文化常识', '文学常识中的官职', '官职', '官名', '称谓', '年号', '纪年', '礼制', '敬称', '谦称']],
    ['文学与出处', ['文学与出处', '文学常识', '作者是谁', '作品出处']],
    ['背诵默写', ['背诵', '默写', '必背']],
    ['篇章理解与表达', ['篇章理解', '表达手法', '表达效果', '人物形象', '文章主旨']]
  ];
  const REPHRASE = [
    ['宾语提前', '宾语前置'], ['宾语放前面', '宾语前置'], ['宾语提到前面', '宾语前置'],
    ['名词当状语', '名词作状语'], ['名词做状语', '名词作状语'], ['名词作壮语', '名词作状语'],
    ['取消句子独立', '取消句子独立'], ['被动结构', '被动句'], ['表猜想', '表推测'],
    ['猜想的语气', '推测语气'], ['猜测的语气', '推测语气'], ['不大确定', '不太确定'],
    ['表承上启下', '表承接'], ['表转摺', '表转折'], ['古今异意', '古今异义'],
    ['一词多意', '一词多义'], ['一字多意', '一词多义']
  ];
  const GLOSSES = [
    ['眼泪', '泪水', '流下的泪'], ['跑', '奔跑', '快跑'], ['借助', '凭借', '依靠', '借用'],
    ['上报', '报告上级', '报告给上级'], ['可惜', '值得惋惜', '惋惜'], ['渐渐', '逐渐'],
    ['妻子儿女', '妻子和儿女', '妻子和孩子', '老婆孩子'], ['平民', '老百姓', '普通百姓', '没有官职的人'],
    ['到', '往', '前往', '到达'], ['离开', '离去', '离开某地'], ['全', '全部', '都'],
    ['只', '只是', '仅仅'], ['眼泪', '泪'], ['回头看', '回头', '回望'],
    ['害怕', '恐惧', '畏惧'], ['喜欢', '喜爱', '爱好'], ['认为', '以为', '觉得'],
    ['大约', '约数', '约莫'], ['但是', '然而', '却'], ['于是', '就'],
    ['成全', '成就'], ['帮助', '辅助'], ['美丽', '美好'], ['痛心遗憾', '痛心和遗憾'],
    ['与外界隔绝的地方', '与世隔绝的地方', '隔绝外界的地方'], ['交错相通', '互相通达', '道路相通'],
    ['成人自立', '长大成人并自立'], ['诉讼事件', '诉讼案件', '案件', '官司']
  ];
  const TAG_CATEGORIES = {
    '使动用法': '词类活用', '意动用法': '词类活用', '名词作状语': '词类活用',
    '宾语前置': '特殊句式', '被动句': '特殊句式', '判断句': '特殊句式', '省略句': '特殊句式',
    '定语后置': '特殊句式', '状语后置': '特殊句式', '结构助词': '虚词功能',
    '取消句子独立性': '虚词功能', '宾语前置标志': '虚词功能', '被动标志': '虚词功能',
    '指代': '指代与省略', '通假字': '通用字与通假', '通用字候选': '通用字与通假'
  };
  function categoryOf(tag) { return TAG_CATEGORIES[tag] || (tag.endsWith('语气') ? '语气' : tag.endsWith('关系') ? '逻辑关系' : ''); }
  function grams(s) { return new Set(Array.from({length: Math.max(0, s.length - 1)}, (_, i) => s.slice(i, i + 2))); }
  function fuzzyScore(query, text) {
    if (query.length < 4 || !text) return 0;
    if (text.includes(query)) return 1;
    const gs = grams(query); let count = 0;
    for (const g of gs) if (text.includes(g)) count++;
    const ratio = count / gs.size;
    // Short fragments need strong overlap; a single common character never suffices.
    return count >= 2 && ratio >= (query.length < 6 ? .72 : .6) ? ratio : 0;
  }
  function family(s) { const n = norm(s); return unique([n, ...GLOSSES.filter(f => f.some(x => norm(x) === n)).flat().map(norm)]); }
  function matchesPattern(example, parts) {
    let offset = 0;
    for (const part of parts) {
      const at = example.indexOf(part, offset);
      if (at < 0) return false;
      offset = at + part.length;
    }
    return true;
  }
  function glossIncludes(meaning, variant) {
    const plain=String(meaning||'').replace(/^〔[^〕]*〕\s*/, '');
    if(variant.length>1)return norm(plain).includes(variant);
    // Single-character glosses such as 就/都/全 must be independent explanation units.
    return plain.split(/[，。；、：“”‘’()（）\s]/).some(t=>t.replace(/^(?:这里|此处)?(?:是|指|译为|意为|表示)/,'')===variant);
  }
  const stripNegated = value => value.replace(/(?:不是|不要|不含|排除)([^，。]*?)(?=而是|只要|，|。|$)/g, '');
  function rephrase(raw) {
    let value = raw.trim();
    for (const [from, to] of REPHRASE) value = value.replaceAll(from, to);
    return value;
  }
  const REVERSE_ALIASES=[
   ['推测语气',['推测','揣测','揣度','猜测','推断','大概','恐怕','想必','猜想','估摸','不太确定','也许','或许']],
   ['转折关系',['转折','但是','然而','却','不过']],
   ['因果关系',['因果','因为','所以','因此','由于']],
   ['递进关系',['递进','而且','更进一步','不仅','不但']],
   ['承接关系',['承接','接着','然后','于是']],
   ['假设关系',['假设','假如','如果','倘若']],
   ['让步关系',['让步','即使','虽然']],
   ['反问语气',['反问','难道','难不成']],
   ['感叹语气',['感叹','叹息','赞叹']],
   ['疑问语气',['疑问','询问']],
   ['祈使语气',['祈使','劝告','商量','命令']],
   ['宾语前置标志',['宾语前置标志']],
   ['宾语前置',['宾语前置']],
   ['取消句子独立性',['取消句子独立性','取消独立性','主谓之间','主谓间','取消句子的独立性']],
   ['被动标志',['被动的虚词','被动标志','表被动']],
   ['被动句',['被动']],
   ['使动用法',['使动']],['意动用法',['意动']],['名词作状语',['名词作状语','名词做状语']],
   ['通假字',['通假','通用字','通借']],['判断句',['判断句']],['省略句',['省略句']],
   ['定语后置',['定语后置']],['状语后置',['状语后置','介宾后置']],
   ['结构助词',['结构助词','所属','修饰关系','修饰']],['指代',['指代','指示代词','人称代词']]
  ];
  function parseBaseQuery(raw, titles){
   const q=raw.trim(),p={raw:q,tags:[],pos:'',object:'',term:'',titles:[],unknownTitle:'',pattern:[],fragment:'',glosses:[],intent:'原文或记忆片段',recognized:[]};
   const quotedTitles=[...q.matchAll(/《([^》]+)》/g)].map(m=>m[1]);
   for(const t of quotedTitles){const hits=titles.filter(x=>x===t||x.replace(/（.*?）/g,'')===t||x.startsWith('《'+t+'》'));if(hits.length)p.titles.push(...hits);else p.unknownTitle=t}
   if(!p.titles.length&&!p.unknownTitle){for(const t of titles){if(q.includes(t)&&t.length>1&&!p.titles.some(x=>x.includes(t)))p.titles.push(t)}}
   let work=q;for(const t of p.titles)work=work.replaceAll(t,'');work=work.replace(/《[^》]*》/g,'');
   // Explicit contrast: do not turn a negated function into a positive condition.
   work=stripNegated(work);
   const quotes=[...work.matchAll(/[“‘「'"]([^”’」'"]+)[”’」'"]/g)].map(m=>m[1]);
   const memory=/记得|记忆|有一句|哪篇|哪首|讲的是|讲|原文.*(?:找|是)|找.*原文/.test(work);
   let classification=work.replace(/[“‘「'"]([^”’」'"]+)[”’」'"]/g,(_,s)=>s.length>6?'':s);
   for(const [tag,aliases] of REVERSE_ALIASES){const matched=aliases.find(a=>classification.includes(a));if(matched){p.tags.push(tag);p.recognized.push(matched+' → '+tag)}}
   const grammarPattern=work.match(/何\s*(?:…+|\.{2,}|.*?结构.*?|\s+)\s*之有/);
   if(grammarPattern||/何[^。？！]{0,6}之有.*(?:句式|结构)/.test(work)){p.tags.push('宾语前置');p.pattern=['何','之有']}
   if(/为\s*(?:…+|\.{2,}|\s+)\s*所/.test(work)){p.tags.push('被动句');p.pattern=['为','所']}
   if(/之有.*结构|结构.*之有/.test(work)){p.tags.push('宾语前置');p.pattern=['之有']}
   const posMatch=classification.match(/(?:作|做|是|的|^|作为|用作)?(副词|代词|介词|连词|助词|叹词|动词|形容词|名词)(?!作状语|做状语)/);
   if(posMatch)p.pos=posMatch[1];
   if(/虚词/.test(work))p.object='虚词';else if(p.pos)p.object=p.pos;
   const termMatch=work.match(/(?:含有|包含|含|带有)[“‘「'"]([^”’」'"]{1,6})[”’」'"]/)||work.match(/(?:作|做|用作|作为)(?:副词|代词|介词|连词|助词|动词|名词|形容词)的[“‘「'"]?([\p{Script=Han}]{1,3})(?:[”’」'"]|$)/u)||work.match(/的[“‘「'"]?([之其而以于焉乃则者所也乎矣且若为盖殆遂])(?:[”’」'"])?$/);
   if(termMatch)p.term=termMatch[1];
   if(!p.term){const plainTerm=work.match(/(?:含有|包含|带有)([之其而以于焉乃则者所也乎矣且若为盖殆遂])(?:且|并|而且|并且|的|表)/)||work.match(/^([之其而以于焉乃则者所也乎矣且若为盖殆遂])(?:字)?(?:表|作|用作)/);if(plainTerm)p.term=plainTerm[1]}
   const translated=work.match(/(?:翻译成|译成|译为|翻译为|相当于)[“‘「'"]?([^”’」'"，。]{1,12})/);
   if(translated){p.translation=true;let meaning=translated[1].replace(/的(?:虚词|词|字).*$/,'').trim();p.glosses=[meaning];p.intent='现代释义 → 文言形式';if(meaning==='的')p.tags.push('结构助词')}
   if(!translated&&/有点像[“‘「'"]?的[”’」'"]?的|表示(?:所属|修饰)/.test(work))p.tags.push('结构助词');
   if(/(?:表示|意思是|意义是|释义为|意为|相当于|像)[“‘「'"]?(?:到[、，或和及/\s]*往|往[、，或和及/\s]*到|前往|到达)/.test(work)){
    p.tags.push('前往');p.intent='现代意义 → 文言字词';
   }
   if(!p.tags.length&&!p.glosses.length){const g=work.match(/(?:表示|意思是|意义是|释义为|意为|相当于|翻译成|译成|有点像|像)[“‘「'"]?(.+?)(?:[”’」'"]|的(?:字词|虚词|词语|词|字)|$)/);if(g){p.glosses=g[1].replace(/(.+)的$/,'$1').split(/[、，或/]/).map(s=>s.trim()).filter(Boolean);p.intent='现代意义 → 文言字词'}}
   if(p.glosses.length===1&&p.glosses[0]==='的')p.tags.push('结构助词');
   if(p.translation&&p.glosses[0]!=='的')p.tags=[];
   if(p.pos&&!p.tags.length)p.intent='词性＋字词 → 例句';
   if(p.tags.length)p.intent=p.pattern.length?'句式特征 → 例句':p.pos?'词性＋功能 → 例句':'语法、语气或意义 → 字词与例句';
   const isSemantic=!!(p.tags.length||p.pos||p.term||p.glosses.length||p.pattern.length);
   if(!isSemantic||memory){
    const fragment=quotes.filter(x=>x!==p.term).sort((a,b)=>b.length-a.length)[0]||work.replace(/(?:我记得|我记着|我想找|帮我找|请找|有一句|有一段|一句|讲的是|讲|好像是|大概是|说的是|原文|在哪篇|哪篇课文|出自哪里|出自哪篇|是什么|的句子|的原文)/g,'').replace(/^[，。：“”‘’\s]+|[，。？！：“”‘’\s]+$/g,'');
    if(fragment&&!['词','虚词','字词','句式'].includes(fragment))p.fragment=fragment;
    if(memory&&!/(?:语气|用法|关系|句式|作.*词|表示)/.test(work)){p.tags=[];p.pos='';p.glosses=[];p.intent='记忆碎片 → 原文'}
   }
   p.tags=[...new Set(p.tags)];p.titles=[...new Set(p.titles)];
   return p;
  }
  function createParser(articles, suppliedBase) {
    const titles = unique(articles.map(a => a.title)).sort((a,b) => b.length - a.length);
    const parseBase = suppliedBase || (raw => parseBaseQuery(raw, titles));
    return function parse(raw) {
      const canonical = rephrase(raw);
      const p = parseBase(canonical); p.raw = raw.trim(); p.categories = []; p.query_rephrased = canonical !== raw.trim();
      let body = canonical.replace(/《[^》]*》/g, '');
      for (const t of p.titles) body = body.replaceAll(t, '');
      body = stripNegated(body);
      for (const [cat, aliases] of CATEGORY_ALIASES) if (aliases.some(a => a==='断句' ? /(?<!判)断句/.test(body) : body.includes(a))) p.categories.push(cat);
      // A specific grammar tag is more precise than its umbrella category.
      p.categories = p.categories.filter(c => !p.tags.some(t => categoryOf(t) === c));
      const TOPICS=[['官职',/官职|官名/,/官职|官名|官员|官吏|官署|太守|刺史|太傅|丞相|尚书|侍郎|侍从官|太子洗马|司马|县令/],['年号',/年号/,/年号/],['称谓',/称谓|敬称|谦称/,/称谓|敬称|谦称|尊称|称呼|称自己的|称对方/]];
      const topic=TOPICS.find(([,trigger])=>trigger.test(body));p.topic=topic?{name:topic[0],pattern:topic[2].source}:null;
      if (/何\s*(?:…|\.)*\s*之有/.test(body)) { p.pattern = ['何', '之有']; p.tags = unique([...p.tags, '宾语前置']); p.fragment = ''; p.intent='句式特征 → 例句'; }
      if (/为\s*(?:…|\.)*\s*所/.test(body)) { p.pattern = ['为', '所']; p.tags = unique([...p.tags, '被动句']); p.fragment = ''; p.intent='句式特征 → 例句'; }
      if(!p.term){const targeted=body.match(/^([之其而以于焉乃则者所也乎矣且若为盖殆遂])(?:字)?的(?:推测|反问|感叹|转折|承接|因果|用法|意义|意思)/);if(targeted){p.term=targeted[1];p.fragment=''}}
      if (p.categories.length) {
        p.fragment = '';
        const word = body.match(/(?:[“‘「'"]([^”’」'"]{1,4})[”’」'"]|([\p{Script=Han}]{1,4})的)(?:古今异义|古今异意|一词多义|用法|读音|含义)/u);
        if (word && (word[1] || word[2]) && !/这个|词语|字词|常见|所有|课文|表示/.test(word[1] || word[2])) p.term = word[1] || word[2];
        p.intent = '考查角度 → 项目索引';
        if(!p.term){let rest=body;for(const [c,aliases] of CATEGORY_ALIASES)if(p.categories.includes(c))for(const alias of aliases)rest=rest.replaceAll(alias,'');rest=rest.replace(/^(?:请|帮我)?(?:找|查|查询|搜索)/,'').replace(/(?:的|有哪些|有什么|例子|例句|用法|考点|常见|所有|相关|中)/g,'').replace(/[\p{P}\p{Z}\s]/gu,'');if(/^[\p{Script=Han}]{1,4}$/u.test(rest)&&!['词语','字词','文言','文言文','古文'].includes(rest))p.term=rest}
      }
      if(p.titles.length&&/^(?:中|的)?(?:全部|所有|常见)?(?:考点|易考点|考查点)$/.test(body.trim())){p.fragment='';p.intent='指定课文 → 已整理考点'}
      // These questions concern quantity, not speculative modality.
      if (/约数|大约多少|大概多少|大致数量/.test(body)) { p.tags = []; p.categories = []; p.glosses = ['大约']; p.fragment = ''; p.intent = '现代意义 → 文言字词'; }
      p.explicit_recitation = /必背/.test(body);
      p.pos = p.pos || '';
      p.fragment = (p.fragment || '').replace(/^(?:请|帮我|帮忙)?(?:搜索|搜一下|搜|查找|查一下|查询|找一下|找)(?:一下)?/, '').replace(/(?:是什么意思|是什么含义|的意思|的释义|什么意思|怎么解释)[？?]?$/, '').trim();
      if (!p.tags.length && !p.categories.length && !p.glosses.length && !p.pattern.length && !p.pos && !p.term && p.fragment && p.intent!=='记忆碎片 → 原文') {
        if (family(p.fragment).length > 1) { p.glosses = [p.fragment]; p.fragment = ''; p.intent = '现代意义 → 文言字词'; }
      }
      const requests = /^(?:帮我找一下|帮我找|帮我查一下|帮我查|请搜索|搜索|查找|查询|这个是什么意思|什么意思|解释一下|考点|易考点|所有考点)?[？?。！!]*$/;
      p.empty_request = !!p.raw && !p.titles.length && (requests.test(p.raw) || (!p.fragment && !p.tags.length && !p.categories.length && !p.glosses.length && !p.pattern.length && !p.pos && !p.term && !p.object));
      return p;
    };
  }
  const ACTIVATION_GENRES = [
    ['文言文', /文言文|古文(?![化字])|散文/],
    ['古诗', /古诗(?!文)|诗词(?:[中里的]|$)|诗歌|诗作|(?:^|[在从查找])诗[中里]/],
    ['词', /(?<![名动代实虚])词作(?=中|里|的|[和与、，\s]|$)|宋词|古诗词|诗词(?:[中里的]|$)|(?:^|[在从查找])词[中里]/]
  ];
  const ACTIVATION_TYPES = [
    ['名词作状语', /名词(?:直接)?(?:活用为|当作|当|用作|充当|作为|作|做)状语|名词(?:用来|用于)?修饰(?:动词|谓语)/],
    ['名词用作动词', /名词(?:活用为|当作|当|用作|充当|作为|作|做)动词|名词动用/],
    ['形容词用作动词', /形容词(?:活用为|当作|当|用作|充当|作为|作|做)动词|形容词动用/],
    ['形容词名物化', /形容词(?:活用为|当作|当|用作|作为|作|做)名词|形容词名物化/],
    ['动词名物化', /(?<![形容名词])动词(?:活用为|当作|当|用作|作为|作|做)名词|动词名物化/],
    ['使动', /使动|(?:使|让|令)(?:宾语|受事)(?:发生|产生)?(?:变化|改变|动作|变成|成为|具有)/],
    ['意动', /意动|(?:认为|觉得)(?:其|宾语|对象)(?:怎样|怎么样|如何|是什么|有某种性质)|以宾语为/],
    ['为动', /为动(?:用法|结构|的例|例句)|(?:替|给|为了?)宾语(?:而|做|实施)/],
    ['其他活用', /其他活用/],
    ['常规用法', /常规用法|普通用法/]
  ];
  const ACTIVATION_MEANINGS = [
    ['方向', /方向|表(?:示)?(?:方位|朝向)|方位名词|动作的?朝向|(?:朝|向|往)(?:哪(?:里|儿|边|个方向)|何处|什么方向)/],
    ['时间', /时间|逐日|每天|每日|一天一天|(?:在)?什么时候/]
  ];
  function activationHasMeaning(name, label, gloss, reason) {
    if (name === '方向') {
      const literal = /^(?:随船)?(?:向|朝(?:着)?|往)(?:[东南西北上下左右前后]|各个方向)|^在[东西南北]{1,2}(?:方这一方向范围内|方向)/;
      if (/时代范围|叙述顺序|时间先后|后世/.test(reason)) return false;
      return literal.test(gloss) || /方向状语|(?:限定|注明|交代|表示|修饰|标记)[^。；]{0,12}方向|表示移动所向/.test(reason);
    }
    if (name === '时间') {
      return label === '时间状语' || /^(?:在)?(?:早晨|清晨|日暮|晚上|夜里|每[日岁天年]|逐[日年]|天天|当时|后来|一天天)/.test(gloss) ||
        /(?:限定|注明|交代|表示|修饰)[^。；]{0,12}(?:时间|时段)|时间名词(?:直接)?作状语/.test(reason);
    }
    return family(name).some(variant => glossIncludes(gloss, variant));
  }
  function createActivationParser(articles) {
    const parse = createParser(articles);
    return function activationQuery(raw, base = parse(raw)) {
      let body = stripNegated(rephrase(raw)).replace(/《[^》]*》/g, '');
      for (const title of base.titles) body = body.replaceAll(title, '');
      const quotes = [...body.matchAll(/[“‘「'"]([^”’」'"]+)[”’」'"]/g)].map(m => m[1]);
      const wording = body.replace(/[“‘「'"][^”’」'"]+[”’」'"]/g, '');
      const glossQuote = body.match(/(?:表示|意为|释义为|译成|译为|翻译成|相当于|表)\s*[“‘「'"]([^”’」'"]+)[”’」'"]/)?.[1] || '';
      const tags = base.tags.map(tag => tag.replace(/用法$/, ''));
      const types = ACTIVATION_TYPES.filter(([name,pattern]) => tags.includes(name) || pattern.test(wording)).map(([name]) => name);
      const genres = ACTIVATION_GENRES.filter(([,pattern]) => pattern.test(wording)).map(([name]) => name);
      // Generic paraphrases signal an analysis; a concrete quotation is evidence to find.
      const comparison = wording.match(/(?:把|将)(.{0,18}?)(?:当作|当成|看作|看成|视作|视为)(.{0,25}?)(?:的(?:用法|例句|例子|词语)|是什么|[？?]|$)/);
      const generic = text => /^(?:[.…\s]*|某[人事物东西]*|什么|宾语|对象|一个(?:人|事物)|某种(?:状态|属性|性质))$/.test(text);
      if (comparison && (generic(comparison[1]) || generic(comparison[2]))) types.push('意动');
      const explicitClassification = /(?:词类|词性)活用/.test(wording);
      const yiwei = /以\s*(?:…+|\.{2,}|某人|某物|宾语|[ABab])\s*为/.test(wording);
      const literalPattern = yiwei && (!types.includes('意动') || /结构|句式|含有|包含/.test(wording));
      const shape = literalPattern ? ['以','为'] : base.pattern;
      const meaning = ACTIVATION_MEANINGS.find(([,pattern]) => pattern.test(`${wording} 表示${glossQuote}`))?.[0] || '';
      const meaningOptions = meaning ? [meaning] : unique([...base.glosses,glossQuote]).map(gloss =>
        gloss.replace(/的?(?:用法|例句|例子|字词|词语|有哪些|有什么).*$/, '').trim()).filter(Boolean);
      let rest = body;
      for (const [name,pattern] of [...ACTIVATION_GENRES,...ACTIVATION_TYPES]) {
        if (genres.includes(name) || types.includes(name)) rest = rest.replace(pattern,'');
      }
      rest = rest.replace(/^(?:请|能否)?(?:帮我)?(?:找(?:一下|一找)?|搜索|查找|查询|检索|看看)(?:一下)?/, '')
        .replace(/^[\s，、:：]*(?:里面|里|中|中的|里的|的)*[\s，、:：]*/, '')
        .replace(/(?:的?(?:用法|例句|例子|词例)|有哪些|有什么|是什么)[。？！?]?$/, '').trim();
      const semantic = Boolean(types.length || meaningOptions.length || shape.length || explicitClassification);
      const remembered = base.intent === '记忆碎片 → 原文' ? base.fragment : '';
      const active = semantic || genres.length || base.titles.length || base.unknownTitle || remembered;
      const term = semantic ? base.term || quotes.find(value => /^\p{Script=Han}{1,6}$/u.test(value) &&
        value !== glossQuote && !meaningOptions.includes(value) && !types.includes(value.replace(/用法$/, ''))) || '' : '';
      const fragment = remembered || (!semantic ? (quotes[0] || rest) : '');
      return {active:Boolean(active), activation:Boolean(types.length || explicitClassification), genres, types:unique(types),
        titles:base.titles, unknownTitle:base.unknownTitle, meanings:meaningOptions, term, fragment, pattern:shape};
    };
  }
  function create({articles, entries, parseBase}) {
    const parse = createParser(articles, parseBase);
    const prepared = entries.map(x => ({...x, tags: x.tags || [], categories: unique([...(x.categories || []), ...(x.tags || []).map(categoryOf).filter(Boolean)]), _word: norm(x.term), _meaning: norm(x.meaning), _example: norm(x.example)}));
    const sentences = new Map(articles.map(a => [a.id, (a.text.match(/[^。！？\n]+(?:[。！？][”’」』]*)?/g) || []).filter(s => /\p{Script=Han}/u.test(s)).map(s => ({text: s, normal: norm(s)}))]));
    function filters(x, p, allowCandidates) {
      if (!allowCandidates && x.candidate) return false;
      if (!allowCandidates && p.categories.includes('一词多义') && x.polysemy_only_candidate) return false;
      if(p.topic&&!new RegExp(p.topic.pattern).test(x.term+' '+x.meaning))return false;
      if (p.explicit_recitation && x.kind === 'recitation' && !x.explicit_requirement) return false;
      if (p.categories.some(c => !x.categories.includes(c))) return false;
      if (p.tags.some(t => !x.tags.includes(t) && !(t === '通假字' && x.tags.includes('通用字候选')))) return false;
      if (p.pos && x.pos !== p.pos && !(x.pos || '').includes('为' + p.pos)) return false;
      if (p.object === '虚词' && !['副词', '代词', '介词', '连词', '助词', '叹词'].includes(x.pos)) return false;
      if (p.term && x._word !== norm(p.term) && !x._word.includes(norm(p.term))) return false;
      if (p.term && /^[之其而以于焉乃则者所也乎矣且若为盖殆遂]$/.test(p.term) && x.term !== p.term) return false;
      if (!matchesPattern(x.example, p.pattern)) return false;
      return true;
    }
    function score(x, p, fuzzy) {
      if (p.glosses.length) {
        if(x.kind==='article_metadata'||x.kind==='recitation'||x.source_ref?.target==='title')return null;
        for (const g of p.glosses) {
          const variants = family(g);
          if (variants.some(v => glossIncludes(x.meaning,v))) return {score: 110+(x._word.length<=2?15:0)+(x._meaning.length<=18?8:0), reason: glossIncludes(x.meaning,norm(g)) ? '释义匹配' : '近义表达匹配'};
          if (fuzzy && norm(g).length >= 4 && fuzzyScore(norm(g), x._meaning) >= .72) return {score: 48, reason: '近似释义候选，请核对', fuzzy: true};
        }
        return null;
      }
      const q = norm(p.fragment);
      if (!q) return {score: 100, reason: p.categories.length ? '考查角度匹配' : '知识标签匹配'};
      if (x._word === q) return {score: 160, reason: '字词精确匹配'};
      if (x.kind === 'article_metadata') return null;
      if (q.length === 1) return x._word.includes(q) ? {score: 125, reason: '词条包含此字'} : null;
      if (x._word.includes(q)) return {score: 135, reason: '词条片段匹配'};
      if (x._example.includes(q)) return {score: 125, reason: '例句片段匹配'};
      if (x._meaning.includes(q)) return {score: 110, reason: '释义文字匹配'};
      return null;
    }
    function search(raw, options = {}) {
      const p = parse(raw), byArticle = new Map(), external = [];
      const allowed = articles.filter(a => (!options.ids || options.ids.has(a.id)) && !p.unknownTitle && (!p.titles.length || p.titles.includes(a.title)));
      const ids = new Set(allowed.map(a => a.id));
      if (!p.raw) return {parsed: p, rows: allowed, byArticle: new Map(allowed.map(a => [a.id, []])), external};
      if (p.empty_request || p.unknownTitle) return {parsed: p, rows: [], byArticle, external};
      function add(x, m) {
        const hit = {...x, match_reason: m.reason, approximate: !!m.fuzzy, priority: m.score + (x.priority || 0) / 15 - (x.candidate ? 35 : 0)};
        delete hit._word; delete hit._meaning; delete hit._example;
        if (x.external) { external.push(hit); return; }
        if (!byArticle.has(x.article_id)) byArticle.set(x.article_id, []);
        byArticle.get(x.article_id).push(hit);
      }
      for (const x of prepared) {
        if (x.external ? !options.external || p.titles.length : !ids.has(x.article_id)) continue;
        if (!filters(x, p, options.candidates !== false)) continue;
        const match = score(x, p, options.fuzzy !== false); if (match) add(x, match);
      }
      const semantic = p.categories.length || p.tags.length || p.glosses.length || p.term || p.pos || p.object || p.pattern.length;
      if (!semantic && p.fragment) {
        const q = norm(p.fragment);
        for (const a of allowed) {
          const exact = norm(a.text).includes(q); const list = sentences.get(a.id) || [];
          let hits = exact ? list.filter(s => s.normal.includes(q)).slice(0, 4).map(s => ({...s, score: 1})) : [];
          // Exact fragments spanning sentence boundaries retain the original surrounding text.
          if (exact && !hits.length) hits = [{text: a.text, score: 1}];
          if (!exact && options.fuzzy !== false && q.length >= 4) hits = list.map(s => ({...s, score: fuzzyScore(q, s.normal)})).filter(s => s.score > 0).sort((a, b) => b.score - a.score).slice(0, 2);
          for (let i = 0; i < hits.length; i++) {
            const s = hits[i];
            if (exact && (byArticle.get(a.id) || []).some(x => norm(x.example).includes(q))) continue;
            add({id: 'fragment:' + a.id + ':' + i, article_id: a.id, title: a.title, term: exact ? p.fragment : '', pos: '', tags: [], categories: [], meaning: '', example: s.text, explanation: exact ? '原文包含此片段，忽略标点和空白。' : '记忆片段近似匹配，请核对原文；不据此判定义项或语法。', evidence: [], basis: exact ? '作品原文片段' : '近似原文候选', priority: 0, external: false}, {score: exact ? 120 : 45 + Math.round(s.score * 15), reason: exact ? '正文片段匹配' : '近似记忆片段', fuzzy: !exact});
          }
        }
      }
      for (const [id, list] of byArticle) {
        list.sort((a, b) => b.priority - a.priority);
        const seen = new Set(); const coveredNotes = new Set(list.filter(x => x.kind === 'analysis').flatMap(x => x.evidence));
        byArticle.set(id, list.filter(x => { if (x.kind === 'note' && x.evidence.some(e => coveredNotes.has(e))) return false; const key = x.id; if (seen.has(key)) return false; seen.add(key); return true; }));
      }
      if (!semantic && !p.fragment && p.titles.length) for (const a of allowed) if (!byArticle.has(a.id)) byArticle.set(a.id, []);
      return {parsed: p, rows: allowed.filter(a => byArticle.has(a.id)), byArticle, external: external.sort((a,b) => b.priority - a.priority)};
    }
    return {parse, search, entries: prepared};
  }
  global.ExamSearch = {create, createActivationParser, activationHasMeaning, matchesPattern, norm, fuzzyScore};
})(typeof window !== 'undefined' ? window : globalThis);
