'use strict';
// The shift chooses which bits travel. The construction clock only reveals slots.
function mountSpiralConstruction({rows,spiral,small,large,blue,pink,gold,violet,grey,pairColor}){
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
   if(data.rows.every(row=>/^[01]+$/.test(row))&&data.state[2]>0&&data.state[2]<=length&&
      data.offsets.length===data.rows.length&&data.width>0&&data.gap>0){
    snapshot=data;
    source.add(new Option('Текущий кадр','current'),0);
    source.value='current';
   }
  }catch{}
  if(!snapshot){
   document.querySelector('.walk-intro').textContent='Кадр доступен только в исходной вкладке построения. Откройте «По шагам» из Спирали ещё раз. Сейчас показан пример на 25 битах.';
  }
 }else if(['8','16','64','512'].includes(params.get('rows')))source.value=params.get('rows');
 const current=()=>source.value==='current';
 let axis=SpiralAxis.get(params.get('bAxis')),reflect;
 const pressAxis=SpiralAxis.buttons(el('axes'),id=>{
  axis=SpiralAxis.get(id);
  const url=SpiralAxis.write(new URL(location.href),id);
  url.searchParams.set('built',placed);
  history.replaceState(history.state,'',url);
  setGeometry();
  updateLink();render(placed);
 },true);
 function setGeometry(){
  // The examples elsewhere on this page always use the original diagonal.
  model=axis.id!=='diag'||current()?spiral(n,stream,axis.id):n===25?small:n===131328?large:spiral(n,stream);
  reflect=SpiralAxis.map(model.side,axis.id);
  pressAxis(axis.id);
  if(el('first-step'))el('first-step').textContent='От центра A идёт вверх, B — '+axis.first+'.';
  raster=null;
 }
 function choose(initial=false){
  stop();
  const toy=source.value==='25';
  lines=current()?snapshot.rows:rows.slice(0,toy?7:+source.value);
  stream=lines.join('');
  starts=[];
  let index=0;
  for(const row of lines){starts.push(index);index+=row.length}
  n=current()?snapshot.state[2]:toy?25:stream.length;
  setGeometry();
  count.max=range.max=String(n);
  shift.max=n-1;
  el('total').textContent=fmt(n);
  el('size').textContent=current()?snapshot.title.replace('Источник · ',''):'Поле '+model.side+' × '+model.side;
  // Boundaries count placed bits, including the centre. Keep an incomplete last leg.
  legs=[0,1];rings=[0,1];
  for(let leg=0;legs.at(-1)<n;leg++)legs.push(Math.min(n,legs.at(-1)+1+Math.floor(leg/2)));
  for(let side=3;rings.at(-1)<n;side+=2)rings.push(Math.min(n,side*side));
  only.checked=current()?snapshot.state[3]==='mirror':initial&&params.get('motion')==='mirror';
  shift.value=current()?snapshot.state[4]:initial?clamp(params.get('shift'),n-1):0;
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
  state[3]=only.checked?'mirror':'both';state[4]=s;
  el('return').href=SpiralAxis.write(new URL('../kvadrotron/?v=249&overview=1#spiral/'+state.join('/'),location.href),axis.id);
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
  const gap=current()?snapshot.gap:1;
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
    tile(ctx,(offsets[y]+j*gap)*pitch,y*pitch,pitch,outside?empty:row[j]==='1'?'#94e3cd':grey,labels?row[j]:null,outside||row[j]==='0');
   }
  }
  feed={preview,span,offsets,pitch,gap};
 }
 function showFeed(i,j){
  const ctx=el('input').getContext('2d'),{preview,span,offsets,pitch,gap}=feed;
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
   mark(ctx,left+(offsets[y]+x*gap)*u,top+y*u,u,i===j?gold:color);
  }
 }
 // Map a click back through the source layout, including the gaps of a rhombus.
 el('input').onclick=e=>{
  const rect=e.currentTarget.getBoundingClientRect(),{span,offsets,gap,preview,pitch}=feed;
  const y=Math.floor((e.clientY-rect.top)/rect.height*span-(span-lines.length)/2);
  if(y<0||y>=lines.length)return;
  const x=Math.floor((e.clientX-rect.left)/rect.width*span-(span-preview.width/pitch)/2-offsets[y]);
  if(x<0||x%gap||x/gap>=lines[y].length)return;
  const index=starts[y]+x/gap;
  if(index>=n)return;
  const slot=e.shiftKey?(index+s)%n:(index+n-(only.checked?0:s))%n;
  jump(slot+1);
  box.focus({preventScroll:true});
 };
 function values(p){
  const a=model.a[p],b=model.b[p];
  const {u,v}=model.read(p,s,only.checked);
  return [a>=0&&a<placed?u:null,b>=0&&b<placed?v:null];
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
   update(path[k]);update(reflect(path[k]));
  }
  raster.end=placed;
  boards.forEach((ctx,t)=>ctx.putImageData(raster.layers[t].image,radius-r,radius-r));
 }
 function drawBoards(){
  const {r,path}=model;
  // Include the next cell so the direction of the following step stays visible.
  const [x,y]=model.point(Math.min(placed,n-1));
  radius=el('auto').checked?Math.min(r,Math.max(2,Math.abs(x-r),Math.abs(y-r))):r;
  const side=radius*2+1,dense=side>61,pitch=dense?1:Math.floor(510/side);
  for(const ctx of boards)square(ctx,side*pitch);
  if(dense)drawRaster();else drawTiles(pitch);
  function frame(t,p,color,next=false){
   mark(boards[t],(p%model.side-r+radius)*pitch,(Math.floor(p/model.side)-r+radius)*pitch,pitch,color,next);
  }
  if(placed<n){
   frame(0,path[placed],'#fff',true);frame(1,reflect(path[placed]),'#fff',true);
  }
  if(!placed)return;
  const a=path[placed-1],b=reflect(a);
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
  const k=placed-1,[cx,cy]=model.point(k),x=cx-model.r,y=cy-model.r;
  const [px,py]=model.point(Math.max(0,k-1)),dx=cx-px,dy=cy-py;
  const slot=el('order').checked&&radius>7?'№ '+fmt(k)+' · ':'';
  a.textContent=slot+arrow(dx,dy)+' ('+x+', '+y+')';
  const [bx,by]=axis.xy(x,y),[bdx,bdy]=axis.xy(dx,dy);
  b.textContent=slot+arrow(bdx,bdy)+' ('+bx+', '+by+')';
  showFeed((k+(only.checked?0:s))%n,(k+n-s)%n);
  const leg=legs.findIndex(v=>v>=placed)-1;
  const ring=Math.max(Math.abs(x),Math.abs(y));
  where.textContent='Место '+fmt(k)+' · '+(ring?'виток '+ring:'центр');
  const [u,v]=values(model.path[k]);
  const pair=v!==null?'В клетке A пара '+u+v+' даёт XOR '+Number(u!==v)+'.':
   model.b[model.path[k]]<0?'В этой клетке нет места B.':'Сюда ещё придёт B с места '+fmt(model.b[model.path[k]])+'.';
  let note;
  if(placed===n)note='Готово. Битов в каждой спирали — '+fmt(n)+'.';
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
 source.onchange=()=>choose();
 shift.onchange=only.onchange=changeFrame;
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
  const slot=t===0?a:t===1?b:t===3&&Math.min(a,b)<0?-1:Math.max(a,b);
  if(slot<0)return;
  jump(slot+1);
  box.focus({preventScroll:true});
 });
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 choose(true);
}
