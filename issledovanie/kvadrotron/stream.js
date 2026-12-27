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
 const active=(r,k)=>(r&(k-1))===0;
 const stride=width+1,sums=new Uint16Array(width*stride);
 for(let r=0;r<width;r++){
  for(let x=0;x<width;x++){
   const i=r*stride+x;
   sums[i+1]=sums[i]+Number(val[r*width+x]===1);
  }
 }
 function count(x,y,size,k){
  let total=0;
  for(let r=Math.max(y,0);r<Math.min(width,y+size);r++){
   if(!active(r,k))continue;
   const i=r*stride;
   total+=sums[i+Math.min(width,x+size)]-sums[i+x];
  }
  return total;
 }
 return {width,count,period:2**Math.ceil(Math.log2(width))};
}

function kvStreamLayer(source,{size,boards,mask,boxes},toBit){
 const {width,count}=source,span=size/2;
 const cells=[],color=boards[mask&1?1:2].color;
 // Границы рамок задаёт squares() Кватроскопа. Нижняя рамка
 // симметрична верхней, но читает собственные строки того же кадра.
 for(const {x,y,phase} of boxes){
  const col=Math.ceil(x-.5),row=Math.ceil(y-.5)-1;
  const {corner}=boards[phase],left=x+span*corner.x,top=y-1+span*(1+corner.y);
  // В стационарном XOR все будущие единицы входят в первый кадр.
  if(count(col,row,size,1))cells.push(col,row,left,top,phase);
  const lower=width-row-size,reflected=width-top-span;
  if(top+span<=width/2-.5&&count(col,lower,size,1))cells.push(col,lower,left,reflected,phase);
 }
 const coords=Float32Array.from(cells);
 // Две служебные строки для рамок 2×2 по краям поля.
 const across=new Int32Array(2*width+3),down=new Int32Array(2*width+5);
 function draw(ctx,k,unit,offset,band,solo){
  across.fill(0);down.fill(0);
  // Два бита разных шахматок в одной четверти дают XOR.
  const hits=new Map();
  for(let i=0;i<coords.length;i+=5){
   if(!toBit(count(coords[i],coords[i+1],size,k),size))continue;
   const key=2*coords[i+2]+(2*width+3)*(2*coords[i+3]);
   if(!hits.delete(key))hits.set(key,i);
  }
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
   across[2*x]++;across[2*x+size]--;
   down[2*y]++;down[2*y+size]--;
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
 return {size,color,draw,available:!!mask};
}

function kvStream(dialog){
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
 function paint(){
  if(!dialog.open||!layers.length)return;
  const w=canvas.clientWidth,h=canvas.clientHeight,ratio=devicePixelRatio;
  if(!w||!h)return;
  const cw=Math.round(w*ratio),ch=Math.round(h*ratio);
  if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch}
  ctx.setTransform(ratio,0,0,ratio,0,0);
  ctx.clearRect(0,0,w,h);
  const side=Math.min(w,h)-10,band=Math.max(3,Math.min(20,side*.023));
  const extent=side-band*layers.length-4,unit=extent/(width+2);
  ctx.translate((w-side)/2,(h-side)/2);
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
   if(k&&visible)layer.draw(ctx,k,unit,offset,band-1,solo===i);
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
 dialog.addEventListener('close',()=>{setPlaying(false);layers=[];nav.replaceChildren()});
 new ResizeObserver(()=>{if(dialog.open){syncTrack();paint()}}).observe(canvas);
 return (rows,levels,toBit)=>{
  const source=kvStreamSource(rows);
  width=source.width;length=source.period;solo=-1;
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
  dialog.showModal();syncStep();manual(1);
 };
}
