// Спираль · журнал и адаптер к штатному worker поиска Ромба-2.
function createSpiralSearch(dialog,host){
 'use strict';
 const workerURL=new URL('../../mayatnik/mayatnik-rhomb-sequence-search.js?v=1263',document.currentScript.src);
 const el=name=>dialog.querySelector('#sp-'+name);
 const toggle=el('find-toggle'),panel=el('find'),words=el('words'),run=el('run');
 const pairMode=el('pair-mode'),direction=el('direction'),target=el('target'),pause=el('pause-hit');
 const pressed=button=>button.getAttribute('aria-pressed')==='true';
 const setPressed=(button,on)=>button.setAttribute('aria-pressed',String(!!on));
 const flags=[...panel.querySelectorAll('[data-flag]')];
 const emptySource=el('empty-source'),emptyAB=el('empty-ab');
 const viewSource=el('view-source'),viewAB=el('view-ab');
 viewSource.onclick=()=>emptySource.click();
 viewAB.onclick=()=>emptyAB.click();
 function syncEmpties(){
  pairMode.hidden=pressed(emptyAB)||!hasPair(target.value);
  viewSource.setAttribute('aria-pressed',String(pressed(emptySource)));
  viewAB.setAttribute('aria-pressed',String(pressed(emptyAB)));
  host.setEmpties(pressed(emptySource),pressed(emptyAB));
 }
 const skip=flags.find(node=>node.dataset.flag==='skipFirstBit');
 const result=el('result'),list=el('hit'),locate=el('locate'),png=el('png');
 const frames=el('frames'),restore=el('restore'),storage=el('storage');
 const labels=['Источник','A','B','A+B','XOR'],arrows={0:'→',2:'↓',1:'↘','-1':'↙',cw:'↻',ccw:'↺'};
 const spiralModes={spiral:['cw','ccw'],cw:['cw'],ccw:['ccw']};
 const prefKey='kvadrotron:spiral:search:v1';
 const workers=[];
 const hasPair=id=>id==='3'||id==='every';
 const readings={empty:'01=0, 10=1',pair:'A затем B',or:'ИЛИ',and:'И',separate:'Раздельно',all:'Все сразу'};
 let settings=null,busy=false,hits=[],chosen=-1,series=null,queued=0,restoring=0;
 let firstOpen=true,pass=null,queryKey='';
 const passKey=prefKey+':pass';
 const remaining=el('remaining');
 // The search is a floating tool window, independent of the player.
 const handle=el('find-handle'),home=el('find-home'),positionKey=prefKey+':position';
 const grip=el('find-resize'),sizeKey=prefKey+':size';
 const popButton=el('find-window'),windowNote=el('window-note'),body=el('find-body');
 const detached=()=>panel.ownerDocument!==document;
 const view=dialog.querySelector('.sp-view');
 let pos=[.5,0],drag=null,sizing=null;
 function setSize(w,h){
  panel.style.width=w+'px';panel.style.height=h+'px';
 }
 try{
  const size=JSON.parse(localStorage.getItem(sizeKey));
  if(Array.isArray(size)&&size.length===2&&size.every(n=>Number.isFinite(n)&&n>0))setSize(...size);
 }catch{}
 try{
  const saved=JSON.parse(localStorage.getItem(positionKey));
  if(Array.isArray(saved)&&saved.length===2&&saved.every(Number.isFinite))pos=saved;
 }catch{}
 function limits(){
  // Keep the entire movable strip reachable, including the return drag.
  // Do not overwrite the user's chosen window size when the edge changes.
  const rail=side=>parseFloat(view.style.getPropertyValue('--rail-'+side))||0;
  const left=rail('left'),right=rail('right'),bottom=rail('bottom');
  const top=dialog.querySelector('header').offsetHeight+3;
  panel.style.setProperty('--find-left',left+'px');
  panel.style.setProperty('--find-right',right+'px');
  panel.style.setProperty('--find-top',top+'px');
  return {left,top,w:Math.max(0,innerWidth-panel.offsetWidth-left-right),h:Math.max(0,innerHeight-panel.offsetHeight-top-bottom)};
 }
 function place(){
  if(detached()||panel.hidden||!dialog.open)return;
  const {left,top,w,h}=limits();
  panel.style.left=left+w*pos[0]+'px';panel.style.top=top+h*pos[1]+'px';
 }
 function savePosition(){
  try{localStorage.setItem(positionKey,JSON.stringify(pos))}catch{}
 }
 // Keep the opposite corner in place while the editor grows.
 function resizeWindow(box,dw,dh){
  setSize(Math.min(innerWidth,Math.max(0,box.width+dw)),Math.min(innerHeight,Math.max(0,box.height+dh)));
  const {left,top,w,h}=limits();
  pos=[w?Math.min(1,Math.max(0,(box.left-left)/w)):.5,h?Math.min(1,Math.max(0,(box.top-top)/h)):0];
  place();
 }
 function saveSize(){
  savePosition();
  try{localStorage.setItem(sizeKey,JSON.stringify([panel.offsetWidth,panel.offsetHeight]))}catch{}
 }
 grip.onpointerdown=e=>{
  if(drag||sizing||e.button!==0||!e.isPrimary)return;
  hideMenu();
  sizing={id:e.pointerId,box:panel.getBoundingClientRect(),x:e.clientX,y:e.clientY};
  grip.setPointerCapture(e.pointerId);
 };
 grip.onpointermove=e=>{
  if(sizing?.id!==e.pointerId)return;
  resizeWindow(sizing.box,e.clientX-sizing.x,e.clientY-sizing.y);
 };
 grip.onlostpointercapture=e=>{
  if(sizing?.id!==e.pointerId)return;
  sizing=null;saveSize();
 };
 grip.onkeydown=e=>{
  const delta={ArrowLeft:[-24,0],ArrowRight:[24,0],ArrowUp:[0,-16],ArrowDown:[0,16]}[e.key];
  if(!delta)return;
  e.preventDefault();e.stopPropagation();
  resizeWindow(panel.getBoundingClientRect(),...delta);saveSize();
 };
 home.onclick=()=>{
  pos=[.5,0];panel.style.width=panel.style.height='';body.scrollTop=0;
  try{localStorage.removeItem(sizeKey)}catch{}
  place();savePosition();
 };
 handle.ondblclick=e=>{if(!detached()&&!e.target.closest('button'))home.click()};
 el('find-hide').onclick=()=>toggle.click();
 panel.addEventListener('pointerdown',e=>{
  if(detached()||drag||sizing||e.button!==0||!e.isPrimary||e.target.closest('button,select,input,label,textarea,#sp-full-list,.sp-word-editor'))return;
  hideMenu();
  const box=panel.getBoundingClientRect();
  drag={id:e.pointerId,x:e.clientX-box.left,y:e.clientY-box.top};
  panel.setPointerCapture(e.pointerId);panel.classList.add('moving');
 });
 panel.addEventListener('pointermove',e=>{
  if(drag?.id!==e.pointerId)return;
  const {left,top,w,h}=limits(),bound=x=>Math.max(0,Math.min(1,x));
  if(w)pos[0]=bound((e.clientX-drag.x-left)/w);
  if(h)pos[1]=bound((e.clientY-drag.y-top)/h);
  place();
 });
 panel.addEventListener('lostpointercapture',e=>{
  if(drag?.id!==e.pointerId)return;
  drag=null;panel.classList.remove('moving');savePosition();
 });
 const tracker=new ResizeObserver(place);
 tracker.observe(panel);tracker.observe(view);
 tracker.observe(dialog.querySelector('header'));
 view.addEventListener('spiraldock',place);
 window.addEventListener('resize',place);
 // Keep original row indices. Skipping an entry must not renumber later hits.
 // Old pendulum journals kept the pendulum frame in the series and
 // indexed by spiral shift only. Convert on read without rewriting the archive.
 function frameKeys(state){
  if(state[0]!=='pend'||!state[5])return step=>step;
  const k=state[5];
  if(state[2]===spiralPendulumLength(state[1],k,state[7]==='rhomb'))state[2]=0;
  state[5]=0;
  return step=>k+'/'+step;
 }
 function frameLabel(step){
  return typeof step==='string'?'М'+step.replace('/','/С'):'Кадр '+step;
 }
 // Negative results are valid for the rest of this pass. Bound their
 // in-memory cache independently of the number of frames in a long film.
 const emptyFrames=new Set();
 function begin(state,step){
  emptyFrames.clear();
  const total=settings.rows.filter(row=>row.length>Number(settings.skipFirstBit)).length;
  pass={state,queryKey,total,first:step,seen:new Set(),frames:new Map()};
  series=null;
 }
 function samePass(state){
  return pass?.queryKey===queryKey&&state.length===pass.state.length&&state.every((v,i)=>v===pass.state[i]);
 }
 function rememberPass(){
  try{
   const frames=[...pass.frames].map(([step,found])=>[step,found.map(pack)]);
   sessionStorage.setItem(passKey,JSON.stringify({...pass,seen:[...pass.seen],frames}));
  }catch{try{sessionStorage.removeItem(passKey)}catch{}}
 }
 function resume(){
  try{
   const saved=JSON.parse(sessionStorage.getItem(passKey));
   if(saved){
    const key=frameKeys(saved.state);
    pass={...saved,first:key(saved.first),seen:new Set(saved.seen),
     frames:new Map(saved.frames.map(([step,found])=>[key(step),found.map(unpack)]))};
   }
  }catch{pass=null}
 }
 function progress(){
  showMarks();
  const left=pass.total-pass.seen.size;
  remaining.textContent='Найдено '+pass.seen.size+' из '+pass.total+' · '+(left?'Осталось '+left:'Готово');
  toggle.dataset.total=String(pass.seen.size);
 }

 // Expand the full light cone by one cell at each edge. Keep edge zeros.
 function automaton(rule){
  const rows=['1'];
  while(rows.length<256){
   const prev=rows[rows.length-1];
   let line='',neighbours=0;
   for(let i=0;i<prev.length+2;i++){
    neighbours=((neighbours<<1)&7)|Number(prev[i]||0);
    line+=(rule>>neighbours)&1;
   }
   rows.push(line);
  }
  return rows;
 }
 const sequences=el('sequences'),menu=el('seq-list');
 const defaultRows=host.sierpinski('serp90',256);
 const choices=[
  ['90',defaultRows],
  ['30',automaton(30)],
  ['60',automaton(60)],
  ['Начальная',ZZ_INITIAL_ROWS,true],
  ['Серп · Сжатый',host.sierpinski('serp',256)],
  ['Серп · Перевёрнутый',host.sierpinski('serp-up',256)],
  ['Серп · Инверсия',host.sierpinski('serp-not',256)],
  ['Серп · Ромб',host.sierpinski('serp-rhomb',256)],
  ['Серп · Ковёр',host.sierpinski('serp-carpet',5)]
 ].map(([name,rows,omitFirst=false])=>{
  const button=document.createElement('button'),text=rows.join('\n');
  button.type='button';button.textContent=name;
  const count=document.createElement('small');
  count.textContent=rows.length+' стр.';button.append(count);
  button.title=omitFirst?'Ромб‑2 · Без первого бита':rows.slice(0,3).map(line=>line.length>20?line.slice(0,20)+'…':line).join(' · ');
  button.onclick=()=>{
   hideMenu(true);host.stop();clearMarks();
   words.value=text;words.scrollTop=words.scrollLeft=0;
   setPressed(skip,omitFirst);presets();start();
  };
  menu.append(button);
  return {button,text,name};
 });
 let sequenceName;
 const marks=el('marks'),marked=new Map();
 let lineMarks=[],markedPass=null;
 words.value=defaultRows.join('\n');
 function presets(){
  const value=words.value;
  numberLines(value);
  sequenceName='Свой список';
  for(const {button,text,name} of choices){
   button.setAttribute('aria-pressed',String(value===text));
   if(value===text)sequenceName=/^\d+$/.test(name)?'Правило '+name:name;
  }
  sequences.title='Выбрано · '+sequenceName;
 }
 presets();
 function hideMenu(focus=false){
  menu.hidden=true;sequences.setAttribute('aria-expanded','false');
  if(focus)sequences.focus({preventScroll:true});
 }
 sequences.onclick=()=>{
  if(!menu.hidden){hideMenu();return}
  menu.hidden=false;sequences.setAttribute('aria-expanded','true');
  const rect=sequences.getBoundingClientRect(),below=panel.ownerDocument.defaultView.innerHeight-rect.bottom;
  const above=below<menu.scrollHeight+12&&rect.top>below;
  menu.classList.toggle('above',above);
  menu.style.maxHeight=Math.max(72,(above?rect.top:below)-12)+'px';
  (menu.querySelector('[aria-pressed=true]')||menu.firstElementChild).focus();
 };
 menu.onkeydown=e=>{
  if(e.key==='Escape'){e.preventDefault();hideMenu(true);return}
  const i=choices.findIndex(item=>item.button===e.target),n=choices.length;
  const next={ArrowDown:(i+1)%n,ArrowUp:(i+n-1)%n,Home:0,End:n-1}[e.key];
  if(next!==undefined){e.preventDefault();choices[next].button.focus()}
 };
 function dismissMenu(e){
  if(!menu.hidden&&!menu.contains(e.target)&&!sequences.contains(e.target))hideMenu();
 }
 dialog.addEventListener('pointerdown',dismissMenu,true);
 dialog.addEventListener('focusin',dismissMenu);
 // Mirror the editor with the same font and available width. The gutter
 // and highlights follow soft wraps without adding characters to the query.
 function numberLines(text){
  clearMarks();lineMarks=[];
  const fragment=document.createDocumentFragment();
  for(const line of text.split('\n')){
   const row=document.createElement('span');
   if(line.trim()){lineMarks.push(row);row.dataset.number=lineMarks.length}
   row.textContent=line;fragment.append(row);
  }
  marks.replaceChildren(fragment);
  alignMarks();
 }
 function alignMarks(){marks.style.transform='translateY('+(-words.scrollTop)+'px)'}
 function sizeMarks(){
  marks.parentElement.style.height=words.clientHeight+'px';
  marks.style.width=(words.clientWidth+words.offsetLeft)+'px';
  alignMarks();
 }
 words.addEventListener('scroll',alignMarks,{passive:true});
 new ResizeObserver(sizeMarks).observe(words);
 // The gutter has no editable characters. Scroll it together with the bits.
 marks.addEventListener('wheel',e=>{
  if(e.ctrlKey||!e.deltaY||words.scrollHeight<=words.clientHeight)return;
  const unit=e.deltaMode===1?16:e.deltaMode===2?words.clientHeight:1;
  words.scrollTop+=e.deltaY*unit;e.preventDefault();
 },{passive:false});
 function clearMarks(){
  for(const mark of marked.values()){
   mark.classList.remove('found','picked');mark.querySelector('.sp-match')?.remove();
  }
  marked.clear();markedPass=null;
 }
 function method(hit){
  const flags=hit.variantFlags,label=hit.variantLabel||'';
  // Older saved frames only have the full Russian name of the variant.
  const inverse=flags?.inverse??label.includes('полная инверсия');
  const reverse=flags?.reverse??label.includes('реверс');
  const half=flags?.half??/полуинверсия|среднего|только среднего/.test(label);
  const mask=flags?.positionMask||hit.positionMask||label.match(/по маске (01|10)/)?.[1]||'';
  const variant=(half?'½':'')+(inverse?'И':'')+(reverse?'Р':'')||'Пр';
  return arrows[hit.dir]+' '+variant+(settings.rowReverseMask?'М':'')+mask+(settings.skipFirstBit?'−1':'');
 }
 function addMatch(mark,hit,step){
  const badge=document.createElement('em'),field=document.createElement('b');
  const xy=document.createElement('small'),frame=document.createElement('i');
  badge.className='sp-match';
  const kind=hit.reading||(hit.field===3?settings.pairMode:null);
  field.textContent=hit.field===0?(settings.emptySource?'Исх1':'Исх'):
   hit.field===3?({or:'A∨B',and:'A∧B',empty:'A≠B'}[kind]||'A+B'):labels[hit.field];
  xy.textContent=hit.c/hit.scale+','+hit.r+(hit.layers?.[0]||'');
  const pend=typeof step==='string';
  frame.textContent=pend?frameLabel(step):'к'+step;
  badge.append(field,xy,frame,method(hit));
  badge.title=(pend?'Маятник '+step.replace('/',' · Спираль '):'Кадр '+step)+' · '+labels[hit.field]+(kind?' · '+readings[kind]:'')+
   ' · X '+hit.c/hit.scale+', Y '+hit.r+(hit.layers?' · начало '+hit.layers[0]:'')+
   ' · '+arrows[hit.dir]+' '+hit.variantLabel+(settings.rowReverseMask?' · маска реверса':'')+
   (settings.skipFirstBit?' · без 1-го бита':'');
  mark.append(badge);
 }
 function showMarks(){
  if(markedPass!==pass){
   clearMarks();markedPass=pass;
   query.toggleAttribute('data-pend',pass.state[0]==='pend');
  }
  if(marked.size===pass.seen.size)return;
  for(const [step,batch] of pass.frames)for(const hit of batch){
   const mark=lineMarks[hit.i];
   if(!mark||marked.has(hit.i))continue;
   addMatch(mark,hit,step);
   mark.classList.add('found');marked.set(hit.i,mark);
  }
  // An old archive may only have the row number, with no matching frame.
  for(const index of pass.seen){
   const mark=lineMarks[index];
   if(!mark||marked.has(index))continue;
   mark.classList.add('found');marked.set(index,mark);
  }
 }
 const full=el('full-list'),query=words.closest('.sp-query'),expandWords=el('expand-words');
 function resizeList(open){
  if(full.open===open)return;
  hideMenu();
  const y=words.scrollTop;
  const anchor=[...marks.children].find(row=>row.offsetTop+row.offsetHeight>y);
  if(open){
   full.append(query);full.showModal();
  }else{
   full.close();full.before(query);
  }
  words.wrap=open?'soft':'off';
  expandWords.textContent=open?'↙ Свернуть':'⛶';
  expandWords.title=open?'Свернуть список · Esc':'Развернуть список на всё окно';
  expandWords.setAttribute('aria-label',open?'Свернуть список строк':'Развернуть список строк');
  expandWords.setAttribute('aria-expanded',String(open));
  expandWords.focus({preventScroll:true});
  sizeMarks();
  words.scrollLeft=0;words.scrollTop=anchor?.offsetTop||0;alignMarks();
 }
 expandWords.onclick=()=>resizeList(!full.open);
 full.onkeydown=e=>{
  e.stopPropagation();
  if(e.key==='Escape'&&!e.defaultPrevented){e.preventDefault();resizeList(false)}
 };
 full.oncancel=e=>{e.preventDefault();resizeList(false)};
 let scroll,windowTracker;
 const toolWindow=mountSpiralWindow(panel,{
  title:'Поиск',bodyId:'spiral',styles:['grozd.css','spiral.css','spiral-groups.css'],
  before(){
   resizeList(false);hideMenu();windowTracker?.disconnect();windowTracker=null;
   scroll=[words.scrollTop,words.scrollLeft,body.scrollTop];
   drag=sizing=null;panel.classList.remove('moving');
  },
  after(win){
   popButton.textContent=win?'↙ В Спираль':'↗ Окно';
   popButton.setAttribute('aria-label',win?'Вернуть поиск в Спираль':'Открыть поиск в отдельном окне');
   popButton.title=popButton.getAttribute('aria-label');
   toggle.setAttribute('aria-expanded',String(!win&&!panel.hidden));
   if(win){
    win.document.addEventListener('pointerdown',dismissMenu,true);
    win.document.addEventListener('focusin',dismissMenu);
    windowTracker=new win.ResizeObserver(sizeMarks);windowTracker.observe(words);
   }else place();
   words.scrollTop=scroll[0];words.scrollLeft=scroll[1];body.scrollTop=scroll[2];
   sizeMarks();
   if(dialog.open&&!panel.hidden)popButton.focus({preventScroll:true});
  },
  blocked(){windowNote.hidden=false}
 });
 popButton.onclick=()=>{
  windowNote.hidden=true;
  if(toolWindow.active())toolWindow.dock();
  else toolWindow.open(Math.max(420,panel.offsetWidth),Math.max(420,panel.offsetHeight));
 };
 function pointToRow(index){
  marks.querySelector('.picked')?.classList.remove('picked');
  const mark=marked.get(index);if(!mark)return;
  mark.classList.add('picked');words.scrollLeft=0;
  const top=mark.offsetTop;
  if(top<words.scrollTop||top+mark.offsetHeight+8>words.scrollTop+words.clientHeight){
   words.scrollTop=Math.max(0,top-20);alignMarks();
  }
 }

 function prefs(){
  return {text:words.value,target:target.value,pairMode:hasPair(target.value)?pairMode.value:undefined,mode:direction.value,pause:pressed(pause),
   ...Object.fromEntries(flags.map(node=>[node.dataset.flag,pressed(node)]))};
 }
 function apply(p){
  pairMode.value=p.pairMode||'pair';pairMode.hidden=!hasPair(p.target);
  words.value=p.text;presets();target.value=p.target;direction.value=p.mode;setPressed(pause,p.pause);
  for(const node of flags)setPressed(node,p[node.dataset.flag]);
  syncEmpties();
 }
 function remember(){
  try{localStorage.setItem(prefKey,JSON.stringify({...prefs(),default90:true,combined:true,enabled:!!settings,open:!panel.hidden}))}catch{}
 }
 function message(text,error=false){
  result.classList.toggle('error',error);result.textContent=text;
 }
 function storageNote(text,error=false){
  storage.classList.toggle('error',error);storage.textContent=text;
 }
 function expand(show){
  if(detached()){if(show)toolWindow.focus();return}
  if(!show){resizeList(false);hideMenu();windowNote.hidden=true}
  panel.hidden=!show;toggle.setAttribute('aria-expanded',String(show));
  if(show){place();page(0)}
  remember();
 }
 function options(){
  const p=prefs(),rows=p.text.split(/\r?\n/).map(line=>line.replace(/\s/g,'')).filter(Boolean);
  if(!rows.length||rows.length>4096||rows.some(row=>!/^[01]{1,4096}$/.test(row))||
     rows.reduce((n,row)=>n+row.length,0)>1000000){
   words.setAttribute('aria-invalid','true');
   throw Error('Нужны строки из 0 и 1, до 4096 строк по 4096 бит, всего до 1 000 000 бит.');
  }
  if(p.skipFirstBit&&rows.every(row=>row.length===1))throw Error('Снимите «Без 1-го бита» или введите более длинную строку.');
  if(!p.unmasked&&!p.mask01&&!p.mask10)throw Error('Выберите чтение без маски, 01 или 10.');
  return {...p,rows,skipSpaces:true,dense:true};
 }
 function setRunning(value){
  settings=value;
  if(value)queryKey=JSON.stringify({...value,pause:false,first:undefined,once:undefined});
  else remaining.textContent='';
  run.setAttribute('aria-pressed',String(!!value));
  run.firstElementChild.textContent=value?'Остановить':'Искать';
  toggle.classList.toggle('on',!!value);
  remember();
 }
 function stopWorkers(){
  for(const worker of workers)worker.terminate();
  workers.length=0;
 }
 function cancel(){
  clearTimeout(queued);queued=0;
  if(busy)stopWorkers();
  busy=false;
 }
 function clear(){
  marks.querySelector('.picked')?.classList.remove('picked');
  hits=[];chosen=-1;list.removeAttribute('title');list.replaceChildren(new Option('Совпадения',''));
  png.disabled=list.disabled=locate.disabled=true;
  toggle.dataset.total=settings&&pass?String(pass.seen.size):'';
  host.draw();
 }
 function disable(){
  cancel();setRunning(null);clear();
  message('Каждую строку ищем до первой находки');
 }
 function start(reset=false){
  if(reset){clearMarks();remaining.textContent='';pass=null;try{sessionStorage.removeItem(passKey)}catch{}}
  cancel();words.removeAttribute('aria-invalid');
  try{setRunning(options());changed()}
  catch(error){disable();message(error.message,true)}
 }
 function describe(hit){
  const x=hit.c/hit.scale;
  const kind=hit.reading||((hit.field===3&&settings?.pairMode!=='all')?settings?.pairMode:null);
  return labels[hit.field]+(kind?' · '+readings[kind]:'')+' №'+(hit.i+1)+' '+arrows[hit.dir]+' '+hit.n+' бит · '+hit.text+
   ' · '+hit.variantLabel+' · X '+x+', Y '+hit.r+(hit.layers?' · начало '+hit.layers[0]:'');
 }
 // Coordinates in the source can have a half-cell X. Only the integer
 // doubled lattice is packed in that case. A missing cell is always -1.
 function points(hit){
  const out=[];
  for(let i=0;i<hit.n;i++){
   const p=hit.cells?hit.cells[i]:hit.start+i*hit.step;
   out.push([(p%hit.width)/hit.scale,Math.floor(p/hit.width),hit.layers?.[i]]);
  }
  return out;
 }
 function display(found,step,replay=false){
  busy=false;hits=found;chosen=-1;
  hits.sort((a,b)=>b.n-a.n||a.i-b.i||a.field-b.field);
  progress();
  message(frameLabel(step)+' · '+(replay?'Сохранено ':'Новых ')+hits.length);
  if(!hits.length)storageNote(pass.seen.size===pass.total?'Все строки найдены':'Новых строк нет · кадр не записан');
  else if(replay)storageNote('Показаны сохранённые совпадения');
  if(hits.length){
   const options=document.createDocumentFragment();
   for(const hit of hits){
    const text=describe(hit),opt=new Option(text);
    opt.title=text;options.append(opt);
   }
   list.replaceChildren(options);list.title=describe(hits[0]);
   list.disabled=png.disabled=locate.disabled=false;
   if(!replay&&(pressed(pause)||pass.seen.size===pass.total))host.stop();
  }
  host.draw();
 }
 function fail(error){
  host.stop();stopWorkers();disable();
  message('Поиск прерван · '+error.message,true);expand(true);
 }
 // Flatten one family of lines at a time. The worker searches rows only,
 // so a match never wraps from the end of one line into the next.
 function pairLines(a,b,dir){
  const n=a.width,width=n*2,height=Math.abs(dir)===1?n*2-1:n;
  const values=new Int8Array(width*height).fill(-1);
  const cell=new Int32Array(width*height).fill(-1);
  for(let y=0,k=0;y<n;y++)for(let x=0;x<n;x++,k++){
   const line=dir===0?y:dir===2?x:dir===1?y-x+n-1:x+y;
   const at=line*width+2*(dir===0?x:y);
   values[at]=a.values[k];values[at+1]=b.values[k];
   cell[at]=cell[at+1]=k;
  }
  function decode(hit){
   const cells=[],layers=[];
   for(let i=0;i<hit.n;i++){
    const pos=hit.cells?hit.cells[i]:hit.start+i*hit.step;
    const k=cell[pos],layer=pos&1;
    if(k<0||(layer?b:a).values[k]!==Number(hit.text[i]))throw Error('Нарушен порядок битов A+B');
    cells.push(k);layers.push(layer?'B':'A');
   }
   const start=cells[0];
   return {...hit,field:3,width:n,scale:1,dir,cells,start,step:null,layers:layers.join(''),c:start%n,r:Math.floor(start/n)};
  }
  return {width,height,values,decode};
 }
 // Each complete route is one worker row. A turn never interrupts a
 // match, but the two directions cannot join at their endpoints.
 function spiralLines(field,a,b,dirs){
  const routes=dirs.map(dir=>host.spiralPath(field,a,dir));
  const channels=b?2:1,width=Math.max(1,routes[0].length*channels),height=routes.length;
  const values=new Int8Array(width*height).fill(-1);
  let at=0;
  for(const route of routes)for(const p of route){
   values[at++]=a.values[p];
   if(b)values[at++]=b.values[p];
  }
  function decode(hit){
   const cells=[],layers=[];
   const row=Math.floor((hit.cells?.[0]??hit.start)/width);
   for(let i=0;i<hit.n;i++){
    const pos=hit.cells?hit.cells[i]:hit.start+i*hit.step;
    const offset=pos-row*width,second=b&&(offset&1);
    const p=routes[row][Math.floor(offset/channels)];
    if((second?b:a).values[p]!==Number(hit.text[i]))throw Error('Нарушен порядок битов спирали');
    cells.push(p);
    if(b)layers.push(second?'B':'A');
   }
   const start=cells[0];
   return {...hit,field,dir:dirs[row],width:a.width,scale:a.scale,cells,start,step:null,
    layers:b?layers.join(''):undefined,c:start%a.width,r:Math.floor(start/a.width)};
  }
  return {width,height,values,decode};
 }
 function logic(a,b,mode){
  const values=new Int8Array(a.values.length).fill(-1);
  for(let i=0;i<values.length;i++){
   const x=a.values[i],y=b.values[i];
   if(x>=0&&y>=0)values[i]=mode==='or'?(x|y):(x&y);
  }
  return {...a,values};
 }
 // Each lane searches one field or one reading. The first round runs
 // concurrently. Later pair directions skip every row already accepted.
 function searchRounds(path=settings.mode){
  // Finish the four straight directions before starting either spiral.
  // Both passes share the same frame, excluded rows and saved result.
  if(path==='combined')return searchRounds('all').concat(searchRounds('spiral'));
  const {target:id,pairMode:mode}=settings;
  const every=id==='every',mixed=every||mode==='all';
  const first=[],rest=[];
  if(hasPair(id)&&settings.emptyAB){
   first.push({field:3,reading:'empty'});
   if(every)first.push({field:1},{field:2},{field:4},{field:0});
  }else if(hasPair(id)){
   if(mode==='pair'||mode==='all'){
    const dirs={all:[0,2,1,-1],row:[0],col:[2],diag:[1],antidiag:[-1]};
    const tasks=(spiralModes[path]?[null]:dirs[path]).map(dir=>({field:3,reading:'pair',dir}));
    first.push(tasks.shift());rest.push(...tasks);
   }
   if(every||mode==='all'||mode==='separate'){
    first.push({field:1},{field:2});
   }
   for(const reading of ['or','and'])if(mode==='all'||mode===reading)first.push({field:3,reading});
   if(every)first.push({field:4},{field:0});
  }else if(id==='all')first.push({field:1},{field:2},{field:4});
  else first.push({field:Number(id)});
  for(const task of [...first,...rest])task.mode=path;
  return mixed?[first,...rest.map(task=>[task])]:[...first,...rest].map(task=>[task]);
 }
 function scan(){
  queued=0;
  if(!dialog.open||!settings)return;
  busy=true;
  try{
   const {frameKey:step,state,title}=host.snapshot();
   if(!samePass(state)){begin(state,step);rememberPass()}
   if(markedPass!==pass)progress();
   const saved=pass.frames.get(step);
   if(saved||emptyFrames.has(step)||pass.seen.size===pass.total){display(saved||[],step,true);return}
   const excluded=new Set(pass.seen),found=[],rounds=searchRounds();
   const label=(settings.target==='every'?' · Все поля':'')+
    (hasPair(settings.target)?' · A+B '+readings[settings.emptyAB?'empty':settings.pairMode]:'')+
    (settings.emptySource?' · Источник без 0':'')+(settings.mode==='combined'||spiralModes[settings.mode]?' · '+direction.selectedOptions[0].text:'');
   while(workers.length>rounds[0].length)workers.pop().terminate();
   const query={...settings,mode:'row'};
   let sources;
   function next(){
    if(!rounds.length||excluded.size===pass.total){
     if(found.length){
      pass.seen=excluded;pass.frames.set(step,found);rememberPass();
     }else{
      if(emptyFrames.size>=4096)emptyFrames.delete(emptyFrames.values().next().value);
      emptyFrames.add(step);
     }
     display(found,step);
     if(found.length)saveFrame(state,sequenceName+' · '+title+label,step,found);
     return;
    }
    const tasks=rounds.shift(),results=[],skip=[...excluded];
    let remaining=tasks.length;
    const where=settings.target==='every'?'Все поля':'Все чтения A+B';
    message(frameLabel(step)+' · Поиск · '+(remaining>1?where:labels[tasks[0].field])+'…');
    tasks.forEach(({field,reading,dir,mode},lane)=>{
     const engine=workers[lane]??=new Worker(workerURL);
     if(field===3&&reading!=='empty')sources??=[host.plane(1),host.plane(2)];
     // Never transfer a shared buffer needed for decoding paired positions.
     const route=spiralModes[mode],paired=reading==='pair';
     const grid=paired?sources[0]:field===3&&reading!=='empty'?logic(...sources,reading):host.plane(field);
     const {width,height,values,scale,decode}=route?spiralLines(field,grid,paired?sources[1]:null,route):
      paired?pairLines(...sources,dir):grid;
     engine.onmessage=({data})=>{
      if(workers[lane]!==engine||data.progress)return;
      if(data.error){fail(Error(data.error));return}
      try{
       results[lane]=data.result.found.map(hit=>decode?{...decode(hit),reading}:{...hit,field,width,scale,reading});
       if(--remaining)return;
       // Resolve simultaneous matches in a stable order, never by worker speed.
       for(const batch of results)for(const hit of batch){
        if(excluded.has(hit.i))continue;
        excluded.add(hit.i);found.push(hit);
       }
       next();
      }catch(error){fail(error)}
     };
     engine.onerror=e=>{if(workers[lane]===engine)fail(Error(e.message||'Не удалось загрузить поиск Ромба‑2'))};
     engine.postMessage({width,height,values,settings:decode?query:{...settings,mode},skip,includeUnmasked:settings.unmasked},[values.buffer]);
    });
   }
   next();
  }catch(error){fail(error)}
 }
 function changed(delay=0){
  restoring++;
  if(!settings){
   if(markedPass&&!samePass(host.snapshot().state))clearMarks();
   return;
  }
  cancel();clear();message('Поиск…');
  // Keep the transport on this frame until all requested projections finish.
  queued=setTimeout(scan,delay);
 }
 // Save the exact source and query once per series. Do not accumulate
 // screenshots, repeated copies of long custom texts or a DOM node per step.
 let database,pageIndex=0,pageToken=0;
 const pageSize=50;
 function connect(){
  return database??=new Promise((resolve,reject)=>{
   const request=indexedDB.open('kvadrotron-spiral-frames',1);
   request.onupgradeneeded=()=>{
    const db=request.result;
    db.createObjectStore('series',{autoIncrement:true});
    const store=db.createObjectStore('frames',{keyPath:['group','step']});
    store.createIndex('summary',['time','total','title']);
   };
   request.onerror=()=>reject(request.error);
   request.onsuccess=()=>resolve(request.result);
  });
 }
 function read(request){
  return new Promise((resolve,reject)=>{
   request.onsuccess=()=>resolve(request.result);
   request.onerror=()=>reject(request.error);
  });
 }
 // Compare the full query and source inside a single read/write transaction.
 // Restarts and other tabs reuse the same key, even for a large custom source.
 function seriesKey(db,signature){
  const store=db.transaction('series','readwrite').objectStore('series');
  return new Promise((resolve,reject)=>{
   const request=store.openCursor(null,'prev');
   request.onerror=()=>reject(request.error);
   request.onsuccess=()=>{
    const cursor=request.result;
    if(!cursor)resolve(read(store.add(signature)));
    else if(cursor.value===signature)resolve(cursor.key);
    else cursor.continue();
   };
  });
 }
 // Store only the properties needed for exact replay. Masked paths retain
 // every actual coordinate instead of assuming a fixed stride over holes.
 function pack(h){
  return [h.field,h.i,h.dir,h.text,h.variantLabel,h.start,h.step,h.cells,h.width,h.scale,h.layers,h.reading,h.variantFlags];
 }
 function unpack([field,i,dir,text,variantLabel,start,step,cells,width,scale,layers,reading,variantFlags]){
  return {field,i,dir,text,variantLabel,start,step,cells,width,scale,layers,reading,variantFlags,n:text.length,c:start%width,r:Math.floor(start/width)};
 }
 async function saveFrame(state,title,step,found){
  const signature=JSON.stringify([state,{...settings,pause:pressed(pause),once:true,first:pass.first}]);
  const seen=[...pass.seen];
  if(series?.signature!==signature)series={signature,seen:new Set()};
  const current=series;
  if(current.seen.has(step)){storageNote(frameLabel(step)+' уже в журнале');return}
  current.seen.add(step);
  try{
   const db=await connect();
   current.key??=seriesKey(db,signature);
   const group=await current.key;
   const tx=db.transaction('frames','readwrite');
   const done=new Promise((resolve,reject)=>{
    tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Запись прервана'));
   });
   tx.objectStore('frames').put({group,step,title,time:Date.now(),seen,total:found.length,found:found.map(pack)});
   await done;
   storageNote(frameLabel(step)+' сохранён в этом браузере');
   if(!panel.hidden&&pageIndex===0)page(0);
  }catch(error){
   current.seen.delete(step);if(series===current)series=null;
   host.stop();storageNote(frameLabel(step)+' не сохранён · '+error.message,true);
   if(panel.hidden)expand(true);
  }
 }
 async function page(index){
  const token=++pageToken;
  try{
   const db=await connect();
   const store=db.transaction('frames').objectStore('frames');
   const count=await read(store.count());
   if(token!==pageToken)return;
   pageIndex=Math.max(0,Math.min(index,Math.ceil(count/pageSize)-1));
   const request=db.transaction('frames').objectStore('frames').index('summary').openKeyCursor(null,'prev');
   const entries=[];
   let skip=pageIndex*pageSize;
   request.onsuccess=()=>{
    if(token!==pageToken)return;
    const cursor=request.result;
    if(cursor&&skip){cursor.advance(skip);skip=0;return}
    if(cursor&&entries.length<pageSize){
     const [group,step]=cursor.primaryKey,[,total,title]=cursor.key;
     entries.push(new Option(frameLabel(step)+' · '+total+' · '+title+' · №'+group,group+':'+step));
     cursor.continue();return;
    }
    const old=frames.value;
    if(pageIndex)entries.unshift(new Option('↑ Новее','newer'));
    if(cursor)entries.push(new Option('↓ Ранее','older'));
    frames.replaceChildren(new Option('Найденные кадры · '+count,''),...entries);
    if(entries.some(opt=>opt.value===old&&old.includes(':')))frames.value=old;
    restore.disabled=!frames.value;
   };
   request.onerror=()=>storageNote('Не удалось открыть журнал',true);
  }catch(error){storageNote('Журнал недоступен · '+error.message,true)}
 }
 frames.onpointerdown=()=>host.stop();
 frames.onchange=()=>{
  host.stop();
  if(frames.value==='older'||frames.value==='newer'){page(pageIndex+(frames.value==='older'?1:-1));return}
  restore.disabled=!frames.value;
 };
 // Old journal entries have a cumulative list of indices, but only this
 // frame's paths. Recover the earlier batches in search order, even when
 // the player went backwards, jumped, or passed through frame zero.
 function earlierFrames(db,record){
  const seen=record.seen||[],batches=new Map();
  if(seen.length<=record.found.length)return [];
  // A group can use numeric shifts or string keys such as "3/1".
  const range=IDBKeyRange.bound([record.group],[record.group+1],false,true);
  return new Promise((resolve,reject)=>{
   const request=db.transaction('frames').objectStore('frames').openCursor(range);
   request.onerror=()=>reject(request.error);
   request.onsuccess=()=>{
    const cursor=request.result;
    if(!cursor){
     resolve([...batches.values()].filter(Boolean).sort((a,b)=>a.seen.length-b.seen.length));
     return;
    }
    const row=cursor.value,n=row.seen?.length;
    if(row.time<=record.time&&n>0&&n<seen.length&&row.seen.every((i,j)=>i===seen[j])){
     // Repeated searches can share a journal key. Leave ambiguous rows unlabelled.
     batches.set(n,batches.has(n)?null:row);
    }
    cursor.continue();
   };
  });
 }
 restore.onclick=async()=>{
  host.stop();cancel();
  const token=++restoring;
  const [group,id]=frames.value.split(':');
  const key=[Number(group),id.includes('/')?id:Number(id)];
  try{
   const db=await connect();
   const [record,signature]=await Promise.all([
    read(db.transaction('frames').objectStore('frames').get(key)),
    read(db.transaction('series').objectStore('series').get(key[0]))
   ]);
   if(token!==restoring)return;
   const earlier=await earlierFrames(db,record);
   if(token!==restoring)return;
   const [state,config]=JSON.parse(signature);
   const frame=frameKeys(state),step=frame(record.step),first=frame(config.first??record.step);
   settings=null;clear();
   host.restore(state.slice(),step);
   apply(config);syncFieldUrl();setRunning(config);
   if(!samePass(state)||pass.first!==first)begin(state,first);
   series={signature,key:Promise.resolve(record.group),seen:new Set([step])};
   for(const row of earlier)if(!pass.frames.has(frame(row.step)))pass.frames.set(frame(row.step),row.found.map(unpack));
   const saved=record.found.map(unpack);
   for(const i of record.seen||[])pass.seen.add(i);
   for(const hit of saved)pass.seen.add(hit.i);
   pass.frames.set(step,saved);rememberPass();
   display(saved,step,true);
   storageNote('Открыт '+frameLabel(step)+' · '+record.title);
  }catch(error){if(token===restoring)storageNote('Кадр недоступен · '+error.message,true)}
 };


 function select(){
  host.stop();chosen=list.selectedIndex;
  const hit=hits[chosen];if(!hit)return;
  pointToRow(hit.i);list.title=describe(hit);host.draw();
 }
 list.onpointerdown=host.stop;
 list.onchange=select;
 locate.onclick=()=>{
  select();
  const hit=hits[chosen];if(hit)host.reveal(hit.field,points(hit));
 };
 function paint(fields,exporting=false){
  function draw(hit,selected){
   const cells=points(hit);
   const targets=!pressed(emptyAB)&&(hit.field===1||hit.field===2)?[hit.field,3]:[hit.field];
   const triple=fields.findIndex(f=>f.triple);
   if(hit.field&&triple>=0&&!targets.includes(triple))targets.push(triple);
   for(const i of targets){
    const field=fields[i];if(field.section.hidden)continue;
    for(const f of field.noBase?field.corners:field.corners?[field,...field.corners]:[field]){
     const {ctx,u}=f;
     ctx.save();ctx.strokeStyle=selected?'#fff':'#67ff80';
     ctx.lineWidth=exporting&&u<6?1:selected?Math.max(2,Math.min(4,u/5)):Math.max(1,Math.min(3,u/6));
     for(let [x,y,layer] of cells){
      if(f!==field){
       if(x%f.nx!==f.rx||y%f.ny!==f.ry)continue;
       x=Math.floor(x/f.nx);y=Math.floor(y/f.ny);
      }
      const part=layer==='B'?1:layer==='A'?0:null;
      const split=field.triple||field.pair;
      const channel=split?([null,0,1,part,2][hit.field]??null):part;
      const w=channel===null?u:u/2,h=split?w:u;
      const l=f.x+x*u+(channel===1?w:0),t=f.y+y*u+(channel===2?h:0);
      if(l+w<0||l>=f.W||t+h<0||t>=f.H)continue;
      if(u<6&&!exporting){
       const size=Math.max(selected?4:2,u);
       ctx.fillStyle=ctx.strokeStyle;ctx.fillRect(l+(w-size)/2,t+(h-size)/2,size,size);
      }else{
       const pad=Math.min(w/4,ctx.lineWidth/2);
       ctx.fillStyle=selected?'#ffffff42':'#67ff8038';ctx.fillRect(l,t,w,h);
       ctx.strokeRect(l+pad,t+pad,w-2*pad,h-2*pad);
      }
     }
     ctx.restore();
    }
   }
  }
  hits.forEach((hit,i)=>{if(i!==chosen)draw(hit,false)});
  if(chosen>=0)draw(hits[chosen],true);
 }
 png.onclick=()=>{
  host.stop();
  try{
   const {step,title}=host.snapshot();
   const canvas=host.image(title,step,paint);
   canvas.toBlob(blob=>{
    if(!blob){storageNote('Не удалось записать PNG',true);return}
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download='spiral-'+step+'.png';
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
   },'image/png');
  }catch(error){storageNote('PNG · '+error.message,true)}
 };
 toggle.onclick=()=>{if(!toolWindow.focus())expand(panel.hidden)};
 run.onclick=()=>{if(settings){host.stop();disable()}else start()};
 el('restart').onclick=()=>{host.stop();start(true)};
 words.oninput=()=>{
  host.stop();clearMarks();presets();setPressed(skip,false);words.removeAttribute('aria-invalid');disable();
  message('Нажмите «Искать» или Ctrl + Enter');
 };
 words.onkeydown=e=>{
  if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();start()}
 };
 function syncFieldUrl(){
  const url=new URL(location.href);
  url.searchParams.set('direction',direction.value);
  url.searchParams.set('empty',String(Number(pressed(emptySource))+2*Number(pressed(emptyAB))));
  url.searchParams.set('field',target.value==='3'?'ab':target.value);
  if(hasPair(target.value))url.searchParams.set('pair',pairMode.value);
  else url.searchParams.delete('pair');
  history.replaceState(history.state,'',url);
 }
 for(const button of [...flags,pause])button.onclick=()=>{
  setPressed(button,!pressed(button));
  if(button===pause)remember();
  else updateOptions(button);
 };
 for(const control of [target,direction,pairMode])control.onchange=()=>updateOptions(control);
 function updateOptions(control){
  syncEmpties();
  if(control===target&&target.value==='every')pairMode.value='all';
  if(control===target||control===pairMode||control===direction||control===emptySource||control===emptyAB)syncFieldUrl();
  clearMarks();if(settings)start();else remember();
 }
 function opened(){
  if(firstOpen){
   firstOpen=false;
   let saved;
   try{saved=JSON.parse(localStorage.getItem(prefKey))}catch{}
   // Upgrade the previous built-in default once, preserving hand-entered lists.
   if(saved&&!saved.default90&&saved.text===ZZ_INITIAL_ROWS.join('\n')){saved.text=defaultRows.join('\n');saved.skipFirstBit=false}
   if(saved&&!saved.combined&&saved.target==='all')saved.target='3';
   if(saved)apply(saved);
   const params=new URLSearchParams(location.search);
   const field=params.get('field'),reading=params.get('pair'),mode=params.get('direction');
   if([...direction.options].some(opt=>opt.value===mode))direction.value=mode;
   const id=field==='ab'?'3':field;
   if([...target.options].some(opt=>opt.value===id)){
    target.value=id;pairMode.hidden=!hasPair(id);
    pairMode.value=[...pairMode.options].some(opt=>opt.value===reading)?reading:field==='every'?'all':'pair';
   }
   if(/^[0-3]$/.test(params.get('empty'))){
    const mask=Number(params.get('empty'));
    setPressed(emptySource,(mask&1));setPressed(emptyAB,(mask&2));
   }
   syncEmpties();
   resume();
   const direct=new URLSearchParams(location.search).get('find')==='1';
   expand(direct||!!saved?.open);
   if(direct||saved?.enabled)start();
  }else changed();
 }
 return {opened,changed,paint,waiting:()=>busy||!!queued,
  close(){toolWindow.dock();resizeList(false);hideMenu();restoring++;cancel();stopWorkers()},
  escape(){if(detached()||panel.hidden)return false;expand(false);dialog.querySelector('[data-name=find] .zgh-head')?.focus();return true}};
}
