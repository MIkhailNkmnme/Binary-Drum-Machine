// Кватроскоп I · Две укладки одного и того же потока битов.
const kvSpiral=(()=>{
 'use strict';
 const dialog=document.getElementById('spiral');
 const get=name=>dialog.querySelector('[data-'+name+']');
 const panes=dialog.querySelector('.sp-panes');
 const size=get('size'),length=get('length'),limit=get('length-slider');
 // Keep the shared Romb-2 control IDs local to this player.
 const bar=dialog.querySelector('#sp-transport'),root=bar.attachShadow({mode:'open'});
 root.append(bar.querySelector('template').content.cloneNode(true));
 root.getElementById('sp-player').prepend(document.getElementById('kv-player-template').content.cloneNode(true));
 const byId=id=>root.getElementById(id),player=window.RhombTransport;
 const frame=root.querySelector('[data-step]'),slider=byId('romb-frame-slider'),play=byId('romb-play');
 const speed=byId('romb-speed'),speedText=byId('romb-speed-value'),strideInput=byId('romb-step-size');
 const back=byId('romb-step-back'),next=byId('romb-step'),minus=byId('romb-step-minus'),plus=byId('romb-step-plus');
 const controls=player.mountControls({byId,draftTwo:false,modern:true});
 slider.min=0;slider.setAttribute('aria-label','Сдвиг по битам');
 strideInput.maxLength=6;strideInput.setAttribute('aria-label','Битов за шаг');
 const editor=get('sequence'),edit=dialog.querySelector('#sp-edit'),presets=dialog.querySelector('#sp-serpi');
 const choices=[...dialog.querySelectorAll('[data-source]')];
 const kinds=new Map(choices.map(b=>[b.dataset.source,b.textContent]));
 const tableKinds=new Map([['table-rows','Таблица · горизонтали →'],['table-diagonal','Таблица · диагонали ↗']]);
 let tableLine='',tableCode='';
 const colors=['#526977','#ff8fb6','#62d4ff','#ffdb75'];
 const fields=['Источник','A · Спираль','B · Зеркало ↘','A + B · Вместе','A ⊕ B · XOR'].map((title,i)=>{
  const section=document.createElement('section'),button=document.createElement('button'),canvas=document.createElement('canvas');
  button.textContent=title;
  button.style.setProperty('--tint',['#b6edd7',colors[2],colors[1],colors[3],'#cbb1ff'][i]);
  button.onclick=()=>wide?setWide(focused===i?'four':viewNames[i]):focus(focused===i?-1:i);
  canvas.setAttribute('role','img');canvas.setAttribute('aria-label',title);
  canvas.onpointerleave=()=>{if(hover){hover=null;highlight()}};
  section.append(button,canvas);panes.append(section);
  const markers=Array.from({length:2},()=>{
   const el=document.createElement('span');el.className='sp-marker';el.hidden=true;section.append(el);return el;
  });
  return {section,button,canvas,markers,ctx:canvas.getContext('2d')};
 });
 const mod=(n,m)=>(n%m+m)%m;
 const number=(v,min,max,fallback)=>Number.isSafeInteger(+v)&&v!==''?Math.min(max,Math.max(min,+v)):fallback;
 const direct=()=>/^#spiral(?:\/|$)/.test(location.hash);
 const key='kvadrotron:classic:spiral:v1';
 const customKey=key+':custom',maxBits=524288;
 let custom=['1001100'];
 try{custom=parseRows(localStorage.getItem(customKey)||'1001100')}catch{}
 let source,rows,bits,starts,width,axis,count,side,slots,positions,step,motion,focused=-1;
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
  setPitch(0);stop();source=kind==='custom'||kinds.has(kind)||tableKinds.has(kind)?kind:'triangle';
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
  get('full').firstElementChild.textContent='Все '+bits.length;
  for(const b of choices)b.setAttribute('aria-pressed',b.dataset.source===source);
  build(number(take,1,bits.length,bits.length));
 }
 // Оси экрана: X вправо, Y вниз. Начало (0,0), границы от −r до +r.
 // Отражение относительно диагонали ↘ меняет X и Y местами.
 function balance(text,n=text.length){
  let ones=0;
  for(let i=0;i<n;i++)if(text[i]==='1')ones++;
  const zeros=n-ones,diff=ones-zeros;
  const fmt=x=>x.toLocaleString('ru-RU');
  const share=x=>(x*100000%n?'≈':'')+fmt(x*100/n)+'%';
  return ['Символов '+fmt(n),'Нулей '+fmt(zeros)+' ('+share(zeros)+')',
          'Единиц '+fmt(ones)+' ('+share(ones)+')','Баланс (1 − 0) '+(diff>0?'+':'')+fmt(diff)];
 }
 function build(n){
  stop();hover=null;statsKey='';count=n;
  length.value=limit.value=count;
  get('balance').replaceChildren(...balance(bits,n).map(text=>{
   const span=document.createElement('span');span.textContent=text;return span;
  }));
  const r=Math.ceil((Math.sqrt(n)-1)/2);
  side=2*r+1;
  slots=new Int32Array(side*side).fill(-1);positions=new Int32Array(count);
  let x=0,y=0,dx=0,dy=-1,run=1,remaining=1,legs=0;
  for(let i=0;i<count;i++){
   positions[i]=(y+r)*side+x+r;slots[positions[i]]=i;
   x+=dx;y+=dy;
   if(!--remaining){
    [dx,dy]=[-dy,dx];
    if(++legs%2===0)run++;
    remaining=run;
   }
  }
  slider.max=frame.max=count-1;
  for(const b of [play,back,next,slider,frame,strideInput,...root.querySelectorAll('.romb-frame-zone')])b.disabled=count===1;
  syncStride();
  move(0);
 }
 function setMotion(value){
  motion=value==='both'?'both':'mirror';
  for(const b of dialog.querySelectorAll('[data-motion]'))b.setAttribute('aria-pressed',b.dataset.motion===motion);
 }
 function move(value){
  step=mod(value,count);
  slider.value=frame.value=step;
  syncTrack();
  get('offsets').textContent='A '+(motion==='both'&&step?'−'+step:'0')+' · B +'+step+' бит';
  search.changed();schedule();
 }
 const maxStride=()=>Math.max(1,count-1);
 const stride=()=>number(strideInput.value,1,maxStride(),1);
 player.mountStepEditor(strideInput,minus,plus,true,stride,maxStride);
 strideInput.title='Битов за шаг · Колёсико или ↑ ↓';
 minus.title='Уменьшить шаг на один бит';plus.title='Увеличить шаг на один бит';
 for(const b of [minus,plus])b.setAttribute('aria-label',b.title);
 player.bindSpeed(speed,speedText,true,null,true);
 function syncStride(){
  strideInput.value=stride();minus.disabled=stride()===1;plus.disabled=stride()===maxStride();
 }
 function syncTrack(){
  if(!count)return;
  byId('romb-frame-inline-value').textContent=step+' / '+(count-1);
  player.syncSliderOutline(controls.frameDecoration,slider.clientWidth,100*step/maxStride());
 }
 function syncSpeed(){
  const value=speed.valueAsNumber,delay=player.delayAt(value);
  speedText.textContent=delay?delay+' мс':'Макс';
  speed.setAttribute('aria-valuetext',speedText.textContent);
  const x=player.syncSliderOutline(controls.speedDecoration,speed.clientWidth,100*player.speedPosition(value));
  speed.style.setProperty('--speed-thumb-shift',(x-player.sliderThumbX(speed.clientWidth,100*value/117))+'px');
 }
 const observer=new ResizeObserver(()=>{syncTrack();syncSpeed()});
 observer.observe(slider);observer.observe(speed);
 function setPlaying(on){
  clearInterval(timer);timer=null;
  const hint=(on?'Пауза':'Пуск')+' · Пробел';
  if(zen)hiddenHints.set(play,hint);else play.title=hint;
  play.setAttribute('aria-label',on?'Пауза':'Пуск');play.setAttribute('aria-pressed',String(on));
  if(on)timer=setInterval(()=>{
   if(!document.hidden&&!search.waiting())move(step+stride());
  },player.delayAt(speed.valueAsNumber));
 }
 function stop(){setPlaying(false)}
 const up=get('up');
 function toTop(){dialog.scrollTop=dialog.scrollLeft=0;up.hidden=true}
 up.onclick=()=>{toTop();get('close').focus({preventScroll:true})};
 dialog.onscroll=()=>{up.hidden=dialog.scrollTop<12};
 function focus(i){
  toTop();
  focused=i;hover=null;panes.classList.toggle('single',i!==-1);
  fields.forEach(({section,button},k)=>{
   section.hidden=wide==='four'?k===0:i!==-1&&k!==i;
   button.title=i===k?(wide?'Показать все четыре спирали':'Показать все виды'):'Развернуть на всё поле';
   button.setAttribute('aria-expanded',i===k);
  });
  schedule();
 }
 // Fullscreen is requested only on a user gesture. Linked layouts can
 // always fill the viewport, including browsers without the Fullscreen API.
 const view=dialog.querySelector('.sp-view'),viewNames=['','a','b','ab','xor'];
 const wideButtons=[...view.querySelectorAll('[data-wide]')];
 const phaseButtons=[get('phases'),byId('sp-phases')];
 let phases=false;
 function setPhases(on,update=true){
  phases=on;
  for(const b of phaseButtons)b.setAttribute('aria-pressed',String(on));
  if(!update)return;
  const url=new URL(location.href);
  if(on)url.searchParams.set('phases','1');else url.searchParams.delete('phases');
  history.replaceState(history.state,'',url);
  setPitch(0);save();
 }
 for(const b of phaseButtons)b.onclick=()=>setPhases(!phases);
 let wide='',nativeOpen=false,zen=false;
 // The player has its own shadow root. Keep accessible names in both modes.
 const hiddenHints=new Map();
 function syncZenHints(){
  if(zen){
   for(const node of [...panes.querySelectorAll('canvas[title]'),...root.querySelectorAll('[title]')]){
    hiddenHints.set(node,node.title);
    node.removeAttribute('title');
   }
  }else{
   for(const [node,hint] of hiddenHints)node.title=hint;
   hiddenHints.clear();
  }
 }
 // Save a fraction of the available horizontal travel so resizing cannot
 // strand the player off screen. Moving the grip never pans the bit field.
 const grip=byId('sp-grip'),dockKey=key+':player-x';
 let dock=0,drag=null;
 function positionPlayer(value,remember=false){
  dock=Math.min(1,Math.max(0,Number.isFinite(value)?value:0));
  bar.style.setProperty('--player-x',100*dock+'%');
  grip.setAttribute('aria-valuenow',String(Math.round(dock*100)));
  if(remember)try{localStorage.setItem(dockKey,String(dock))}catch{}
 }
 try{positionPlayer(Number(localStorage.getItem(dockKey)))}catch{}
 grip.onpointerdown=e=>{
  if(!zen||e.button!==0||drag)return;
  drag={id:e.pointerId,x:e.clientX,start:dock};
  grip.setPointerCapture(e.pointerId);
 };
 grip.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  const travel=view.clientWidth-bar.offsetWidth;
  if(travel>0)positionPlayer(drag.start+(e.clientX-drag.x)/travel);
 };
 grip.onlostpointercapture=e=>{
  if(drag?.id!==e.pointerId)return;
  drag=null;positionPlayer(dock,true);
 };
 grip.ondblclick=()=>positionPlayer(.5,true);
 grip.onkeydown=e=>{
  const move={ArrowLeft:dock-.05,ArrowRight:dock+.05,Home:0,End:1,Enter:.5};
  if(!Object.hasOwn(move,e.key))return;
  e.preventDefault();e.stopPropagation();positionPlayer(move[e.key],true);
 };
 function native(){
  if(document.fullscreenElement||!document.fullscreenEnabled||!view.requestFullscreen)return;
  view.requestFullscreen({navigationUI:'hide'}).catch(()=>{
   get('wide-native').title='Браузер разрешил только размер окна';
  });
 }
 function setWide(name,fullscreen=false,update=true,clean=false){
  cancelTouch();
  wide=wideButtons.some(b=>b.dataset.wide===name)?name:'';
  zen=!!wide&&clean;
  dialog.classList.toggle('sp-wide',!!wide);
  dialog.classList.toggle('sp-zen',zen);
  syncZenHints();
  bar.toggleAttribute('data-floating',zen);
  groups.wide(!!wide);
  get('zen').setAttribute('aria-pressed',String(zen));
  panes.classList.toggle('four',wide==='four');
  for(const button of wideButtons)button.setAttribute('aria-pressed',String(wide===button.dataset.wide));
  get('wide-native').hidden=!document.fullscreenEnabled||!!document.fullscreenElement;
  const index=wide&&wide!=='four'?viewNames.indexOf(wide):-1;
  if(zen||!wide||index!==focused||!update)setPitch(0);
  focus(index);
  if(wide&&fullscreen)native();
  if(!wide&&document.fullscreenElement===view)document.exitFullscreen().catch(()=>{});
  if(update){
   const url=new URL(location.href);
   if(wide)url.searchParams.set('wide',wide);else url.searchParams.delete('wide');
   if(zen)url.searchParams.set('zen','1');else url.searchParams.delete('zen');
   history.replaceState(history.state,'',url);save();
  }
 }
 for(const button of wideButtons)button.onclick=()=>setWide(button.dataset.wide,true);
 let beforeZen=null;
 function toggleZen(){
  if(!zen){
   beforeZen={wide,focused,pitch,view:viewCenter.slice(),source:sourceCenter.slice()};
   setWide(wide||viewNames[focused]||'four',false,true,true);
   return;
  }
  const prior=beforeZen;
  beforeZen=null;
  setWide(prior?prior.wide:wide);
  if(prior){
   focus(prior.focused);setPitch(prior.pitch);
   viewCenter.splice(0,2,...prior.view);sourceCenter.splice(0,2,...prior.source);
  }
 }
 get('zen').onclick=toggleZen;
 // Middle click toggles once, before the browser can start auto-scrolling.
 dialog.addEventListener('mousedown',e=>{
  if(e.button!==1||e.composedPath()[0].closest('input,textarea,select,a'))return;
  e.preventDefault();e.stopPropagation();toggleZen();
 },true);
 dialog.addEventListener('auxclick',e=>{
  if(e.button===1&&!e.composedPath()[0].closest('input,textarea,select,a'))e.preventDefault();
 });
 // Use the system double-click interval on desktop. A single mouse click
 // leaves Zen in place. The grip and the controls keep their own gestures.
 const onField=e=>!e.target.closest('#sp-transport,.sp-screen,button')&&(zen||e.target.closest('canvas'));
 let touchExit=0,lastTap=null,tap=null,ignoreDouble=false;
 const fingers=new Set();
 function cancelTouch(){
  clearTimeout(touchExit);touchExit=0;lastTap=null;
 }
 view.addEventListener('dblclick',e=>{
  if(e.button!==0||ignoreDouble||!onField(e))return;
  e.preventDefault();e.stopPropagation();play.click();
 });
 view.addEventListener('pointerdown',e=>{
  if(!onField(e)||e.button!==0){cancelTouch();tap=null;ignoreDouble=true;return}
  fingers.add(e.pointerId);
  ignoreDouble=e.pointerType==='touch'||fingers.size!==1;
  tap=fingers.size===1?[e.clientX,e.clientY]:null;
  clearTimeout(touchExit);
  if(!tap||e.pointerType!=='touch')cancelTouch();
 },true);
 view.addEventListener('pointermove',e=>{
  if(tap&&Math.hypot(e.clientX-tap[0],e.clientY-tap[1])>5){
   tap=null;ignoreDouble=true;cancelTouch();
  }
 });
 view.addEventListener('pointercancel',e=>{fingers.delete(e.pointerId);tap=null;cancelTouch()});
 view.addEventListener('pointerup',e=>{
  fingers.delete(e.pointerId);
  if(tap&&!fingers.size&&e.pointerType==='touch'){
   if(lastTap&&e.timeStamp-lastTap.time<=400&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<=24){
    cancelTouch();play.click();
   }else{
    lastTap={time:e.timeStamp,x:e.clientX,y:e.clientY};
    touchExit=setTimeout(()=>{cancelTouch();if(dialog.open&&zen)toggleZen()},400);
   }
  }
  tap=null;
 });
 get('wide-native').onclick=native;
 get('wide-exit').onclick=()=>setWide('');
 get('wide-fit').onclick=()=>setPitch(0);
 document.addEventListener('fullscreenchange',()=>{
  const active=document.fullscreenElement===view;
  get('wide-native').hidden=active||!document.fullscreenEnabled;
  if(nativeOpen&&!active&&wide&&dialog.open)setWide('');
  nativeOpen=active;
  schedule();
 });
 dialog.addEventListener('cancel',e=>{if(wide){e.preventDefault();setWide('')}});
 const reflect=p=>(p%side)*side+Math.floor(p/side);
 const shiftA=()=>motion==='both'?step:0;
 const indexA=p=>slots[p]<0?-1:mod(slots[p]+shiftA(),count);
 const indexB=p=>slots[reflect(p)]<0?-1:mod(slots[reflect(p)]-step,count);
 // Левый край задаёт последнее нечётное число, правый — последнее чётное.
 const sourceX=i=>source==='triangle'?axis-(i%2?i:0):(width-rows[i].length)/2;

 // Размер задаём в пикселях одной клетки. У четырёх проекций общий
 // центр в координатах решётки. У исходных строк своя система координат.
 const viewCenter=[.5,.5],sourceCenter=[.5,.5];
 const centerOf=f=>f===fields[0]?sourceCenter:viewCenter;
 let pitch=0;
 const activeField=()=>fields[focused<0?1:focused];
 const fitSize=f=>{
  const margin=zen?0:12;
  return Math.max(.001,Math.min((f.canvas.clientWidth-margin)/f.cols,(f.canvas.clientHeight-margin)/f.rows));
 };
 function origin(span,n,u,center){
  const length=n*u;
  const pad=zen?0:6;
  if(length<=span-2*pad)return (span-length)/2;
  return Math.min(pad,Math.max(span-pad-length,span/2-center*length));
 }
 function setPitch(value){
  pitch=value?Math.min(96,value):0;
  hover=null;
  if(!pitch){viewCenter.fill(.5);sourceCenter.fill(.5)}
  panes.classList.toggle('zoomed',pitch>0);
  get('fit').firstElementChild.textContent=pitch?+pitch.toFixed(2)+' пикс.':'Вписано';
  get('smaller').disabled=!pitch;
  get('larger').disabled=pitch>=96;
  schedule();
 }
 function resizeAt(f,next,anchor,point){
  const fit=fitSize(f);
  if(next<=fit){setPitch(0);return}
  setPitch(next);
  const u=Math.max(pitch,fit),center=centerOf(f);
  const spans=[f.canvas.clientWidth,f.canvas.clientHeight],dims=[f.cols,f.rows];
  for(let i=0;i<2;i++){
   const length=dims[i]*u;
   const wanted=(anchor[i]+(spans[i]/2-point[i])/u)/dims[i];
   center[i]=(spans[i]/2-origin(spans[i],dims[i],u,wanted))/length;
  }
 }
 function magnify(f,factor,point){
  if(!f.u)return;
  const u=Math.max(pitch,fitSize(f)),c=centerOf(f);
  const anchor=[(point[0]-origin(f.canvas.clientWidth,f.cols,u,c[0]))/u,
                (point[1]-origin(f.canvas.clientHeight,f.rows,u,c[1]))/u];
  resizeAt(f,u*factor,anchor,point);
 }
 function zoomBy(factor){
  const f=activeField();
  magnify(f,factor,[f.canvas.clientWidth/2,f.canvas.clientHeight/2]);
 }
 get('fit').onclick=()=>setPitch(0);
 get('digits').onclick=()=>setPitch(24);
 get('larger').onclick=()=>zoomBy(2);
 get('smaller').onclick=()=>zoomBy(.5);
 for(const [i,f] of fields.entries()){
  const c=f.canvas,contacts=new Map();
  c.title='Двойной щелчок · Пуск или пауза. Клик колёсиком · Дзен на всё окно. Вращение колеса или два пальца меняют масштаб. Потяните для сдвига.';
  c.addEventListener('wheel',e=>{
   if(!e.ctrlKey&&!pitch&&dialog.scrollHeight>dialog.clientHeight+2)return;
   e.preventDefault();
   const delta=e.deltaY*(e.deltaMode?16:1);
   magnify(f,Math.exp(-Math.max(-1,Math.min(1,delta*.003))),[e.offsetX,e.offsetY]);
  },{passive:false});
  let drag;
  function gesture(){
   const [a,b]=contacts.values();
   if(!a)return null;
   return {point:b?[(a[0]+b[0])/2,(a[1]+b[1])/2]:a,gap:b?Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1])):1};
  }
  function begin(){
   const g=gesture();
   drag=g&&{...g,u:f.u,anchor:[(g.point[0]-f.x)/f.u,(g.point[1]-f.y)/f.u]};
  }
  c.onpointerdown=e=>{
   if(e.button!==0||!f.u||contacts.size>=2)return;
   inspect(i,e);
   contacts.set(e.pointerId,[e.offsetX,e.offsetY]);c.setPointerCapture(e.pointerId);begin();
  };
  c.onpointermove=e=>{
   if(!contacts.has(e.pointerId)){inspect(i,e);return}
   contacts.set(e.pointerId,[e.offsetX,e.offsetY]);
   if(!pitch&&contacts.size===1)return;
   const g=gesture();
   resizeAt(f,drag.u*g.gap/drag.gap,drag.anchor,g.point);
  };
  c.onpointerup=c.onpointercancel=c.onlostpointercapture=e=>{
   if(contacts.delete(e.pointerId))begin();
  };
 }

 // У мелких ячеек нет подписей. Готовим растр целиком и выводим одним
 // drawImage. Для источника храним половины клетки по X у нечётных строк.
 const palette=[...colors,'#91a6b2','#008a61','#cbb1ff'];
 const rgba=palette.map(hex=>new Uint32Array(new Uint8Array([
  ...[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)),255
 ]).buffer)[0]);
 // Four disjoint residue classes of the original square. The centre is
 // unchanged. Only the placement of the copies depends on the viewport.
 function phaseBox(w,h,W,H,enabled){
  if(!enabled||w<2)return {cols:w,rows:h,dx:0,dy:0};
  const half=(w+1)>>1,long=w+2*(half+1),short=2*half+1;
  const cols=W>=H?long:Math.max(short,Math.min(long,Math.floor(long*W/H)));
  const rows=W>=H?Math.max(short,Math.min(long,Math.floor(long*H/W))):long;
  return {cols,rows,dx:(cols-w)/2,dy:(rows-h)/2};
 }
 function corners(f,box){
  if(!box.dx)return null;
  return [0,1,2,3].map(id=>{
   const rx=id&1,ry=id>>1,cols=(side+1-rx)>>1,rows=(side+1-ry)>>1;
   return {rx,ry,cols,rows,u:f.u,ctx:f.ctx,W:f.W,H:f.H,
    x:f.x+((rx?box.cols-cols:0)-box.dx)*f.u,
    y:f.y+((ry?box.rows-rows:0)-box.dy)*f.u};
  });
 }
 function prepare(field,w,h){
  const {canvas,ctx}=field;
  const W=canvas.clientWidth,H=canvas.clientHeight,ratio=window.devicePixelRatio||1;
  const cw=Math.round(W*ratio),ch=Math.round(H*ratio);
  if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch}
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,W,H);
  const box=phaseBox(w,h,W,H,phases&&field!==fields[0]);
  field.cols=box.cols;field.rows=box.rows;
  const u=field.u=Math.max(pitch,fitSize(field)),center=centerOf(field);
  field.x=origin(W,box.cols,u,center[0])+box.dx*u;
  field.y=origin(H,box.rows,u,center[1])+box.dy*u;
  field.W=W;field.H=H;
  field.corners=corners(field,box);
  field.dense=u<6&&w*h>=4096;
  if(field.dense){
   const stride=field===fields[0]?2*w:w;
   const layer=field.layer??=document.createElement('canvas');
   if(!field.image||layer.width!==stride||layer.height!==h){
    layer.width=stride;layer.height=h;
    field.image=layer.getContext('2d').createImageData(stride,h);
    field.pixels=new Uint32Array(field.image.data.buffer);
   }else field.pixels.fill(0);
   if(field.corners){
    const atlas=field.atlas??=document.createElement('canvas');
    if(!field.quarters||atlas.width!==w){
     atlas.width=w;atlas.height=h;
     field.quarters=atlas.getContext('2d').createImageData(w,h);
     field.packed=new Uint32Array(field.quarters.data.buffer);
    }
   }
  }else{
   ctx.textAlign='center';ctx.textBaseline='middle';
   ctx.font='bold '+Math.min(32,Math.max(8,Math.floor(u*.52)))+'px monospace';
  }
 }
 function flush(field){
  if(field.section.hidden||!field.dense||field.u<=0)return;
  const {ctx,layer,image,x,y,u}=field;
  layer.getContext('2d').putImageData(image,0,0);
  ctx.imageSmoothingEnabled=u*(window.devicePixelRatio||1)<1;
  ctx.drawImage(layer,x,y,(field===fields[0]?width:side)*u,layer.height*u);
  if(!field.corners)return;
  // Pack exact original pixels, including transparent holes, before any
  // display scaling. Each source index is visited once across the four tiles.
  const half=(side+1)>>1;
  for(const q of field.corners){
   for(let r=0;r<q.rows;r++){
    let p=(2*r+q.ry)*side+q.rx,dst=(r+q.ry*half)*side+q.rx*half;
    for(let c=0;c<q.cols;c++,p+=2)field.packed[dst++]=field.pixels[p];
   }
  }
  // Read the four packed rectangles back in the original order. A blank
  // pixel is part of the lattice, so the comparison covers every position.
  for(let y=0,k=0;y<side;y++){
   const row=((y>>1)+(y&1)*half)*side;
   for(let x=0;x<side;x++,k++){
    if(field.packed[row+(x>>1)+(x&1)*half]!==field.pixels[k])throw Error('Ошибка сборки фаз в клетке '+x+', '+y);
   }
  }
  field.atlas.getContext('2d').putImageData(field.quarters,0,0);
  for(const q of field.corners)ctx.drawImage(field.atlas,q.rx*half,q.ry*half,q.cols,q.rows,q.x,q.y,q.cols*u,q.rows*u);
 }
 function cell(field,x,y,color,text,outline=false){
  const {ctx,u}=field;
  if(u<=0)return;
  if(field.corners)cell(field.corners[(x&1)+2*(y&1)],x>>1,y>>1,color,text,outline);
  if(field.corners||field.rx!==undefined){
   if(field.x+x*u>=field.W||field.y+y*u>=field.H||field.x+(x+1)*u<=0||field.y+(y+1)*u<=0)return;
  }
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
 }
 // Маркеры живут поверх холстов. Наведение не перестраивает пять карт.
 function mark(field,x,y){
  if(field.section.hidden||field.u<=0)return;
  if(field.x+x*field.u>=field.W||field.y+y*field.u>=field.H||
     field.x+(x+1)*field.u<=0||field.y+(y+1)*field.u<=0)return;
  const marker=field.markers[field.used++];
  const {canvas,u}=field;
  marker.style.left=canvas.offsetLeft+field.x+(x+.5)*u+'px';
  marker.style.top=canvas.offsetTop+field.y+(y+.5)*u+'px';
  marker.style.width=marker.style.height=Math.max(5,u-1)+'px';
  marker.hidden=false;
 }
 function highlight(){
  for(const f of fields){
   f.used=0;
   for(const marker of f.markers)marker.hidden=true;
  }
  const p=hover?.p,selected=hover?.id;
  const a=p===undefined?selected:indexA(p),b=p===undefined?selected:indexB(p);
  if(hover){
   for(const id of new Set([a,b]))if(id>=0){
    const row=starts.findLastIndex(start=>start<=id);
    mark(fields[0],sourceX(row)+id-starts[row],row);
   }
   const pa=p??positions[mod(selected-shiftA(),count)];
   const pb=p??reflect(positions[mod(selected+step,count)]);
   const at=(f,k)=>mark(f,k%side,Math.floor(k/side));
   if(a>=0)at(fields[1],pa);
   if(b>=0)at(fields[2],pb);
   for(const k of new Set([pa,pb])){
    at(fields[3],k);
    if(indexA(k)>=0&&indexB(k)>=0)at(fields[4],k);
   }
  }
  const label=i=>i<0?'пусто':'№'+(i+1)+' = '+bits[i];
  get('info').textContent=selected!==undefined?'Исходный бит '+label(selected):
   p!==undefined?'A '+label(a)+'   ·   B '+label(b)+'   ·   XOR '+(a<0||b<0?'—':Number(bits[a])^Number(bits[b])):
   'Из центра ↑ → ↓ ← · 01 приближает до цифр · Потяните для сдвига · Заголовок разворачивает вид';
 }
 function inspect(i,e){
  const field=fields[i],box=field.canvas.getBoundingClientRect();
  if(zen||!field.u||field.u<=0||pending)return;
  const px=e.clientX-box.left,py=e.clientY-box.top;
  let x=(px-field.x)/field.u,y=Math.floor((py-field.y)/field.u);
  if(field.corners)for(const q of field.corners){
   const col=Math.floor((px-q.x)/q.u),row=Math.floor((py-q.y)/q.u);
   if(col>=0&&col<q.cols&&row>=0&&row<q.rows){x=2*col+q.rx;y=2*row+q.ry;break}
  }
  const last=hover;hover=null;
  if(i===0&&rows[y]){
   const col=Math.floor(x-sourceX(y)),id=starts[y]+col;
   if(col>=0&&col<rows[y].length&&id<count)hover={id};
  }else if(i&&x>=0&&x<side&&y>=0&&y<side){
   const p=y*side+Math.floor(x);
   if(indexA(p)>=0||indexB(p)>=0)hover={p};
  }
  if(last?.id!==hover?.id||last?.p!==hover?.p)highlight();
 }
 let statsKey='';
 function render(){
  const [src,A,B,both,xor]=fields;
  if(!src.section.hidden){
   prepare(src,width,rows.length);
   rows.forEach((row,y)=>{
    if(!src.dense&&(src.y+y*src.u>=src.H||src.y+(y+1)*src.u<=0))return;
    const left=sourceX(y);
    const from=src.dense?0:Math.max(0,Math.floor(-src.x/src.u-left));
    const end=src.dense?row.length:Math.min(row.length,Math.ceil((src.W-src.x)/src.u-left));
    for(let x=from;x<end&&starts[y]+x<count;x++){
     const color=row[x]==='1'?5:4;
     if(src.dense){
      const pos=2*(y*width+left+x);
      src.pixels[pos]=src.pixels[pos+1]=rgba[color];
     }else cell(src,left+x,y,palette[color],row[x]);
    }
   });
  }
  const showA=!A.section.hidden,showB=!B.section.hidden,showBoth=!both.section.hidden,showXor=!xor.section.hidden;
  for(const f of [A,B,both,xor])if(!f.section.hidden)prepare(f,side,side);
  // Статистика всегда по всему потоку, при панорамировании не меняется.
  const key=count+'-'+motion+'-'+step;
  if(statsKey!==key){
   let same=0,diff=0,alone=0,diagonal=0;
   for(let k=0;k<slots.length;k++){
    const i=indexA(k),j=indexB(k);
    if(i<0||j<0){if(i>=0||j>=0)alone++;continue}
    if(k%(side+1)===0)diagonal++;
    if(bits[i]===bits[j])same++;else diff++;
   }
   const pairs=!step&&same+diff>diagonal?
    'Совпало пар ↘ '+(same-diagonal)/2+' из '+(same+diff-diagonal)/2+' · ':'';
   get('stats').textContent=pairs+'Клетки XOR 0 · '+same+' / XOR 1 · '+diff+' / Без пары · '+alone;
   statsKey=key;
  }
  let x0=side,y0=side,x1=0,y1=0;
  for(const f of [A,B,both,xor])if(!f.section.hidden){
   if(f.dense||f.corners){x0=y0=0;x1=y1=side;break}
   x0=Math.max(0,Math.min(x0,Math.floor(-f.x/f.u)));
   y0=Math.max(0,Math.min(y0,Math.floor(-f.y/f.u)));
   x1=Math.min(side,Math.max(x1,Math.ceil((f.W-f.x)/f.u)));
   y1=Math.min(side,Math.max(y1,Math.ceil((f.H-f.y)/f.u)));
  }
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
   const k=y*side+x;
   const i=indexA(k),j=indexB(k);
   if(i<0&&j<0)continue;
   const u=bits[i],v=bits[j];
   if(i>=0&&showA){
    const color=u==='1'?2:0;
    if(A.dense)A.pixels[k]=rgba[color];else cell(A,x,y,colors[color],u);
   }
   if(j>=0&&showB){
    const color=v==='1'?1:0;
    if(B.dense)B.pixels[k]=rgba[color];else cell(B,x,y,colors[color],v);
   }
   if(i<0||j<0){
    if(showBoth){
     const color=i<0?1:2;
     if(both.dense)both.pixels[k]=rgba[color];else cell(both,x,y,colors[color],u??v,true);
    }
    continue;
   }
   const bit=u!==v;
   if(showBoth){
    const color=(u==='1'?2:0)+(v==='1'?1:0);
    if(both.dense)both.pixels[k]=rgba[color];else cell(both,x,y,colors[color],u+v);
   }
   if(showXor){
    const color=bit?6:0;
    if(xor.dense)xor.pixels[k]=rgba[color];else cell(xor,x,y,palette[color],bit?'1':'0');
   }
  }
  for(const field of fields)flush(field);
  search.paint(fields);
  highlight();
 }
 function schedule(){
  if(pending||!dialog.open)return;
  pending=true;requestAnimationFrame(()=>{pending=false;if(dialog.open)render()});
 }

 // Для обычной шахматки храним чередование, для диагоналей — длины
 // одноцветных отрезков. Старые ссылки с буквальной строкой тоже читаются.
 function encodeTable(text){
  if(text.length<64)return text;
  if(!/00|11/.test(text))return 'a'+text[0]+'.'+text.length;
  const runs=[];
  for(let i=0,j=0;i<text.length;i=j){
   while(j<text.length&&text[j]===text[i])j++;
   runs.push(j-i);
   if(runs.length>4096)return text;
  }
  const code='r'+text[0]+'.'+runs.join('.');
  return code.length<text.length?code:text;
 }
 function decodeTable(code){
  if(typeof code!=='string'||!code.length||code.length>maxBits)return '';
  if(!/[^01]/.test(code))return code;
  if(code.length>30000||!/^([ar])[01]\./.test(code))return '';
  const runs=code.slice(3).split('.');
  if(runs.length>4096||code[0]==='a'&&runs.length!==1)return '';
  let bit=+code[1],text='';
  for(const run of runs){
   if(!/^[1-9]\d{0,5}$/.test(run)||+run>maxBits-text.length)return '';
   if(code[0]==='a')return (bit?'10':'01').repeat(Math.ceil(+run/2)).slice(0,+run);
   text+=String(bit).repeat(+run);bit=1-bit;
  }
  return text;
 }
 function stateOfFrame(){
  const state=[source,+size.value,count,motion,step];
  if(source==='custom')state.push(custom.join('.'));
  if(tableKinds.has(source))state.push(tableCode);
  return state;
 }
 function save(){
  const state=stateOfFrame();
  try{localStorage.setItem(key,JSON.stringify(state))}catch{}
  if(direct()||dialog.open)history.replaceState(history.state,'','#spiral/'+state.join('/'));
 }
 function open(transfer,restoring=false){
  let state=[];
  if(transfer)state=transfer;
  else if(direct())state=location.hash.split('/').slice(1);
  else try{state=JSON.parse(localStorage.getItem(key))||[]}catch{}
  const [src,n,take,mode,at,text]=Array.isArray(state)?state:[];
  showPanel(null);
  let error='';
  if(tableKinds.has(src)){
   tableLine=decodeTable(text);
   if(!tableLine)error='В ссылке неверная строка таблицы.';
   else tableCode=encodeTable(tableLine);
  }
  if(src==='custom'&&text){
   try{custom=parseRows(text.replaceAll('.','\n'))}catch{error='В ссылке неверная последовательность.'}
  }
  setMotion(mode);readSource(error?'triangle':src,n,take);move(number(at,0,count-1,0));
  if(!dialog.open){
   dialog.showModal();
   dialog.dispatchEvent(new Event('spiralopen'));
  }
  beforeZen=null;
  const params=new URLSearchParams(location.search);
  setPhases(params.get('phases')==='1',false);
  setWide(params.get('wide')||(params.get('zen')==='1'?'four':''),false,false,params.get('zen')==='1');
  if(!restoring)search.opened();
  if(error){showPanel(edit);get('feedback').textContent=error}
 }
 function check(){
  try{
   const value=parseRows(editor.value);
   get('feedback').textContent='Строк '+value.length+' · '+balance(value.join('')).join(' · ');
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
 get('cancel').onclick=()=>{showPanel(null);groups.focusSource()};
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
  showPanel(null);readSource('custom',1);save();groups.focusSource();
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
 frame.onfocus=()=>{if(timer){stop();save()}};
 frame.onchange=()=>{stop();move(number(frame.value,0,count-1,step));save()};
 slider.oninput=()=>{stop();move(+slider.value)};slider.onchange=save;
 function jump(to){stop();move(to);save()}
 byId('romb-reset').onclick=()=>jump(0);
 back.onclick=()=>jump(step-stride());
 next.onclick=()=>jump(step+stride());
 play.onclick=()=>{if(timer){stop();save()}else setPlaying(true)};
 speed.oninput=()=>{syncSpeed();if(timer)setPlaying(true)};
 strideInput.onchange=syncStride;
 for(const input of [strideInput,frame]){
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();input.blur()}};
 }
 dialog.onkeydown=e=>{
  e.stopPropagation();
  const target=e.composedPath()[0];
  if(e.defaultPrevented)return;
  if(e.key==='Escape'&&!zen&&groups.escape()){e.preventDefault();return}
  if(target.closest('.zgh-head')&&e.key!=='Escape')return;
  if(!e.ctrlKey&&!e.altKey&&!e.metaKey&&!target.closest('input,textarea,select')){
   if(e.code==='KeyF'){e.preventDefault();if(!e.repeat)setPhases(!phases);return}
   if(e.code==='KeyZ'){e.preventDefault();if(!e.repeat)toggleZen();return}
   if((e.code==='Space'||e.key===' ')&&!target.closest('#sp-find,#sp-groups')){e.preventDefault();if(!e.repeat)play.click();return}
  }
  if(e.key==='Escape'&&zen){e.preventDefault();toggleZen();return}
  if(e.key==='Escape'&&wide){e.preventDefault();setWide('');return}
  if(e.key==='Escape'&&(!edit.hidden||!presets.hidden)){
   e.preventDefault();showPanel(null);return;
  }
  if(e.key==='Escape'&&search.escape()){e.preventDefault();return}
  if(e.target.closest('#sp-find'))return;
  if(e.target===editor){
   if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();get('apply').click()}
   return;
  }
  if(target.matches('input,textarea,select'))return;
  if(e.key==='Home'){e.preventDefault();toTop();return}
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
   e.preventDefault();jump(step+(e.key==='ArrowRight'?stride():-stride()));
  }
 };
 document.getElementById('spiral-open').onclick=()=>{
  returnHash=location.hash;
  open();save();
 };
 get('close').onclick=()=>dialog.close();
 dialog.onclose=()=>{
  stop();search.close();if(wide)setWide('');save();
  if(direct())history.replaceState(history.state,'',location.pathname+location.search+returnHash);
  returnHash='';
 };
 window.addEventListener('pagehide',()=>{if(dialog.open){stop();save()}});
 window.addEventListener('hashchange',()=>{
  if(direct())open();
  else if(dialog.open)dialog.close();
 });
 // The grid uses the same slot indices as render, including partial rings.
 function plane(field){
  if(field===0){
   const scale=rows.some((_,y)=>!Number.isInteger(sourceX(y)))?2:1;
   const w=(width-1)*scale+1;
   const values=new Int8Array(w*rows.length).fill(-1);
   rows.forEach((row,y)=>{
    const offset=y*w+sourceX(y)*scale;
    for(let x=0;x<row.length&&starts[y]+x<count;x++)values[offset+x*scale]=+row[x];
   });
   return {width:w,height:rows.length,values,scale};
  }
  const values=new Int8Array(slots.length).fill(-1);
  for(let p=0;p<values.length;p++){
   if(field===1){const a=indexA(p);if(a>=0)values[p]=+bits[a]}
   else if(field===2){const b=indexB(p);if(b>=0)values[p]=+bits[b]}
   else{
    const a=indexA(p),b=indexB(p);
    if(a>=0&&b>=0)values[p]=bits[a]^bits[b];
   }
  }
  return {width:side,height:side,scale:1,values};
 }
 function snapshot(){
  const state=stateOfFrame();
  state[4]=0; // shared by all matching frames of the same run
  const name=fields[0].button.textContent.replace('Источник · ','');
  return {state,step,title:name+' · '+count+' бит · '+(motion==='both'?'навстречу':'только B')};
 }
 function reveal(i,points){
  focus(i);
  const f=fields[i],xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
  const l=Math.min(...xs),t=Math.min(...ys),w=Math.max(...xs)-l+1,h=Math.max(...ys)-t+1;
  const box=phaseBox(side,side,f.canvas.clientWidth,f.canvas.clientHeight,phases&&i);
  const cols=i?box.cols:width,nrows=i?box.rows:rows.length;
  setPitch(Math.min(32,(f.canvas.clientWidth-12)/(w+2),(f.canvas.clientHeight-12)/(h+2)));
  const c=centerOf(f);
  c[0]=(box.dx+l+w/2)/cols;c[1]=(box.dy+t+h/2)/nrows;
  f.section.scrollIntoView({block:'nearest'});
 }
 // A separate canvas keeps the full lattice in the PNG, even at 96× zoom.
 // Source pitch is even so a half-cell origin is an integer pixel.
 function image(title,at,paint){
  const output=document.createElement('canvas'),ctx=output.getContext('2d');
  const box=phaseBox(side,side,1,1,phases);
  const unit=Math.max(phases?2:4,Math.min(24,Math.floor(1500/box.cols)));
  const srcUnit=2*Math.max(1,Math.min(12,Math.floor(1700/Math.max(width,rows.length)/2)));
  const col=Math.max(360,box.cols*unit+24),first=Math.max(360,width*srcUnit+24);
  const row=Math.max(180,box.rows*unit+56);
  const body=Math.max(2*row,rows.length*srcUnit+56);
  output.width=first+col*2;output.height=body+64;
  ctx.fillStyle='#0b1721';ctx.fillRect(0,0,output.width,output.height);
  ctx.font='bold 20px system-ui';ctx.fillStyle='#ecf6ff';
  ctx.fillText('Спираль · Кадр '+at+' · '+title,16,33,output.width-32);
  const maps=fields.map((f,i)=>{
   const x=i?first+(i%2?0:col):0,y=64+(i>2?row:0),u=i?unit:srcUnit;
   ctx.fillStyle='#122331';ctx.fillRect(x+1,y,i?col-2:first-2,32);
   ctx.fillStyle='#b2eaff';ctx.font='bold 15px system-ui';
   ctx.fillText(f.button.textContent,x+12,y+22,(i?col:first)-24);
   const map={ctx,u,x:x+12+(i?box.dx*u:0),y:y+44+(i?box.dy*u:0),W:output.width,H:output.height,section:{hidden:false}};
   if(i)map.corners=corners(map,box);
   return map;
  });
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='bold '+Math.max(8,Math.floor(srcUnit*.52))+'px monospace';
  rows.forEach((row,y)=>{
   for(let x=0;x<row.length&&starts[y]+x<count;x++)cell(maps[0],sourceX(y)+x,y,palette[4+(+row[x])],row[x]);
  });
  ctx.font='bold '+Math.max(8,Math.floor(unit*.52))+'px monospace';
  for(let k=0;k<slots.length;k++){
   const x=k%side,y=Math.floor(k/side),a=indexA(k),b=indexB(k),u=bits[a],v=bits[b];
   if(a>=0)cell(maps[1],x,y,colors[u==='1'?2:0],u);
   if(b>=0)cell(maps[2],x,y,colors[v==='1'?1:0],v);
   if(a>=0&&b>=0){
    cell(maps[3],x,y,colors[2*(+u)+(+v)],u+v);
    cell(maps[4],x,y,palette[u===v?0:6],u===v?'0':'1');
   }else if(a>=0||b>=0)cell(maps[3],x,y,colors[a<0?1:2],u??v,true);
  }
  paint(maps,true);
  return output;
 }
 const groups=mountSpiralGroups(dialog);
 const search=createSpiralSearch(dialog,{plane,snapshot,reveal,image,draw:schedule,
  sierpinski,
  stop(){if(timer){stop();save()}},
  restore(state,at){state[4]=at;open(state,true);save()}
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
