// Ромб‑2, сцена kvgrid. Обе оси 0…2N−2, центр (N−1,N−1).
// Строка 0 таблицы служебная, её вершина (N−1,1) — клетка (N−1,0) ромба.
function kvStreamSource(rows){
 const center=rows-1,width=2*rows-1;
 const field=MAYATNIK.field(width,width,'empty');
 MAYATNIK.cone(field,center,rows);
 // Одна общая середина. Сужение — XOR префикса предыдущей строки
 // (drawLowerPass при lowerPairXor=false), а не отражение верхних битов.
 const {val}=field;
 for(let r=rows;r<width;r++){
  const radius=width-1-r;
  let prefix=0;
  for(let x=center-radius;x<=center+radius;x+=2){
   const i=r*width+x;
   prefix^=val[i-width-1]===1;
   val[i]=prefix;
  }
 }
 // Неподвижная вершина. Каждый переход к следующей строке линеен
 // по XOR, а кадр складывается с предыдущим. Поэтому коэффициент
 // строки r в кадре k равен C(k−1+r,r) mod 2, т.е. нет общих единиц
 // у r и k−1. Пустые клетки остаются пустыми. Перемотка без истории.
 // При AND неподвижный проход повторяет свой первый вклад:
 // по индукции от вершины a AND a = a в каждой непустой клетке.
 let rule='xor';
 const active=(r,k)=>rule==='and'||(r&(k-1))===0;
 const period=2**Math.ceil(Math.log2(width));
 // XNOR создаёт единицы и там, где в первом кадре был 0.
 // Храним по 32 последовательных кадра в слове на занятую клетку.
 // Координаты j в ряду идут слева направо через одну колонку.
 const offsets=new Uint32Array(width+1),chunks=[];
 for(let r=0;r<width;r++)offsets[r+1]=offsets[r]+1+Math.min(r,width-1-r);
 function extend(){
  const previous=chunks.at(-1),bits=new Uint32Array(offsets[width]);
  bits[0]=0xffffffff; // неподвижная вершина
  for(let r=1;r<width;r++){
   const above=offsets[r-1],start=offsets[r],end=offsets[r+1];
   let input=0;
   for(let i=start;i<end;i++){
    const j=above+i-start;
    if(r<rows)input=(i===start?0:bits[j-1])^(i+1===end?0:bits[j]);
    else input^=bits[j];
    // a(t) = a(t−1) XOR вклад(t) XOR 1. Первая запись в пустую
    // клетку равна вкладу. Перенос между словами — старший бит.
    let word=~input^(previous?previous[i]>>>31:1);
    word^=word<<1;word^=word<<2;word^=word<<4;word^=word<<8;word^=word<<16;
    bits[i]=word;
   }
  }
  chunks.push(bits);
 }
 function xnorCount(x,y,size,k){
  // На каждом новом ряду накопление может удвоить период.
  // Для неподвижной вершины оператор одного шага треугольный
  // с единичной диагональю, его степень period равна единице.
  const index=(k-1)%period,chunk=index>>>5,bit=index&31;
  while(chunks.length<=chunk)extend();
  const bits=chunks[chunk];
  let total=0;
  for(let r=Math.max(0,y);r<Math.min(width,y+size);r++){
   const left=Math.abs(center-r);
   const start=offsets[r]+Math.max(0,Math.ceil((x-left)/2));
   const end=Math.min(offsets[r+1],offsets[r]+Math.ceil((x+size-left)/2));
   for(let j=start;j<end;j++)total+=(bits[j]>>>bit)&1;
  }
  return total;
 }
 const stride=width+1,sums=new Uint16Array(width*stride);
 for(let r=0;r<width;r++){
  for(let x=0;x<width;x++){
   const i=r*stride+x;
   sums[i+1]=sums[i]+Number(val[r*width+x]===1);
  }
 }
 function count(x,y,size,k){
  if(rule==='xnor')return xnorCount(x,y,size,k);
  let total=0;
  for(let r=Math.max(y,0);r<Math.min(width,y+size);r++){
   if(!active(r,k))continue;
   const i=r*stride;
   total+=sums[i+Math.min(width,x+size)]-sums[i+x];
  }
  return total;
 }
 return {width,count,period,occupied:(x,y)=>val[y*width+x]>=0,
  setRule(value){rule=value},get rule(){return rule}};

}

