// Кватроскоп I · Две укладки одного и того же потока битов.
const kvSpiral=(()=>{
 'use strict';
 const dialog=document.getElementById('spiral');
 const get=name=>dialog.querySelector('[data-'+name+']');
 const panes=dialog.querySelector('.sp-panes');
 const size=get('size'),length=get('length'),limit=get('length-slider');
 const frame=get('step'),slider=get('slider'),play=get('play');
 const editor=get('sequence'),edit=dialog.querySelector('#sp-edit'),presets=dialog.querySelector('#sp-serpi');
 const choices=[...dialog.querySelectorAll('[data-source]')];
 const kinds=new Map(choices.map(b=>[b.dataset.source,b.textContent]));
 const tableKinds=new Map([['table-rows','Таблица · горизонтали →'],['table-diagonal','Таблица · диагонали ↗']]);
 let tableLine='';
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
 const customKey=key+':custom',maxBits=524288;
 let custom=['1001100'];
 try{custom=parseRows(localStorage.getItem(customKey)||'1001100')}catch{}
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
 function extend(result,n){
  while(result.length<n){
   const prev=result.at(-1);
   let line='';
   for(let x=0;x<=prev.length;x++)line+=Number(prev[x-1]||0)^Number(prev[x]||0);
   result.push(line);
  }
  return result;
 }
 function parseRows(text){
  if(text.length>2100000)throw Error('Слишком длинная запись.');
  const lines=text.split(/\r?\n/),out=[];
  let total=0;
  for(const [i,line] of lines.entries()){
   const row=line.replace(/[\s,;]+/g,'');
   if(!row)continue;
   if(/[^01]/.test(row))throw Error('Строка '+(i+1)+' · Введите только 0 и 1.');
   total+=row.length;
   if(total>maxBits)throw Error('Допустимо до 524 288 бит.');
   if(out.length>=2048)throw Error('Допустимо до 2 048 строк.');
   out.push(row);
  }
  if(!total)throw Error('Введите нули и единицы.');
  return out;
 }
 function sierpinski(kind,n){
  if(kind==='serp-carpet'){
   let grid=['1'];
   for(let i=0;i<n;i++){
    const full=grid.map(r=>r.repeat(3));
    grid=full.concat(grid.map(r=>r+'0'.repeat(r.length)+r),full);
   }
   return grid;
  }
  const compact=extend(['1'],n);
  if(kind==='serp-up')return compact.reverse();
  if(kind==='serp-not')return compact.map(line=>line.replace(/[01]/g,b=>b==='0'?'1':'0'));
  if(kind==='serp')return compact;
  const full=compact.map(line=>line.split('').join('0'));
  return kind==='serp90'?full:full.concat(full.slice(0,-1).reverse());
 }
 function readSource(kind,n,take){
  stop();source=kind==='custom'||kinds.has(kind)||tableKinds.has(kind)?kind:'triangle';
  const fromTable=tableKinds.has(source);
  const carpet=source==='serp-carpet',serpi=source.startsWith('serp');
  size.max=carpet?5:512;
  const dim=number(n,1,+size.max,carpet?3:serpi?32:source==='initial'?8:39);
  size.value=dim;
  get('dimension').hidden=source==='custom'||fromTable;
  get('size-label').textContent=carpet?'Порядок':source==='triangle'?'До числа':source==='serp-rhomb'?'До середины':'Рядов';
  if(source==='triangle')rows=unfold(dim);
  else if(source==='initial')rows=extend(ZZ_INITIAL_ROWS.slice(0,dim),dim);
  else if(serpi)rows=sierpinski(source,dim);
  else{
   // Длинную строку переносим только в левом окне. В ссылке и редакторе
   // сохраняются все исходные строки, в том числе ведущие нули.
   const input=fromTable?[tableLine]:custom;
   const wrap=Math.max(64,Math.ceil(Math.sqrt(input.join('').length)));
   rows=input.flatMap(line=>Array.from({length:Math.ceil(line.length/wrap)},(_,i)=>line.slice(i*wrap,(i+1)*wrap)));
  }
  width=source==='triangle'?2*dim:rows.reduce((w,line)=>Math.max(w,line.length),0);
  axis=dim%2?dim:dim-1;
  get('custom').setAttribute('aria-pressed',source==='custom');
  get('serpi').setAttribute('aria-pressed',serpi);
  const title='Источник · '+(source==='custom'?'Своя':tableKinds.get(source)||kinds.get(source));
  fields[0].button.textContent=title;fields[0].canvas.setAttribute('aria-label',title);
  starts=[];let start=0;
  for(const row of rows){starts.push(start);start+=row.length}
  bits=rows.join('');
  length.max=limit.max=bits.length;
  get('full').textContent='Все '+bits.length;
  for(const b of choices)b.setAttribute('aria-pressed',b.dataset.source===source);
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
  if(source==='custom')state.push(custom.join('.'));
  if(tableKinds.has(source))state.push(tableLine);
  try{localStorage.setItem(key,JSON.stringify(state))}catch{}
  if(direct()||dialog.open)history.replaceState(history.state,'','#spiral/'+state.join('/'));
 }
 function open(transfer){
  let state=[];
  if(transfer)state=transfer;
  else if(direct())state=location.hash.split('/').slice(1);
  else try{state=JSON.parse(localStorage.getItem(key))||[]}catch{}
  const [src,n,take,mode,at,text]=Array.isArray(state)?state:[];
  showPanel(null);
  let error='';
  if(tableKinds.has(src)){
   if(typeof text!=='string'||!text.length||text.length>maxBits||/[^01]/.test(text))error='В ссылке неверная строка таблицы.';
   else tableLine=text;
  }
  if(src==='custom'&&text){
   try{custom=parseRows(text.replaceAll('.','\n'))}catch{error='В ссылке неверная последовательность.'}
  }
  setMotion(mode);readSource(error?'triangle':src,n,take);move(number(at,0,count-1,0));
  if(!dialog.open)dialog.showModal();
  focus(-1);
  if(error){showPanel(edit);get('feedback').textContent=error}
 }
 function check(){
  try{
   const value=parseRows(editor.value);
   get('feedback').textContent='Битов · '+value.join('').length+' · Строк · '+value.length+' · Войдут в ссылку';
   editor.setAttribute('aria-invalid','false');get('apply').disabled=false;
   return value;
  }catch(e){
   get('feedback').textContent=e.message;editor.setAttribute('aria-invalid','true');get('apply').disabled=true;
  }
 }
 function showPanel(panel){
  edit.hidden=panel!==edit;presets.hidden=panel!==presets;
  get('custom').setAttribute('aria-expanded',!edit.hidden);
  get('serpi').setAttribute('aria-expanded',!presets.hidden);
  if(!panel)return;
  stop();
  if(panel===edit){
   editor.value=custom.join('\n');check();editor.focus();editor.select();
  }
 }
 get('custom').onclick=()=>showPanel(edit.hidden?edit:null);
 get('serpi').onclick=()=>showPanel(presets.hidden?presets:null);
 get('cancel').onclick=()=>{showPanel(null);get('custom').focus()};
 editor.oninput=check;
 get('import').onclick=()=>{
  editor.value=tableKinds.has(source)?tableLine:(source==='custom'?custom:rows).join('\n');check();editor.focus();
 };
 for(const b of edit.querySelectorAll('[data-sample]'))b.onclick=()=>{
  editor.value=b.dataset.sample;check();editor.focus();editor.select();
 };
 get('apply').onclick=()=>{
  const value=check();if(!value)return;
  custom=value;
  try{localStorage.setItem(customKey,custom.join('\n'))}catch{}
  showPanel(null);readSource('custom',1);save();get('custom').focus();
 };
 for(const b of choices)b.onclick=()=>{
  const kind=b.dataset.source;
  showPanel(null);
  if(kind===source)return;
  // Для сравнения −1 и сжатого Серпинского оставляем столько же строк.
  const n=kind.startsWith('serp')&&kind!=='serp-carpet'&&source!=='serp-carpet'&&source!=='custom'&&!tableKinds.has(source)
   ?(source==='triangle'?rows.length:+size.value):undefined;
  readSource(kind,n);save();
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
  if(e.key==='Escape'&&(!edit.hidden||!presets.hidden)){
   e.preventDefault();showPanel(null);return;
  }
  if(e.target===editor){
   if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();get('apply').click()}
   return;
  }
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
 // Передаём весь поток напрямую. Ранее записанная «Своя» остаётся отдельной.
 return (text,diagonal)=>{
  if(!text||/[^01]/.test(text))return 'Для Спирали нужны только 0 и 1. Проверьте значения ячеек.';
  if(text.length>maxBits)return 'Для Спирали допустимо до 524 288 бит. Уменьшите число рядов.';
  returnHash=location.hash;
  open([diagonal?'table-diagonal':'table-rows',1,text.length,motion,0,text]);
  save();
 };
})();
