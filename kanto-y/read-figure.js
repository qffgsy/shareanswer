(() => {
  'use strict';
  const root = document.getElementById('read-both');
  if (!root) return;
  const data = JSON.parse(root.dataset.counts);
  const shape = root.querySelector('#read-shape');
  const combo = root.querySelector('#read-combo');
  const labels = ['Ox 午后缓峰型','Ox 午后强峰型','NO₂ 早峰型','NO₂ 晚峰型','SPM 上午偏高型','SPM 傍晚偏高型'];
  const names = ['Ox','NO₂','SPM'];
  const samples = [10152,3423,5717];
  const fmt = n => Number(n).toLocaleString('zh-CN');
  const set = (id,v) => { root.querySelector('#'+id).textContent = v; };
  const result = (a,b) => fmt(a)+' ÷ '+fmt(b)+' = '+(100*a/b).toFixed(1)+'%';
  function read() {
    const i=Number(shape.value), j=Number(combo.value);
    const [n,r,c]=data[i][j], name=names[Math.floor(i/2)], k='组合 '+(j+1);
    const left = data[i].map(a=>fmt(a[0])).join(' + ');
    const start = i - (i % 2);
    const right = [data[start][j][0],data[start+1][j][0]].map(fmt).join(' + ');
    set('given-shape','在 '+labels[i]+'里，有多少属于'+k+'？');
    set('given-combo','在'+k+' 的配对 '+name+' 曲线里，有多少是'+labels[i].slice(name.length+1)+'？');
    set('divide-shape',result(n,r));
    set('divide-combo',result(n,c));
    set('denominator','这一行合计 '+left+' = '+fmt(r)+'。这一列只加 '+name+' 的两类，'+right+' = '+fmt(c)+'。'+k+' 共 '+fmt(samples[j])+' 个站日，其中 '+fmt(samples[j]-c)+' 个没有可配对的 '+name+' 曲线。');
  }
  shape.addEventListener('change',read);
  combo.addEventListener('change',read);
  root.querySelector('.ky-recompute').hidden=false;
  read();
})();
