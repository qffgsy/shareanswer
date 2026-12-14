/* 独立的短语检索视图。只读、按码点还原。普通反查与正文点击原样保留。 */
(function (host) {
  'use strict';
  const norm = s => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{Z}·→]+/gu,'');
  const N = 'syntax.';
  // 稳定名称与可查的依存证据。使用有方向的关系筛选，不以字面相邻配对。
  const map = [
    ['phrase.verb_object','动宾结构','OCB',/动宾(?:结构|组合|词组|短语|关系|搭配|式)?|述宾(?:短语|结构|搭配|关系|词组|式)?|verbobject(?:phrase|structure|construction)?|^vo(?:结构|短语)?$/u],
    ['phrase.subject_predicate','主谓结构','S',/主谓(?:式|短语|结构|词组|搭配|关系)?|主述结构|subjectpredicate(?:phrase|structure)?/u],
    ['phrase.modifier_head','偏正结构','TA',/偏正(?:短语|结构|词组|关系|式)?|修饰结构|定中(?:短语|结构)|状中(?:短语|结构)/u],
    ['phrase.coordinate','并列结构','J',/(?:并列|联合)(?:式|短语|词组|结构)|并列的?词(?:组|语)/u],
    ['phrase.head_complement','中补结构','R',/(?:述补|中补|动补|形补)(?:式|短语|结构|词组)?/u],
    ['phrase.pivotal','兼语结构','X',/兼语(?:式|句|短语|词组|结构)?/u],
    ['phrase.serial','连动结构','L',/连(?:动|谓)(?:式|句|短语|词组|结构)?/u],
    ['phrase.adposition_object','介宾结构','P',/介宾(?:结构|组合|词组|短语|关系|搭配|式)?|介词(?:短语|词组|结构)|prepositionalphrase/u],
    ['relation.double_object','双宾语','B',/双宾(?:语句|语|式|结构|短语)?|双重宾语|doubleobject/u],
    ['relation.government','句法支配关系','OCBFP',/(?:句法|中心词)?(?:支配|管辖)关系|句法依存(?:关系)?/u],
    ['relation.subject','主语','S',/(?:句子)?主语(?:成分|中心语|中心词)?/u],
    ['relation.predicate','谓语','S',/谓语(?:成分|中心语|中心词|中心)?/u],
    ['relation.object','宾语','OCBF',/(?:动词)?宾语(?:成分|中心词)?/u],
    ['relation.attributive','定语','T',/定语(?:成分)?|名词修饰语/u],
    ['relation.adverbial','状语','A',/状语(?:成分)?|谓词修饰语/u],
    ['relation.complement','补语','R',/补语(?:成分)?|述语的?补充成分/u]
  ].map(([suffix,name,kinds,re])=>({id:N+suffix,name,kinds,re}));
  const aliases = new Map(map.map(z=>[z.name,z]));
  const keys = {
    O:['动宾','动词','宾语','初标有直接宾语依存，按该对象的连续修饰范围取界。'],
    C:['小句作宾语','动词','内容宾语','中心动词下有小句依存，宾语内部另有主谓关系。'],
    B:['双宾语','动词','所予或所告','同一动词支配两个显性对象，分别保留位置。'],
    F:['前置宾语','动词','前置宾语','宾语在动词前，另有疑问或否定条件。需核对代词指向。'],
    P:['介宾','介词','介词宾语','依介词标记或介词支配关系取界，另列于动宾之外。'],
    S:['主谓','谓语中心','主语','依据主语依存与陈述中心取界，可嵌入宾语。'],
    T:['定中','中心语','定语','依据名词性中心与修饰语的依存关系取界。'],
    A:['状中','中心语','状语','依据动作或状态的修饰关系取界。'],
    J:['并列','前项','后项','初标为并列依存，仍需区分词内构造与短语。'],
    R:['中补','中心语','补充成分','以谓词、时量或距离及数量依存共同判断。'],
    X:['兼语','使令中心','兼语','使令词支配的对象可能也是后一谓词的主体。'],
    L:['连动','先行动作','后续动作','动作依存中无另一个显性主语，动作间的先后或目的待核。']
  };
  const statuses={
    reviewed:'动宾范围已核', pending:'含待审候选', awaiting_annotation:'已接入，尚无结构标注', no_match:'当前条件没有匹配', unsupported:'暂不支持这项分析', error:'检索数据异常'
  };
  function hash(s) {
    let n=2166136261;
    for(const c of s) n=Math.imul(n^c.codePointAt(0),16777619)>>>0;
    return n.toString(16).padStart(8,'0');
  }
  const cache = new WeakMap(), mappedBooks = new WeakMap();
  function verify(index,docs) {
    if(!index || index.version!==1 || index.review!=='reviewed'||!index.docs)throw Error('短语索引缺失或版本不匹配');
    let known=cache.get(index);
    if(!known){
      if(hash(JSON.stringify(index.docs))!==index.checksum)throw Error('索引校验失败');
      const total={};let n=0;
      if(index.review==='reviewed'){
        if(index.unit!=='phrase_extent'||!index.meta||hash(JSON.stringify(index.meta))!==index.metaChecksum||Object.keys(index.meta).length!==index.count)throw Error('人工范围记录不完整');
        const used=new Set();
        for(const [id,rec] of Object.entries(index.docs))for(const [kind,a,b,h,e,d,j] of rec[1]){
          const key=id+':'+a+'-'+b, proof=index.meta[key];
          if(kind!=='O'||a!==h||e!==d||j!==b||used.has(key)||!proof?.comment||!Array.isArray(proof.refs))throw Error('范围缺少裁定记录');
          used.add(key);
        }
      }
      for(const entry of Object.values(index.docs)){
        if(!Array.isArray(entry)||!Array.isArray(entry[1]))throw Error('索引结构不完整');
        for(const item of entry[1]){
          const [k,a,b,h,e,d,j,f]=item;
          if(!Object.hasOwn(keys,k)||item.length!==('BX'.includes(k)?10:8)||!item.slice(1).every(Number.isSafeInteger)||
            !(0<=a&&a<=h&&h<e&&e<=b&&a<=d&&d<j&&j<=b&&(e<=d||j<=h)&&f>=0)||
            (item.length===10&&!(a<=item[8]&&item[8]<item[9]&&item[9]<=b)))throw Error('索引存在越界或失效的短语');
          total[k]=(total[k]||0)+1;n++;
        }
      }
      if(n!==index.count||!index.counts||Object.keys({...index.counts,...total}).some(k=>total[k]!==index.counts[k]))throw Error('索引记录数不符');
      known=new WeakSet();cache.set(index,known);
    }
    for(const a of docs)if(!known.has(a)){
      const rec=index.docs[a.id],s=a.text;
      if(!rec || typeof s!=='string' || hash(s)!==rec[0])throw Error('篇目与索引版本不符（'+a.id+'）');
      const chars=Array.from(s);
      if(rec[1].some(r=>r[2]>chars.length))throw Error('篇内范围超出底本（'+a.id+'）');
      mappedBooks.set(a,chars);known.add(a);
    }
  }
  function natural(q){
    if(/动词.{0,8}(?:两个|两种|两重|俩)宾语/.test(q))return '双宾语';
    if(/宾语.{0,12}(?:又|兼|同时|还).{0,14}主语/.test(q))return '兼语结构';
    if(/(?:动词|谓词|动作).{0,7}(?:带|接|支配|搭配|加|管辖|跟|后边是|后面是).{0,7}宾语|(?:动词|谓词)宾语(?:的)?(?:词组|结构|组合|短语)|宾语.{0,4}受.{0,4}动词.{0,3}支配.{0,3}(?:短语|结构)/u.test(q))return '动宾结构';
    if(/(?:动词|动作).{0,6}(?:支配|涉及).{0,5}(?:对象|谁)/.test(q))return '宾语';
    if(/介词.{0,6}(?:带|接|支配|加|跟).{0,6}(?:对象|宾语|名词)/.test(q))return '介宾结构';
    if(/相同主(?:体|语)|同一.{0,2}主语/.test(q)&&/连续|接连|先后/.test(q))return '连动结构';
    if(/^(?:谁|什么人).{0,2}(?:做了什么|怎么样)|陈述.{0,10}(?:怎么样|干什么)/.test(q))return '主谓结构';
    if(/(?:地位|作用).{0,3}(?:平等|并列|相同).{0,8}(?:词组|短语)/.test(q))return '并列结构';
    if(/修饰|限制/.test(q)&&/前面|后面/.test(q)&&/中心(?:语|词)/.test(q))return '偏正结构';
    if(/(?:动作|动词).{0,4}(?:后|后面).{0,4}补充/.test(q))return '中补结构';
    if(/被.{0,4}陈述.{0,4}(?:主体|对象)/.test(q))return '主语';
    if(/陈述主语/.test(q)&&/中心|成分|核心/.test(q))return '谓语';
    if(/修饰.{0,2}名词.{0,3}成分/.test(q))return '定语';
    if(/修饰.{0,3}(?:动作|动词|谓词).{0,9}成分/.test(q))return '状语';
    if(/补充.{0,6}(?:结果|程度).{0,6}(?:部分|成分)/.test(q))return '补语';
    if(/中心词.{0,6}支配/.test(q))return '句法支配关系';
    return '';
  }
  const titleCache=new WeakMap();
  function scopeText(source,books){
    if(!source||source.length>450||!/(?:动宾|述宾|宾语|[vV]erb[- ]?[oO]bject|支配关系)/u.test(source))return source;
    let s=source;
    // 仅在句法请求中识别无书名号篇名，不改写引文或实际命中的字符。
    if(Array.isArray(books)&&books.length&&!s.includes('《')){
      let names=titleCache.get(books);
      if(!names){
        const list=books.flatMap(a=>[String(a.title||'').replace(/[《》]/g,''),String(a.title||'').split(/[（(]/)[0].replace(/[《》]/g,'')]);
        names=Array.from(new Set(list.filter(t=>t.length>=2))).sort((x,y)=>y.length-x.length);titleCache.set(books,names);
      }
      const title=names.find(t=>{const i=s.indexOf(t);if(i<0)return false;
        const left=s.slice(0,i),right=s.slice(i+t.length);
        return /^(?:请|给我|查找|找出|查|找|搜索|检索|看看|列举|在|古诗|古文|初中|高中|文言文|里|中|的|篇)*$/u.test(left)
          && /^(?:中|里|内|一文|这篇|的|动宾|述宾|有|出现|[“‘「『"'])/u.test(right);
      });
      if(title)s=s.replace(title,'《'+title+'》');
    }
    s=s.replace(/(宾语|动词|中心词)(?:为|是)([“‘「『"'【][^”’」』"'】]+[”’」』"'】])/gu,'以$2为$1');
    if(/动宾|述宾/.test(s))s=s.replace(/([”’」』"'】])(?:作为|作|充当|用作)(动词|中心词)/gu,'$1为$2');
    // 无引号问法的词形必须单独约束，不能把“代词”这类词性名当作所引原字。
    const term=s.match(/^((?:(?:请|查|查找|找出|搜索|给我|在|初中|高中|古文|古诗|文言文|中|里|的|《[^《》]+》))*)([\u3400-\u9fff]{1,9}?)(?:是否|是不是|算不算|是|算|属于)(?:一个)?(?:动宾|述宾)(?:结构|短语|词组)?(?:吗|呢|么|[？?])*$/u);
    if(term&&!/哪些|什么|怎么|谁|例子|词性|哪里|构成|为什么|怎样|查找|给我|例句/.test(term[2]))s=term[1]+'“'+term[2]+'”是动宾结构';
    const role=s.match(/^((?:(?:请|查|查找|找出|搜索|给我|在|初中|高中|古文|古诗|文言文|中|里|的|《[^《》]+》))*)(?:以)?([\u3400-\u9fff]{1,5}?)(?:用作|充当|担任|作为|做|作|为|是)宾语((?:的|吗|的句子|例句|的例子|的例句|的用法|的动宾结构|的动宾短语|[？?])*)$/u);
    if(role&&!/代词|名词|数词|动词|形容词|宾语|主语|小句|分句|句子|短语|谁|什么|介词|取代|被动|前置|后置/.test(role[2]))
      s=role[1]+'“'+role[2]+'”作宾语'+role[3].replace('的用法','的例句');
    return s;
  }
  function parse(raw,catalog=host.PREVIEW_CORPUS) {
    const str=scopeText(String(raw||'').trim().normalize('NFKC'),catalog);
    if(!str||str.length>450 || /(?:取消|失去|丧失|不独立|独立性|词类活用|用作(?!主语|谓语|宾语|定语|状语|补语)|名词作状|名作状|名词当状|动词作名|意动|使动|为动用法|倒装|后置|状语前置|主谓倒|宾语前置|宾前|前置宾语|介词的宾语前|作动词的|我记得|的出处)/u.test(str))return null;
    const titles=[],quotes=[];
    const stripped=str.replace(/《([^《》]+)》/gu,(_,s)=>{titles.push(s);return '';})
      .replace(/[‘“「『"'【]([^‘“’”「」『』"'【】]+)[’”」』"'】]/gu,(_,s)=>{quotes.push(s);return ''});
    const q=norm(stripped);
    // 保留后置与主谓倒装的专门入口，避免把倒装描述降为成分检索。
    if(/(?:放|置|移|挪).{0,6}(?:前|后)(?:面|边|头)|先.{0,4}谓语.{0,10}(?:主语|主体)|先说.{0,6}再说.{0,5}(?:主体|对象)/u.test(q) && !/动宾|述宾/.test(q))return null;
    // 显式询问一个词充当什么成分时，限定的是该成分，不能退回字面片段。
    const roleRequest=quotes.length===1 && /[”’」』"'】]\s*(?:作为|用作|充当|担任|做|作|为|是)\s*(?:主语|谓语|宾语|定语|状语|补语)/u.test(str)
      && q.match(/^(?:(?:请|给我|找出|查找|查询|检索|搜索|查|找|看|在|初中|高中|文言文|古文|古诗|宋词|诗歌|篇|课文|里|中|的|把|以|将|字))*(?:作为|用作|充当|担任|做|作|为|是)(主语|谓语|宾语|定语|状语|补语)(?:吗|的|例句|用例|例子|例|句子|有|哪些|哪几处|成分)*$/u);
    const roleTerm=roleRequest?norm(quotes[0]):'';
    const target=roleTerm?roleRequest[1]:/^(?:请|给我|查|找|找出|古诗|古文|初中|高中|文言文|中|里|的)*代词(?:用作|作|充当|做|作为)宾语(?:的|例句|句子|哪些|有)*$/u.test(q)?'宾语':natural(q);
    const explicit=map.filter(x=>x.re.test(q));
    const objPhrase=/动宾|述宾|verbobject/.test(q)||target==='动宾结构';
    let rule=objPhrase?map[0]:(aliases.get(target)||explicit[0]);
    if(!rule){
      if(/^(?:查找?|搜索|找|举例|看看|请给我)?(?:[一-龥]{2,9}(?:短语|句法结构|构式|句法关系)|(?:把字|存现|连锁|紧缩|歧义|疑问倒装)句)(?:的?例[句子])?$/.test(q)&&!/固定|词类|前置|被动|省略|反问|句式|什么|之有/.test(q))return {raw:str,unsupported:true,titles,quotes,id:'',name:'其他构式',kinds:''};
      return null;
    }
    // 不以“状语”等字样抢走活用、虚词和特殊句式原有的查询。
    if(!target && /(?:名词|形容词|副词|比喻|虚词|代词|词性|词义|语气|前置|作状|做状|作谓|做谓|作定|做定|表示方向|修饰动作|表示时间|看作|翻译成)/.test(q) &&
       !/结构|短语|述宾|动宾|双宾|句法|兼语/.test(q))return null;
    if(!target&&rule.id.startsWith('syntax.relation.')&& !/句法|双宾|支配关系/.test(q)){
      const rest=q.replace(rule.re,'').replace(/中学|高中|初中|古文|文言文|古诗|诗歌|词作|中|里|的|例(?:句|子)|成分|分析|例|在|是|吗|请|查找|查询|检索|找出|找|看|有|哪些|包含|含|举例|有没有|和|或|有什么|怎么判断/g,'');
      if(rest)return null;
    }
    const allowedGenres=[['文言文',/(?:古文|文言文)/],['古诗',/(?:古诗|诗歌)/],['词',/宋词|(?:^|查|找|与|和|及|的|中|诗|文|在|篇|篇目)词作(?=里|中|的|有|内|部分|[动述宾]|$)/]].filter(([,r])=>r.test(q)).map(x=>x[0]);
    const stages=['初中','高中'].filter(s=>q.includes(s));
    if(objPhrase && !quotes.length){
      const asked=stripped.match(/(?:含有|带有|包含|含)\s*([\u3400-\u9fff]{1,6}?)(?:字)?的(?:动宾|述宾|句子|例句|结构|短语)/u);
      if(asked&&!/代词|名词|动词|形容词|定语|小句|时间|方位|宾语|状语|否定|并列|补语|前置/.test(asked[1])) quotes.push(asked[1]);
    }
    const kinds=rule.kinds.split('').filter(k=>!(/状中/.test(q)&&k==='T')&&!(/定中/.test(q)&&k==='A'));
    const sub=objPhrase&&/主谓|小句|分句/.test(q)?'clause':
      objPhrase&&/偏正|定中|带定语/.test(q)?'modified':
      /代词.{0,4}(?:宾语|动宾)|宾语.{0,4}代词/.test(q)?'pronoun':
      /双宾/.test(q)&&objPhrase?'double':'';
    const manualHead=!quotes.length&&stripped.match(/(?:以|用|由)([\u3400-\u9fff]{1,5}?)(?:作|为|充当)(?:中心词|中心动词|动词中心|动词)/u);
    const manualObj=!quotes.length&&stripped.match(/(?:以|用|由)([\u3400-\u9fff]{1,6}?)(?:作|为|充当)(?:宾语|受事)/u);
    if(manualHead||manualObj)quotes.push((manualHead||manualObj)[1]);
    const exactPhrase=objPhrase&&quotes.length===1&&/(?:[”’」』"'】])(?:是否|是不是|算不算|是|算|属于)(?:一个)?(?:动宾|述宾)/u.test(str);
    const head=!!manualHead||!roleTerm&&/(?:以|用|由)?.{0,4}[“‘「『"'][^“”‘’「」『』"']+[”’」』"'](?:为|作|充当|做)(?:中心|谓语|动词)/u.test(str);
    const object=!!manualObj||!roleTerm&&/[”’」』"'](?:为|作|充当|做)(?:宾语|受事)/u.test(str);
    const unknownScope=objPhrase&&!titles.length&&/[\u3400-\u9fff]{2,15}(?:里|中|一文中|里面|之中)(?:的|含有|找出|有|哪些|查)*?(?:动宾|述宾)/u.test(q)
      && !/(古文|文言文|古诗|诗歌|宋词|词作|初中|高中|课文|教材|全库|语料库|例子|例句|句子|短语)(?:里|中|里面|之中)/u.test(q);
    const unsupported=!!unknownScope||!!(objPhrase&&/(?:名词|形容词|数词|副词|介词)(?:作|做|充当|用作|当)?宾语|主语(?:是|为)|主谓结构(?:的)?区别|分别举例|与.{0,6}结构|的区别|除.{1,6}外/.test(q))
      ||!!((head||object)&&quotes.length>1)||!!(head&&object)||!!(objPhrase&&!quotes.length&&/(?:包含|含有|带有|必须有|含字|不出现|包含字|以.{1,5}为中心词)/u.test(q)&&!sub)||
      !!(objPhrase&&/(?:否定|反问|通假|成语|修辞|并列|兼语|省略|词作例外|比喻|介宾|使令|不含|排除|不包括|不要|除去|形容词|数词)/.test(q))||
     /(?:排除|不含|不要|不包括|除去)/u.test(q);
    const restrictedComplement=rule.kinds==='R'&&/结果|程度|趋向|可能性/.test(q)&&!/时量|数量|动量|距离/.test(q);
    return {raw:str,unsupported,restrictedComplement,id:rule.id,name:rule.name,kinds:kinds.join(''),titles,quotes,allowedGenres,stages,sub,head,object,roleTerm,exactPhrase,onlyReviewed:/只看已审|人工已审|只要人工|限已审/.test(q),via:roleTerm?'role':target?'description':'term'};
  }
  function quote(chars,a,b){
    let i=a,j=b;
    while(i>0&&a-i<80&&!/[。！？；\n]/u.test(chars[i-1]))i--;
    while(j<chars.length&&j-b<80&&!/[。！？；\n]/u.test(chars[j]))j++;
    if(j<chars.length&&/[。！？；]/u.test(chars[j]))j++;
    return [i,j,chars.slice(i,j).join('')];
  }
  function resolveTitle(doc,value) {
    const t=norm(doc.title),s=norm(value);
    return !!s&&(s===t||t===s+'十二章'||t===s+'二章'||norm(doc.title.split(/[（(]/)[0])===s||
      (s.length>=2&&new RegExp('^'+s.replace(/[.*+?^$()|[\]\\]/g,'\\$&')+'[一二三四五六七八九十百]+[章节则篇]$').test(t)));
  }
  function search(raw,source,opts={}) {
    const plan=parse(raw,opts.catalog||source);
    if(!plan)return null;
    const publicOnly=true;
    const only=publicOnly||!!opts.onlyReviewed||!!plan.onlyReviewed;
    const checked=host.CorpusReviewed;
    const index=checked;
    const checkedOnly=publicOnly||index?.review==='reviewed';
    const byArticle=new Map(),rows=[];
    const info={id:plan.id,name:plan.name,route:'syntax',scope:0,via:plan.via,part:plan.sub||'',state:'',label:'',message:'',pool:0,matched:0,shown:0,onlyReviewed:only,reviewed:0};
    const p={raw:plan.raw,titles:plan.titles,term:plan.roleTerm?plan.quotes[0]:'',object:'',intent:'短语与句法',tags:[plan.name],glosses:[],categories:['短语与句法'],pattern:[],fragment:'',pos:'',unknownTitle:'',recognized:[plan.name],empty_request:false};
    const answer={syntax:info,parsed:p,byArticle,rows,external:[]};
    function done(state,description){
      info.state=state;info.label=statuses[state];info.message=description;
      if(state==='error'){byArticle.clear();rows.length=0;info.shown=0;}
      return answer;
    }
    if(plan.unsupported)return done('unsupported','该结构或条件组合尚无可验证的检索路径。可单查一种短语，或切换到正文搜索。');
    try{
      const all=opts.catalog||source;
      if(publicOnly && checked?.review!=='reviewed')throw Error('尚未载入已审范围');
      verify(index,all);
      if(all!==source)verify(index,source);
      if(!checkedOnly && checked)verify(checked,all);
      const unknown=plan.titles.filter(s=>!all.some(a=>resolveTitle(a,s)));
      if(unknown.length){p.unknownTitle=unknown.join('、');return done('no_match','本入口未收录指定篇目，请检查篇名或打开研究页。');}
      const genreNames=plan.allowedGenres;
      const kinds=new Set(plan.kinds);
      const partNames={clause:'小句作宾语',modified:'宾语带定语',pronoun:'代词作宾语',double:'双宾语'};
      if(plan.sub)p.tags.push(partNames[plan.sub]);
      if(plan.restrictedComplement)return done('awaiting_annotation','现有补语候选主要表达时量或距离。结果、程度和趋向尚未逐处标注，不能用数量补语代替。');
      if (publicOnly && plan.name!=='动宾结构' && plan.name!=='宾语' && plan.name!=='句法支配关系')
        return done('awaiting_annotation','公开版目前提供已核的动宾短语及其中的宾语。其他句法关系尚未开放。');
      const exists=all.some(a=>index.docs[a.id][1].some(r=>kinds.has(r[0])));
      if(!exists)return done('awaiting_annotation',publicOnly?'这类结构尚无已核词例。':'已识别术语。当前版本缺少能确定该关系及边界的标注。');
      if(opts.category&&opts.category!=='短语与句法'){
        return done('no_match','所选考查角度与句法检索不相交，请切换到全部角度。');
      }
      for(const doc of source) {
        if(plan.titles.length&&!plan.titles.some(s=>resolveTitle(doc,s))||
           genreNames.length&&!genreNames.includes(doc.genre)||
           plan.stages.length&&!plan.stages.includes(doc.stage||(/年级/.test(doc.volume)?'初中':'高中')))continue;
        info.scope++;
        const chars=mappedBooks.get(doc),seen=new Set(),hits=[];
        const slice=(i,j)=>chars.slice(i,j).join('');
        for(const r of index.docs[doc.id][1]){
          const [k,a,b,h,e,d,j,flags,m,n]=r;
          if(!kinds.has(k))continue;
          info.pool++;
          if(plan.sub==='clause'&&k!=='C'||plan.sub==='double'&&k!=='B'||plan.sub==='pronoun'&&(!(flags&1)||k==='B'&&r.length<10)||
            plan.sub==='modified'&&(k!=='O'||!(flags&2)))continue;
          const whole=slice(a,b),head=slice(h,e),dependent=slice(d,j);
          if(!plan.roleTerm&&plan.quotes.length&&!plan.quotes.every(s=>{
            const q=norm(s);if(!q)return false;
            if(plan.exactPhrase)return q===norm(whole);
            if(plan.head)return q===norm(head);
            if(plan.object)return q===norm(dependent)||(k==='B'&&q===norm(slice(m,n)));
            return norm(whole).includes(q);
          }))continue;
          const targets=plan.name==='谓语'?[[h,e]]:plan.name==='宾语'&&k==='B'?[[m,n],[d,j]]:
            ['主语','宾语','定语','状语','补语'].includes(plan.name)?[[d,j]]:[[a,b]];
          for(const [start,end] of targets){
            if(plan.roleTerm&&norm(slice(start,end))!==plan.roleTerm)continue;
            const id='syntax:'+doc.id+':'+start+'-'+end+':'+k;
            const uniq=start+'/'+end;
            if(seen.has(uniq))continue;
            seen.add(uniq);info.matched++;
            // 人工判定仅及整个短语范围；内部成分由对应记录投影。
            const record=k==='O' && checked?.review==='reviewed' && checked.meta[doc.id+':'+a+'-'+b];
            if(record) info.reviewed++;
            if(only&&!record)continue;
            const [left,right,example]=quote(chars,a,b);
            const spec=keys[k];
            const detail=spec[1]+'「'+head+'」'+(k==='B'?' · 接受者「'+slice(m,n)+'」':'')+' · '+spec[2]+'「'+dependent+'」'+(k==='X'?' · 后一谓词「'+slice(m,n)+'」':'');
            const evidence=(doc.annotations||doc.notes||[]).filter(x=>(!x.target||x.target==='text')&&x.start<b&&a<x.end).map(x=>x.id);
            const remarks=[spec[3]];
            if(flags&8)remarks.push('原词次包含修饰成分，检索时依据该处释读收窄了动词范围。');
            if(flags&64)remarks.push('已对照该词位的活用记录。');
            if(flags&4)remarks.push('该关系或词界还需要复核。');
            const origin=record?'动宾范围经人工确认':'依存初标推得 · 尚未人工审核';
            if(record){
              remarks.length=0;
              remarks.push(record.comment);
              if(plan.name==='宾语')remarks.push('宾语位置据已核短语内的句法标注显示。');
            }
            const rank=60+(flags&4?-14:0)+(flags&64?9:0)+(flags&8?10:0)+(k==='O'&&flags&1?3:0)+(flags&2?2:0)+(evidence.length?2:0);
            hits.push({id,knowledgeId:plan.id,article_id:doc.id,title:doc.title,term:slice(start,end),pos:plan.name,
              tags:spec[0]===plan.name?[]:[spec[0]],categories:['短语与句法'],start:left,end:right,hitStart:start,hitEnd:end,
              relation:{type:k,phrase:[a,b],head:[h,e],dependent:[d,j],extra:r.length===10?[m,n]:null,basis:flags},
              example,meaning:'',explanation:detail+'。'+remarks.join(''),match_reason:detail,review_status:record?'仅核动宾范围':'机器候选，待人工复核',basis:origin,
              evidence,scopeReviewed:!!record,commentary:record?.comment||'',noteRefs:record?.refs||[],candidate:!record,external:false,priority:rank});
            info.shown++;
          }
        }
        if(hits.length){hits.sort((x,y)=>y.priority-x.priority||x.hitStart-y.hitStart);byArticle.set(doc.id,hits);rows.push(doc);}
      }
      rows.sort((a,b)=>byArticle.get(b.id)[0].priority-byArticle.get(a.id)[0].priority);
      if(!info.matched)return done('no_match',publicOnly?'已核词例中尚无符合这些条件的范围。可改查其他篇目或切换到正文检索。':'本版索引已查完。当前篇目、体裁或引文范围没有匹配候选，可放宽条件。');
      if(info.reviewed && (only||info.shown===info.reviewed))
        return done('reviewed','找到 '+info.shown+' 处，分布在 '+rows.length+' 篇。人工确认限于动宾范围，词性与活用另据原句辨析。');
      return done('pending',only?'当前条件尚无已核范围，可取消筛选查看 '+info.matched+' 条候选。':
        '共 '+info.shown+' 处，分布在 '+rows.length+' 篇。其中 '+info.reviewed+' 处动宾范围经人工确认，其余待审。');
    }catch(e){return done('error',String(e.message||e)+'，请刷新或重建索引。');}
  }
  function recognize(q) {
    const p=parse(q);
    return p && ['动宾结构','宾语','句法支配关系'].includes(p.name) ? p : null;
  }
  function reviewedSearch(q,articles,filters={}) {
    const raw=String(q||'').trim();
    const plan=recognize(raw);
    if(!plan && !filters.explicit)return null;
    // 单独的研究入口可按精确词形、篇名或原句查。复杂的句法条件不可偷换成宽松查询。
    const plain=!!raw&&!plan&&!parse(raw);
    const request=plan ? raw : !raw||plain?'动宾结构':raw;
    const answer=search(request,articles,{catalog:filters.catalog||articles,category:filters.category||'',publicOnly:true});
    if(!answer)return null;
    if(answer.syntax.state==='error')return answer;
    const meta=answer.syntax, idx=host.CorpusReviewed;
    const role=filters.role||'';
    const requested=norm(raw);
    const only=filters.explicit&&plain;
    for(const a of answer.rows){
      const ch=mappedBooks.get(a);
      let hits=answer.byArticle.get(a.id).filter(h=>{
        if(!h.scopeReviewed||h.candidate)return false;
        const rel=h.relation, text=(pair)=>ch.slice(...pair).join('');
        const phrase=text(rel.phrase),head=text(rel.head),object=text(rel.dependent);
        const isPronoun=!!(rel.basis&1);
        if(role==='pronoun'&&!isPronoun||role==='long'&&rel.dependent[1]-rel.dependent[0]===1)return false;
        if(only&&!([a.title,phrase,head,object,h.example].some(v=>norm(v).includes(requested))&&requested))return false;
        h.form=phrase; h.verb=head;h.object=object;h.isPronoun=isPronoun;
        h.phraseNote=idx.meta[a.id+':'+rel.phrase.join('-')].comment;
        return true;
      });
      if(hits.length)answer.byArticle.set(a.id,hits);
      else answer.byArticle.delete(a.id);
    }
    answer.rows=answer.rows.filter(a=>answer.byArticle.has(a.id)).sort((a,b)=>Number(b.genre==='文言文')-Number(a.genre==='文言文')||a.id.localeCompare(b.id));
    const total=Array.from(answer.byArticle.values()).reduce((n,z)=>n+z.length,0);
    meta.reviewed=meta.shown=meta.matched=total;
    if(meta.state==='reviewed'&&!total){
      meta.state='no_match';meta.label=statuses.no_match;
      meta.message='已核词例中没有满足这些条件的范围。可改查篇名、原句或一种句法条件。';
    } else if(total)meta.message='已核动宾范围 '+total+' 处，涉及 '+answer.rows.length+' 篇。';
    return answer;
  }
  host.CorpusSyntax=Object.freeze({search:reviewedSearch,recognize});
})(window);
