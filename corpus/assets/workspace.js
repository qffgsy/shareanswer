(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const guide = $('quickGuide');
  const guideToggle = $('guideToggle');
  const deck = window.CORPUS_WORKSPACE_GUIDE;
  const mobile = window.matchMedia('(max-width: 780px)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const search = $('query');
  const scope = $('searchScope');
  const filterIds = ['stage','volume','genre','collection','examCategory'];
  const viewed = new URLSearchParams(location.search);
  const toggles = {annotatedOnly: 'annotated',fuzzySearch: 'fuzzy',includeExternal: 'external'};

  function runSearch() {
    search.dispatchEvent(new Event('input',{bubbles:true}));
    if (mobile.matches) $('results').scrollIntoView({block:'start',behavior:reducedMotion.matches?'auto':'smooth'});
  }

  function setAvailable(id,value) {
    const select = $(id);
    if ([...select.options].some(option=>option.value===value)) select.value = value;
  }

  // Restore published links after the original reader initializes its controls.
  if (['scope','annotated','fuzzy','external',...filterIds].some(key=>viewed.has(key))) {
    setAvailable('searchScope',viewed.get('scope'));
    if (viewed.has('stage')) {
      setAvailable('stage',viewed.get('stage'));
      $('stage').dispatchEvent(new Event('change',{bubbles:true}));
    }
    for (const id of filterIds.filter(id=>id!=='stage')) {
      if (viewed.has(id)) setAvailable(id,viewed.get(id));
    }
    for (const [id,param] of Object.entries(toggles)) {
      if (viewed.has(param)) $(id).checked = viewed.get(param)==='1';
    }
    search.dispatchEvent(new Event('input',{bubbles:true}));
    const preferred = viewed.get('document');
    if (preferred) [...$('list').querySelectorAll('button[data-id]')].find(button=>button.dataset.id===preferred)?.click();
  }

  function updateActiveFilters() {
    const count = filterIds.filter(id=>Boolean($(id).value)).length + Number($('annotatedOnly').checked);
    $('filterCount').textContent = count ? '已选 '+count+' 项' : '';
  }
  $('searchWorkbench').addEventListener('change',updateActiveFilters);
  $('searchWorkbench').addEventListener('click',updateActiveFilters);
  updateActiveFilters();

  $('workspaceSearch').addEventListener('submit',event=>{
    event.preventDefault();
    runSearch();
  });
  $('list').addEventListener('click',event=>{
    if (!mobile.matches || !event.target.closest('button[data-id]')) return;
    $('title').focus({preventScroll:true});
    $('reading').scrollIntoView({block:'start',behavior:reducedMotion.matches?'auto':'smooth'});
  });

  $('shareSearch').addEventListener('click',async ()=>{
    const url = new URL(location.href);
    url.hash = '';
    url.search = '';
    if (search.value.trim()) url.searchParams.set('q',search.value.trim());
    if (scope.value!=='reverse') url.searchParams.set('scope',scope.value);
    for (const id of filterIds) if ($(id).value) url.searchParams.set(id,$(id).value);
    for (const [id,param] of Object.entries(toggles)) {
      if ($(id).checked !== (id!=='annotatedOnly')) url.searchParams.set(param,$(id).checked?'1':'0');
    }
    const active = $('list').querySelector('button.active');
    if (active) url.searchParams.set('document',active.dataset.id);
    const status = $('shareMessage');
    try {
      await navigator.clipboard.writeText(url.href);
      status.textContent = '已复制检索链接。';
      $('shareSearch').textContent = '已复制检索链接';
      window.setTimeout(()=>{$('shareSearch').textContent='复制检索链接';},2000);
    } catch {
      const field = document.createElement('input');
      field.type='url';
      field.readOnly=true;
      field.value=url.href;
      field.setAttribute('aria-label','检索链接');
      status.classList.remove('visually-hidden');
      status.replaceChildren(field);
      field.select();
    }
  });

  if (!deck?.steps?.length) {
    guideToggle.hidden = true;
    return;
  }
  const links = [
    {query:'先天下之忧而忧',scope:'text',cta:'试搜原文'},
    {query:'表推测语气的虚词',scope:'reverse',cta:'试做反向检索'},
    {href:'./?document=WY041#reading',cta:'打开《师说》'},
    {href:'research.html?view=poem&q='+encodeURIComponent('使动'),cta:'查看活用复核'},
  ];
  const tabs = deck.steps.map((step,index)=>{
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.id = 'guideStep'+(index+1);
    tab.setAttribute('role','tab');
    tab.setAttribute('aria-controls','guidePanel');
    tab.textContent = step.label;
    tab.addEventListener('click',()=>select(index));
    $('guideSteps').append(tab);
    return tab;
  });
  let current = 0;
  function select(index, moveFocus=false) {
    if (index<0 || index>=tabs.length) return;
    current=index;
    for (const [i,tab] of tabs.entries()) {
      tab.tabIndex=i===index?0:-1;
      tab.setAttribute('aria-selected',String(i===index));
    }
    const step = deck.steps[index];
    const link = links[index];
    $('guidePanel').setAttribute('aria-labelledby',tabs[index].id);
    $('guideHeading').textContent=step.label;
    $('guideDetail').textContent=step.detail;
    $('guideAction').href=link.href??'#query';
    $('guideAction').textContent=link.cta;
    $('guidePrev').disabled=index===0;
    $('guideNext').disabled=index===tabs.length-1;
    if (moveFocus) tabs[index].focus();
  }
  $('guideAction').addEventListener('click',event=>{
    const link=links[current];
    if (!link.query) return;
    event.preventDefault();
    scope.value=link.scope;
    search.value=link.query;
    runSearch();
    if (!mobile.matches) search.focus();
  });
  guideToggle.addEventListener('click',()=>{
    guide.hidden=!guide.hidden;
    guideToggle.setAttribute('aria-expanded',String(!guide.hidden));
    if (!guide.hidden) select(current,true);
  });
  guide.addEventListener('keydown',event=>{
    if (event.key==='Escape') {
      guide.hidden=true;
      guideToggle.setAttribute('aria-expanded','false');
      guideToggle.focus();
    }
  });
  $('guideSteps').addEventListener('keydown',event=>{
    const key=event.key;
    if (!['ArrowRight','ArrowLeft','ArrowUp','ArrowDown','Home','End'].includes(key)) return;
    event.preventDefault();
    const next=key==='Home'?0:key==='End'?tabs.length-1:
      (current+(key==='ArrowRight'||key==='ArrowDown'?1:-1)+tabs.length)%tabs.length;
    select(next,true);
  });
  $('guidePrev').addEventListener('click',()=>select(current-1));
  $('guideNext').addEventListener('click',()=>select(current+1));
  select(0);
})();
