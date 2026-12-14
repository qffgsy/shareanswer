(() => {
  'use strict';
  const form = document.getElementById('filters');
  const book = document.getElementById('book');
  const type = document.getElementById('criterion');
  const live = document.getElementById('matched');
  const words = Array.from(document.querySelectorAll('#examples details'));
  const filter = () => {
    let count = 0;
    for (const row of words) {
      row.hidden = Boolean((book.value && row.dataset.book !== book.value) ||
        (type.value && type.value !== row.dataset.change && type.value !== row.dataset.state));
      if (!row.hidden) count++;
    }
    live.textContent = count ? '显示 ' + count + ' 处' : '没有符合条件的词例';
  };
  function reveal() {
    const id = location.hash.slice(1);
    if (!/^(word-[0-9]{2}|P[0-9]{2})$/.test(id)) return;
    const target = document.getElementById(id);
    if (!target) return;
    if (target.hidden) {
      book.value = type.value = '';
      filter();
    }
    target.open = true;
    requestAnimationFrame(() => {
      target.querySelector('summary').focus({preventScroll:true});
      target.scrollIntoView({block:'start'});
    });
  }
  form.hidden = false;
  form.addEventListener('change', filter);
  form.addEventListener('reset', () => requestAnimationFrame(filter));
  window.addEventListener('hashchange', reveal);
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (a && a.hash && a.hash === location.hash) reveal();
  });
  window.addEventListener('pageshow', filter);
  filter();
  reveal();
})();
