(()=>{
 'use strict';
 const $=id=>document.getElementById(id),all=s=>document.querySelectorAll(s);
 const a=$('first'),b=$('second'),x=$('x'),y=$('y'),screen=$('screens'),overview=$('overview');
 const params=new URL(location.href).searchParams;
 const num=(val,min,max,def=0)=>Number.isInteger(+val)&&+val>=min&&+val<=max?+val:def;
 const fmt=n=>n.toLocaleString('ru-RU'),color=['#57d4ff','#ff8da5','#c1a6ff','#ffda72','#83ebc4'];
 const titles=['I','II','XOR','AND','XNOR'],legend=['единицы I','единицы II','разные','обе 1','равные'];
 const kind=$('kind'),height=$('height'),zero=$('zero'),custom=$('custom');
 for(const [id,title] of Object.entries(TapeLab.kinds))kind.add(new Option(title,id));
 kind.value=Object.hasOwn(TapeLab.kinds,params.get('src'))?params.get('src'):'serp90';
 height.value=params.get('n')||64;zero.checked=params.get('zero')==='1';
 custom.value=params.get('bits')?.replaceAll('.','\n')||'1001100';
 function sourceParams(){return {kind:kind.value,n:+height.value,bottom:zero.checked,text:custom.value}}
 function updateForm(){
  const k=kind.value;
  $('sizes').hidden=['custom','serp-carpet','fib-word'].includes(k);
  $('heightBox').hidden=height.disabled=k==='custom';custom.hidden=k!=='custom';
  $('heightLabel').textContent=k==='serp-carpet'?'Порядок':k==='triangle'?'До числа':['serp-down','serp-rhomb'].includes(k)?'До середины':'Высота';
  for(const btn of all('[data-size]'))btn.setAttribute('aria-pressed',String(+btn.dataset.size===+height.value));
 }
 kind.onchange=()=>{
  height.value=kind.value==='serp-carpet'?3:kind.value==='fib-word'?12:kind.value===lab.input.kind?lab.input.n:
    ['serp-carpet','custom','fib-word'].includes(lab.input.kind)?64:lab.input.n;
  updateForm();if(!custom.hidden)custom.focus();else applySource();
 };
 height.oninput=updateForm;
 height.onchange=()=>{if(height.checkValidity())applySource()};
 zero.onchange=applySource;
 $('source').onsubmit=e=>{e.preventDefault();applySource()};
 for(const btn of all('[data-size]'))btn.onclick=()=>{height.value=btn.dataset.size;updateForm();applySource()};
 updateForm();
 let lab;
 try{lab=TapeLab.create(sourceParams())}catch(error){
  $('sourceError').textContent=error.message;lab=TapeLab;kind.value='serp90';height.value=64;zero.checked=false;updateForm();
 }
 let w=lab.width,h=lab.height,origin=0;
 const {tracks,copies,sourcePoint}=TapeLab;
 let isDefault=false;
 const copyOf=key=>['turn','mirror'].includes(params.get(key))?params.get(key):'';
 const copy={top:copyOf('top'),bottom:copyOf('bottom')};
 let bands,joined=params.get('tapeJoin')==='1';
 if(joined&&!copy.top&&!copy.bottom)copy.top='mirror';
 function applySource(){
  try{
   const next=TapeLab.create(sourceParams());
   $('sourceError').textContent='';
   motion.reset();lab=next;h=lab.height;w=lab.width;origin=start=0;drawings=[];
   configure(+slope.value);render();
  }catch(error){$('sourceError').textContent=error.message}
 }
 function configure(value){
  const {kind:k,n,bottom,rows,text}=lab.input;
  const title=k==='serp90'?'Серп 90':TapeLab.kinds[k];
  isDefault=k==='serp90'&&n===64&&!bottom;
  $('kindTitle').textContent=title;document.title=title+' · Наложение лент · Зеркалиус';
  $('dimensions').textContent='Строк в исходнике '+fmt(rows.length)+'　·　Кадров '+fmt(lab.count)+'　·　Лента '+fmt(w)+' × '+h;
  $('geometry').textContent='Спираль '+(h*2+1)+' × '+(h*2+1)+', центр ('+h+', '+h+'). Первая ширина '+2*h+' клеток, далее каждый кадр добавляет по столбцу. Слева кадр '+(lab.count-1)+', справа начало цикла. Координаты от нуля. Центр ленты ('+fmt((w-1)/2)+' и '+fmt((h-1)/2)+').';
  const path=[k,n,lab.count,'both',lab.count-1];
  if(k==='custom')path.push(text.replaceAll('\n','.'));
  if(bottom)path.push('bottom=0');
  $('cycle').href='../spiral-1.html?v=332&triangles=joined&wide=four&historyZoom=0.26&compact=1#spiral/'+path.join('/');
  $('cycle').hidden=k==='custom'?lab.count>524288||bottom&&rows.some(row=>row.length>Math.max(64,Math.ceil(Math.sqrt(text.replace(/\s/g,'').length)))):n>512;
  for(const [el,max] of [[x,w-1],[y,h-1]]){el.min=-max;el.max=max}
  slope.replaceChildren();
  for(const n of lab.slopes)slope.add(new Option(label(n),n));
  slope.value=lab.slopes.includes(value)?value:0;
  const max=lab.levels.at(-1);
  $('plot').width=lab.variants.length;
  $('csv').textContent='↓ Все '+fmt(lab.variants.length)+' · CSV';
  document.querySelector('.keys span').textContent=label(-max);
  document.querySelector('.keys span:last-child').textContent='+'+label(max);
  $('sweepInfo').textContent=h===1?'Одна строка, сдвиг по наклону равен нулю.':'В обоих направлениях проверяются ¼ и половинные шаги до '+label(max)+'. Для дробных наклонов учитываются оба положения «Шаг раньше». Всего вариантов '+fmt(lab.variants.length)+'.';
  $('matrix').hidden=!isDefault;document.querySelector('a[href="#matrix"]').hidden=!isDefault;
  scanKey=null;
 }
 for(const [i,t] of tracks.entries())for(const s of [a,b])s.add(new Option(t.name,i));
 a.value=num(params.get('a'),0,51);b.value=num(params.get('b')??4,0,51,4);
 for(const el of [x,y])el.value=num(params.get(el.id),+el.min,+el.max);
 let turn=params.get('turn')==='1',zoom=num(params.get('z')??2,0,8,2),start=num(params.get('at'),0,4*w+4*h);
 if(![0,1,2,4,8].includes(zoom))zoom=2;
 let lanes,drawings=[],visible=w,drag;
 const pressed=(el,v)=>el.setAttribute('aria-pressed',String(v));
 function save(){
  const url=new URL(location.href);
  for(const [key,v] of Object.entries({a:a.value,b:b.value,x:x.value,y:y.value,turn:+turn,s:slope.value,early:+early,z:zoom,at:start}))url.searchParams.set(key,v);
  const {kind,n,bottom,text}=lab.input;
  for(const [k,v] of Object.entries({v:'6',src:kind,n,zero:bottom?'1':'',bits:text.replaceAll('\n','.'),...copy,tapeJoin:joined?'1':''})){
   if(v)url.searchParams.set(k,v);else url.searchParams.delete(k);
  }
  motion.write(url.searchParams);
  history.replaceState(null,'',url);
 }
 // All five strips use the same source coordinate for a pointer and for
 // the paint operation, including the opposite end of a rotated copy.
 const pairs=Array.from({length:9},(_,key)=>{
  const u=Math.floor(key/3)-1,v=key%3-1,empty=u<0||v<0;
  return [u,v,empty?-1:u^v,empty?-1:u&v,empty?-1:1-(u^v)];
 });
 const swatch=document.createElement('canvas').getContext('2d');
 function rgba(c){
  swatch.fillStyle=c;swatch.fillRect(0,0,1,1);
  return new Uint32Array(swatch.getImageData(0,0,1,1).data.buffer)[0];
 }
 const palette=color.map(ink=>[0,rgba('#405561'),rgba(ink)]);
 function sampleAt(col,len,span){return col<len/2?Math.floor((col+.5)*span/len):span-1-Math.floor((len-col-.5)*span/len)}
 const motion=TapeMotion.mount($('motion'),()=>w,()=>show(true),()=>save());
 // Each displayed strip has its own fixed reference, including AND and XNOR.
 const diffs=pairs.map(a=>pairs.map(b=>a.map((v,i)=>v<0||b[i]<0?-1:v^b[i])));
 function valuesAt(at,band,x,y,offset){
  const [px,py]=sourcePoint(band,(x+w-offset)%w,y,w,h);
  const k=at(px,py);
  if(!motion.xor)return pairs[k];
  const fixed=band==='turn'?w-1-x:x;
  return diffs[k][at(fixed,py)];
 }
 function show(tick=false){
  const span=Math.max(1,overview.clientWidth);
  visible=zoom?Math.min(w,Math.max(1,Math.floor(span/zoom))):w;
  start=Math.max(0,Math.min(start,w-visible));
  bands=copies(copy.top,copy.bottom);
  if(bands.length===1)joined=false;
  pressed($('joinCopies'),joined);
  for(const b of all('[data-copy]'))pressed(b,copy[b.dataset.side]===b.dataset.copy);
  $('noCopies').disabled=bands.length===1;screen.classList.toggle('copied',bands.length>1);
  const pixels=zoom||visible<=8192?visible:2*Math.ceil(span/2),displayH=h*(zoom||1);
  screen.style.setProperty('--label-shift',(Number(!!copy.top)-Number(!!copy.bottom))*displayH/2+'px');
  $('xorNotice').hidden=!motion.xor;
  const offset=motion.offset;
  for(const [l,at] of lanes.entries()){
   const targets=drawings.slice(l*5,l*5+5);
   for(const bar of targets){
    const {c}=bar;
    if(c.width!==pixels||c.height!==h*bands.length){
     c.width=pixels;c.height=h*bands.length;
     bar.image=bar.ctx.createImageData(c.width,c.height);
     bar.data=new Uint32Array(bar.image.data.buffer);
    }
    c.style.height=displayH*bands.length+'px';
    c.parentElement.classList.toggle('fit',!zoom);
   }
   const buffers=targets.map(t=>t.data);
   let pos=0;
   for(const band of bands)for(let y=0;y<h;y++)for(let x=0;x<pixels;x++){
    const values=valuesAt(at,band,start+sampleAt(x,pixels,visible),y,offset);
    for(let i=0;i<5;i++)buffers[i][pos]=palette[i][1+values[i]];
    pos++;
   }
   for(const bar of targets){
    if(joined){
     const size=3*pixels*bands.length;
     if(bar.map?.length!==size)bar.map=new Int32Array(size);
     TapeMotion.joinCopies(bar.data,pixels,h,bands.length,1,bar.map);
    }
    bar.ctx.putImageData(bar.image,0,0);
   }
  }
  const cursor=overview.lastElementChild.style;
  const first=(start+w-offset)%w,end=(first+visible-1)%w;
  cursor.left=100*first/w+'%';cursor.width=100*Math.min(visible,w-first)/w+'%';
  const tail=$('cursorTail');
  tail.hidden=first+visible<=w;
  if(!tail.hidden)tail.style.width=100*(first+visible-w)/w+'%';
  $('range').textContent='x '+fmt(origin+first)+(end<first?' ↻ ':' – ')+fmt(origin+end);
  $('zoomLabel').textContent=zoom?'Масштаб ×'+zoom:'По ширине';
  for(const btn of all('[data-z]'))pressed(btn,+btn.dataset.z===zoom);
  if(tick!==true)save();
 }
 function drawMini(){
  const mini=overview.firstElementChild,cols=Math.min(w,Math.max(600,overview.clientWidth)),rows=Math.min(h,32);
  mini.width=cols;mini.height=rows*lanes.length;
  const g=mini.getContext('2d'),img=g.createImageData(cols,mini.height),data=new Uint32Array(img.data.buffer);
  let i=0;
  for(const at of lanes)for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
   data[i++]=palette[2][1+pairs[at(sampleAt(x,cols,w),sampleAt(y,rows,h))][2]];
  }
  g.putImageData(img,0,0);
 }
 function stats(list){
  $('counts').replaceChildren();
  list.forEach(({n,xor,and,xnor,x10},l)=>{
   const stat=document.createElement('div');stat.className='stat';
   if(list.length>1)stat.innerHTML='<b>Бит '+(l?'B':'A')+'</b>';
   for(const [name,v] of [['Общих клеток',n],['XOR',xor],['AND',and],['XNOR',xnor],['00',xnor-and],['01',xor-x10],['10',x10]]){
    const item=document.createElement('span');item.innerHTML=name+'<strong>'+fmt(v)+'</strong>';stat.append(item);
   }
   $('counts').append(stat);
  });
 }
 for(const b of all('[data-copy]'))b.onclick=()=>{
  const {side,copy:kind}=b.dataset;copy[side]=copy[side]===kind?'':kind;show();
 };
 $('joinCopies').onclick=()=>{
  joined=!joined;
  if(joined&&!copy.top&&!copy.bottom)copy.top='mirror';
  show();
 };
 $('noCopies').onclick=()=>{copy.top=copy.bottom='';show()};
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
  $('offset').textContent='Сдвиг низа '+fmt(lab.shift(s,h-1,early))+' кл.';
  const view=lab.project({first:+a.value,second:+b.value,dx:+x.value,dy:+y.value,turn},s,early);
  if(drawings.length&&zoom)start+=origin-view.min;
  w=view.span;origin=view.min;lanes=view.lanes;
  sweep();
  drawings=[];screen.replaceChildren();
  $('cell').textContent='Тяните ленты или выберите место на обзорной полосе XOR. Наведите на клетку для проверки битов.';
  lanes.forEach((_,l)=>{
   const lane=l?'B':'A';
   if(lanes.length>1){
    const title=document.createElement('h3');
    title.textContent='A+B · бит '+lane;screen.append(title);
   }
   titles.forEach((_,i)=>{
    const line=document.createElement('div'),name=document.createElement('div'),c=document.createElement('canvas');
    name.className='name';name.style.color=color[i];
    name.innerHTML=titles[i]+'<small>'+legend[i]+'</small>';
    c.height=h;c.dataset.lane=l;c.setAttribute('aria-label',titles[i]+' · '+legend[i]);
    line.className='strip';line.append(name,c);screen.append(line);
    c.dataset.strip=drawings.length;
    drawings.push({c,ctx:c.getContext('2d')});
   });
  });
  drawMini();show();
 }
 function inspect(e,c){
  const box=c.getBoundingClientRect(),x=Math.floor((e.clientX-box.left)*c.width/box.width),y=Math.floor((e.clientY-box.top)*c.height/box.height);
  if(x<0||x>=c.width||y<0||y>=c.height)return;
  const row=joined?TapeMotion.originalRow(drawings[c.dataset.strip].map,bands.length,x,y):y;
  if(row<0){$('cell').textContent='Пусто';return}
  const band=bands[Math.floor(row/h)];
  const [px,py]=sourcePoint(band,(start+sampleAt(x,c.width,visible)+w-motion.offset)%w,row%h,w,h);
  const values=valuesAt(lanes[c.dataset.lane],band,start+sampleAt(x,c.width,visible),row%h,motion.offset);
  $('cell').textContent=(band==='original'?'':band==='turn'?'180° · ':'Зеркало · ')+'x '+(px+origin)+'   y '+py+'　'+(lanes.length>1?(+c.dataset.lane?'B':'A')+'　':'')+values.map((v,i)=>titles[i]+' '+['·','0','1'][1+v]).join('　');
 }
 function move(e){
  if(drag&&drag.id===e.pointerId){
   const dx=e.clientX-drag.x;
   start=drag.overview?Math.round(((e.clientX-drag.left)*w/overview.clientWidth+motion.offset)%w-visible/2):drag.start-Math.round(dx*visible/overview.clientWidth);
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
 function reset(){motion.reset();turn=false;early=false;slope.value=0;start=0;origin=0;x.value=y.value=0;render()}
 for(const btn of all('[data-pair]'))btn.onclick=()=>{[a.value,b.value]=btn.dataset.pair.split(',');reset()};
 $('turn').onclick=()=>{turn=!turn;render()};$('reset').onclick=()=>{copy.top=copy.bottom='';reset()};
 $('link').onclick=async()=>{
  try{await navigator.clipboard.writeText(location.href);$('link').textContent='Скопировано';setTimeout(()=>$('link').textContent='Ссылка',1500)}
  catch{prompt('Ссылка на выбранные ленты',location.href)}
 };
 const slope=$('slope'),label=SpiralEdges.label;
 let early=params.get('early')==='1',by='and',page=0,scanKey,results,ranked;
 const pageSize=10,plot=$('plot');
 const name=d=>label(d.s)+(d.e?' · раньше':'');
 const drop=d=>lab.shift(d.s,h-1,d.e);
 function take(d){
  slope.value=d.s;early=d.e;render();$('slopes').scrollIntoView({block:'start'});
 }
 function choose(d){
  const btn=document.createElement('button');btn.textContent=label(d.s);
  btn.title='Показать '+name(d);btn.onclick=()=>take(d);return btn;
 }
 function run(job,current,finish,progress){
  function batch(){
   if(!current())return;
   const until=performance.now()+12;
   let item;
   do{
    item=job.next();
    if(item.done){finish(item.value);return}
   }while(performance.now()<until);
   progress?.(item.value);
   setTimeout(batch,0);
  }
  batch();
 }
 let measureId=0,seq=0;
 function sweep(){
  const s=+slope.value;
  const args={first:+a.value,second:+b.value,dx:+x.value,dy:+y.value,turn};
  const key=JSON.stringify(args);
  if(key!==scanKey){
   scanKey=key;page=0;results=null;
   const id=++seq;
   $('report').hidden=true;$('progress').textContent='Расчёт наклонов…';
   run(lab.calculate(args),()=>seq===id,rows=>{
    results=rows;rank();$('report').hidden=false;$('progress').textContent='';plotResults();
   },fraction=>{$('progress').textContent='Расчёт наклонов · '+Math.floor(fraction*100)+'%'});
  }else if(results)plotResults();
  const token=++measureId;
  if(results&&lanes.length===1){stats([results.find(d=>d.s===s&&d.e===early)]);return}
  $('counts').textContent='Подсчёт битов…';
  run(lab.calculate(args,[{s,e:early}],true),()=>token===measureId,stats);
 }
 function plotResults(){
  const s=+slope.value;
  const active=results.findIndex(d=>d.s===s&&d.e===early);
  const metric=by==='s'?'and':by;
  const max=results.reduce((best,d)=>best[metric]<d[metric]?d:best);
  const baseline=results.find(d=>!d.s);
  $('finding').hidden=!(isDefault&&+a.value===0&&+b.value===4&&!turn&&!+x.value&&!+y.value);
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
  const lines=[['Источник','Размер','Низ нулями','I','II','X','Y','180°','Серп','Шаг раньше','Сдвиг низа','Общих','XOR','AND','XNOR','00'],
   ...results.map(d=>[TapeLab.kinds[lab.input.kind],lab.input.n,+lab.input.bottom,tracks[a.value].name,tracks[b.value].name,x.value,y.value,+turn,String(d.s/4).replace('.',','),+d.e,drop(d),d.n,d.xor,d.and,d.xnor,d.xnor-d.and])];
  const link=document.createElement('a');link.download=lab.input.kind+'-'+lab.input.n+'-'+a.value+'-'+b.value+'.csv';
  link.href=URL.createObjectURL(new Blob(['\ufeff'+lines.map(row=>row.join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
 };
 slope.onchange=render;
 $('minus').onclick=()=>{slope.selectedIndex--;render()};
 $('plus').onclick=()=>{slope.selectedIndex++;render()};
 $('early').onclick=()=>{early=!early;render()};
 configure(+params.get("s"));
 render();new ResizeObserver(show).observe(overview);
})();
