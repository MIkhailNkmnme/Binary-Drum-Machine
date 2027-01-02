(()=>{
 'use strict';
 const {height:h,tracks,compare}=TapeLab;
 let w=TapeLab.width,origin=0;
 const $=id=>document.getElementById(id),all=s=>document.querySelectorAll(s);
 const a=$('first'),b=$('second'),x=$('x'),y=$('y'),screen=$('screens'),overview=$('overview');
 const params=new URL(location.href).searchParams;
 const num=(val,min,max,def=0)=>Number.isInteger(+val)&&+val>=min&&+val<=max?+val:def;
 const fmt=n=>n.toLocaleString('ru-RU'),color=['#57d4ff','#ff8da5','#c1a6ff','#ffda72','#83ebc4'];
 const titles=['I','II','XOR','AND','XNOR'],legend=['единицы I','единицы II','разные','обе 1','равные'];
 for(const [i,t] of tracks.entries())for(const s of [a,b])s.add(new Option(t.name,i));
 a.value=num(params.get('a'),0,51);b.value=num(params.get('b')??4,0,51,4);
 for(const el of [x,y])el.value=num(params.get(el.id),+el.min,+el.max);
 let turn=params.get('turn')==='1',zoom=num(params.get('z')??2,0,8,2),start=num(params.get('at'),0,4*w);
 if(![0,1,2,4,8].includes(zoom))zoom=2;
 let lanes,drawings=[],visible=w,drag;
 const pressed=(el,v)=>el.setAttribute('aria-pressed',String(v));
 function save(){
  const url=new URL(location.href);
  for(const [key,v] of Object.entries({a:a.value,b:b.value,x:x.value,y:y.value,turn:+turn,s:slope.value,early:+early,z:zoom,at:start}))url.searchParams.set(key,v);
  history.replaceState(null,'',url);
 }
 function picture(values,ink){
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const ctx=c.getContext('2d'),img=ctx.createImageData(w,h),data=new Uint32Array(img.data.buffer);
  const pal=['#405561',ink].map(s=>{ctx.fillStyle=s;ctx.fillRect(0,0,1,1);return new Uint32Array(ctx.getImageData(0,0,1,1).data.buffer)[0]});
  for(let i=0;i<values.length;i++)if(values[i]>=0)data[i]=pal[values[i]];
  ctx.putImageData(img,0,0);return c;
 }
 function show(){
  const span=overview.clientWidth;
  visible=zoom?Math.min(w,Math.max(1,Math.floor(span/zoom))):w;
  start=Math.max(0,Math.min(start,w-visible));
  for(const {c,img} of drawings){
   if(c.width!==visible)c.width=visible;
   c.style.height=(zoom?h*zoom:32)+'px';
   c.parentElement.classList.toggle('fit',!zoom);
   const ctx=c.getContext('2d');ctx.clearRect(0,0,visible,h);
   ctx.drawImage(img,start,0,visible,h,0,0,visible,h);
  }
  const cursor=overview.lastElementChild.style;
  cursor.left=100*start/w+'%';cursor.width=100*visible/w+'%';
  $('range').textContent='x '+fmt(origin+start)+' – '+fmt(origin+start+visible-1);
  for(const btn of all('[data-z]'))pressed(btn,+btn.dataset.z===zoom);
  save();
 }
 function render(){
  drag=null;
  for(const el of [x,y])el.value=Math.min(+el.max,Math.max(+el.min,Math.trunc(+el.value)||0));
  for(const btn of all('[data-nudge]')){
   const el=$(btn.dataset.axis);btn.disabled=+el.value===(+btn.dataset.nudge>0?+el.max:+el.min);
  }
  pressed($('turn'),turn);
  for(const btn of all('[data-pair]'))pressed(btn,btn.dataset.pair===a.value+','+b.value);
  const s=+slope.value;
  if(s%4===0)early=false;
  $('early').disabled=s%4===0;pressed($('early'),early);
  $('minus').disabled=slope.selectedIndex===0;
  $('plus').disabled=slope.selectedIndex===slopes.length-1;
  $('offset').textContent='Сдвиг низа '+fmt(shift(s,h-1,early))+' кл.';
  lanes=compare(+a.value,+b.value,+x.value,+y.value,turn,s,early,true);
  // Keep the same cell on screen when extending the field to the left.
  if(drawings.length&&zoom)start+=origin-lanes[0].min;
  w=lanes[0].span;origin=lanes[0].min;
  sweep();
  drawings=[];screen.replaceChildren();$('counts').replaceChildren();
  $('cell').textContent='Тяните ленты или выберите место на обзорной полосе XOR. Наведите на клетку для проверки битов.';
  lanes.forEach(({rows,pairs},l)=>{
   const lane=l?'B':'A';
   if(lanes.length>1){
    const title=document.createElement('h3');
    title.textContent='A+B · бит '+lane;screen.append(title);
   }
   rows.forEach((values,i)=>{
    const line=document.createElement('div'),name=document.createElement('div'),c=document.createElement('canvas');
    name.className='name';name.style.color=color[i];
    name.innerHTML=titles[i]+'<small>'+legend[i]+'</small>';
    c.height=h;c.dataset.lane=l;c.setAttribute('aria-label',titles[i]+' · '+legend[i]);
    line.className='strip';line.append(name,c);screen.append(line);
    drawings.push({c,img:picture(values,color[i])});
   });
   const stat=document.createElement('div');stat.className='stat';
   const [p,q,r,s]=pairs;
   if(lanes.length>1)stat.innerHTML='<b>Бит '+lane+'</b>';
   for(const [name,n] of [['Общих клеток',p+q+r+s],['XOR',q+r],['AND',s],['XNOR',p+s],['00',p],['01',q],['10',r]]){
    const item=document.createElement('span');item.innerHTML=name+'<strong>'+fmt(n)+'</strong>';stat.append(item);
   }
   $('counts').append(stat);
  });
  const mini=overview.firstElementChild;mini.width=w;mini.height=h*lanes.length;
  lanes.forEach((_,l)=>mini.getContext('2d').drawImage(drawings[l*5+2].img,0,l*h));
  show();
 }
 function inspect(e,c){
  const box=c.getBoundingClientRect(),px=start+Math.floor((e.clientX-box.left)*visible/box.width),py=Math.floor((e.clientY-box.top)*h/box.height);
  if(px<0||px>=w||py<0||py>=h)return;
  const row=lanes[c.dataset.lane].rows;
  $('cell').textContent='x '+(px+origin)+'   y '+py+'　'+(lanes.length>1?(+c.dataset.lane?'B':'A')+'　':'')+row.map((cells,i)=>titles[i]+' '+['·','0','1'][cells[py*w+px]+1]).join('　');
 }
 function move(e){
  if(drag&&drag.id===e.pointerId){
   const dx=e.clientX-drag.x;
   start=drag.overview?Math.round((e.clientX-drag.left)*w/overview.clientWidth-visible/2):drag.start-Math.round(dx*visible/overview.clientWidth);
   show();
  }
  if(e.target.matches('.strip canvas'))inspect(e,e.target);
 }
 for(const el of [screen,overview]){
  el.onpointerdown=e=>{
   if(e.button||el===screen&&!e.target.matches('canvas'))return;
   drag={id:e.pointerId,start,x:e.clientX,left:overview.getBoundingClientRect().left,overview:el===overview};
   e.target.setPointerCapture(e.pointerId);move(e);
  };
  el.onpointermove=move;
  el.onlostpointercapture=el.onpointercancel=el.onpointerup=()=>{drag=null};
 }
 for(const el of [a,b,x,y])el.onchange=render;
 for(const btn of all('[data-nudge]'))btn.onclick=()=>{
  const el=$(btn.dataset.axis);el.value=+el.value+(+btn.dataset.nudge);render();
 };
 for(const btn of all('[data-z]'))btn.onclick=()=>{zoom=+btn.dataset.z;show()};
 function reset(){turn=false;early=false;slope.value=0;start=0;origin=0;x.value=y.value=0;render()}
 for(const btn of all('[data-pair]'))btn.onclick=()=>{[a.value,b.value]=btn.dataset.pair.split(',');reset()};
 $('turn').onclick=()=>{turn=!turn;render()};$('reset').onclick=reset;
 $('link').onclick=async()=>{
  try{await navigator.clipboard.writeText(location.href);$('link').textContent='Скопировано';setTimeout(()=>$('link').textContent='Ссылка',1500)}
  catch{prompt('Ссылка на выбранные ленты',location.href)}
 };
 const slope=$('slope'),{levels,scan,shift}=TapeLab,label=SpiralEdges.label;
 const slopes=[...levels.slice(1).reverse().map(n=>-n),...levels];
 for(const n of slopes)slope.add(new Option(label(n),n));
 slope.value=slopes.includes(+params.get('s'))?+params.get('s'):0;
 let early=params.get('early')==='1',by='and',page=0,scanKey,results,ranked;
 const pageSize=10,plot=$('plot');
 const name=d=>label(d.s)+(d.e?' · раньше':'');
 const drop=d=>shift(d.s,h-1,d.e);
 function take(d){
  slope.value=d.s;early=d.e;render();$('slopes').scrollIntoView({block:'start'});
 }
 function choose(d){
  const btn=document.createElement('button');btn.textContent=label(d.s);
  btn.title='Показать '+name(d);btn.onclick=()=>take(d);return btn;
 }
 function sweep(){
  const s=+slope.value;
  const args={first:+a.value,second:+b.value,dx:+x.value,dy:+y.value,turn};
  const key=JSON.stringify(args);
  if(key!==scanKey){
   results=scan(args);scanKey=key;page=0;
   rank();
  }
  const active=results.findIndex(d=>d.s===s&&d.e===early);
  const metric=by==='s'?'and':by;
  const max=results.reduce((best,d)=>best[metric]<d[metric]?d:best);
  const baseline=results.find(d=>!d.s);
  $('finding').hidden=!(+a.value===0&&+b.value===4&&!turn&&!+x.value&&!+y.value);
  $('peak').replaceChildren('Максимум '+metric.toUpperCase()+' при наклоне ',choose(max),
    (max.e?' с ранним шагом':'')+' · '+fmt(max[metric])+' из '+fmt(max.n)+'. Без наклона '+fmt(baseline[metric])+' из '+fmt(baseline.n)+'.');
  const g=plot.getContext('2d'),ink={and:color[3],xor:color[2],xnor:color[4]}[metric];
  g.clearRect(0,0,plot.width,plot.height);g.fillStyle=ink;
  results.forEach((d,i)=>{
   const bar=Math.round(110*d[metric]/Math.max(1,max[metric]));
   g.fillRect(i,118-bar,1,bar);
  });
  g.fillStyle='#fff';g.fillRect(active,0,1,118);
  const hint=d=>{$('probe').textContent=name(d)+' · '+metric.toUpperCase()+' '+fmt(d[metric])};
  hint(results[active]);
  const hit=e=>results[Math.max(0,Math.min(results.length-1,Math.floor(e.offsetX*results.length/plot.clientWidth)))];
  plot.onpointermove=e=>hint(hit(e));plot.onpointerleave=()=>hint(results[active]);
  plot.onclick=e=>take(hit(e));
  $('locate').onclick=()=>{page=Math.floor(ranked.indexOf(results[active])/pageSize);table()};
  table();
 }
 function rank(){
  ranked=results.slice();
  if(by!=='s')ranked.sort((a,b)=>b[by]-a[by]||b.n-a.n||Math.abs(a.s)-Math.abs(b.s));
  for(const btn of all('[data-by]'))pressed(btn,btn.dataset.by===by);
 }
 function table(){
  const from=page*pageSize,end=Math.min(ranked.length,from+pageSize);
  $('ranks').replaceChildren();$('pages').textContent=(from+1)+'–'+end+' / '+ranked.length;
  $('prev').disabled=!from;$('next').disabled=end===ranked.length;
  for(const d of ranked.slice(from,end)){
   const tr=$('ranks').insertRow();
   tr.classList.toggle('active',d.s===+slope.value&&d.e===early);
   tr.insertCell().append(choose(d));
   tr.insertCell().textContent=d.s%4?d.e?'да':'нет':'—';
   tr.insertCell().textContent=fmt(drop(d));
   for(const field of ['n','xor','and','xnor']){
    const cell=tr.insertCell();cell.textContent=fmt(d[field]);
    if(by===field)cell.className='best';
   }
   tr.insertCell().textContent=fmt(d.xnor-d.and);
  }
 }
 for(const btn of all('[data-by]'))btn.onclick=()=>{by=btn.dataset.by;page=0;rank();sweep()};
 $('prev').onclick=()=>{page--;table()};$('next').onclick=()=>{page++;table()};
 $('csv').onclick=()=>{
  const lines=[['I','II','X','Y','180°','Серп','Шаг раньше','Сдвиг низа','Общих','XOR','AND','XNOR','00'],
   ...results.map(d=>[tracks[a.value].name,tracks[b.value].name,x.value,y.value,+turn,String(d.s/4).replace('.',','),+d.e,drop(d),d.n,d.xor,d.and,d.xnor,d.xnor-d.and])];
  const link=document.createElement('a');link.download='serp-90-64-'+a.value+'-'+b.value+'.csv';
  link.href=URL.createObjectURL(new Blob(['\ufeff'+lines.map(row=>row.join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
 };
 slope.onchange=render;
 $('minus').onclick=()=>{slope.selectedIndex--;render()};
 $('plus').onclick=()=>{slope.selectedIndex++;render()};
 $('early').onclick=()=>{early=!early;render()};
 render();new ResizeObserver(show).observe(overview);
})();
