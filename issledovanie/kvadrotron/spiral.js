// Кватроскоп I · Две укладки одного и того же потока битов.
(()=>{
 'use strict';
 const dialog=document.getElementById('spiral');
 const get=name=>dialog.querySelector('[data-'+name+']');
 const panes=dialog.querySelector('.sp-panes');
 const size=get('size'),length=get('length'),limit=get('length-slider');
 const frame=get('step'),slider=get('slider'),play=get('play');
 const colors=['#526977','#ff8fb6','#62d4ff','#ffdb75'];
 const fields=['Источник','A · Спираль','B · Зеркало ↘','A + B · Вместе','A ⊕ B · XOR'].map((title,i)=>{
  const section=document.createElement('section'),button=document.createElement('button'),canvas=document.createElement('canvas');
  button.textContent=title;
  button.style.setProperty('--tint',['#b6edd7',colors[2],colors[1],colors[3],'#cbb1ff'][i]);
  button.onclick=()=>focus(focused===i?-1:i);
  canvas.setAttribute('role','img');canvas.setAttribute('aria-label',title);
  canvas.onpointermove=canvas.onpointerdown=e=>inspect(i,e);
  canvas.onpointerleave=()=>{hover=null;schedule()};
  section.append(button,canvas);panes.append(section);
  return {section,button,canvas,ctx:canvas.getContext('2d')};
 });
 const mod=(n,m)=>(n%m+m)%m;
 const number=(v,min,max,fallback)=>Number.isSafeInteger(+v)&&v!==''?Math.min(max,Math.max(min,+v)):fallback;
 const direct=()=>/^#spiral(?:\/|$)/.test(location.hash);
 const key='kvadrotron:classic:spiral:v1';
 let source,rows,bits,starts,width,axis,count,side,slots,step,motion,focused=-1;
 let timer=null,pending=false,hover=null,returnHash='';

 // В развёртке −1 строка i содержит i следов и конечный 0.
 // Нечётные идут влево от X=0, чётные вправо. Читаем слева направо.
 function unfold(last){
  return Array.from({length:last+1},(_,i)=>{
   let line='';
   for(let x=0;x<=i;x++)line+=String((i%2?x:i-x)%2);
   return line;
  });
 }
 function initial(n){
  const result=ZZ_INITIAL_ROWS.slice(0,n);
  while(result.length<n){
   const prev=result.at(-1);
   let line='';
   for(let x=0;x<=prev.length;x++)line+=Number(prev[x-1]||0)^Number(prev[x]||0);
   result.push(line);
  }
  return result;
 }
 function readSource(kind,n,take){
  stop();source=kind==='initial'?'initial':'triangle';
  const raw=source==='initial';
  size.value=number(n,1,512,raw?8:39);
  get('size-label').textContent=raw?'Рядов':'До числа';
  rows=raw?initial(+size.value):unfold(+size.value);
  width=raw?Math.max(...rows.map(row=>row.length)):2*+size.value;
  axis=+size.value%2?+size.value:+size.value-1;
  starts=[];let start=0;
  for(const row of rows){starts.push(start);start+=row.length}
  bits=rows.join('');
  length.max=limit.max=bits.length;
  get('full').textContent='Все '+bits.length;
  for(const b of dialog.querySelectorAll('[data-source]'))b.setAttribute('aria-pressed',b.dataset.source===source);
  build(number(take,1,bits.length,bits.length));
 }
 // Оси экрана: X вправо, Y вниз. Начало (0,0), границы от −r до +r.
 // Отражение относительно диагонали ↘ меняет X и Y местами.
 function build(n){
  stop();hover=null;count=n;
  length.value=limit.value=count;
  const r=Math.ceil((Math.sqrt(n)-1)/2);
  side=2*r+1;
  slots=new Int32Array(side*side).fill(-1);
  let x=0,y=0,dx=0,dy=-1,run=1,remaining=1,legs=0;
  for(let i=0;i<count;i++){
   slots[(y+r)*side+x+r]=i;
   x+=dx;y+=dy;
   if(!--remaining){
    [dx,dy]=[-dy,dx];
    if(++legs%2===0)run++;
    remaining=run;
   }
  }
  slider.max=frame.max=count-1;
  for(const b of [play,get('back'),get('next'),slider,frame])b.disabled=count===1;
  move(0);
 }
 function setMotion(value){
  motion=value==='both'?'both':'mirror';
  for(const b of dialog.querySelectorAll('[data-motion]'))b.setAttribute('aria-pressed',b.dataset.motion===motion);
 }
 function move(value){
  step=mod(value,count);
  slider.value=frame.value=step;
  get('offsets').textContent='A '+(motion==='both'&&step?'−'+step:'0')+' · B +'+step+' бит';
  schedule();
 }
 function stop(){
  clearInterval(timer);timer=null;play.textContent='▶';play.title='Пуск';
  play.setAttribute('aria-label',play.title);play.setAttribute('aria-pressed',false);
 }
 function focus(i){
  focused=i;hover=null;panes.classList.toggle('single',i!==-1);
  fields.forEach(({section,button},k)=>{
   section.hidden=i!==-1&&k!==i;
   button.title=i===k?'Показать все виды':'Развернуть на всё поле';
   button.setAttribute('aria-expanded',i===k);
  });
  schedule();
 }
 const reflect=p=>(p%side)*side+Math.floor(p/side);
 const shiftA=()=>motion==='both'?step:0;
 const indexA=p=>slots[p]<0?-1:mod(slots[p]+shiftA(),count);
 const indexB=p=>slots[reflect(p)]<0?-1:mod(slots[reflect(p)]-step,count);
 // Левый край задаёт последнее нечётное число, правый — последнее чётное.
 const sourceX=i=>source==='triangle'?axis-(i%2?i:0):(width-rows[i].length)/2;

 function prepare(field,w,h){
  const {canvas,ctx}=field;
  const W=canvas.clientWidth,H=canvas.clientHeight,ratio=window.devicePixelRatio||1;
  const cw=Math.round(W*ratio),ch=Math.round(H*ratio);
  if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch}
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,W,H);
  const u=Math.min((W-12)/w,(H-12)/h);
  field.u=u;field.x=(W-w*u)/2;field.y=(H-h*u)/2;
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='bold '+Math.min(32,Math.max(8,Math.floor(u*.52)))+'px monospace';
 }
 function cell(field,x,y,color,text,outline,mark){
  const {ctx,u}=field;
  if(u<=0)return;
  const l=field.x+x*u,t=field.y+y*u,gap=u>=6?.5:0;
  if(outline){
   ctx.strokeStyle=color;ctx.lineWidth=Math.min(1.5,u/4);
   ctx.strokeRect(l+u*.1,t+u*.1,u*.8,u*.8);
  }else{
   ctx.fillStyle=color;ctx.fillRect(l+gap,t+gap,u-gap*2,u-gap*2);
  }
  if(u>=(text.length>1?12:9)){
   ctx.fillStyle=outline?color:color===colors[0]||color==='#008a61'?'#fff':'#061422';
   ctx.fillText(text,l+u/2,t+u/2,Math.max(1,u-2));
  }
  if(mark){
   ctx.strokeStyle='#fff';ctx.lineWidth=Math.min(2,u/3);
   ctx.strokeRect(l+1,t+1,Math.max(1,u-2),Math.max(1,u-2));
  }
 }
 function inspect(i,e){
  const field=fields[i],box=field.canvas.getBoundingClientRect();
  const x=(e.clientX-box.left-field.x)/field.u,y=Math.floor((e.clientY-box.top-field.y)/field.u);
  hover=null;
  if(i===0&&rows[y]){
   const col=Math.floor(x-sourceX(y)),id=starts[y]+col;
   if(col>=0&&col<rows[y].length&&id<count)hover={id};
  }else if(i&&x>=0&&x<side&&y>=0&&y<side){
   const p=y*side+Math.floor(x);
   if(indexA(p)>=0||indexB(p)>=0)hover={p};
  }
  schedule();
 }
 function render(){
  const src=fields[0];
  const p=hover?.p,selected=hover?.id;
  const a=p===undefined?selected:indexA(p),b=p===undefined?selected:indexB(p);
  if(!src.section.hidden){
   prepare(src,width,rows.length);
   rows.forEach((row,y)=>{
    for(let x=0;x<row.length;x++){
     const j=starts[y]+x;
     if(j>=count)break;
     cell(src,sourceX(y)+x,y,row[x]==='1'?'#008a61':'#91a6b2',row[x],false,j===a||j===b);
    }
   });
  }
  const [,A,B,both,xor]=fields;
  for(const f of [A,B,both,xor])if(!f.section.hidden)prepare(f,side,side);
  let same=0,diff=0,alone=0,diagonal=0;
  for(let k=0;k<slots.length;k++){
   const i=indexA(k),j=indexB(k);
   if(i<0&&j<0)continue;
   const x=k%side,y=Math.floor(k/side),u=bits[i],v=bits[j];
   const ma=k===p||i===selected,mb=k===p||j===selected;
   if(i>=0&&!A.section.hidden)cell(A,x,y,u==='1'?colors[2]:colors[0],u,false,ma);
   if(j>=0&&!B.section.hidden)cell(B,x,y,v==='1'?colors[1]:colors[0],v,false,mb);
   if(i<0||j<0){
    alone++;
    if(!both.section.hidden)cell(both,x,y,i<0?colors[1]:colors[2],u??v,true,ma||mb);
    continue;
   }
   const bit=Number(u)^Number(v);
   if(x===y)diagonal++;
   if(bit)diff++;else same++;
   if(!both.section.hidden)cell(both,x,y,colors[2*Number(u)+Number(v)],u+v,false,ma||mb);
   if(!xor.section.hidden)cell(xor,x,y,bit?'#cbb1ff':colors[0],String(bit),false,ma||mb);
  }
  const pairs=!step&&same+diff>diagonal?
   'Совпало пар ↘ '+(same-diagonal)/2+' из '+(same+diff-diagonal)/2+' · ':'';
  get('stats').textContent=pairs+'Клетки XOR 0 · '+same+' / XOR 1 · '+diff+' / Без пары · '+alone;
  const label=i=>i<0?'пусто':'№'+(i+1)+' = '+bits[i];
  get('info').textContent=selected!==undefined?'Исходный бит '+label(selected):
   p!==undefined?'A '+label(a)+'   ·   B '+label(b)+'   ·   XOR '+(a<0||b<0?'—':Number(bits[a])^Number(bits[b])):
   'Из центра ↑ → ↓ ← · Зеркало по диагонали ↘ · Наведите на бит для сравнения · Заголовок разворачивает вид';
 }
 function schedule(){
  if(pending||!dialog.open)return;
  pending=true;requestAnimationFrame(()=>{pending=false;if(dialog.open)render()});
 }

 function save(){
  const state=[source,+size.value,count,motion,step];
  try{localStorage.setItem(key,JSON.stringify(state))}catch{}
  if(direct()||dialog.open)history.replaceState(history.state,'','#spiral/'+state.join('/'));
 }
 function open(){
  let state=[];
  if(direct())state=location.hash.split('/').slice(1);
  else try{state=JSON.parse(localStorage.getItem(key))||[]}catch{}
  const [src,n,take,mode,at]=Array.isArray(state)?state:[];
  setMotion(mode);readSource(src,n,take);move(number(at,0,count-1,0));
  if(!dialog.open)dialog.showModal();
  focus(-1);
 }
 for(const b of dialog.querySelectorAll('[data-source]'))b.onclick=()=>{
  if(b.dataset.source!==source){readSource(b.dataset.source);save()}
 };
 for(const b of dialog.querySelectorAll('[data-motion]'))b.onclick=()=>{
  stop();setMotion(b.dataset.motion);move(step);save();
 };
 size.onchange=()=>{readSource(source,size.value);save()};
 length.onchange=()=>{build(number(length.value,1,bits.length,count));save()};
 limit.oninput=()=>build(+limit.value);limit.onchange=save;
 get('full').onclick=()=>{build(bits.length);save()};
 get('all').onclick=()=>focus(-1);
 frame.onchange=()=>{stop();move(number(frame.value,0,count-1,step));save()};
 slider.oninput=()=>{stop();move(+slider.value)};slider.onchange=save;
 function jump(to){stop();move(to);save()}
 get('reset').onclick=()=>jump(0);
 get('back').onclick=()=>jump(step-1);
 get('next').onclick=()=>jump(step+1);
 play.onclick=()=>{
  if(timer){stop();save();return}
  play.textContent='Ⅱ';play.title='Пауза';play.setAttribute('aria-label',play.title);play.setAttribute('aria-pressed',true);
  timer=setInterval(()=>{if(!document.hidden)move(step+1)},300);
 };
 dialog.onkeydown=e=>{
  e.stopPropagation();
  if(e.target.tagName==='INPUT')return;
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
   e.preventDefault();jump(step+(e.key==='ArrowRight'?1:-1));
  }
 };
 document.getElementById('spiral-open').onclick=()=>{
  returnHash=location.hash;
  open();save();
 };
 get('close').onclick=()=>dialog.close();
 dialog.onclose=()=>{
  stop();save();
  if(direct())history.replaceState(history.state,'',location.pathname+location.search+returnHash);
  returnHash='';
 };
 window.addEventListener('pagehide',()=>{if(dialog.open){stop();save()}});
 window.addEventListener('hashchange',()=>{
  if(direct())open();
  else if(dialog.open)dialog.close();
 });
 new ResizeObserver(schedule).observe(panes);
 if(direct())open();
})();
