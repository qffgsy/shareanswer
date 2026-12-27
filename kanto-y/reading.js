(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const fmt = n => Number(n).toLocaleString('zh-CN', {maximumFractionDigits: 2});
  const signed = n => (n > 0 ? '+' : '') + fmt(n);
  const d = window.CorridorObservations;

  // All figures and captions are statically visible. Motion is a brief cue at a reading boundary.
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  const active = new Set();
  let lastScrollY = scrollY;
  let way = 1;
  const observeMotion = () => {
    if (!window.IntersectionObserver || !Element.prototype.animate) return;
    const seen = new WeakSet();
    const observer = new IntersectionObserver(entries => {
      if (scrollY !== lastScrollY) way = scrollY > lastScrollY ? 1 : -1;
      lastScrollY = scrollY;
      for (const event of entries) {
        // Never animate on initial load, keyboard navigation inside a figure, or PDF output.
        const el = event.target;
        const isInitial = !seen.has(el);
        seen.add(el);
        if (isInitial || !event.isIntersecting || el.hidden || el.matches(':focus-within') ||
            document.visibilityState !== 'visible' || preference.matches || matchMedia('print').matches) continue;
        const frame = event.boundingClientRect;
        const fromBottom = frame.top > innerHeight * .48;
        const fromTop = frame.bottom < innerHeight * .54;
        if (!fromBottom && !fromTop) continue;
        const distance = (fromTop ? -1 : fromBottom ? 1 : way) * (innerWidth < 640 ? 16 : 23);
        for (const motion of el.getAnimations()) if (active.has(motion)) motion.cancel();
        const entry = el.animate([
          {transform: 'translateY(' + distance + 'px)', opacity: 0.55},
          {transform: 'translateY(0)', opacity: 1}
        ], {duration: 400, easing: 'cubic-bezier(.2,.65,.25,1)'});
        active.add(entry);
        entry.finished.then(() => active.delete(entry), () => active.delete(entry));
      }
    }, {rootMargin: '-12% 0px -10% 0px',threshold: 0});
    document.querySelectorAll('[data-reveal], #overview-map, .ky-route-visual').forEach(el => observer.observe(el));
    const finish = () => active.forEach(a => a.cancel());
    if (preference.addEventListener) preference.addEventListener('change', finish);
    addEventListener('beforeprint', finish);
  };

  function setupProfiles() {
    const inputs = [$('p-species'), $('p-season'), $('p-route')];
    const cards = [...document.querySelectorAll('.ky-profile')];
    const sample = (id) => d.profiles[inputs[0].value + '_' + inputs[1].value + '_' + id] || [];
    const peaks = id => {
      const row = sample(id), entries = row.filter(Boolean);
      if (!entries.length) return null;
      const max = Math.max(...entries.map(cell => cell[0]));
      const keys = row.flatMap((cell,i) => cell && cell[0] === max ? [i] : []);
      return {max, keys};
    };
    function report(id) {
      const p = peaks(id);
      return d.names[id] + (p ? '在 ' + p.keys.join('、') + ' 格达到 ' + fmt(p.max) + ' ' + d.units[inputs[0].value] : '没有可用观测');
    }
    function readCell(card) {
      const side = card.dataset.route, id = $(side+'-node').value;
      const hour = +$(side+'-hour').value, cell = sample(id)[hour];
      const symbol = inputs[0].value, unit = d.units[symbol], p = peaks(id);
      const start = d.names[id] + ' · ' + d.seasons[inputs[1].value] + '季 ' + hour + ' 格（原报时 ' + (hour+1) + '）';
      card.querySelector('.ky-cell').textContent = start + (cell ? '，'+d.labels[symbol]+' 中位数 '+fmt(cell[0])+' '+unit+'，来自 '+cell[1]+' 个有效日。' : '，没有可用数据。灰格不能按零浓度解释。');
      card.querySelector('.ky-peaks').textContent = p ? '这一行最高为 ' + fmt(p.max) + ' ' + unit + '，' +
        (p.keys.length > 1 ? '并列出现在 ' : '出现在 ') + p.keys.join('、') + ' 格。' +
        (cell && cell[0] !== p.max ? '所选时段比最高值低 '+fmt(p.max-cell[0])+' '+unit+'。' : '') :
        '仍保留本站在样带上的位置。可以换一站，或改选主分析的三项指标。';
    }
    const readings = {
      OX: '午后抬升可能受光化学生成和气团更替共同影响。遇到平顶时要保留全部并列峰时。',
      NO2: '对照清晨和傍晚，再看中午有没有回落。活动排放、空气混合与化学转化都能改变峰形。',
      SPM: '颗粒物可直接排出，也可在空气中形成。若连续多格同高，不能只挑一格解释为排放时刻。',
      PM25: '细颗粒物的站点覆盖较少。灰色行表示没有有效浓度，比较两条支线时应先查是否同样有数据。'
    };
    function update() {
      const [symbol, season, direction] = inputs.map(node => node.value);
      const caption = d.seasons[season]+'季 '+d.labels[symbol];
      $('profile-story').textContent = caption+' 的典型日曲线中，'+report('01')+'，'+report('12')+'。'+readings[symbol];
      for (const card of cards) {
        const side = card.dataset.route;
        card.hidden = direction !== 'both' && direction !== side;
        const isWest = side === 'northwest';
        const path = 'assets/evidence/profiles/'+symbol+'_'+side+'_'+season+'.png';
        const img = card.querySelector('img');
        if (img.getAttribute('src') !== path) img.src = path;
        card.querySelectorAll('.ky-enlarge,.ky-hi').forEach(a => a.href = path);
        card.querySelector('.ky-season-title').textContent = ' · '+caption;
        const route = isWest ? '熊谷、本庄至高崎' : '古河、小山至宇都宫';
        const stop = isWest ? '15' : '18';
        let read = '大宫以北经'+route+'。终点'+report(stop)+'。';
        if (!peaks(stop)) read += '这一图可先从共用主轴或其他有色行读起。';
        img.alt = caption+'，从小田原经大宫、'+route+'的逐小时浓度中位数。'+read;
        card.querySelector('.ky-read').textContent = read;
        readCell(card);
      }
    }
    inputs.forEach(i => i.addEventListener('change',update));
    cards.forEach(c => c.querySelectorAll('select').forEach(i => i.addEventListener('change',()=>readCell(c))));
    update();
  }

  function setupWind() {
    const inputs = [$('w-node'),$('w-season'),$('w-speed')];
    const area = $('wind-cells');
    const update = () => {
      const [station,season,speed]=inputs.map(i=>i.value);
      const label = d.names[station]+' · '+d.seasons[season]+'季，风速 '+inputs[2].selectedOptions[0].textContent+' 米/秒';
      const names = ['来自','有效小时','有效日期数','Ox（ppb）','NO₂（ppb）','SPM（µg/m³）','风速（米/秒）'];
      const items = [['N','北'],['E','东'],['S','南'],['W','西']].map(([code,name]) => {
        const record=d.wind[[station,season,speed,code].join('_')];
        const vals=record?record.map((v,i) => fmt(v)+(i===0 && v<30 ? '（样本少）':'')):['无记录','—','—','—','—','—'];
        return '<tr><th scope="row">'+name+'</th>'+vals.map(v=>'<td>'+v+'</td>').join('')+'</tr>';
      });
      area.innerHTML = '<div class="study-table-region ky-scientific" role="region" aria-label="四个来风方向的浓度，可横向滚动" tabindex="0"><table class="study-table"><caption>'+label+'</caption><thead><tr>'+names.map(t=>'<th scope="col">'+t+'</th>').join('')+'</tr></thead><tbody>'+items.join('')+'</tbody></table></div>';
    };
    inputs.forEach(i=>i.addEventListener('change',update));update();
    const cross=()=>{
      const s=$('wind-season'),dir=$('wind-direction');
      const joined = d.joined[s.value+'_'+dir.value];
      let msg = s.selectedOptions[0].textContent+' · '+dir.selectedOptions[0].textContent+'风。';
      if (!joined) msg+='没有两条支线都可配对的日期，无法判断谁较晚。';
      else {
        const [n,nw,ne,diff,q25,q75,later,earlier,ties]=joined;
        msg+='共 '+n+' 天，高崎方向较晚 '+later+' 天、较早 '+earlier+' 天、相同 '+ties+' 天。逐日峰时差的中位数为 '+signed(diff)+' 小时，中间一半在 '+signed(q25)+' 至 '+signed(q75)+' 小时之间。';
        if(n<10) msg+='这个条件下不足 10 天，个别日期就足以改变判断。';
      }
      $('shared-days').textContent=msg;
    };
    $('wind-picker').addEventListener('change',cross);cross();
  }

  const quiz = $('evidence-quiz');
  if (quiz) quiz.addEventListener('submit',event=>{
    event.preventDefault();
    quiz.querySelector('.ky-answer').textContent = ({
      degree:'还要区分形态和浓度。这里先把每一天单独标准化，没有使用达标阈值。',
      shape:'正确。2,448 个晚峰型站点日除以 3,998 个合格站点日，得到 61.2%。',
      cause:'这个比例描述曲线形态。要知道交通排放份额，还需要排放清单或来源解析。'
    })[new FormData(quiz).get('answer')];
  });
  if (d && $('p-species')) {setupProfiles();setupWind();}
  const plates=[...document.querySelectorAll('.ky-plate .ky-enlarge, #overview-map figure>a')];
  if(plates.length && typeof HTMLDialogElement!=='undefined' && HTMLDialogElement.prototype.showModal) {
    const dlg=document.createElement('dialog');
    dlg.className='ky-view';
    dlg.setAttribute('aria-labelledby','ky-view-title');
    dlg.innerHTML='<div class="ky-view-top"><strong id="ky-view-title"></strong><button type="button" aria-pressed="false">放大</button><a download>保存原图</a><button type="button" autofocus>关闭</button></div><div class="ky-view-box" tabindex="0" role="region" aria-label="科研图，放大后可以上下左右滚动"><img alt=""></div>';
    document.body.append(dlg);
    const [zoom,close]=dlg.querySelectorAll('button'), image=dlg.querySelector('img'), frame=dlg.querySelector('.ky-view-box');
    const expand=flag=>{
      zoom.textContent=flag?'适合窗口':'放大';
      zoom.setAttribute('aria-pressed',String(flag));
      image.classList.toggle('expanded',flag);
      frame.scrollLeft=0;frame.scrollTop=0;
    };
    zoom.addEventListener('click',()=>expand(!image.classList.contains('expanded')));
    close.addEventListener('click',()=>dlg.close());
    dlg.addEventListener('close',()=>image.removeAttribute('src'));
    for(const anchor of plates) {
      const fig=anchor.closest('figure');
      const open=e=>{
        if(e.altKey||e.metaKey||e.shiftKey||e.ctrlKey) return;
        e.preventDefault();
        const origin=anchor.querySelector('img');
        image.src=anchor.href;image.alt=origin.alt;
        image.style.setProperty('--native-size',Math.min(2400,Math.max(innerWidth*1.6,origin.naturalWidth||1600))+'px');
        $('ky-view-title').textContent=fig.querySelector('h3')?.textContent || '研究区测定局配对图';
        dlg.querySelector('a').href=anchor.href;
        expand(false);dlg.showModal();
      };
      anchor.setAttribute('aria-haspopup','dialog');anchor.addEventListener('click',open);
      const large=fig.querySelector('.ky-fig-links a');
      if (large) {large.setAttribute('aria-haspopup','dialog');large.addEventListener('click',open);}
    }
  }
  if (window.ResizeObserver) {
    const hints=new WeakMap();
    const resize=new ResizeObserver(entries=>entries.forEach(({target})=>{
      const hint=hints.get(target);
      if(hint)hint.hidden=!target.clientWidth||target.scrollWidth<=target.clientWidth+2;
    }));
    const watchTables=()=>{
      document.querySelectorAll('.study-table-region,.ky-scientific').forEach(el=>{
        if(hints.has(el))return;
        const hint=document.createElement('p');
        hint.className='ky-scroll-hint';hint.hidden=true;hint.textContent='左右滑动可读完整表格 →';
        el.before(hint);hints.set(el,hint);resize.observe(el);
      });
    };
    watchTables();
    for (const key of ['operations-comparison','wind-cells','station-table','paired-monitor-summary']) {
      const zone=$(key);if(!zone)continue;
      new MutationObserver(watchTables).observe(zone,{childList:true});
    }
  }
  observeMotion();
})();