function kvStreamLayer(source,{size,boards,mask,boxes},toBit){
 const {width,count}=source,span=size/2;
 const cells=[],first=[],color=boards[mask&1?1:2].color;
 function add(col,row,left,top,phase){
  if(size===1&&!source.occupied(col,row))return;
  if(count(col,row,size,1))first.push(cells.length);
  cells.push(col,row,left,top,phase);
 }
 // Границы рамок задаёт squares() Кватроскопа. Нижняя рамка
 // симметрична верхней, но читает собственные строки того же кадра.
 for(const {x,y,phase} of boxes){
  const col=Math.ceil(x-.5),row=Math.ceil(y-.5)-1;
  const {corner}=boards[phase],left=x+span*corner.x,top=y-1+span*(1+corner.y);
  add(col,row,left,top,phase);
  const lower=width-row-size,reflected=width-top-span;
  if(top+span<=width/2-.5)add(col,lower,left,reflected,phase);
 }
 const coords=Float32Array.from(cells),sparse=Uint32Array.from(first);
 // Две служебные строки для рамок 2×2 по краям поля.
 const across=new Int32Array(2*width+3),down=new Int32Array(2*width+5);
 function project(k){
  across.fill(0);down.fill(0);
  // Два бита разных шахматок в одной четверти дают XOR.
  const hits=size===1||mask!==3?[]:new Map();
  const dense=source.rule==='xnor',n=dense?coords.length/5:sparse.length;
  for(let j=0;j<n;j++){
   const i=dense?5*j:sparse[j];
   if(!toBit(count(coords[i],coords[i+1],size,k),size))continue;
   if(Array.isArray(hits)){hits.push(i);continue}
   const key=2*coords[i+2]+(2*width+3)*(2*coords[i+3]);
   if(!hits.delete(key))hits.set(key,i);
  }
  for(const i of hits.values()){
   const x=coords[i+2],y=coords[i+3]+1;
   across[2*x]++;across[2*x+size]--;
   down[2*y]++;down[2*y+size]--;
  }
  return hits;
 }
 function draw(ctx,hits,unit,offset,band,solo){
  // Субпиксельные биты обозначаем точкой в центре. Рамки и
  // проекции продолжают пользоваться точными границами бита.
  const d=unit*span,mark=Math.max(d,1/devicePixelRatio),pad=(d-mark)/2;
  ctx.globalAlpha=solo||size<=2?1:.54;
  for(const i of hits.values()){
   const x=coords[i+2],y=coords[i+3]+1;
   ctx.fillStyle=boards[coords[i+4]].color;
   ctx.fillRect(unit*x+pad,unit*y+pad,mark,mark);
   if(d>=6){
    const {corner}=boards[coords[i+4]];
    const upper=y<=width/2+.5;
    ctx.strokeStyle=ctx.fillStyle;
    ctx.strokeRect(unit*x-d*corner.x,unit*y-d*(upper?1+corner.y:-corner.y),2*d,2*d);
   }
  }
  // Проекции на полуклетках. Масштаб экрана не участвует в подсчёте.
  ctx.fillStyle=color;ctx.globalAlpha=1;
  for(const bins of [across,down]){
   let value=0,start=0;
   for(let j=0;j<bins.length;j++){
    if(!bins[j])continue;
    if(value){
     const pos=start*unit/2,len=(j-start)*unit/2;
     if(bins===across)ctx.fillRect(pos,offset,len,band);
     else ctx.fillRect(offset,pos,band,len);
    }
    start=j;value+=bins[j];
   }
  }
  ctx.globalAlpha=1;
 }
 return {size,color,project,draw,down,available:!!mask};
}

