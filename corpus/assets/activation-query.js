/* 教材词类活用反向检索。只在已有词位上查找，不能生成新标注。 */
(function(host) {
  'use strict';
  const clean=x=>String(x??'').normalize('NFKC').toLowerCase().replace(/[\p{Z}\s\p{P}]/gu,'');
  const uniq=list=>[...new Set(list.filter(Boolean))];
  const matched=(s,items)=>items.filter(([,x])=>x.test(s)).map(([name])=>name);
  const groups={文言文:'古文',古诗:'古诗',词:'词作'};
  const states={supported:'语境支持',debate:'保留异说',ordinary:'常规或其他句法'};
  const terms={noun:'名词用作动词',adj:'形容词用作动词',nounAdv:'名词作状语',numAdv:'数词作状语',adjNom:'形容词名物化',vNom:'动词名物化'};
  const quotes=/[“‘「『'"]([^”’」』'"]+)[”’」』'"]/gu;
  const lookups=[
    ['文言文',/文言文|古文(?![化字])|散文|史传文/],
    ['古诗',/古诗(?!文)|诗歌|诗作|唐诗|诗词|(?:^|[在从查找])诗[中里]/],
    ['词',/(?<![名动实虚数代容量])词作(?!状语|名词|动词)|宋词|诗词|(?:^|[在从查找])词[中里]/]
  ];
  const meaningFamily=[
    ['游泳','游水','泅水','会水'],['骑马','骑行','骑着马'],['驻扎','驻军','扎营','安营','驻守'],
    ['用鞭子赶','用鞭子抽打','用马鞭驱赶','鞭打','驱策'],['嘶鸣','马叫','嘶叫'],
    ['当作老师','以之为师','当老师','以他为师','拜为老师'],['以为羞耻','为羞耻','感到羞耻'],
    ['向东','往东','朝东','向东边'],['向西','朝西','往西','向西边'],['朝南','向南','往南'],['向北','朝北','往北'],
    ['向上','往上'],['向下','往下'],['每天','每日','天天'],['一天天','逐日','日益','一天比一天','一天一天','一日比一日'],['取名','给名字','命名','起名','起名字','取名字'],['下雪','降雪'],['下雨','降雨'],['挖洞','打洞','掘洞'],['做记号','作记号','做标记','作标记'],['指名','点名'],['清晨','早晨'],['晚上','夜间','夜里'],
    ['当面','面对面'],['认为美','认为我美','觉得美'],['使投降','使他投降','让他投降','劝降'],
    ['乘船','用船','坐船'],['拿笔','用笔'],['奔跑','跑'],['亲自','亲身'],['像狗一样','像狗那样']
  ];
  const simplify=x=>String(x||'').trim().slice(0,300).normalize('NFKC')
    .replace(/形容詞|型容词/g,'形容词').replace(/動詞/g,'动词').replace(/名詞/g,'名词').replace(/狀語|壮语/g,'状语')
    .replace(/意動/g,'意动').replace(/使動/g,'使动')
    .replace(/(?:名|形|动|数)(?=作[名动状](?:[，,。!?]|$))/g,ch=>({名:'名词',形:'形容词',动:'动词',数:'数词'})[ch])
    .replace(/(名词|形容词|动词|数词)作([动名状])(?=[，,。!?]|$)/g,(_,a,b)=>a+'作'+(b==='状'?'状语':b+'词'));
  const negations=/(?:不要|并非|别找|不查|不看|不需|排除|去掉|除去|不包括|不含|不想看|不是|不用查)([^,，。;；!?]*?)(?=而是|而(?:查|要|看|找|问)|改(?:查|看|找|成)|只要|只看|只查|[，,。;；!?]|$)|除([^,，。;；!?]+?)以外/g;
  function splitNegation(text) {
    const no=[];
    const yes=text.replace(negations,(_,a,b)=>{no.push(a||b);return ' ';});
    return [yes,no.join(' ')];
  }
  const as='(?:直接|临时|在这里|在句中|在文中|被|可以|用来|的|来|就|却|本身|是)*(?:当作|作为|做|作|当成|活用[为成作]|用为|用作|充当|当|变成|转成|转[为作]|转化为|变为|变作|看作|用成|用做|→|当做|改作)(?:了|一个|了一个)?';
  const direct=[
    [terms.nounAdv,new RegExp('名词'+as+'状语|名词(?:性)?状语|名状用法')],
    [terms.numAdv,new RegExp('数词'+as+'状语|数词状语')],
    [terms.noun,new RegExp('名词'+as+'动词|名词(?:的)?(?:动用|动词化)|名动用法')],
    [terms.adj,new RegExp('形容词'+as+'动词|形容词(?:的)?(?:动用|动词化)')],
    [terms.adjNom,new RegExp('形容词'+as+'名词|形容词(?:的)?(?:名物化|名词化|名用)')],
    [terms.vNom,new RegExp('(?<![名容])动词'+as+'名词|动词(?:的)?(?:名物化|名词化|名用)')],
    ['使动',/使动(?!词作)|致使(?:义|用法|关系|结构)/],['意动',/意动|主观评价(?:类|义|用法)/],
    ['为动',/(?<![用活作改变转充])为动(?!词)(?=用法|结构|例|词类|的|和|或|与|[，,。、;；?!]|$)|替(?:他人|别人|对象|宾语|某人)(?:去|而)?(?:做事|做某事|做某个动作|行动)|为(?:了)?(?:宾语|受益者|某人)而/],
    ['常规用法',/常规(?:用法|古义|义项)|普通用法|本来词义|本义用法/],['其他活用',/其他活用/]
  ];
  const phenomenonMap=[['古今异义',/古今异义/],['通假',/通假字?|通借字/],['被动',/被动(?:句|结构|式)/],
    ['倒装',/倒装/],['省略',/省略句|省略结构/],['判断',/判断句/],['词汇化',/词汇化/]];
  const meaningMap=[
    ['方向',/方向|朝向|去向|所向|方位|向何方|朝哪|往哪|向哪|往何处|去哪[儿里]/],
    ['处所',/处所|地点|场所|位置|地方|在何处|在哪[儿里]|空间|所在之处|发生地/],
    ['起点',/出发点|起点|来源地|来向|从何处|从哪|来自哪/],
    ['时间',/时间|周期|时段|时点|何时|几时|时辰|早晚|逐日|每(?:天|日|月|年|次|隔)|一天天|时候|多久|频率|频次|多长时间/],
    ['比喻',/比喻|比拟|打比方|譬喻|类比|像.{0,9}(?:一样|似的|那样)|如同|喻体/],
    ['工具',/工具|器具|凭借|凭什么|用什么|用具|手段|器物来|借助什么/],
    ['方式',/方式|方法|姿态|怎么做|怎样做|动作情态|行为方式/],['路径',/路径|途径|路线|经过哪里|沿着哪/]
  ];
  function semanticRoles(s) {
    const a=matched(s,meaningMap);
    if (a.includes('处所')) a.push('起点');
    if (/空间|方位/.test(s) && !/数词/.test(s)) a.push('方向','处所','起点');
    if (a.includes('方向') && /数词|从哪|哪几方|几个方向/.test(s)) a.push('起点');
    return uniq(a);
  }
  const generic=/^(?:某[个人事物甲乙]*|某种(?:性质|状态|样子|身份)|人或事物|人或物|人|物|事物|某个对象|他人|他|它|宾语|受事|对象|什么|怎样|怎么样|如何|另一个人|一种事物|某某|[ab甲乙])?$/i;
  function inferTypes(s,roles) {
    const out=matched(s,direct);
    const number=/数词|数量词|数字(?:在|放|表示|作|做|用)/.test(s);
    const noun=/名词|(?:事物|器物|人或事物|物品|东西)(?:的)?名称|表示事物的词/.test(s);
    const adj=/形容词|表(?:示)?(?:性状|性质|状态)的词|描写.{0,4}性质的词/.test(s);
    const modifier=/状语|修饰|限定(?:动作|谓语)|(?:动词|动作|谓语)(?:的)?前|交[待代]|说明(?:了)?动作|表(?:示)?(?:时间|处所|方向|地点|方位|什么时候|从|朝)|动作发生/.test(s);
    const change=/(?:让|使得?|令|促使|导致|致使)(?:得|一个|别的)?(?:[这那]个)?(?:某人|某物|某事物|宾语|对象|受事|主语|对方|人或物|人或事物|事物|他人|别人|自己|人|对手|东西|其|它|他|她|某某|某个对象|某一方|某种东西).{0,18}(?:变|做|作出|行动|进入|性质|动作|行为|状态|达到|成[为了]|得到|有了?|发生|运动|产生|怎么样|如何|去干)|(?:宾语|受事|对象).{0,6}(?:发出|执行|来做|去做|做出|完成|实施|产生|承担).{0,7}(?:动作|行为|变化)|(?:使|令|让)\.{2,}(?:做|变|成为|达到|具有|发生)/.test(s);
    const judge=/(?:认为|觉得|认定|以为|感到|看待|评价)(?:其|它|他|某人|某物|某事|别人|这个人|某个|宾语|对象|对方|人或物|人或事物|人|事物)|以(?:宾语|某人|某物|对象)为|主观.{0,9}(?:看法|认定|判断|评价|看待)/.test(s);
    const compare=/(?:把|将)(.{0,16}?)(?:当作|当成|视为|视作|看成|看作|看做|当做|看待|看得)(.{0,22}?)(?=的(?:词|用法|句子|例|现象)|用法|[，,。?？]|$)/g;
    const evaluated=[...s.matchAll(compare)].some(([,obj,result])=>
      !/(?:名词|数词|形容词|动词|状语|副词|代词)/.test(obj+result) &&
      (generic.test(clean(obj)) || generic.test(clean(result)) || /某种|一样|什么|怎样|怎么样/.test(result)));
    if(judge||evaluated||/以(?:谁|他|某某)为师|以.{0,4}为耻|(?:当成|当作|视为|看作|看成)\.{2,}/.test(s))out.push('意动');
    if ((change || /(?:译成|理解为|翻译为|读成|解释成|翻译成|译作|表示)(?:使|让|令)\.{2,}/.test(s)) && !judge && !evaluated) out.push('使动');
    if(!out.length) {
      // 原词性与上下文功能可以被状语、停顿及话题隔开。保留方向性，不能把“名→动”反读。
      const shifted=s.match(/(形容词|名词|动词|数词)[^。；;]{0,20}?(?:当成|当作|用作|用做|作为|活用[为成]|用成|转[为成]|充当|变成|看作|当|作|做)(?:了|一个|成了)?(名词|动词|状语)/);
      const conversion={'形容词名词':terms.adjNom,'形容词动词':terms.adj,'名词动词':terms.noun,
        '动词名词':terms.vNom,'名词状语':terms.nounAdv,'数词状语':terms.numAdv};
      if(shifted && conversion[shifted[1]+shifted[2]])out.push(conversion[shifted[1]+shifted[2]]);
    }
    if (!out.length) {
      if(roles.some(x=>['方式','比喻','工具','路径'].includes(x))&&noun&&/说明|交代|用来|充当|比喻|名词|举例|修饰/.test(s)) out.push(terms.nounAdv);
      else if ((noun || number) && modifier && !/充当谓语|作谓语/.test(s)) out.push(number?terms.numAdv:terms.nounAdv);
      else if (adj && /指[的称代说人事]|指(?:某|一|具体|抽象)|称(?:呼|人)|表示(?:人|事物)|性质本身|指向|名物化|名词性|作主语|作宾语|当名词/.test(s)) out.push(terms.adjNom);
      else if (noun && /(?:指|成|为|讲|说|表(?:示)?|表达|代表|描写|说的[是]?)(?:了|一个|一个具体的|某种|某个|具体的|的)?(?:动作|行为|活动)|作(?:了)?(?:谓语|谓语动词)|当谓语|动词用|动词来用|动词使用|当成了?动词|做什么|做了什么|充任谓语|做谓语|表示在干什么|行使动词功能/.test(s)) out.push(terms.noun);
      else if (adj && /带宾语|当谓语|作谓语|表示(?:动作|行为)/.test(s)) out.push(terms.adj);
      else if (/动词/.test(s) && /指代|指称|指人|指事|表示人|表示事物|名词性成分|(?:动词|句子?里|句中)(?:是|却|用来)?指[\p{Script=Han}]/u.test(s)) out.push(terms.vNom);
      else if (number && roles.length) out.push(terms.numAdv);
      else if (noun && roles.length && /交代|说明|充当|动作|作状|放在/.test(s)) out.push(terms.nounAdv);
      else if (/名物化|名词化/.test(s)) out.push(terms.adjNom,terms.vNom);
      else if (/动词化|(?:字|词|什么|哪些).{0,5}(?:当|作|充当)(?:了)?动词(?:用)?/.test(s)) out.push(terms.noun,terms.adj);
    }
    return uniq(out);
  }
  // 书名先精确匹配；同名异篇保留，未知书名不得静默扩大范围。
  function createParser(articles) {
    const titles=uniq(articles.map(a=>a.title)).sort((a,b)=>b.length-a.length);
    const aliases=new Map();
    for (const t of titles) {
      const base=t.replace(/（[^）]*）/g,'');
      for (const alias of uniq([t,base,base.match(/^《([^》]+)》/)?.[1],base.split('·')[0]])) {
        const key=clean(alias);
        if(key)aliases.set(key,uniq([...(aliases.get(key)||[]),t]));
      }
    }
    const names=uniq(articles.map(a=>a.author)).filter(s=>s.length>1 && s.length<8 && !/佚名|不详|未知/.test(s)).sort((a,b)=>b.length-a.length);
    const available=uniq(titles.flatMap(t=>[t,t.replace(/（[^）]*）/g,'')])).filter(t=>t.length>1)
      .sort((a,b)=>b.length-a.length);
    const canonical = title => {
      const key=clean(title);
      const exact=titles.filter(t=>clean(t)===key);
      if(exact.length)return exact;
      if(aliases.has(key))return aliases.get(key);
      // 节选和词牌题名可省去小题；不得用模糊书名扩大到同字异题。
      return titles.filter(t=>t.includes('·')&&clean(t.split('·').slice(1).join('·'))===key);
    };
    return function parse(raw) {
      const input=simplify(raw);
      const q={active:false,activation:false,raw:input,types:[],genres:[],titles:[],authors:[],unknownTitle:'',
        excludeTypes:[],excludeGenres:[],excludeMeanings:[],excludeTitles:[],meanings:[],glosses:[],
        term:'',terms:[],pattern:[],fragment:'',passage:'',ordinal:0,sourcePos:'',status:'',phenomena:[],scopeOnly:false};
      if (!input) return q;
      let source=input;
      // 处理题名自身已有书名号的情况，如《论语》十二章和旧评选摘。
      for(const title of titles) {
        if(!title.includes('《'))continue;
        const display=title.normalize('NFKC');
        if(source.includes('《'+display+'》')){
          q.titles.push(title);source=source.replaceAll('《'+display+'》',' ');
        }else if(source.includes(display)){
          q.titles.push(title);source=source.replaceAll(display,' ');
        }
      }
      let body=source.replace(/《([^《》]+)》/g,(_,name,offset)=>{
        const found=canonical(name);
        if(/(?:除|排除|不要|不含|不查|不看)$/.test(source.slice(0,offset)))q.excludeTitles.push(...found);
        else if(found.length)q.titles.push(...found);
        else q.unknownTitle=name;
        return ' ';
      });
      let unquoted=body.replace(quotes,' ');
      if(!q.titles.length&&!q.unknownTitle)for(const t of available) {
        if(!unquoted.includes(t))continue;
        const list=canonical(t);
        if(!list.length)continue;
        q.titles.push(...list);
        body=body.replaceAll(t,' ');unquoted=unquoted.replaceAll(t,' ');
      }
      q.titles=uniq(q.titles);
      for(const name of names) {
        if(!unquoted.includes(name)||q.titles.some(t=>t.includes(name)))continue;
        if(!unquoted.includes(name+'的')&&!/(?:作者|写的|作品|篇目|诗|词|文中|笔下|所写)/.test(unquoted))continue;
        q.authors.push(name);body=body.replaceAll(name,' ');unquoted=unquoted.replaceAll(name,' ');
      }
      // 明确包含在题名所指底本中的短语，优先作原文片段，避免截取其中的同形语法术语。
      if(q.titles.length&&!/[“‘「『'"]/.test(body)) {
        const exact=clean(body).replace(/^(?:(?:中|里|里的|中的|的|搜|查|查找|找|看看|里面|有一句))+/,'');
        if(exact.length>=3 && articles.some(a=>q.titles.includes(a.title) && clean(a.text||a.segments?.map(s=>s.text).join('')).includes(exact))){
          q.active=true;q.fragment=exact;return q;
        }
      }
      const literals=[...body.matchAll(quotes)].map(m=>({v:m[1],pre:body.slice(0,m.index),post:body.slice(m.index+m[0].length)}));
      // 语法术语必须作为完整标签出现。“天子为动”包含“为动”二字，仍是引文。
      const grammatical=literals.filter(x=>/^(?:名词|形容词|数词|动词|为动|使动|意动|其他活用|常规用法)/.test(x.v)&&matched(clean(x.v),direct).length || /^(?:把|以|将|让|使|令).*[.…].*$/.test(x.v) || /^(?:让|使|令|促使|认为|觉得|把|将)(?:某|对象|宾语|受事|他人|别人|人或)/.test(x.v));
      const wording=body.replace(quotes,(s,v)=>grammatical.some(x=>x.v===v)?v:' ');
      const normalizedRequest=wording
        .replace(/(?:这|那)(?:一?个|一?处)地方(?:里|中|上)?(?=，|,|的|哪|$)/g,'这里')
        .replace(/(方向|朝向|时间|处所|地点|路线|路径|起点|工具|比喻|方式|使动|意动|为动|古文|古诗|词作)(?:的|用法)?(?:就)?(?:不要|除外|排除|不要了|不算|不看|不查|不需要)(?=[，,。.!?？！]|$)/g,'排除$1');
      const [pos,neg]=splitNegation(normalizedRequest);
      const main=pos.replace(/\s+/g,'');
      q.genres=matched(pos,lookups);
      q.excludeGenres=matched(neg,lookups);
      q.status=/(?:只要|只看|只查|仅看|仅查|限于|显示)(?:有)?(?:语境支持|有依据|确定|无争议|无异说)|排除(?:争议|异说)|不(?:含|看|要|包括)(?:争议|存疑|异说|有争议|保留异说)/.test(wording)?'supported'
        :/(?:争议|异说|存疑|有分歧|有歧义|有不同解释)/.test(main)?'debate'
        :/(?:只|仅)(?:看|查|找)?(?:常规|普通)/.test(main)?'ordinary':'';
      const head=literals.find(x=>/(?:修饰|限定|直接修饰|说明的动作是|以.{0,5}修饰)(?:了|的是|的是动词|动词|谓语|后面的|动作)?\s*$/.test(x.pre) &&
        clean(x.v).length<=6 && !/动作|动词|谓语|名词|中心语|使用|文言/.test(x.v));
      if(head && /状语|名词|数词|哪个字|哪个词|哪一个字/.test(main) && !/介词|虚词|副词|连词|助词/.test(main))q.modifies=clean(head.v);
      const roles=semanticRoles(main);
      q.periodic=/周期|频率|间隔|多久一次|每隔/.test(main)&&!/何时|时候|时间|时段|几时|时刻|早晚/.test(main);
      q.types=inferTypes(main,roles);
      if(q.types.length===0 && /形容词/.test(main)&&/实指|指代|指称|指某|称人|称物|称谓|当名词|名词的意思/.test(main))q.types.push(terms.adjNom);
      if(!q.types.length && /名词/.test(main)&&/表示(?:一种|某种)?(?:行为|活动)|用来叙述|当作谓语|用成谓语|表动作/.test(main))q.types.push(terms.noun);
      if(!q.types.length&&roles.length&&/状语|修饰(?:动词|谓语|动作)|作为修饰/.test(main)&&!/词组|副词|介词|代词|助词|连词|句式|后置/.test(main))q.types.push(terms.nounAdv,terms.numAdv);
      if(!q.types.length&&/哪些词|哪些字|哪个词|什么用法/.test(main)&&/(?:修饰|状语)/.test(main)&&!/副词|虚词|助词|结构|介词|后置/.test(main))q.types.push(terms.nounAdv,terms.numAdv);
      q.excludeTypes=inferTypes(neg,semanticRoles(neg));
      q.phenomena=matched(main,phenomenonMap);
      const umbrella=/词类活用|词性活用|活用现象|有什么活用|哪些活用|怎么活用|活用例|活用的字|活用的词|(?:中|里|的|^|有|看|到|查)活用(?:情况|字词|现象|例子|[?。]|$)/.test(main);
      if(q.modifies&&!q.types.length)q.types=[terms.nounAdv,terms.numAdv];
      if(!q.types.length&&literals.length&&/修饰(?:的是|着|的)?(?:动作|谓语|动词)/.test(main)&&!/虚词|介词|连词|助词|副词/.test(main))q.types=[terms.nounAdv,terms.numAdv];
      const adv=q.types.some(t=>t===terms.nounAdv||t===terms.numAdv);
      if(adv||/状语|修饰(?:的是|的是个|着|的)?(?:动作|谓语|动词)/.test(main)) {
        const broad=roles.includes('时间') && roles.some(x=>['方向','处所','起点'].includes(x)) && roles.some(x=>['方式','工具','比喻'].includes(x));
        q.meanings=broad?[]:roles;
        
        q.excludeMeanings=semanticRoles(neg);
      } else if(!q.types.length&&!q.phenomena.length&&/方位|方向|处所|时间|工具|比喻|何时何地|朝哪|向哪|往哪/.test(main))q.meanings=roles;
      if(q.types.some(t=>['使动','意动','为动'].includes(t))) {
        if(/(?:形容词|名词|动词)(?:和|或|、|与)(?:动词|名词|形容词)/.test(main))q.sourcePos='';
        else if(/形容词|原(?:来|本)?(?:是)?表(?:示)?(?:性质|性状)的词/.test(main))q.sourcePos='形容词';
        else if(/(?<![形名容使意为])动词|原(?:来|本)?(?:是)?(?:表(?:示)?|指)(?:动作|行为)的词/.test(main))q.sourcePos='动词';
        else if(/名词|原(?:来|本)?表示事物名称/.test(main))q.sourcePos='名词';
      }
      if(/以\s*(?:\.{2,}|某人|某物|宾语|[ABab甲乙])\s*为/.test(pos)&&(!q.types.includes('意动')||/结构|句式|含有|包含/.test(pos)))q.pattern=['以','为'];
      if(/何\s*\.{2,}\s*之有/.test(pos))q.pattern=['何','之有'];
      if(/为\s*\.{2,}\s*所/.test(pos))q.pattern=['为','所'];
      const hasGrammar=Boolean(umbrella||q.types.length||q.phenomena.length||q.pattern.length||q.meanings.length||q.excludeTypes.length);
      const memory=/记得|有一句|哪篇|哪首|出自|原句|好像是|印象中|记着/.test(main);
      const glossMarker=/(?:译(?:成|为|作)|翻译(?:成|为|作)|意为|相当于|意思是|释(?:义)?为|是指|指的是|说的是|表示|表|是在说)\s*$/;
      const coords=literals.filter(x=>!grammatical.includes(x)&&!(q.modifies&&x===head));
      for(const {v,pre,post} of coords) {
        if(/^[.… ]+$/.test(v))continue;
        if(clean(v).length>1&&coords.length>1&&/^(?:中|里|上)?的?(?:第[一二三四五六七八九十\d]+(?:个|处|次)|前一个|后一个|最后一个)/.test(post)){
          q.passage=v;continue;
        }
        if(clean(v).length>=2 && (/^(?:这|那)(?:个地方|一段|里|句话|两字|两个字|几个字|一处|个词组|处)/.test(post) ||
           /(?:中|里|内|哪(?:一|个|几)|有哪|哪些).{0,9}(?:字|词类|词语|名词|动词|形容词|活用)/.test(post) && !/^(?:这个词|一词)/.test(post) && !glossMarker.test(pre))){
          q.passage=v;continue;
        }
        if(glossMarker.test(pre)||/^(?:这个)?(?:意思|之意|的意思|的含义)/.test(post)) {
          if(adv&&matched(v,meaningMap).length)q.meanings=uniq([...q.meanings,...semanticRoles(v)]);
          else q.glosses.push(v);
          continue;
        }
        if(coords.length>1&&v===coords[coords.length-1].v&&/(?:中的|里的|的|第.个|第一处|前一个|后一个)\s*$/.test(pre)&&!glossMarker.test(pre)) {
          q.terms.push(v);continue;
        }
        if(memory&&!hasGrammar&&!/(?:第.个|哪个|那个|这个).{0,1}$/.test(pre)){q.fragment=v;continue;}
        if(/(?:句子|原句|短语|一句|原文|句中|片段)\s*$/.test(pre)||/^(?:一?句|中|里|这句|这一句|里面|中的|里的)/.test(post)&&clean(v).length>=2||
          coords.length>1&&v.length>1&&/^(?:中的?|里的?|的)\s*[“‘「'"]/.test(post)||v.length>3)q.passage=v;
        else if(hasGrammar||coords.length>1||q.titles.length||/字|词|状语|谓语|宾语|怎么用|哪个|第.个|指|意思|是说|用法|表示|翻译|含义/.test(wording))q.terms.push(v);
        else q.fragment=v;
      }
      // “指状态、表示动作”等是语法描述；“译为游水”等才是现代释义约束。
      const def=body.match(/(?:翻译为|翻译成|译作|译成|译为|意思是|指的是|释义为|意为|相当于|是在说|说的是|是指|是表示|表示)(?:的)?\s*([一-龥]{1,10}?)(?=这个动作|这一动作|的意思|的含义|意思|之意|的用法|的名词|的字|的词|的例|的句子|[，,。?！？]|$)/);
      const candidate=def?.[1]||'';
      const concrete=s=>!/(?:动作|行为|受事|主语|宾语|状态|如何|怎样|词性|性质|用法|事物|形容词|什么|某|对方|表示|所指|使动|意动|名词|指代|动词|虚词|语气|修饰|别人|对象|方向|位置|方位|时间|地点|处所|频率|比喻|手段|工具|方式|让人|认为|数量|次数|什么时候|何时|何地|哪|用来|谁|表明|感情|褒贬|评价)/.test(s);
      if(candidate&&concrete(candidate)&&(!hasGrammar||q.terms.length||meaningFamily.some(g=>g.includes(candidate))))q.glosses.push(candidate);
      if(!q.glosses.length){
        const syn=meaningFamily.flat().sort((a,b)=>b.length-a.length).find(x=>x.length>=2&&main.includes(x)&&
          (/(?:意思|含义|是|说|指|解释|表达|表示|作|翻译|对应|哪个|哪些|哪一|怎么讲)/.test(main)||clean(main)===x));
        if(syn&&(!adv||!q.meanings.length||/(?:字|释义|意思|译)/.test(main)))q.glosses.push(syn);
      }
      if(q.types.includes('使动')&&!q.glosses.length) {
        const result=main.match(/(?:释为|意为|译为|是说|说|表示|意思是|意思为)(?:使|令|让)([\p{Script=Han}]{2,8})(?=的(?:意思|使动|例子)|[，,。?!]|$)/u)?.[1];
        if(result&&!/宾语|主语|某|受事|事物|对象|什么|对方|他人|别人|状态|产生|动作|发出|行为|如何|谁|^(?:动|得)/.test(result))
          q.glosses.push('使'+result);
      }
      const strip=x=>x.trim().replace(/^(?:(?:请问|能否|能不能|麻烦|有没有|给我|帮我|给出|提供|展示|推荐|列出|列举|挑出|举出|选取|挑选|指出|找出|找找|搜搜|选|挑|看|来|列|举|查|找|搜|要|在|中|里|的|文中|一下|一些|几句|几个|几个字|些|全部|所有|一组|个别|相关|典型|具体|常见|类似|[，,。:：])\s*)+/,'').replace(/^(?:(?:帮我|想要|我想|请|给我|来|搜|找|查|哪篇|哪个|哪一处|查找|检索|看看|一下|一找|有没有|记得|还记得|有一句|印象中|好像是|原文|有个词|句子|在|文中|中的|里的|中|里|的|里面|那个|这句|这篇|课文|文章|例句|[，,。:：])\s*)+/,'')
        .replace(/(?:这个字|一字|字|中的|中|里|的|是|[，,。:：?!])+\s*$/,'').trim();
      const ordinal=body.match(/(?:第([一二三四五六七八九十\d])(?:个|处|次)|([前后])一?个|最([前后])一?个)/);
      if(ordinal && (coords.length || /[字词]|第.处/.test(body)))q.ordinal=ordinal[1]?(Number(ordinal[1])||' 一二三四五六七八九十'.indexOf(ordinal[1])):((ordinal[2]||ordinal[3])==='前'?1:-1);
      if(adv && /像.{1,8}(?:一样|那样)/.test(main) && !/像(?:某|什么|他|别人|一种|另|一个|其他|人或)/.test(main)){
        const match=main.match(/像.{1,8}?(?:一样|那样)/);
        if(match)q.glosses.push(match[0]);
      }
      const scoped=Boolean(q.titles.length||q.authors.length||q.genres.length||q.excludeGenres.length||q.excludeTitles.length||q.unknownTitle);
      let rest=pos;
      for(const [g,re] of lookups)if(q.genres.includes(g))rest=rest.replace(re,' ');
      rest=rest.trim();
      // 既支持“甲用作乙”，也支持“用作乙的甲”。后置词形须排除‘例子、句子’等请求词。
      const tailWord=rest.match(/(?:当作|作为|当成|充当|成为|用作|活用为|做|作|当)(动词|名词|状语)(?:用)?的(?:那个|这个|哪个|那一处|那处)?([\p{Script=Han}]{1,3}?)(?:字|一字)?(?:在哪里|在哪|是哪个|有吗|有哪些|[。?!])?$/u);
      if(!coords.length&&tailWord&&!/例句|用法|原句|例|词|人|什么|字|句|时候|地方|事物|名物|有哪些|情况|片段|成分|现象|有哪些|古文|古诗|东西|用例|是|结果|所有|文章|作品|部分|哪|意思|含义/.test(tailWord[2])){
        q.terms.push(tailWord[2]);
        if(!q.types.length){
          if(tailWord[1]==='动词')q.types.push(terms.noun,terms.adj);
          else if(tailWord[1]==='名词')q.types.push(terms.adjNom,terms.vNom);
          else q.types.push(terms.nounAdv,terms.numAdv);
        }
      }
      if(!coords.length&&!q.terms.length&&(q.types.length||q.glosses.length||umbrella)){
        const grammar=/名词|形容词|数词|动词|状语|使动|意动|为动|词类活用|词性活用|(?:是|的)?活用|什么用法|是什么意思|是指|译为|表示|是说|是在说|怎么解释/;
        const front=strip(rest.split(grammar)[0].replace(/(?:是个?|被|用作|活用为|当|作|做|作为|用作了?|用来|用为|充当|做了)$/,''));
        const parts=front.match(/^(.{2,18}?)(?:中的|里的|中|里|的)(?:第.个)?(.{1,3})$/);
        if(parts&&parts[1].includes(parts[2])){q.passage=parts[1];q.terms.push(parts[2]);}
        // 只对有语法标记、篇目或分隔符的短语收紧坐标，保留未知片段，禁止把整篇当作命中。
        else if(front&&front!==rest&&/^[\p{Script=Han}]{1,18}$/u.test(front)&&
          !/^(?:用|拿|将|把|靠|借|让|令|以|由|对|如|像|作|由此|都用|只用|限定在|只有|不妨|采用|我的|表示有|此处|哪些是|那里|一共|再|代表|来个|是指|是|符合|可|都|请帮我|来点|举个|其中|之中|哪些属于|能否提供|能不能给我|同时|可以用|有|使用|对于|希望|多给点|带有|看一下|作为|属于|能给出|想看)$/.test(front)&&
          !/(?:原|请|解释|属于|可以|例|哪些|何|什么|古义|古今|常规|意为|他人|某人|宾语|另一个|某个|这个|其他|普通|物名|动作|意思|一种|一个|说明|举|式|句|限定|哪|时间|频率|方向|方位|性质|处所|地方|动作|事物|状态|位置|词|语|像|似的|一样|那样|仿佛|比拟|何时|工具|身份|手段|时段|地点|时地|何地|现象|用法|成分|意义|朝向|方式|方法|工具|比喻|诗|名物|需要|表示|主观|常见|这里|只|直接|所有|不|而|把|助|类似|时候|修饰|争议|异说|存疑|确认|语境|例证|常用|各种|频率|材料|仅含|表示|看待|让人|读成|翻译|名词性|类别|常用|常考|从|给|动用|看|查询|含有|导致|以什么|怎么|担任|充当|先|涉及|人或|作出|放|我想|要|找|举出|不限|也|来|说|表$)/.test(front)&&
          (q.titles.length||/\s/.test(rest)||/的(?:名词|形容词|动词|数词|使动|意动|为动)/.test(rest))){
          if(clean(front).length===1)q.terms.push(front);else q.passage=front;
        }
        const tail=rest.match(/(?:名词作状语|用作动词|名物化|名词化|使动|意动|为动)(?:用法)?[\s：:]+([\p{Script=Han}]{1,12})$/u)?.[1];
        if(tail&&!/例子|例句|时间|地点|处所|语境|用法|方向|词|字|争议/.test(tail)) {
          if(tail.length===1)q.terms.push(tail);else q.passage=tail;
        }
      }
      // 句中用字可以省去引号。“甲乙中的甲”同时限定原句和实际词形。
      if(!coords.length && !q.terms.length) {
        const prompt=strip(rest.replace(/(?:的)?(?:是什么意思|什么意思|在这里怎么解释|怎么用|什么用法|是什么作用|有什么作用|是什么词性|用法|意思|含义|词性|怎么解释|是什么词|如何解释|怎么理解|怎么翻译|如何翻译|怎么译|怎么讲|怎么读|词类活用)(?:是什么)?[?。!]*$/,''));
        const m=prompt.match(/^(.{2,22}?)(?:中的|里的|中|里|的)(?:第.个|前一个|后一个)?([\p{Script=Han}]{1,3})$/u);
        if (m&&m[1].includes(m[2])&&!/(?:动词|名词|例句|哪些|词性|状态|词语|动作|形容词)/.test(prompt)){
          q.passage=m[1];q.terms.push(m[2]);
        }else if(q.titles.length && /^[\p{Script=Han}]$/u.test(prompt) && /(?:用法|这个字|意思|含义|词性|怎么解释)/.test(rest))q.terms.push(prompt);
      }
      if(!q.terms.length&&q.glosses.length&&!coords.length){
        const w=rest.match(/(?:哪(?:一处|个|一|处)|[里中])([\p{Script=Han}])(?:字)?(?:是|表|意为|指|作)/u);
        if(w&&!/[名动形容词的何]/.test(w[1]))q.terms.push(w[1]);
      }
      if(!q.glosses.length && q.types.some(t=>t===terms.vNom || t===terms.adjNom)){
        const ref=main.match(/(?:词|句子?里|句中)(?:是|却|用来)?指(?:的?是)?([\p{Script=Han}]{1,5}?)(?:[呢啊吗])?[?。!]*$/u)?.[1];
        if(ref&&!/什么|谁|哪些|哪种|的|词|人|物|性|事|代|称|表示|具体|本身|抽象/.test(ref))q.referent=clean(ref);
      }
      q.terms=uniq(q.terms.map(clean));
      if(q.terms.length && !q.types.length && !q.phenomena.length) {
        if(/(?:字|词)?(?:是|当|作|用作|活用为|充当|当成|活用作)(?:了)?动词/.test(main))q.types=[terms.noun,terms.adj];
        if(/(?:字|词)?(?:当|作|用作|活用为|充当|当成)(?:了)?状语/.test(main))q.types=[terms.nounAdv,terms.numAdv];
        if(/(?:字|词)?(?:当|作|用作|活用为|充当|当成)(?:了)?名词/.test(main))q.types=[terms.adjNom,terms.vNom];
      } q.term=q.terms[0]||'';
      q.glosses=uniq(q.glosses.map(clean));
      if(/以(?:他|谁|某某|某人)为师|(?:当作|看成|当成|当做|视为)老师/.test(main)) {
        q.glosses=['以之为师'];
        if(/以(?:他|谁|某某|某人)为师|老师/.test(q.passage))q.passage='';
      }
      
      
      q.activation=Boolean(q.types.length || umbrella || q.excludeTypes.length || (q.terms.length&&q.glosses.length&&!/虚词|助词|连词|介词|副词|代词|语气/.test(main)));
      q.onlyActivation=(umbrella||q.excludeTypes.length>0)&&!q.types.length&&!q.phenomena.length;
      const filtered=Boolean(hasGrammar||q.types.length||q.glosses.length||q.status||q.term||q.passage||q.excludeMeanings.length);
      if(!filtered&&!q.fragment){
        const phrase=rest.replace(/^(?:我还?记得|我记着|印象中|好像是|我想找|请帮我找|有一句|找一句|帮我搜|帮我找|请查找|有一段|讲的是|说的是|一句|原文是|原句是|原文|查询|搜索|查一查|检索|找一下|请找|查找|搜一下|找)+/,'')
          .replace(/(?:出自哪篇|出自哪里|在哪篇|的原文|的句子|的例句|哪里出现|怎么用|的用法|[？?。])+\s*$/,'').trim();
        q.fragment=scoped?phrase.replace(/^(?:(?:在|中|里|里面|的|有|包含|哪些|相关|全部|所有|例子|例句|[，,。])\s*)+/,'').trim():phrase;
      }
      if(!q.fragment&&!filtered&&!scoped)q.fragment=input;
      if(!q.terms.length&&!q.passage&&!filtered&&q.titles.length&&/^[\p{Script=Han}]$/u.test(q.fragment)&&/(?:是什么|的词性|的用法|怎么用|的意思)/.test(input)) {
        q.terms=[q.fragment];q.term=q.fragment;q.fragment='';
      }
      q.active=Boolean(filtered||scoped||memory||q.fragment&&q.fragment!==input);
      q.inContext=Boolean(q.terms.length===1 && !q.types.length && !q.phenomena.length && !q.glosses.length &&
        !q.pattern.length && !q.onlyActivation && !q.status && !q.meanings.length && !q.excludeTypes.length &&
        !/虚词|语气|倒装|句式|通假|反问|推测|代词|转折|是[副名动形]词|助词|连词|介词|使动|意动|是不是|是不是表|表示|反义|同义|近义|哪个义项/.test(main) &&
        (q.passage && clean(q.passage).includes(q.term) || q.titles.length && /用法|是什么意思|词性|解释|怎么用|何意|读法|怎么理解/.test(main)));
      if(!q.active&&input&&!clean(input)){q.active=true;q.invalid=true;}
      q.scopeOnly=Boolean(scoped&&!filtered&&!q.fragment);
      return q;
    };
  }

  // 语义线索限本词的句中义与校读说明；同句他词、备选说和异文不触发严格条件。
  function rolesOf(row) {
    const g=row.gloss||'', r=row.reason||'', out=[];
    const metaphor=/^(?:如同|好?像|仿佛)|般地|一样|那样|似的/.test(g)||/比喻状语|比拟状语/.test(r);
    if (metaphor)out.push('比喻','方式');
    const temporal=row.phenomenon==='时间状语'||/^(?:在)?(?:按时|时时|清晨|拂晓|早晨|早晚|傍晚|日暮|黄昏|晚上|夜晚|夜里|夜间|半夜|早上|白天|当时|后来|每天|每年|每岁|每日|每月|天天|日夜|日日|一天天|一月月|日益|逐[月日年]|每周|每月|每季|清早)/.test(g);
    if(temporal)out.push('时间');
    if (/^(?:环顾)?四周$/.test(g)&&/数词|四向/.test(r))out.push('方向');
    if(!metaphor&&!temporal){
      const abstract=/内心|心里|心中|追溯|讲到|想象|时代范围|后世|对外交往|叙述顺序|时间先后|年代的相对顺序|身份处境/.test(g+' '+r);
      const vehicle=/^(?:用|以|拿|持|乘|凭|借助)|[、，；]用/.test(g);
      const route=/^(?:沿|由|从).{0,4}(?:小路|山路|通道|通路|原路|捷径)/.test(g);
      if(vehicle&&!/^以.*(?:身份|想象|心神)|^用对待/.test(g))out.push('工具','方式');
      if(/^(?:亲自|当面|亲眼|亲耳|亲身|亲手|依照|侧着|侧斜|成丛|表面上|用对待|乘|按|以.{0,3}身份)/.test(g))out.push('方式');
      if(route)out.push('路径');
      if(!abstract&&!route){
        if(/^(?:随船)?(?:向|朝着?|往|冲着)(?:[东南西北上下左右前后内外]|各|四|远处|天空)|^在[东西南北]{1,2}(?:方这一方向范围内|方向)/.test(g)||/表(?:示)?移动所向|方向状语/.test(r))out.push('方向');
        if(/(?:^|[、，；])(?:在|位于)(?!梦中|思想|此时|过去|对外|这时|一定时间|以后|以前)|^居中、在/.test(g))out.push('处所');
        if(/^从(?!早|前|来|今|此|那时)|[、，]从.{1,8}(?:面|边|处)/.test(g))out.push('起点');
      }
    }
    return uniq(out);
  }

  function apparentCategory(row) {
    // 数词保留原标“其他活用”，只在数词确有修饰范围的积极证据时另建检索入口。
    if (row.category==='其他活用' && /^[一二三四五六七八九十百千万两]+$/.test(row.word) &&
       /^(?:(?:从|向|往|在|朝).{0,6}(?:面|方|处|边)|(?:环顾)?四周)/.test(row.gloss) && /修饰|状语|范围|数词.{0,9}前/.test(row.reason)) return terms.numAdv;
    return row.category;
  }
  // 仅用于有“使动／意动”粗类、却没有原始词性字段的条目。条件不足时不猜测。
  function sourceOf(row) {
    const t=row.category, r=row.reason||'', w=row.word;
    if(t.startsWith('形容词')) return '形容词';
    if(t.startsWith('名词')) return '名词';
    if(t.startsWith('动词')) return '动词';
    if(!['意动','使动','为动'].includes(t)) return '';
    const noted=r.match(/(?:原为|原是|本是|本为|原作|原有词性为)?(形容词|动词|名词)(?:的)?(?:使动|意动|活用|用为|用作)/)?.[1];
    if(noted)return noted;
    if (/^(?:王|师|侣|友|子|铛|石|块|砾|鉴|根|苗|华|实|宝|业|膏|域|封|鄙)$/.test(w)) return '名词';
    if (/^(?:齐|正|诚|美|明|广|青|绿|高|长|早|安|劳|足|危|苦|饿|空乏|固|强|弱|轻|寒|凄|锐|愚|快|壮|同|小|厚|贵|贱|奇|异|怪|劣|重|硕茂|蕃|湿|宽|善|老|幼|先|后|贫|富|乐|愁|空|荣|忍|然|乱|利|敝|活|尽)$/.test(w) || /结果状态|性质转变|状态形容词/.test(r)) return '形容词';
    if (/^(?:鸣|降|泣|舞|饮|亡|退|屈|归|朝|动|漂|兴|来|游|转|走|落|闻|死|浮|过|散|斗|息|移|飞|泻|行|升|流|聚|却|惊|惊起|倾|凋|骋|回|从|传|习|止|笑|哭|去|沉|伏|起|射|见|出|入|跑|坐|卧|驰|跪|战|离|弯|悦|娱|迷|栗)$/.test(w) || /真正发出|动作执行者|动作的发出|动作主体|不及物动词/.test(r)) return '动词';
    return '';
  }
  function glossMatch(gloss,row) {
    const value=clean(gloss);
    if(!value)return true;
    const variants=meaningFamily.find(g=>g.some(a=>clean(a)===value))||[value];
    const normalizeDirection=s=>clean(s).replace(/(?:朝着|往|向着|朝)(?=[东西南北上下左右前后])/g,'向').replace(/([东西南北])边/g,'$1');
    const plain=normalizeDirection(row.gloss);
    return variants.some(x=> {
      const n=clean(x);
      if(n.length>1) return plain.includes(normalizeDirection(n));
      return (row.gloss||'').split(/[，,；;。、、\s]/u).some(part=>clean(part)===n);
    });
  }
  function scopeOK(a,q) {
    return !q.invalid && !q.unknownTitle && (!q.titles.length||q.titles.includes(a.title)) &&
      !q.excludeTitles.includes(a.title) && (!q.genres.length||q.genres.includes(a.genre)) &&
      !q.excludeGenres.includes(a.genre) && (!q.authors.length||q.authors.includes(a.author));
  }
  function inQuote(row,passage) {
    const anchor=clean(passage);
    if (!anchor) return true;
    // 先按码点从原句切下词前、词内部分，再去标点；规范化字符串上的位置只用于比较。
    const raw=Array.from(row.sentence);
    const sentence=clean(row.sentence);
    const start=clean(raw.slice(0,row.start-row.sentence_start).join('')).length;
    const end=start+clean(row.word).length;
    for(let i=sentence.indexOf(anchor);i!==-1;i=sentence.indexOf(anchor,i+1))
      if (i<=start && end<=i+anchor.length) return true;
    return false;
  }
  function checkOrdinal(row,q) {
    const word=clean(q.term||row.word);
    if(!word)return false;
    const chars=Array.from(row.sentence);
    if(q.passage){
      const phrase=clean(q.passage),line=clean(row.sentence);
      const target=clean(chars.slice(0,row.start-row.sentence_start).join('')).length;
      for(let i=line.indexOf(phrase);i>=0;i=line.indexOf(phrase,i+1)){
        if(i>target||target+word.length>i+phrase.length)continue;
        const rel=target-i;
        if(q.ordinal<0 ? phrase.lastIndexOf(word)===rel : (phrase.slice(0,rel).split(word).length===q.ordinal))return true;
      }
      return false;
    }
    const count=part=>clean(part.join('')).split(word).length-1;
    return q.ordinal<0 ? count(chars.slice(row.end-row.sentence_start))===0 :
      count(chars.slice(0,row.start-row.sentence_start))===q.ordinal-1;
  }
  function matchesPattern(sentence,parts) {
    let offset=0;
    const normalized=clean(sentence);
    for(const part of parts) {
      const found=normalized.indexOf(clean(part),offset);
      if(found===-1)return false;
      offset=found+clean(part).length;
    }
    return true;
  }
  function modifierEvidence(row,head){
    // 不把单纯共现当作修饰关系，须已有状语判读，再核对中心语。
    if(![terms.nounAdv,terms.numAdv].includes(apparentCategory(row)))return '';
    const focus=clean(row.word),reason=clean(row.reason);
    if([focus+'修饰'+head,focus+'直接修饰'+head,focus+'限定'+head,focus+'作'+head+'的状语']
       .some(phrase=>reason.includes(phrase)))return '原判读明确所修饰的词';
    const following=Array.from(row.sentence).slice(row.end-row.sentence_start).join('').trimStart();
    return following.startsWith(head)?'已标为状语，紧接「'+head+'」，修饰关系待核':'';
  }
  function matches(row,q) {
    if(!q?.active) return true;
    const cat=apparentCategory(row);
    if (q.types.length && !q.types.includes(cat) && !q.types.includes(row.category)) return false;
    if (q.excludeTypes.includes(cat)||q.excludeTypes.includes(row.category)) return false;
    if (q.onlyActivation && row.category==='常规用法') return false;
    if (q.phenomena.length && !q.phenomena.includes(row.phenomenon)) return false;
    if (q.status && row.status_code!==q.status) return false;
    if (q.terms.length && !q.terms.includes(clean(row.word))) return false;
    if(q.modifies&&!modifierEvidence(row,q.modifies))return false;
    if (q.passage && !inQuote(row,q.passage)) return false;
    if (q.ordinal && !checkOrdinal(row,q)) return false;
    if (q.pattern.length && !matchesPattern(row.sentence,q.pattern)) return false;
    if (q.sourcePos && ['使动','意动','为动'].includes(cat) && sourceOf(row)!==q.sourcePos) return false;
    if(q.referent && !clean(row.gloss).endsWith(q.referent))return false;
    if (q.glosses.length && !q.glosses.some(g=>glossMatch(g,row))) return false;
    if(q.periodic && !repeated(row))return false;
    if (q.meanings.length||q.excludeMeanings.length) {
      if (![terms.nounAdv,terms.numAdv].includes(cat) && q.meanings.length) return false;
      const roles=rolesOf(row);
      if (q.meanings.length && !roles.some(r=>q.meanings.includes(r)))return false;
      if (roles.some(r=>q.excludeMeanings.includes(r)))return false;
    }
    return true;
  }
  function repeated(row) {
    return /^(?:每[日夜年月岁天周季次]|天天|日日|逐[年月日]|一天天|一月月|按时)/.test(row.gloss)||
      /(?:表示|标|限定|说明|交代).{0,12}(?:周期|频率|间隔)/.test(row.reason);
  }
  function withTimeContext(q){
    return q?.active && q.types.includes(terms.nounAdv) && !q.status && !q.excludeMeanings.includes('时间') &&
      (!q.meanings.length||q.meanings.includes('时间')) && !q.excludeTypes.includes('常规用法') &&
      !q.phenomena.length && !q.sourcePos && !q.excludeTypes.includes(terms.nounAdv);
  }
  function timeContext(row,a,q){
    if(!withTimeContext(q)||row.status_code!=='ordinary'||row.category!=='常规用法')return false;
    if(row.phenomenon!=='时间状语'&&!repeated(row))return false;
    if(q.periodic&&!repeated(row))return false;
    const relaxed={...q,types:[],meanings:[],onlyActivation:false};
    return scopeOK(a,q)&&matches(row,relaxed)&&freeMatch(row,a,q);
  }
  function freeMatch(row,a,q) {
    if (!q?.fragment)return true;
    const fields=[row.word,row.sentence,row.gloss,row.reason,row.alternative,row.category,row.phenomenon,a.title,a.author].map(clean);
    return q.fragment.split(/\s+/).map(clean).filter(Boolean).every(t=>fields.some(f=>f.includes(t)));
  }
  function hints(row,q) {
    if(!q?.active)return [];
    const ret=[];
    if (q.sourcePos && ['使动','意动','为动'].includes(row.category)) ret.push('检索推定原词性为'+q.sourcePos);
    if (apparentCategory(row)!==row.category && q.types.includes(terms.numAdv)) ret.push('据句中义细分为数词作状语');
    for (const role of q.meanings.length?rolesOf(row):[]) if(q.meanings.includes(role)) ret.push('句中义表'+role);
    if (q.glosses.length || q.referent)ret.push('释义相合');
    if(q.modifies)ret.push(modifierEvidence(row,q.modifies));
    if(q.passage)ret.push('原文片段内');
    return ret;
  }
  function score(row,q) {
    if(!q?.active || q.scopeOnly) return 0;
    const explicit = clean(q.fragment||q.passage);
    return (explicit && clean(row.word)===explicit ? 110 : 0) +
      (explicit && inQuote(row,explicit)?30:0) + (row.status_code==='supported'?10:row.status_code==='debate'?2:0) +
      (q.glosses.includes(clean(row.gloss))?3:0);
  }
  function describe(q) {
    if(!q?.active)return [];
    const list=[...q.genres.map(g=>groups[g]),...q.titles.map(t=>t.startsWith('《')?t:'《'+t+'》'),...q.authors,
      ...q.types,...q.phenomena,q.periodic?'周期或频率':'',q.onlyActivation?'词类活用':'',q.sourcePos?'原词性线索 '+q.sourcePos:'',
      q.modifies?'查找修饰「'+q.modifies+'」的词':'',q.referent?'释义所指「'+q.referent+'」':'',q.meanings.length?'句中义 '+q.meanings.join('／'):'',...q.glosses.map(s=>'释义「'+s+'」'),
      ...q.terms.map(s=>'词形「'+s+'」'),q.passage?'片段「'+q.passage+'」':'',q.ordinal?(q.ordinal>0?'第'+q.ordinal+'处':'末处'):'',
      q.pattern.join('…'),q.fragment?'关键词「'+q.fragment+'」':'',states[q.status]||'',
      ...[...q.excludeGenres.map(g=>groups[g]),...q.excludeTitles,...q.excludeTypes,...q.excludeMeanings].map(k=>'排除'+k),
      q.unknownTitle?'未收录《'+q.unknownTitle+'》':''];
    return uniq(list);
  }
  const fromCase=({record:r,segment:s})=>({start:r.start,end:r.end,word:r.word,category:r.label,status_code:r.status,
      gloss:r.gloss,reason:r.reason,alternative:r.alternative,phenomenon:r.phenomenon||'',sentence:s.text,sentence_start:s.start});
  function fromItem(a,line,item) {
    const [start,end,status_code,category,gloss,reason,alternative,,phenomenon]=item;
    const chars=a.chars||Array.from(a.text);
    return {start,end,status_code,category,gloss,reason,alternative,phenomenon,word:chars.slice(start,end).join(''),
      sentence_start:line[0],sentence:chars.slice(line[0],line[1]).join('')};
  }
  const engine={createParser,scopeOK,matches,withTimeContext,timeContext,freeMatch,hints,score,describe,rolesOf,apparentCategory,fromCase,fromItem,clean,groups,states};
  host.ActivationQuery=engine;
  if (typeof module!=='undefined' && module.exports) module.exports=engine;
})(typeof window!=='undefined'?window:globalThis);
