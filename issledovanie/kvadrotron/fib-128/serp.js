(()=>{
 'use strict';
 const {scene,bits}=FibTapes,{levels,move,place,scan,label,wrapRows}=FibShear;
 const $=id=>document.getElementById(id);
 const track=$('track'),slope=$('slope'),early=$('early'),scale=$('scale'),range=$('range'),plot=$('plot');
 const url=new URL(location.href),params=url.searchParams;
 scene.tracks.forEach((t,i)=>track.add(new Option(t.name,i)));
 track.value=params.has('t')&&scene.tracks[+params.get('t')]?+params.get('t'):27;
 let wrap=params.get('wrap')==='1';
 let level=params.has('s')&&levels.includes(+params.get('s')*4)?+params.get('s')*4:-668;
 let advance=!!(level%4)&&params.get('early')==='1',data,lanes,current,graph;
 const examples=['Исходная','Больше совпадений','Выбрано'].map(name=>{
  const row=document.createElement('div');
  row.className='example';
  row.innerHTML='<div class="caption"><strong>'+name+'</strong><b></b><span></span></div><div class="viewport"><canvas></canvas></div><div class="values"></div>';
  $('examples').append(row);
  return row;
 });
 function paint(row,d){
  const t=scene.tracks[+track.value],W=d.width,H=scene.height;
  const canvas=row.querySelector('canvas'),ctx=canvas.getContext('2d');
  const colors=['#445f70','#55d5fe','#ff89a9','#ffda76','#c8adff'];
  const [a,b]=wrap?wrapRows(lanes,d.s,d.early):lanes.map(l=>move(l,d.s,d.early));
  canvas.width=W*2;canvas.height=H*2;
  function cell(x,y,value,id,size){
   if(value<0)return;
   ctx.fillStyle=colors[value?id:0];ctx.fillRect(x,y,size,2);
  }
  for(let p=0;p<a.length;p++){
   const x=(p%W)*2,y=Math.floor(p/W)*2;
   if(!b)cell(x,y,a[p],t.id,2);
   else if(a[p]>=0&&b[p]>=0)cell(x,y,a[p]*2+b[p],[0,2,1,3][2*a[p]+b[p]],2);
   else{cell(x,y,a[p],1,1);cell(x+1,y,b[p],2,1)}
  }
  const box=canvas.parentElement,w=scene.width;
  const shared=Math.max(data.best.width,w,current.width<=2*w?current.width:0);
  const k=+scale.value||Math.max(1,Math.min(12,Math.floor(box.clientWidth/Math.max(W,shared))));
  canvas.style.width=W*k+'px';
  if(!+scale.value)box.scrollLeft=d.s<0?box.scrollWidth-box.clientWidth:0;
  row.querySelector('b').textContent=label(d.s)+(d.early?' · раньше':'');
  row.querySelector('.caption span').textContent=W+' × '+H+' · '+k+'×';
  canvas.setAttribute('aria-label',t.name+' · Серп '+label(d.s));
  row.querySelector('.values').innerHTML=d.n?
   '<span class="match">'+d.same+' из '+d.n+' совпадают</span><span class="contrast">'+d.different+' различий</span><span>По пять · '+d.five+'</span>':
   '<span>Нет вертикальных пар</span>';
 }
 function drawChart(){
  graph=data.rows.filter(d=>Math.abs(d.s)<=4*+range.value);
  const width=plot.width=Math.max(1,Math.round(plot.clientWidth*devicePixelRatio));
  const height=plot.height=Math.round(114*devicePixelRatio);
  const ctx=plot.getContext('2d'),max=Math.max(data.best.same,data.contrast.different,1);
  const dx=width/graph.length;
  ctx.fillStyle='#0e2230';ctx.fillRect(0,0,width,height);
  for(const [key,color] of [['different','#ff8da5'],['same','#90eacf']]){
   ctx.lineWidth=1.4*devicePixelRatio;ctx.strokeStyle=color;ctx.beginPath();
   graph.forEach((d,i)=>ctx.lineTo((i+.5)*dx,height-3-(height-9)*d[key]/max));
   ctx.stroke();
  }
  const index=graph.indexOf(current);
  if(index>=0){ctx.fillStyle='#ffda76';ctx.fillRect(Math.min(width-2,Math.floor((index+.5)*dx)),0,2,height)}
  $('start').textContent=label(graph[0].s);$('end').textContent=label(graph.at(-1).s);
  describe(current);
 }
 function describe(d){
  $('probe').textContent=label(d.s)+(d.early?' · раньше':'')+'　'+d.same+' совп. · '+d.different+' разл.';
 }
 function render(){
  $('wrap').setAttribute('aria-pressed',String(wrap));
  $('plainInfo').hidden=wrap;$('wrapInfo').hidden=!wrap;
  $('csv').href=wrap?'circle.csv':'serp.csv';
  $('csv').download=wrap?'fib-128-circle.csv':'fib-128-serp.csv';
  $('field').textContent=wrap?'По кругу с зеркалом ↗':'В поле с зеркалом ↗';
  slope.value=String(level/4);slope.setCustomValidity('');
  early.disabled=level%4===0;
  early.setAttribute('aria-pressed',String(advance));
  $('less').disabled=level===levels[0];$('more').disabled=level===levels.at(-1);
  current=data.rows.find(d=>d.s===level&&d.early===advance);
  for(const b of document.querySelectorAll('[data-s],[data-peak]')){
   const target=data[b.dataset.peak];
   b.setAttribute('aria-pressed',String(target?target===current:+b.dataset.s===level&&!advance));
   if(target)b.title='Серп '+label(target.s)+(target.early?' · Шаг раньше':'');
  }
  [data.base,data.best,current].forEach((d,i)=>paint(examples[i],d));
  const {offsets}=place(level,advance);
  const totals=lanes.map(l=>l.filter(v=>v===1).length+' ед. · '+l.filter(v=>v===0).length+' нул.').join('　/　');
  $('effect').textContent='Сдвиги рядов от верхнего　'+offsets.map(v=>v-offsets[0]).join('  /  ')+'　·　'+totals;
  const occupied=Array.from({length:scene.height},(_,y)=>lanes.some(l=>l.subarray(y*scene.width,(y+1)*scene.width).some(v=>v>=0)));
  const depth=occupied.lastIndexOf(true)-occupied.indexOf(true)+1;
  $('trim').hidden=depth===scene.height;
  $('trim').textContent='На сетке 6 рядов. Поле с зеркалом убирает пустые крайние ряды, поэтому там размер '+current.width+' × '+depth+'.';
  const {id,q,axis}=scene.tracks[+track.value],key=id+'-'+(id===1?'':axis+'-')+q;
  $('field').href='../spiral-1.html?v=332&triangles=joined&wide=four&historyZoom=4&compact=1&tapeField='+key+'.mirror.mirror&tapeJoin=1&tapeSlope='+level+(wrap?'&tapeWrap=1':'')+'&tapeEarly='+Number(advance)+'&bAxis='+axis+'#spiral/custom/1/128/both/127/'+bits;
  drawChart();
 }
 function choose(s,e=false){
  level=s;advance=!!(s%4)&&e;
  params.set('t',track.value);params.set('s',level/4);
  if(wrap)params.set('wrap','1');else params.delete('wrap');
  if(advance)params.set('early','1');else params.delete('early');
  history.replaceState(null,'',url);
  if(Math.abs(level)>4*+range.value)range.value=167;
  render();
 }
 function load(){
  lanes=scene.read(+track.value);data=scan(+track.value,wrap);
 }
 function input(){
  const text=slope.value.trim().replace('−','-').replace(',','.');
  const s=4*Number(text);
  if(!text||!levels.includes(s)){
   slope.setCustomValidity('От −167 до +167 с шагом 0,5. Также можно −0,25 и +0,25.');slope.reportValidity();return;
  }
  choose(s);
 }
 slope.oninput=()=>slope.setCustomValidity('');
 slope.onchange=input;
 slope.onkeydown=e=>{if(e.key==='Enter')slope.blur();if(e.key==='Escape')render()};
 $('less').onclick=()=>choose(levels[levels.indexOf(level)-1]);
 $('more').onclick=()=>choose(levels[levels.indexOf(level)+1]);
 early.onclick=()=>choose(level,!advance);
 $('wrap').onclick=()=>{wrap=!wrap;load();choose(level,advance)};
 track.onchange=()=>{load();choose(level,advance)};
 scale.onchange=render;range.onchange=drawChart;
 for(const b of document.querySelectorAll('[data-s]'))b.onclick=()=>choose(+b.dataset.s);
 for(const b of document.querySelectorAll('[data-peak]'))b.onclick=()=>{
  const d=data[b.dataset.peak];choose(d.s,d.early);
 };
 function at(e){
  const r=plot.getBoundingClientRect();
  return graph[Math.min(graph.length-1,Math.max(0,Math.floor((e.clientX-r.left)*graph.length/r.width)))];
 }
 plot.onpointermove=e=>describe(at(e));plot.onpointerleave=()=>describe(current);
 plot.onclick=e=>{const d=at(e);choose(d.s,d.early)};
 load();render();
 new ResizeObserver(render).observe($('examples').parentElement);
})();