function kvStream(dialog){
 const template=dialog.querySelector('#kv-player-template');
 if(template)template.before(template.content.cloneNode(true));
 const byId=id=>document.getElementById(id),player=window.RhombTransport;
 const canvas=dialog.querySelector('canvas'),ctx=canvas.getContext('2d');
 const nav=dialog.querySelector('nav'),lengthInput=byId('stream-length'),loop=byId('stream-loop');
 const play=byId('romb-play'),speed=byId('romb-speed'),speedText=byId('romb-speed-value');
 const slider=byId('romb-frame-slider'),step=byId('romb-step-size');
 const back=byId('romb-step-back'),next=byId('romb-step');
 const minus=byId('romb-step-minus'),plus=byId('romb-step-plus');
 const controls=player.mountControls({byId,draftTwo:false,modern:true});
 const inline=byId('romb-frame-inline-value');
 const limit=()=>length+layers.length;
 const clamp=(n,max)=>Math.min(max,Math.max(1,Math.trunc(Number(n))||1));
 const stride=()=>clamp(step.value,limit()-1);
 player.mountStepEditor(step,minus,plus,true,stride,()=>limit()-1);
 player.bindSpeed(speed,speedText,true,null,true);
 let layers=[],width,length,tick,solo=-1,playing=false,timer=0;
 const frame=i=>tick>i&&tick<=length+i?tick-i:0;
 let view='both',tracked=1,depthBox=null,source;
 const rules=dialog.querySelectorAll('[data-rule]');
 for(const key of rules)key.onclick=()=>{
  source.setRule(key.dataset.rule);
  for(const other of rules)other.setAttribute('aria-pressed',String(other===key));
  paint();
 };
 const viewKeys=dialog.querySelectorAll('[data-view]');
 for(const key of viewKeys)key.onclick=()=>{
  view=key.dataset.view;
  for(const other of viewKeys)other.setAttribute('aria-pressed',String(other===key));
  paint();
 };
 // Y — те же полуклетки, что в правых полосах. Z — номер шага
 // от входа. Цвет обозначает уровень, светлая рамка следует за кадром.
 function depth(x,y,w,h){
  const pitch=w/layers.length,small=pitch<43;
  const top=y+36,bottom=y+h-19;
  depthBox={x,y,w,h,pitch};
  const unit=(bottom-top)/(2*(width+2));
  ctx.save();
  ctx.font='600 '+(small?10:12)+'px monospace';
  ctx.textBaseline='middle';
  ctx.fillStyle='#a1bbcf';
  ctx.fillText('Вход →',x,y+8);
  ctx.textAlign='right';
  ctx.fillStyle=frame(layers.length)===tracked?'#ffdd89':'#a1bbcf';
  ctx.fillText('Выход '+(frame(layers.length)?'К'+frame(layers.length):'—'),x+w,y+8);
  ctx.textAlign='center';ctx.fillStyle='#c8dfed';
  ctx.fillText('Сбоку · YZ',x+w/2,y+8);
  layers.forEach(({down,color,size},i)=>{
   const k=frame(i),left=x+i*pitch+2,span=pitch-4,mid=left+span/2;
   const follow=k&&tracked===k;
   ctx.fillStyle=k?'#192938':'#121e29';
   ctx.fillRect(left,top,span,bottom-top);
   ctx.fillStyle=k?color:'#587080';
   ctx.fillText(size,mid,bottom+10);
   ctx.fillStyle=follow?'#ffdf89':k?'#d9ebf8':'#526980';
   ctx.fillText(k?'К'+k:'—',mid,top-10,span);
   if(!k)return;
   ctx.globalAlpha=solo<0||solo===i?1:.25;
   ctx.fillStyle=color;
   let count=0,start=0;
   for(let j=0;j<down.length;j++){
    if(!down[j])continue;
    if(count)ctx.fillRect(left,top+unit*start,span,(j-start)*unit);
    count+=down[j];start=j;
   }
   ctx.globalAlpha=1;
   if(follow){
    ctx.strokeStyle='#ffdf89';ctx.lineWidth=1.5;
    ctx.strokeRect(left-1,top-1,span+2,bottom-top+2);
   }
  });
  ctx.restore();
 }
 function column(event){
  if(!depthBox)return -1;
  const {x,y,w,h,pitch}=depthBox,b=canvas.getBoundingClientRect();
  const dx=event.clientX-b.left-x,dy=event.clientY-b.top-y;
  return dx>=0&&dx<w&&dy>=16&&dy<h?Math.floor(dx/pitch):-1;
 }
 canvas.onpointermove=e=>{
  const i=column(e),k=i>=0&&frame(i);
  canvas.style.cursor=k?'pointer':'default';
  canvas.title=k?'Следить за кадром К'+k+' до выхода':'';
 };
 canvas.onclick=e=>{
  const i=column(e);
  if(i>=0&&frame(i)){tracked=frame(i);paint()}
 };
 function paint(){
  if(!dialog.open||!layers.length)return;
  const w=canvas.clientWidth,h=canvas.clientHeight,ratio=devicePixelRatio;
  if(!w||!h)return;
  const cw=Math.round(w*ratio),ch=Math.round(h*ratio);
  if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch}
  ctx.setTransform(ratio,0,0,ratio,0,0);
  ctx.clearRect(0,0,w,h);
  const both=view==='both',stack=both&&(w<430||w<Math.min(720,h*1.2));
  const side=Math.max(48,Math.min(w-(both&&!stack?Math.max(258,w*.36):0),stack?Math.min(h*.59,h-96):h-(both?36:0))-10);
  const band=Math.max(1.5,Math.min(20,side*.023));
  const charts=layers.map((layer,i)=>frame(i)?layer.project(frame(i)):null);
  const depthWidth=Math.min(620,both&&!stack?w-side-26:w-14);
  const left=both&&!stack?(w-side-depthWidth-16)/2:(w-side)/2;
  const above=stack?3:(h-side+(both?36:0))/2;
  const extent=side-band*layers.length-4,unit=extent/(width+2);
  depthBox=null;
  if(view==='side'){
   depth((w-depthWidth)/2,5,depthWidth,h-10);
   return;
  }
  if(stack)depth((w-depthWidth)/2,side+8,depthWidth,h-side-12);
  else if(both){
   // На широком экране обе проекции имеют одну координату и масштаб Y.
   const x=left+side+16;
   depth(x,above-36,depthWidth,extent+55);
   if(side-extent>=68){
    ctx.save();
    ctx.textAlign='center';ctx.fillStyle='#ffdf89';ctx.font='600 12px monospace';
    const pos=tick-tracked;
    const target=pos===layers.length?'выход':'уровень '+layers[pos].size;
    ctx.fillText('К'+tracked+' → '+target,x+depthWidth/2,above+extent+40);
    ctx.fillStyle='#9db7ca';ctx.font='11px system-ui';
    ctx.fillText('Нажмите на слой, чтобы следить за кадром',x+depthWidth/2,above+extent+59,depthWidth);
    ctx.restore();
   }
  }
  ctx.translate(left,above);
  ctx.strokeStyle='#405464';ctx.lineWidth=1;
  const mid=width*unit/2;
  ctx.beginPath();ctx.moveTo(mid,unit);ctx.lineTo(2*mid,extent/2);
  ctx.lineTo(mid,extent-unit);ctx.lineTo(0,extent/2);ctx.closePath();ctx.stroke();
  // Крупные уровни сзади. Занятый уровень сохраняет свой цвет и место.
  for(let i=layers.length-1;i>=0;i--){
   const layer=layers[i],k=frame(i),offset=extent+4+i*band;
   const visible=solo===-1||solo===i;
   ctx.fillStyle=k&&visible?'#1c2c38':'#14202a';
   ctx.fillRect(0,offset,extent,band-1);ctx.fillRect(offset,0,band-1,extent);
   if(k&&visible)layer.draw(ctx,charts[i],unit,offset,band-1,solo===i);
   if(band>=11){
    ctx.fillStyle=k&&visible?layer.color:'#577080';
    ctx.font='bold '+Math.min(12,band-2)+'px monospace';
    ctx.fillText(layer.size,extent+6+i*(band-3),offset+band*.75);
   }
  }
 }
 function syncSpeed(){
  const value=speed.valueAsNumber,position=player.speedPosition(value);
  const delay=player.delayAt(value);
  speedText.textContent=delay?delay+' мс':'Макс';
  speed.setAttribute('aria-valuetext',speedText.textContent);
  const x=player.syncSliderOutline(controls.speedDecoration,speed.clientWidth,100*position);
  speed.style.setProperty('--speed-thumb-shift',(x-player.sliderThumbX(speed.clientWidth,100*value/117))+'px');
 }
 function syncTrack(){
  inline.textContent=tick+' / '+limit();
  player.syncSliderOutline(controls.frameDecoration,slider.clientWidth,100*(tick-1)/(limit()-1));
  syncSpeed();
 }
 function seek(value){
  tick=clamp(value,limit());
  if(tick<tracked||tick>tracked+layers.length)tracked=Math.min(tick,length);
  slider.max=limit();slider.value=tick;
  back.disabled=tick===1;next.disabled=tick===limit();
  for(const zone of dialog.querySelectorAll('.romb-frame-zone')){
   zone.disabled=zone.dataset.direction==='back'?back.disabled:next.disabled;
  }
  layers.forEach(({button,size,available},i)=>{
   const k=frame(i);
   button.lastChild.textContent=k?'К'+k:'—';
   button.toggleAttribute('data-empty',!k);
   button.setAttribute('aria-pressed',String(solo===i));
   button.title='Уровень '+size+(k?' · Кадр '+k:' · Пусто')+
    (!available?' · Нет рамок этого размера':solo===i?' · Показать все':' · Показать отдельно');
  });
  byId('stream-out').textContent=frame(layers.length)?'К'+frame(layers.length):'—';
  syncTrack();paint();
 }
 function schedule(){
  clearTimeout(timer);
  if(!playing)return;
  timer=setTimeout(()=>{
   seek(tick===limit()?1:tick+stride());
   if(tick===limit()&&loop.getAttribute('aria-pressed')==='false')setPlaying(false);
   else schedule();
  },player.delayAt(speed.valueAsNumber));
 }
 function setPlaying(on){
  playing=on;
  play.setAttribute('aria-pressed',String(on));
  play.title=(on?'Пауза':'Пуск')+' · Пробел';
  play.setAttribute('aria-label',on?'Пауза':'Пуск');
  if(on&&tick===limit())seek(1);
  schedule();
 }
 function manual(value){setPlaying(false);seek(value)}
 function syncStep(){
  step.value=stride();minus.disabled=stride()===1;plus.disabled=stride()===limit()-1;
 }
 play.onclick=()=>setPlaying(!playing);
 loop.onclick=()=>loop.setAttribute('aria-pressed',String(loop.getAttribute('aria-pressed')!=='true'));
 byId('romb-reset').onclick=()=>manual(1);
 back.onclick=()=>manual(tick-stride());
 next.onclick=()=>manual(tick+stride());
 slider.oninput=()=>manual(slider.valueAsNumber);
 speed.oninput=()=>{syncSpeed();schedule()};
 step.onchange=syncStep;
 lengthInput.onchange=()=>{
  length=clamp(lengthInput.value,lengthInput.max);lengthInput.value=length;
  syncStep();manual(1);
 };
 byId('stream-close').onclick=()=>dialog.close();
 window.addEventListener('keydown',e=>{
  if(!dialog.open)return;
  if(e.target.matches('input')||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.key==='ArrowLeft')back.click();
  else if(e.key==='ArrowRight')next.click();
  else if(e.key===' '){if(!e.repeat)play.click()}
  else return;
  e.stopImmediatePropagation();e.preventDefault();
 },true);
 dialog.addEventListener('close',()=>{setPlaying(false);layers=[];source=null;nav.replaceChildren()});
 new ResizeObserver(()=>{if(dialog.open){syncTrack();paint()}}).observe(canvas);
 return (rows,levels,toBit)=>{
  source=kvStreamSource(rows);
  source.setRule(dialog.querySelector('[data-rule][aria-pressed=true]').dataset.rule);
  width=source.width;length=source.period;solo=-1;tracked=1;
  lengthInput.value=length;
  byId('stream-rows').textContent=rows+' ряд. · '+width+' × '+width;
  layers=levels.map((params,i)=>{
   const layer=kvStreamLayer(source,params,toBit);
   const button=document.createElement('button');
   button.style.setProperty('--ink',layer.color);
   const name=document.createElement('b');
   name.textContent=layer.size;
   button.append(name,document.createElement('span'));
   button.onclick=()=>{solo=solo===i?-1:i;seek(tick)};
   nav.append(button);
   return {...layer,button};
  });
  dialog.showModal();syncStep();
  // В отдельном примере сбоку видны все слои сразу, К1 ещё в поле.
  manual(new URLSearchParams(location.search).get('stream')==='side'?layers.length:1);
 };
}
