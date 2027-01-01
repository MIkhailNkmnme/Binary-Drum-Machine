'use strict';
// The shift chooses which bits travel. The construction clock only reveals slots.
function mountSpiralConstruction({rows,spiral,large,blue,pink,gold,violet,grey,pairColor}){
 const el=name=>document.getElementById('walk-'+name);
 const box=document.getElementById('walk'),source=el('source'),shift=el('shift'),only=el('mirror');
 const range=el('range'),count=el('count'),play=el('play'),unit=el('unit'),delay=el('delay');
 const boards=['a','b','ab','xor'].map(name=>el(name).getContext('2d'));
 const params=new URLSearchParams(location.search);
 const clamp=(value,max)=>Math.max(0,Math.min(max,Math.trunc(+value)||0));
 const fmt=n=>n.toLocaleString('ru-RU');
 let snapshot,lines,stream,starts,n,model,placed=0,s=0,timer,legs,rings,radius,feed;
 if(params.get('source')==='current'){
  try{
   const data=JSON.parse(sessionStorage.getItem('kvadrotron:build:v1'));
   const length=data.rows.join('').length;
   if(data.state[0]==='may-frame'){
    const {columns}=SpiralFrame.decode(data.state[5]);
    data.columns=data.state.includes('bottom=0')?columns.concat(columns.slice(0,-1).reverse()):columns;
   }
   if(data.rows.every(row=>/^[01]*$/.test(row))&&data.state[2]>0&&data.state[2]<=length&&
      data.offsets.length===data.rows.length&&data.width>0&&data.gap>0){
    snapshot=data;
    if(data.state[2]<length)source.add(new Option('Выбрано · '+fmt(data.state[2])+' из '+fmt(length),'limited'),0);
    source.add(new Option('Текущий кадр','current'),0);
    source.value=params.get('limited')==='1'&&data.state[2]<length?'limited':'current';
   }
  }catch{}
  if(!snapshot){
   document.querySelector('.walk-intro').textContent='Кадр доступен только в исходной вкладке построения. Откройте «По шагам» из Спирали ещё раз. Сейчас показан пример на 28 битах.';
  }
 }else if(['7','8','16','64','512'].includes(params.get('rows')))source.value=params.get('rows');
 const current=()=>source.value==='current'||source.value==='limited';
 const keep=el('square');
 keep.checked=params.get('square')==='1';
 function link(url){return SpiralLayout.plan(n,keep.checked).write(SpiralAxis.write(url,axis.id))}
 function remember(){
  const url=link(new URL(location.href));
  const set=(key,value)=>value?url.searchParams.set(key,value):url.searchParams.delete(key);
  set('source',current()?'current':'');
  set('limited',source.value==='limited'?'1':'');
  set('rows',current()||source.value==='7'?'':source.value);
  set('shift',current()?String(s):s);
  set('motion',only.checked?'mirror':current()?'both':'');
  url.searchParams.set('built',placed);
  history.replaceState(history.state,'',url);
 }
 let axis=SpiralAxis.get(params.get('bAxis')),reflect;
 const pressAxis=SpiralAxis.buttons(el('axes'),id=>{
  axis=SpiralAxis.get(id);
  remember();setGeometry();
  updateLink();render(placed);
 },true);
 function setGeometry(){
  // The examples elsewhere on this page always use the original diagonal.
  model=!keep.checked&&axis.id==='diag'&&!current()&&n===131328?large:spiral(n,stream,axis.id,keep.checked);
  reflect=SpiralAxis.map(model.side,axis.id);
  el('verb').textContent=model.capacity<n?'Прочитано':'Уложено';
  const dim=model.side+' × '+model.side;
  el('size').textContent=(current()?snapshot.title.replace('Источник · ','')+' · ':'Поле ')+dim;
  // Keep a boundary at the end of each pass, including a partial last one.
  legs=[0];rings=[0];
  for(let base=0;base<n;base+=model.capacity){
   const end=Math.min(n,base+model.capacity);
   legs.push(base+1);rings.push(base+1);
   for(let leg=0;legs.at(-1)<end;leg++)legs.push(Math.min(end,legs.at(-1)+1+Math.floor(leg/2)));
   for(let side=3;rings.at(-1)<end;side+=2)rings.push(Math.min(end,base+side*side));
  }
  pressAxis(axis.id);
  if(el('first-step'))el('first-step').textContent='От центра A идёт вверх, B — '+axis.first+'.';
  raster=null;
 }
 function choose(initial=false){
  stop();
  lines=current()?snapshot.rows:rows.slice(0,+source.value);
  stream=lines.join('');
  starts=[];
  let index=0;
  for(const row of lines){starts.push(index);index+=row.length}
  n=source.value==='limited'?snapshot.state[2]:stream.length;
  setGeometry();
  count.max=range.max=String(n);
  shift.max=n-1;
  el('total').textContent=fmt(n);
  only.checked=initial&&params.has('motion')?params.get('motion')==='mirror':current()&&snapshot.state[3]==='mirror';
  shift.value=initial&&params.has('shift')?clamp(params.get('shift'),n-1):current()?snapshot.state[4]:0;
  prepareFeed();
  placed=initial&&params.has('built')?clamp(params.get('built'),n):1;
  changeFrame();
 }
 function changeFrame(){
  stop();
  s=clamp(shift.value,n-1);shift.value=s;
  updateLink();raster=null;
  render(placed);
 }
 function updateLink(){
  const state=current()?[...snapshot.state]:['serp',lines.length,n];
  state[2]=n;
  state[3]=only.checked?'mirror':'both';state[4]=s;
  el('return').href=link(new URL('../kvadrotron/spiral-1.html?v=304&overview=1#spiral/'+state.join('/'),location.href));
 }
 function square(ctx,size){
  if(ctx.canvas.width!==size||ctx.canvas.height!==size)ctx.canvas.width=ctx.canvas.height=size;
  else ctx.clearRect(0,0,size,size);
  ctx.textAlign='center';ctx.textBaseline='middle';
 }
 const ink='#071621',empty='#193044',halfA='#19506a',halfB='#723650';
 function tile(ctx,x,y,unit,color,label,light){
  const gap=unit>=24?2:unit>=8?1:0;
  ctx.fillStyle=color;ctx.fillRect(x+gap,y+gap,unit-2*gap,unit-2*gap);
  if(label!==null){
   ctx.fillStyle=light?'#f2f9ff':ink;
   ctx.font='bold '+Math.floor(unit*(String(label).length>2 ? .32 : .46))+'px Consolas, monospace';
   ctx.fillText(label,x+unit/2,y+unit/2+1);
  }
 }
 function mark(ctx,x,y,pitch,color,next=false){
  const w=ctx.canvas.width,line=Math.max(1,Math.ceil(w/150),Math.floor(pitch*.075));
  const span=Math.max(pitch,line*4),inset=span/2;
  const cx=x+pitch/2,cy=y+pitch/2;
  ctx.save();
  if(next)ctx.setLineDash([line*2,line]);
  for(const [stroke,pad] of [[ink,0],[color,line]]){
   ctx.strokeStyle=stroke;ctx.lineWidth=line;
   const d=inset-pad-line/2;
   ctx.strokeRect(cx-d,cy-d,2*d,2*d);
  }
  ctx.restore();
 }
 // Draw the original geometry once. Use even pitches for half-cell starts.
 function prepareFeed(){
  const width=current()?snapshot.width:lines.length;
  const gap=current()?snapshot.gap:1,columns=current()?snapshot.columns:null;
  const offsets=current()?snapshot.offsets:lines.map(row=>(width-row.length)/2);
  const span=Math.max(width,lines.length),pitch=Math.max(2,2*Math.floor(270/span));
  const preview=document.createElement('canvas');
  preview.width=width*pitch;preview.height=lines.length*pitch;
  const ctx=preview.getContext('2d');
  ctx.textAlign='center';ctx.textBaseline='middle';
  const labels=span<=17;
  for(let y=0;y<lines.length;y++){
   const row=lines[y];
   for(let j=0;j<row.length;j++){
    const outside=starts[y]+j>=n;
    tile(ctx,(offsets[y]+(columns?columns[y][j]:j*gap))*pitch,y*pitch,pitch,outside?empty:row[j]==='1'?'#94e3cd':grey,labels?row[j]:null,outside||row[j]==='0');
   }
  }
  feed={preview,span,offsets,pitch,gap,columns};
 }
 function showFeed(i,j){
  const ctx=el('input').getContext('2d'),{preview,span,offsets,pitch,gap,columns}=feed;
  const size=Math.min(600,span*pitch),ratio=size/(span*pitch),u=pitch*ratio;
  const left=(size-preview.width*ratio)/2,top=(size-preview.height*ratio)/2;
  square(ctx,size);
  ctx.drawImage(preview,left,top,preview.width*ratio,preview.height*ratio);
  for(const [id,index,color] of [['a',i,blue],['b',j,pink]]){
   const out=el('from-'+id);
   if(index<0){out.textContent='—';continue}
   const y=starts.findLastIndex(k=>k<=index),x=index-starts[y];
   out.textContent='Индекс '+fmt(index)+' · ряд '+(y+1)+' · бит '+(x+1)+' → '+stream[index];
   if(id==='b'&&i===j)continue;
   mark(ctx,left+(offsets[y]+(columns?columns[y][x]:x*gap))*u,top+y*u,u,i===j?gold:color);
  }
 }
 // Map a click back through the source layout, including the gaps of a rhombus.
 el('input').onclick=e=>{
  const rect=e.currentTarget.getBoundingClientRect(),{span,offsets,gap,preview,pitch,columns}=feed;
  const y=Math.floor((e.clientY-rect.top)/rect.height*span-(span-lines.length)/2);
  if(y<0||y>=lines.length)return;
  const x=Math.floor((e.clientX-rect.left)/rect.width*span-(span-preview.width/pitch)/2-offsets[y]);
  const col=columns?columns[y].indexOf(x):x/gap;
  if(col<0||!Number.isInteger(col)||col>=lines[y].length)return;
  const index=starts[y]+col;
  if(index>=n)return;
  const slot=e.shiftKey?(index+s)%n:(index+n-(only.checked?0:s))%n;
  jump(slot+1);
  box.focus({preventScroll:true});
 };
 function values(p){
  const {u,v}=model.read(p,s,only.checked,placed);
  return [u??null,v??null];
 }
 function colors(u,v){
  const both=u!==null&&v!==null;
  return [u===null?empty:u==='1'?blue:grey,v===null?empty:v==='1'?pink:grey,
   both?pairColor[u+v]:u!==null?halfA:v!==null?halfB:empty,
   both?(u===v?grey:violet):empty];
 }
 function drawTiles(pitch){
  const {a,b,r,side}=model;
  const labels=radius<=7,order=el('order').checked;
  for(let y=-radius;y<=radius;y++)for(let x=-radius;x<=radius;x++){
   const p=(r+y)*side+r+x,[u,v]=values(p),paint=colors(u,v);
   const pair=u!==null&&v!==null;
   const text=[u===null?null:order?a[p]:u,v===null?null:order?b[p]:v,
    u===null&&v===null?null:(u??'·')+(v??'·'),pair?Number(u!==v):null];
   boards.forEach((ctx,t)=>tile(ctx,(x+radius)*pitch,(y+radius)*pitch,pitch,paint[t],labels?text[t]:null,
    paint[t]===grey||paint[t]===halfA||paint[t]===halfB));
  }
 }
 // Past the readable grid, cache one pixel per cell. Only a changed slot
 // and its reflection can alter a pair, including when walking backwards.
 let raster;
 const rgba={};
 for(const color of [blue,pink,gold,violet,grey,halfA,halfB,empty]){
  const bytes=new Uint8ClampedArray(color.slice(1).match(/../g).map(hex=>parseInt(hex,16)).concat(255));
  rgba[color]=new Uint32Array(bytes.buffer)[0];
 }
 function drawRaster(){
  const {side,path,r}=model;
  if(!raster){
   const layers=boards.map(ctx=>{
    const image=ctx.createImageData(side,side);
    const pixels=new Uint32Array(image.data.buffer);
    pixels.fill(rgba[empty]);
    return {image,pixels};
   });
   raster={layers,end:0};
  }
  const update=p=>{
   const [u,v]=values(p),paint=colors(u,v);
   for(let t=0;t<4;t++)raster.layers[t].pixels[p]=rgba[paint[t]];
  };
  for(let k=Math.min(raster.end,placed);k<Math.max(raster.end,placed);k++){
   const p=path[k%model.capacity];
   update(p);update(reflect(p));
  }
  raster.end=placed;
  boards.forEach((ctx,t)=>ctx.putImageData(raster.layers[t].image,radius-r,radius-r));
 }
 function drawBoards(){
  const {r,path}=model;
  // Include the next cell so the direction of the following step stays visible.
  const [x,y]=model.point(Math.min(placed,model.capacity-1));
  radius=el('auto').checked?Math.min(r,Math.max(2,Math.abs(x-r),Math.abs(y-r))):r;
  const side=radius*2+1,dense=side>61,pitch=dense?1:Math.floor(510/side);
  for(const ctx of boards)square(ctx,side*pitch);
  if(dense)drawRaster();else drawTiles(pitch);
  function frame(t,p,color,next=false){
   mark(boards[t],(p%model.side-r+radius)*pitch,(Math.floor(p/model.side)-r+radius)*pitch,pitch,color,next);
  }
  if(placed<n){
   const next=path[placed%model.capacity];
   frame(0,next,'#fff',true);frame(1,reflect(next),'#fff',true);
  }
  if(!placed)return;
  const a=path[(placed-1)%model.capacity],b=reflect(a);
  frame(0,a,gold);frame(1,b,gold);
  for(const p of new Set([a,b])){
   const color=a===b?gold:p===a?blue:pink;
   frame(2,p,color);
   if(!values(p).includes(null))frame(3,p,color);
  }
 }
 const arrow=(dx,dy)=>dx>0?'→':dx<0?'←':dy>0?'↓':dy<0?'↑':'Центр';
 function describe(){
  const where=el('where'),story=el('explain'),a=el('pos-a'),b=el('pos-b');
  if(!placed){
   showFeed(-1,-1);
   a.textContent=b.textContent='Пусто';
   where.textContent='Начинаем в центре';
   story.textContent='Нажмите + или «Пуск». Первое место имеет номер 0. У него координаты (0, 0).';
   return;
  }
  const k=placed-1,place=k%model.capacity,[cx,cy]=model.point(k),x=cx-model.r,y=cy-model.r;
  const [px,py]=model.point(Math.max(0,place-1)),dx=cx-px,dy=cy-py;
  const slot=el('order').checked&&radius>7?'№ '+fmt(place)+' · ':'';
  a.textContent=slot+arrow(dx,dy)+' ('+x+', '+y+')';
  const [bx,by]=axis.xy(x,y),[bdx,bdy]=axis.xy(dx,dy);
  b.textContent=slot+arrow(bdx,bdy)+' ('+bx+', '+by+')';
  showFeed((k+(only.checked?0:s))%n,(k+n-s)%n);
  const leg=legs.findIndex(v=>v>=placed)-1;
  const ring=Math.max(Math.abs(x),Math.abs(y));
  where.textContent='Место '+fmt(place)+' · '+(ring?'виток '+ring:'центр');
  const p=model.path[place],[u,v]=values(p);
  const pair=v!==null?'В клетке A пара '+u+v+' даёт XOR '+Number(u!==v)+'.':
   model.b[p]<0?'В этой клетке нет места B.':'Сюда ещё придёт B с места '+fmt(model.b[p])+'.';
  let note;
  if(k>=model.capacity){
   const previous=model.read(p,s,only.checked,k),q=reflect(p);
   const oldB=model.read(q,s,only.checked,k).v,newB=model.read(q,s,only.checked,placed).v;
   note='Замена на месте №'+fmt(place)+' · A '+previous.u+' → '+u+' · B '+oldB+' → '+newB+'.';
   if(placed===n)note+=' Готово. Прочитано '+fmt(n)+', в каждой спирали '+fmt(model.capacity)+' клеток.';
  }
  else if(placed===n)note='Готово. Битов в каждой спирали — '+fmt(n)+'.';
  else if(placed===model.capacity)note='Квадрат заполнен. Следующий бит заменит бит в центре на месте №0.';
  else if(!k)note='Дальше A идёт вверх, B — '+axis.first+'. Оба пути растут от центра.';
  else if(placed===(2*ring+1)**2)note='Замкнулся квадрат '+(2*ring+1)+' × '+(2*ring+1)+'. Дальше начинается новый виток.';
  else{
   const length=1+Math.floor((leg-1)/2);
   note='Отрезок '+leg+' · шаг '+(placed-legs[leg])+' из '+length+'. ';
   if(placed===legs[leg+1])note+='Дальше поворот на 90°.';
   else note+='Длины идут парами — 1, 1, 2, 2, 3, 3, …';
  }
  story.textContent=note+' '+pair;
 }
 function render(value){
  placed=clamp(value,n);
  range.value=count.value=placed;
  el('first').disabled=el('prev').disabled=!placed;
  el('last').disabled=el('next').disabled=placed===n;
  drawBoards();describe();
  if(placed===n)stop();
 }
 function step(dir){
  if(unit.value==='bit')return placed+dir;
  const ends=unit.value==='leg'?legs:rings;
  return dir>0?ends.find(v=>v>placed)??n:ends.findLast(v=>v<placed)??0;
 }
 function stop(){
  clearTimeout(timer);timer=null;
  play.setAttribute('aria-pressed','false');
  play.firstElementChild.textContent='▶ Пуск';
  el('explain').setAttribute('aria-live','polite');
 }
 function tick(){
  render(step(1));
  if(placed<n)timer=setTimeout(tick,+delay.value);
 }
 function toggle(){
  if(timer)return stop();
  if(placed===n)render(0);
  play.setAttribute('aria-pressed','true');
  play.firstElementChild.textContent='Ⅱ Пауза';
  el('explain').setAttribute('aria-live','off');
  timer=setTimeout(tick,+delay.value);
 }
 function jump(value){stop();render(value)}
 source.onchange=()=>{choose();remember()};
 keep.onchange=()=>{remember();setGeometry();updateLink();render(placed)};
 shift.onchange=only.onchange=()=>{changeFrame();remember()};
 el('order').onchange=el('auto').onchange=()=>render(placed);
 el('first').onclick=()=>jump(0);
 el('last').onclick=()=>jump(n);
 el('next').onclick=()=>jump(step(1));
 el('prev').onclick=()=>jump(step(-1));
 play.onclick=toggle;
 delay.onchange=()=>{if(timer){clearTimeout(timer);timer=setTimeout(tick,+delay.value)}};
 range.oninput=()=>jump(range.value);
 count.onchange=()=>jump(count.value);
 for(const field of [shift,count]){
  field.onfocus=stop;
  field.onkeydown=e=>{if(e.key==='Enter')field.blur()};
 }
 box.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.target.matches('input,select'))return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight')jump(step(e.key==='ArrowLeft'?-1:1));
  else if(e.code==='Space'&&!e.target.closest('button'))toggle();
  else return;
  e.preventDefault();
 });
 boards.forEach(({canvas},t)=>canvas.onclick=e=>{
  const rect=canvas.getBoundingClientRect(),side=2*radius+1;
  const x=Math.floor((e.clientX-rect.left)*side/rect.width)+model.r-radius;
  const y=Math.floor((e.clientY-rect.top)*side/rect.height)+model.r-radius;
  const p=y*model.side+x,a=model.a[p],b=model.b[p];
  const visible=slot=>Math.max(slot,model.visit(slot,placed));
  const slot=t===0?visible(a):t===1?visible(b):t===3&&Math.min(a,b)<0?-1:Math.max(visible(a),visible(b));
  if(slot<0)return;
  jump(slot+1);
  box.focus({preventScroll:true});
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 choose(true);
}
