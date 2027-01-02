// Кватроскоп I · Две укладки одного и того же потока битов.
const kvSpiral=(()=>{
 'use strict';
 const dialog=document.getElementById('spiral');
 fillZoomStrip(dialog.querySelector('.sp-zoom'));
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
 strideInput.maxLength=7;strideInput.setAttribute('aria-label','Битов за шаг');
 const editor=get('sequence'),edit=dialog.querySelector('#sp-edit');
 const choices=[...dialog.querySelectorAll('[data-source]')];
 const kinds=new Map(choices.map(b=>[b.dataset.source,b.getAttribute('aria-label')||b.textContent]));
 kinds.set('initial','Начальная'); // Existing links and saved frames only.
 const tableKinds=new Map([['table-rows','Таблица · горизонтали →'],['table-diagonal','Таблица · диагонали ↗']]);
 let tableLine='',tableCode='';
 // The three-bit projection is a selectable view, not an extra input
 // to the four-pane layout, phase assembly or binary search.
 const viewNames=['source','a','b','ab','xor','triple','delta'];
 const tripleIndex=viewNames.indexOf('triple'),deltaIndex=viewNames.indexOf('delta');
 const largeXorIndex=viewNames.length;
 const isExpandedGrid=name=>name==='five'||name==='six';
 let gridMode='',homeGrid='',scrollSize='';
 const triples=['000','011','101','110'];
 const fields=['Источник','A · Спираль','B · Зеркало ↘','A + B · Вместе','A ⊕ B · XOR','A + B + XOR','A+B · Изменения','XOR ×2'].map(createField);
 function createField(title,i){
  const section=document.createElement('section'),canvas=document.createElement('canvas');
  const tint=['#b6edd7','#62d4ff','#ff8fb6','#ffdb75','#cbb1ff','#8cffe3','#97efc0','#cbb1ff'][i]||'#ffda82';
  section.dataset.pane=i===largeXorIndex?'xor2':viewNames[i]||'chess';
  section.hidden=i>=tripleIndex;
  section.style.setProperty('--tint',tint);
  canvas.setAttribute('role','img');canvas.setAttribute('aria-label',title);
  canvas.onpointerleave=()=>{if(hover){hover=null;highlight()}};
  section.append(canvas);panes.append(section);
  const markers=Array.from({length:2},()=>{
   const el=document.createElement('span');el.className='sp-marker';el.hidden=true;section.append(el);return el;
  });
  return {section,canvas,markers,tint,flow:i===1||i===2?i:0,triple:i===tripleIndex,delta:i===deltaIndex,largeXor:i===largeXorIndex,pair:i===3,ctx:canvas.getContext('2d'),
   get title(){return canvas.getAttribute('aria-label')}};
 }
 const chess=createField('Шахматка из A, B, A+B и XOR',fields.length);
 const screens=[...fields,chess],chessButtons=[...dialog.querySelectorAll('[data-chess]')];
 chess.section.id='sp-chess';
 const chessKey=document.createElement('div');
 chessKey.className='chess-key';
 chessKey.title='Сначала строка, затем столбец. Отсчёт с 1';
 chessKey.innerHTML='<b>Шахматка</b><span>↖ A · неч/неч</span><span>↗ B · неч/чёт</span><span>↙ A+B · чёт/неч</span><span>↘ XOR · чёт/чёт</span>';
 chess.section.prepend(chessKey);
 let chessMode='',board;
 const mod=(n,m)=>(n%m+m)%m;
 const number=(v,min,max,fallback)=>Number.isSafeInteger(+v)&&v!==''?Math.min(max,Math.max(min,+v)):fallback;
 const direct=()=>/^#spiral(?:\/|$)/.test(location.hash);
 const key='kvadrotron:classic:spiral:v1'+(new URLSearchParams(location.search).get('cycleSteps')==='70'?':steps70':'');
 const customKey=key+':custom',maxBits=524288;
 let custom=['1001100'],cyclePeriod='010',temporaryVolume=false;
 kinds.set('cycle','АктвПоиск');
 kinds.set('cycle2','АктивПоиск2');
 kinds.set('cycle3','Актив 3');
 const isCycle=kind=>kind==='cycle'||kind==='cycle2'||kind==='cycle3';
 try{custom=parseRows(localStorage.getItem(customKey)||'1001100')}catch{}
 let source,rows,bits,starts,rowByBit,width,axis,count,side,slots,positions,arrivals,step,motion,focused=-1;
 const alternateButtons=[...dialog.querySelectorAll('[data-alternate]')];
 let alternate=0; // First pane of the active pair, 1 (A/B) or 3 (A+B/XOR).
 let timer=null,pending=false,spiralDue=false,hover=null,returnHash='';
 let sourceGap=1,pendLimit,imported=null,columns=null,zeroBottom=false,topHeight=0;
 const bottomButton=dialog.querySelector('#sp-zero-bottom'),mayOpen=dialog.querySelector('#sp-may-open');
 kinds.set('may-frame','Кадр Маятника');
 let editCode='';
 mayOpen.onclick=()=>{
  const url=new URL('../../mayatnik/Zerkalius-mayatnik.html?v=1112',location.href);
  if(source==='may-frame'&&editCode)url.hash='s='+editCode;
  window.open(url.href,'_blank','noopener');
 };
 bottomButton.onclick=()=>{
  zeroBottom=!zeroBottom;pendLimit=undefined;
  if(zeroBottom&&emptySource)dialog.querySelector('#sp-view-source').click();
  readSource(source,size.value,undefined,step,wordPage);
  save();
 };

 // В развёртке −1 строка i содержит i следов и конечный 0.
 // Нечётные идут влево от X=0, чётные вправо. Читаем слева направо.
 function unfold(last){
  return Array.from({length:last+1},(_,i)=>{
   let line='';
   for(let x=0;x<=i;x++)line+=String((i%2?x:i-x)%2);
   return line;
  });
 }
 const {extend,sierpinski,fibonacci,fibonacciWordPage}=KvSearchSource;
 const wordWindow=get('word-window'),wordRow=get('word-row'),wordBit=get('word-bit');
 let wordPage=null,wordColorBase=0;
 const positive=value=>/^0*[1-9]\d*$/.test(value);
 size.addEventListener('input',()=>size.setCustomValidity(''));
 function setWordAddress(row,bit){
  if(source!=='fib-word')return;
  let page;
  try{
   if(!positive(row)||!positive(bit)||String(bit).length>1024)throw RangeError('Введите номер ряда и бита от 1.');
   page=fibonacciWordPage(wordPage.total,row,bit);
  }catch(error){
   wordRow.value=wordPage.first;wordBit.value=wordPage.bit;
   get('word-range').textContent=error.message;
   return;
  }
  readSource(source,String(page.total),undefined,undefined,page);save();
 }
 wordRow.onchange=()=>setWordAddress(wordRow.value,1);
 wordBit.onchange=()=>setWordAddress(wordRow.value,wordBit.value);
 get('word-next').onclick=()=>{if(wordPage?.next)setWordAddress(...wordPage.next)};
 for(const input of [wordRow,wordBit,size])input.addEventListener('keydown',e=>{
  if(source==='fib-word'&&e.key==='Enter'){e.preventDefault();input.blur()}
 });
 // Длинные ряды переносим только в окне источника. Текст и окраска
 // по номерам рядов сохраняют границы исходных подстановок.
 function wordDisplay(lines){
  if(lines.every(line=>line.length<=8192))return lines;
  return lines.flatMap(line=>Array.from({length:Math.ceil(line.length/2048)},(_,i)=>line.slice(i*2048,(i+1)*2048)));
 }
 const sourceText=()=>source==='custom'?custom:tableKinds.has(source)?[tableLine]:wordPage?.lines??rows;
 function parseRows(text){
  if(text.length>2100000)throw Error('Слишком длинная запись.');
  const lines=text.split(/\r?\n/),out=[];
  let total=0;
  for(const [i,line] of lines.entries()){
   const row=line.replace(/[\s,;]+/g,'');
   if(!row)continue;
   if(/[^01]/.test(row))throw Error('Строка '+(i+1)+' · Введите только 0 и 1.');
   total+=row.length;
   if(total>1568771)throw Error('Допустимо до 1 568 771 бита.');
   if(out.length>=2048)throw Error('Допустимо до 2 048 строк.');
   out.push(row);
  }
  if(!total)throw Error('Введите нули и единицы.');
  return out;
 }
 // The path and slot indices are signed 32-bit. Check the current frame
 // before allocating the cone or replacing a working player. Count the
 // source string and row map, both indices and the four arrival maps.
 let lastPendulum;
 function pendulumFits(n,take){
  const [frame,,shape]=pendulum.state();
  const total=spiralPendulumLength(n,Math.min(2*n-1,Math.max(1,frame)),shape==='rhomb'||zeroBottom);
  const used=number(take,1,total,total);
  const cells=SpiralLayout.plan(used,keepSquare).side**2;
  const bytes=3*total+12*cells;
  return cells<=0x7fffffff&&bytes<=(performance.memory?.jsHeapSizeLimit||0xffffffff);
 }
 // A moving source replaces the bit stream without resetting the spiral
 // clock, its zoom or the selected comparison. Advance both in one render.
 function readSource(kind,n,take,liveStep,page){
  if(kind==='pend'&&Number.isSafeInteger(+n)&&+n>0&&!pendulumFits(+n,take)){
   pendulum.stopAll();
   alert('Кадр Маятника слишком велик для памяти браузера. Уменьшите число рядов.');
   if(source==='pend'&&lastPendulum){
    n=lastPendulum.n;take=count;liveStep=step;zeroBottom=lastPendulum.bottom;
    pendLimit=lastPendulum.limit;
    pendulum.configure(lastPendulum.state);
   }else n=32;
  }
  if(liveStep===undefined){setPitch(0,overview);pendulum.stopAll()}
  source=kind==='custom'||kinds.has(kind)||tableKinds.has(kind)?kind:'triangle';
  const fromTable=tableKinds.has(source),isPend=source==='pend';
  pendulum.show(isPend);sourceGap=1;columns=null;
  let generated;
  const carpet=source==='serp-carpet',serpi=source.startsWith('serp');
  const isWord=source==='fib-word';
  wordPage=null;wordColorBase=0;wordWindow.hidden=true;
  // Храним большое число рядов десятичной строкой, включая ссылки и F5.
  size.type=isWord?'text':'number';
  size.inputMode='numeric';
  if(isWord||isPend)size.removeAttribute('max');
  else size.max=isCycle(source)?1001:carpet?KvSearchSource.maxCarpet:512;
  const defaults={initial:8,fib:256,'serp-carpet':3};
  const dim=isWord?(positive(n)?String(BigInt(n)):'17'):number(n,1,isPend?Number.MAX_SAFE_INTEGER:+size.max,defaults[source]??(serpi?32:39));
  size.setCustomValidity('');size.value=dim;
  get('dimension').hidden=source==='may-frame'||source==='custom'||isCycle(source)||fromTable;
  get('size-label').textContent=carpet?'Порядок':source==='triangle'?'До числа':source==='serp-rhomb'||source==='serp-down'||isPend&&pendulum.state()[2]==='rhomb'?'До середины':'Рядов';
  if(source==='may-frame'){
   rows=imported.rows;columns=imported.columns;
   generated={title:'Маятник · кадр '+imported.frame};
   size.value=rows.length;
  }else if(isPend){
   generated=pendulum.read(dim,zeroBottom);rows=generated.rows;sourceGap=generated.gap;
  }else if(source==='triangle')rows=unfold(dim);
  else if(source==='initial')rows=extend(ZZ_INITIAL_ROWS.slice(0,dim),dim);
  else if(isCycle(source))rows=SpiralLayout.cycleRows(cyclePeriod,dim);
  else if(source==='fib')rows=fibonacci(dim);
  else if(isWord){
   wordPage=page??fibonacciWordPage(dim);
   const {lines,first,bit,next}=wordPage;
   wordColorBase=Number((first-1n)%256n);
   rows=wordDisplay(lines);
   wordWindow.hidden=!next&&first===1n&&bit===1n;
   wordRow.value=first;wordBit.value=bit;
   get('word-next').disabled=!next;
   const last=first+BigInt(lines.length-1);
   get('word-range').textContent=(first===last?'Ряд '+first:'Ряды '+first+'–'+last)+(next?' · часть':' · конец');
  }
  else if(serpi)rows=sierpinski(source,dim);
  else{
   // Длинную строку переносим только в левом окне. В ссылке и редакторе
   // сохраняются все исходные строки, в том числе ведущие нули.
   const input=fromTable?[tableLine]:custom;
   const wrap=Math.max(64,Math.ceil(Math.sqrt(input.join('').length)));
   rows=input.flatMap(line=>Array.from({length:Math.ceil(line.length/wrap)},(_,i)=>line.slice(i*wrap,(i+1)*wrap)));
  }
  const diamond=source==='serp-rhomb'||source==='serp-down';
  topHeight=diamond||isPend&&pendulum.state()[2]==='rhomb'?dim:rows.length;
  if(zeroBottom){
   try{
    rows=SpiralFrame.zeroBottom(diamond?rows.slice(0,dim):rows,isPend||carpet?Number.MAX_SAFE_INTEGER:undefined);
    if(columns)columns=columns.concat(columns.slice(0,-1).reverse());
   }catch(error){zeroBottom=false;alert(error.message)}
  }
  bottomButton.setAttribute('aria-pressed',String(zeroBottom));
  mayOpen.firstElementChild.textContent=source==='may-frame'&&editCode?'К настройкам ↗':'Настроить ↗';
  mayOpen.title=source==='may-frame'&&editCode?'Открыть исходный кадр со всеми настройками Маятника':
    'Полный Маятник · Выберите построение и нажмите «Экспорт → В спирали»';
  width=columns?imported.width:source==='triangle'?2*dim:rows.reduce((w,line)=>Math.max(w,1+(line.length-1)*sourceGap),0);
  if(source==='triangle')axis=dim%2?dim:dim-1;
  get('custom').setAttribute('aria-pressed',source==='custom');
  const title='Источник · '+(source==='custom'?'Своя':generated?.title||tableKinds.get(source)||kinds.get(source))+(zeroBottom?' · Низ нулями':'');
  fields[0].canvas.setAttribute('aria-label',title);
  syncSingle();
  starts=[];let start=0;
  for(const row of rows){starts.push(start);start+=row.length}
  bits=rows.join('');
  // The bit keeps its source row through both shifts and the reflection.
  rowByBit=new Uint16Array(bits.length);
  let offset=0;
  const colorRows=wordPage&&zeroBottom?wordPage.lines.concat(rows.slice(topHeight)):wordPage?.lines??rows;
  colorRows.forEach((row,y)=>{
   rowByBit.fill(y,offset,offset+row.length);offset+=row.length;
  });
  length.max=limit.max=bits.length;
  get('full').firstElementChild.textContent=(wordWindow.hidden?'Все ':'Часть ')+bits.length;
  setViewHint(get('full'),wordWindow.hidden?'Взять все биты выбранных строк':'Взять все биты текущего фрагмента');
  for(const b of choices)b.setAttribute('aria-pressed',b.dataset.source===source);
  const used=number(take,1,bits.length,bits.length);
  if(liveStep===undefined)pendLimit=isPend&&used<bits.length?used:undefined;
  build(used,liveStep??0,liveStep===undefined?'seek':liveStep===step?'hold':'turn');
  if(isPend)lastPendulum={n:dim,state:stateOfFrame(),bottom:zeroBottom,limit:pendLimit};
 }
 // Оси экрана: X вправо, Y вниз. Начало (0,0), границы от −r до +r.
 // По умолчанию отражаем относительно диагонали ↘.
 function balance(text,n=text.length){
  let ones=0;
  for(let i=0;i<n;i++)if(text[i]==='1')ones++;
  const zeros=n-ones,diff=ones-zeros;
  const fmt=x=>x.toLocaleString('ru-RU');
  const share=x=>(x*100000%n?'≈':'')+fmt(x*100/n)+'%';
  return ['Символов '+fmt(n),'Нулей '+fmt(zeros)+' ('+share(zeros)+')',
          'Единиц '+fmt(ones)+' ('+share(ones)+')','Баланс (1 − 0) '+(diff>0?'+':'')+fmt(diff)];
 }
 let mirroredPath,sourcePaths,emptySource=false,emptyAB=false;
 let bAxis=SpiralAxis.get('diag'),reflect,layout,keepSquare=false;
 const squareButton=dialog.querySelector('#sp-square');
 squareButton.onclick=()=>{
  keepSquare=!keepSquare;
  build(count,step);
  history.replaceState(history.state,'',layout.write(new URL(location.href)));
  save();
 };
 const pressAxis=SpiralAxis.buttons(dialog.querySelector('[aria-label="Сдвиг за один шаг"]'),id=>{
  setAxis(id,true);
  // Rebuild the geometric caches at the same place in both clocks.
  build(count,step);syncSingle();save();
 });
 function setAxis(id,update){
  bAxis=SpiralAxis.get(id);
  pressAxis(bAxis.id);
  fields[2].canvas.setAttribute('aria-label','B · Зеркало '+bAxis.sign);
  if(update)history.replaceState(history.state,'',SpiralAxis.write(new URL(location.href),bAxis.id));
 }
 function setEmpties(src,pair){
  if(src!==emptySource){sourcePaths={};enclosures.sourceChanged()}
  emptySource=src;emptyAB=pair;hover=null;
  const label=pair?'A + B · 01=0, 10=1':'A + B · Вместе';
  fields[3].canvas.setAttribute('aria-label',label);
  syncSingle();refreshFilters();
  schedule();
 }
 const hasPairBit=(a,b)=>a>=0&&b>=0&&bits[a]!==bits[b];
 let historySource,axisMaps;
 function build(n,at,action=at===undefined?'seek':'hold'){
  if(at===undefined){
   pendulum.stopAll();pendLimit=source==='pend'&&n<bits.length?n:undefined;
  }
  hover=null;statsKey='';count=n;
  length.value=limit.value=count;
  outputs.balance.replaceChildren(...balance(bits,n).map(text=>{
   const span=document.createElement('span');span.textContent=text;return span;
  }));
  layout=SpiralLayout.plan(n,keepSquare);
  side=layout.side;phaseMaps.clear();
  board=SpiralLayout.checkerboard(side);
  chessKey.firstChild.textContent='Шахматка · '+side+' × '+side;
  squareButton.setAttribute('aria-pressed',String(keepSquare));
  const squareSide=keepSquare?side:SpiralLayout.plan(n,true).side;
  const hint='Сохранить квадрат · '+squareSide+' × '+squareSide+' · После заполнения продолжать с места №0';
  setViewHint(squareButton,hint);
  slots=new Int32Array(side*side).fill(-1);positions=KvSearchSource.squarePath(side);
  if(!historySource||historySource.bits!==bits||historySource.n!==n||historySource.side!==side||historySource.motion!==motion||historySource.rows!==rowByBit){
   historySource={bits,n,side,motion,rows:rowByBit};
   axisMaps=null;
  }
  reflect=SpiralAxis.map(side,bAxis.id);
  arrivals=SpiralArrivals.path(positions,layout.capacity,side,reflect,count);
  mirroredPath=null;sourcePaths={};
  // Keep all source indices. Only the last visit to a cell is visible.
  for(let i=0;i<layout.capacity;i++)slots[positions[i]]=layout.visit(i);
  slider.max=frame.max=count-1;
  for(const b of [play,back,next,slider,frame,strideInput,...root.querySelectorAll('.romb-frame-zone')])b.disabled=count===1;
  syncStride();
  move(at??0,action);
 }
 function setMotion(value){
  motion=value==='both'?'both':'mirror';
  for(const b of dialog.querySelectorAll('[data-motion]'))b.setAttribute('aria-pressed',b.dataset.motion===motion);
 }
 function move(value,action='seek'){
  step=mod(value,count);
  // A player step switches once even with an even stride or an odd period.
  // An absolute seek instead selects the frame by its index from zero.
  if(alternate&&action!=='hold'){
   const target=action==='turn'?(focused===alternate?alternate+1:alternate):alternate+step%2;
   if(target!==focused)switchPane(target);
  }
  if(historySource.motion!==motion)historySource={...historySource,motion};
  if(dialog.open)triangles.log.record(historySource,step,count,stride());
  slider.value=frame.value=step;
  syncTrack();
  outputs.offsets.textContent='A '+(motion==='both'&&step?'−'+step:'0')+' · B +'+step+' бит';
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
  speedText.textContent=value===117?'Макс':value===116?'Экран':delay+' мс';
  speed.toggleAttribute('data-screen',value===116);
  speed.toggleAttribute('data-max',value===117);
  speed.setAttribute('aria-valuetext',speedText.textContent);
  const x=player.syncSliderOutline(controls.speedDecoration,speed.clientWidth,100*player.speedPosition(value));
  speed.style.setProperty('--speed-thumb-shift',(x-player.sliderThumbX(speed.clientWidth,100*value/117))+'px');
 }
 const observer=new ResizeObserver(()=>{syncTrack();syncSpeed()});
 observer.observe(slider);observer.observe(speed);
 const strobe=mountSpiralStrobe({root,byId,player,playing:()=>!!timer,
  delay:()=>player.delayAt(speed.valueAsNumber),draw:schedule});
 function setPlaying(on){
  if(typeof timer==='number')clearInterval(timer);
  timer=null;spiralDue=false;
  const hint=(on?'Пауза':'Пуск')+' · Пробел';
  setViewHint(play,hint);
  play.setAttribute('aria-label',on?'Пауза':'Пуск');play.setAttribute('aria-pressed',String(on));
  if(on){
   const value=speed.valueAsNumber;
   if(value===116){
    timer='screen';queuePaint();
   }else{
    // Only the explicit maximum may advance past a pending drawing.
    timer=setInterval(()=>{
     if(!canAdvance())return;
     // Commit a 3D tick and both views in the same animation frame.
     if(pyramid.visible()||pendulum.running()&&!pendulum.linked()){
      spiralDue=true;queuePaint();
     }else if(!pending||value===117&&!alternate&&!center.active()&&!pendulum.running())transportTick();
    },player.delayAt(value));
   }
  }
  strobe.refresh();center.sync();pendulum.spiral(on);
 }
 function stop(){setPlaying(false)}
 const up=get('up');
 function toTop(){dialog.scrollTop=dialog.scrollLeft=0;up.hidden=true}
 up.onclick=()=>{toTop();groups.focusMain()};
 dialog.onscroll=()=>{up.hidden=dialog.scrollTop<12};
 const fieldHelp='Двойной щелчок · Пуск или пауза. Колёсико · На весь экран с кнопками, затем скрыть кнопки. Esc · Выход. Вращение колеса или два пальца меняют масштаб. Потяните для сдвига.';
 const sourceFold=dialog.querySelector('#sp-fold-source');
 fields[0].section.id='sp-source-pane';
 let sourceHidden=new URLSearchParams(location.search).get('sourceHidden')==='1';
 function foldSource(hide,grid=''){
  if(triangles.only&&!hide&&!grid)triangles.showSquares();
  if(wide)setWide('');
  sourceHidden=hide;
  const url=new URL(location.href);
  if(hide)url.searchParams.set('sourceHidden','1');else url.searchParams.delete('sourceHidden');
  history.replaceState(history.state,'',url);
  focus(-1,true,grid);
 }
 sourceFold.onclick=e=>{
  if(triangles.only){triangles.showSquares();foldSource(false,homeGrid);return}
  if(e.shiftKey)selectWindow('source');else foldSource(!fields[0].section.hidden,homeGrid);
 };
 const singleBar=dialog.querySelector('#sp-single');
 const currentPane=byId('sp-current-pane'),miniPane=byId('sp-mini-pane');
 const shortNames=['Исх','A','B','A+B','XOR','+⊕','+Δ'];
 // Keep both names in place. Only change the emphasis on a player tick.
 function pairCaption(node){
  if(node.dataset.pair!==viewNames[alternate]){
   node.dataset.pair=viewNames[alternate];
   const names=[alternate,alternate+1].map(i=>{
    const span=document.createElement('span');span.textContent=shortNames[i];
    return span;
   });
   node.replaceChildren(names[0],' ↔ ',names[1]);
  }
  for(const [i,span] of Array.from(node.children).entries()){
   span.style.color=alternate+i===focused?fields[focused].tint:'#93a9b9';
   span.style.textDecoration=alternate+i===focused?'underline':'none';
  }
  node.setAttribute('aria-label',fields[focused].title);
 }
 function syncSingle(){
  const selected=fields[focused];
  syncKeys();
  const many=triangles.editing?'Слои':triangles.nested?'Вложения ▽':triangles.joined?'Слитно △':triangles.timeline?'История △':triangles.only?(gridMode==='six'?'6 рядов':gridMode?'5 рядов':'4 ряда'):{sides:'8 + 4 + 8',sides64:'32 + 4 + 32',sides128:'64 + 4 + 64'}[wide]||
   (gridMode==='six'?'6 · +Δ XOR ×2':gridMode?'5 · +Δ ×2':wide==='four'||sourceHidden?'4 окна':'5 окон');
  const caption=assembly.active()?'Сборка':chessMode==='only'?'Шахматка':chessMode?'4 + Шахматка':focused===0?'Источник':selected?.title||many;
  const tint=!assembly.active()&&selected?selected.tint:'#a0e6ff';
  const cycling=alternate&&!assembly.active(),title=singleBar.querySelector('b');
  if(cycling){
   pairCaption(currentPane);pairCaption(title);
  }else{
   delete currentPane.dataset.pair;delete title.dataset.pair;
   currentPane.setAttribute('aria-label','Текущее окно');title.removeAttribute('aria-label');
   currentPane.textContent=focused===deltaIndex?'+Δ · A+B':caption;
   title.textContent=selected?.title||'';
  }
  miniPane.textContent=!assembly.active()&&selected?shortNames[focused]:caption;
  miniPane.style.color=tint;
  currentPane.style.color=cycling?'#b5cada':tint;
  if(singleBar.hidden!==(focused<0))singleBar.hidden=focused<0;
  if(focused<0)return;
  const anchor=viewNames[alternate||focused];
  if(singleBar.dataset.paneName!==anchor)singleBar.dataset.paneName=anchor;
  singleBar.style.setProperty('--tint',cycling?'#b5cada':selected.tint);
 }
 // Each bit of the visibility mask is indexed by the original A,B pair.
 // Change only the projection. Both clocks and searches keep their data.
 const pairBar=dialog.querySelector('#sp-pair-filters');
 const pairTabs={ab:dialog.querySelector('[data-wide="ab"]'),xor:dialog.querySelector('[data-wide="xor"]')};
 const pairButtons=[...pairBar.querySelectorAll('[data-pair-code]')];
 const pairMasks={ab:15,xor:15};
 const pairOn=(name,a,b)=>!!(pairMasks[name]&(1<<(2*Number(a)+Number(b))));
 // A lone bit is not a 10 or 01 pair. Keep its position and use a neutral
 // swatch when filtering the usual A+B palette, also in exported images.
 const loneColor=a=>pairMasks.ab!==15?slot.lone:a<0?slot.b1:slot.a1;
 const pairName=n=>n.toString(2).padStart(2,'0');
 function readPairFilters(params){
  for(const name of Object.keys(pairMasks)){
   const value=params.get(name+'Pairs');
   pairMasks[name]=value==='none'?0:/^[01]{2}(,[01]{2})*$/.test(value)?
    value.split(',').reduce((m,s)=>m|(1<<parseInt(s,2)),0):15;
  }
 }
 function refreshFilters(){
  const name=pairBar.dataset.owner;
  for(const [id,button] of Object.entries(pairTabs)){
   button.toggleAttribute('data-filtered',pairMasks[id]!==15);
   button.setAttribute('aria-expanded',String(!pairBar.hidden&&id===name));
  }
  if(pairBar.hidden)return;
  const label=name==='ab'?'A+B':'XOR';
  pairBar.setAttribute('aria-label',label+' · Видимые пары A и B');
  for(const b of pairButtons){
   const code=+b.dataset.pairCode,on=!!(pairMasks[name]&(1<<code));
   const pair=pairName(code);
   const output=name==='xor'?triples[code][2]:emptyAB?(code===1||code===2?pair[0]:'·'):'';
   b.disabled=output==='·';
   if(output)b.dataset.result='→ '+output;else delete b.dataset.result;
   const hint=b.disabled?pair+' · Скрыто режимом «Пустоты · A+B»':
    label+' · '+(on?'Скрыть ':'Показать ')+pair+(output?' → '+output:'');
   b.setAttribute('aria-pressed',String(on&&!b.disabled));
   b.setAttribute('aria-label',hint);setViewHint(b,hint);
  }
 }
 function updatePairs(next){
  const name=pairBar.dataset.owner;
  pairMasks[name]=next;
  const url=new URL(location.href);
  const visible=[0,1,2,3].filter(n=>next&(1<<n)).map(pairName);
  if(next===15)url.searchParams.delete(name+'Pairs');
  else url.searchParams.set(name+'Pairs',visible.join(',')||'none');
  history.replaceState(history.state,'',url);
  hover=null;refreshFilters();schedule();
 }
 let hidePairs;
 function showFilters(name=viewNames[focused]){
  clearTimeout(hidePairs);
  if(Object.hasOwn(pairTabs,name)){
   // Keep the rail anchor fixed without sharing the two filter masks.
   const anchor=alternate===3?'ab':name;
   if(pairBar.dataset.anchor!==anchor)pairBar.dataset.anchor=anchor;
   if(pairBar.dataset.owner!==name)pairBar.dataset.owner=name;
   if(pairBar.hidden)pairBar.hidden=false;
  }else if(!pairBar.hidden)pairBar.hidden=true;
  refreshFilters();
 }
 function releaseFilters(){
  clearTimeout(hidePairs);
  hidePairs=setTimeout(()=>{if(!pairBar.matches(':hover,:has(:focus-visible)'))showFilters()},280);
 }
 for(const [name,button] of Object.entries(pairTabs)){
  button.setAttribute('aria-controls',pairBar.id);
  const preview=()=>{if(focused===-1)showFilters(name)};
  button.addEventListener('pointerenter',preview);
  button.addEventListener('focus',preview);
  button.addEventListener('keydown',e=>{
   if(e.key!=='Tab'||e.shiftKey||pairBar.hidden||pairBar.dataset.owner!==name)return;
   e.preventDefault();pairBar.querySelector('button:enabled').focus();
  });
  button.addEventListener('pointerleave',releaseFilters);
  button.addEventListener('blur',releaseFilters);
 }
 pairBar.onpointerenter=()=>clearTimeout(hidePairs);
 pairBar.onpointerleave=pairBar.onfocusout=releaseFilters;
 for(const b of pairButtons)b.onclick=()=>updatePairs(pairMasks[pairBar.dataset.owner]^(1<<Number(b.dataset.pairCode)));
 pairBar.querySelector('[data-pairs-all]').onclick=()=>updatePairs(15);
 function switchPane(target){
  const previous=fields[focused],next=fields[target];
  previous.section.hidden=true;next.section.hidden=false;
  wideButtons.find(b=>b.dataset.wide===viewNames[focused]).setAttribute('aria-pressed','false');
  wideButtons.find(b=>b.dataset.wide===viewNames[target]).setAttribute('aria-pressed','true');
  focused=target;hover=null;syncSingle();showFilters();
 }
 function writePlayback(params){
  if(stride()>1)params.set('stride',String(stride()));else params.delete('stride');
  if(alternate){
   params.set('pane',viewNames[focused]);
   params.set('alternate','1');
  }else params.delete('alternate');
 }
 function syncSourceFold(i,hideSource){
  const collapsed=triangles.only||hideSource||i>0;
  sourceFold.textContent=collapsed?'▶ Исх':'◀ Исх';
  sourceFold.setAttribute('aria-expanded',String(!collapsed));
  sourceFold.setAttribute('aria-pressed',String(i===0));
  sourceFold.setAttribute('aria-label',collapsed?(homeGrid?'Показать источник рядом с полями':'Показать источник и четыре спирали'):'Свернуть источник');
  setViewHint(sourceFold,sourceFold.getAttribute('aria-label')+' · Shift + щелчок открывает один источник');
 }
 function focus(i,update=true,grid='',cycle=false){
  if(i!==-1||grid||wide)chessMode='';
  if(update&&(chessMode||panes.dataset.chessView))syncOverlayPlayer();
  chess.section.hidden=!chessMode;
  if(chessMode)panes.dataset.chessView=chessMode;else delete panes.dataset.chessView;
  for(const b of chessButtons)b.setAttribute('aria-pressed',String(chessMode===b.dataset.chess));
  alternate=cycle&&i>=1&&i<=4?(i<=2?1:3):0;
  bar.toggleAttribute('data-alternating',!!alternate);
  pairBar.toggleAttribute('data-alternating',alternate===3);
  for(const button of wideButtons)button.toggleAttribute('data-in-pair',!!alternate&&
   (button.dataset.wide===viewNames[alternate]||button.dataset.wide===viewNames[alternate+1]));
  for(const button of alternateButtons)button.setAttribute('aria-pressed',String(viewNames[alternate]===button.dataset.alternate));
  gridMode=i===-1?(isExpandedGrid(wide)?wide:grid):'';
  if(i===-1)homeGrid=gridMode;
  else if(i===deltaIndex&&!homeGrid)homeGrid='five';
  if(!gridMode)scrollSize='';
  for(const mode of ['five','six'])panes.classList.toggle(mode,gridMode===mode);
  if(update&&!wide&&dialog.open){
   const url=new URL(location.href);
   if(chessMode)url.searchParams.set('chess',chessMode);else url.searchParams.delete('chess');
   if(cycle)url.searchParams.set('alternate','1');else url.searchParams.delete('alternate');
   if(i>=0||gridMode)url.searchParams.set('pane',gridMode||viewNames[i]);else url.searchParams.delete('pane');
   if(url.href!==location.href)history.replaceState(history.state,'',url);
  }
  toTop();
  focused=i;hover=null;panes.classList.toggle('single',i!==-1);syncSingle();showFilters();
  const four=!gridMode&&(wide==='four'||sideLayout()||(!wide&&sourceHidden&&i===-1));
  panes.classList.toggle('four',four);
  const selectedView=gridMode||wide||(i>0?viewNames[i]:four?'four':'');
  for(const button of wideButtons)button.setAttribute('aria-pressed',String(selectedView===button.dataset.wide));
  const hideSource=four||!!gridMode&&sourceHidden;
  syncSourceFold(i,hideSource);
  fields.forEach(({section,canvas},k)=>{
   section.hidden=i===-1?k===tripleIndex||(k===deltaIndex&&!gridMode)||
    (k===largeXorIndex&&gridMode!=='six')||(hideSource&&k===0):k!==i;
   if(chessMode==='only'&&k>0)section.hidden=true;
   canvas.setAttribute('aria-description',gridMode&&k===0?'Колесо или перетаскивание прокручивает исходные строки независимо от спиралей.':fieldHelp);
  });
  schedule();
 }
 // Fullscreen is requested only on a user gesture. Linked layouts can
 // always fill the viewport, including browsers without the Fullscreen API.
 const view=dialog.querySelector('.sp-view');
 function setChess(mode){
  if(assembly.active())assembly.toggle();
  if(panes.classList.contains('sp-triangles'))dialog.querySelector('#sp-triangles').click();
  if(wide)setWide('');
  if(inspector.packed)inspector.unpack();
  if(phases||levels.length)setPhases(false);
  chessMode=chessMode===mode?'':mode;
  focus(-1);setPitch(0,overview);save();
 }
 for(const b of chessButtons)b.onclick=()=>setChess(b.dataset.chess);
 const triangles=SpiralTriangles.mount(panes,dialog.querySelector('#sp-triangles'),dialog.querySelector('#sp-only-triangles'),dialog.querySelector('#sp-triangle-history'),dialog.querySelector('#sp-triangle-joined'),dialog.querySelector('#sp-triangle-nest'),restartHistory,on=>{
  if(on&&chessMode){chessMode='';focus(-1)}
  if(on&&focused===0)focus(-1);
  if(on)hover=null;
  if(on!==undefined){syncOverlayPlayer();syncSingle();syncSourceFold(focused,fields[0].section.hidden);search.projectionChanged()}
  schedule();
 },()=>{stop();pendulum.stopAll()});
 const details=mountSpiralInfo(view,byId('sp-details'));
 const outputs=Object.fromEntries(['current','balance','offsets','info','stats'].map(name=>[name,get(name)]));
 const header=dialog.querySelector('header');
 const enclosures=SpiralEnclosures.mount(view,plane,schedule);
 const enclosureKey=()=>[step,motion,emptySource,emptyAB].join('/');
 const assembly=createSpiralAssembly(dialog,byId('sp-assemble'),()=>{
  if(assembly.active())blink.stop();
  for(const button of blinkButtons)button.disabled=assembly.active();
  if(assembly.active()&&optics.lensVisible)showLens(false);
  if(assembly.active())center.close();
  if(assembly.active())enclosures.close();
  hover=null;syncSingle();positionOverlays();schedule();
 });
 function positionOverlays(){
  const height=assembly.active()?assembly.tools.offsetHeight:zen?0:(nav.parentElement===view?nav:header).offsetHeight;
  view.style.setProperty('--sp-top',height+'px');
  pendulum.place();
 }
 const wideButtons=[...view.querySelectorAll('[data-wide]')];
 const phaseButton=byId('sp-phases');
 const levelButtons=[...view.querySelectorAll('#sp-levels [data-level]')];
 const counts=levelButtons.map(b=>+b.dataset.level);
 let levels=[],phases=false;
 function syncLevels(){
  const shown=inspector.packed?[]:levels.length?levels:wide==='sides'?[1,4]:wide==='sides64'?[1,16]:phases&&!sideLayout()?[1,4]:[1];
  for(const b of levelButtons)b.setAttribute('aria-pressed',String(shown.includes(+b.dataset.level)));
  panes.classList.toggle('many',levels.length>0);
 }
 function setLevels(values){
  levels=counts.filter(n=>values.includes(n));
  if(levels.length===1&&levels[0]===1)levels=[];
  syncLevels();
  const url=new URL(location.href);
  if(levels.length)url.searchParams.set('levels',levels.join(','));
  else url.searchParams.delete('levels');
  history.replaceState(history.state,'',url);
 }
 for(const b of levelButtons)b.onclick=()=>{
  inspector.unpack();
  const selection=levelButtons.filter(node=>node.getAttribute('aria-pressed')==='true').map(node=>+node.dataset.level);
  const n=+b.dataset.level;
  const next=selection.includes(n)?selection.filter(m=>m!==n):[...selection,n];
  if(assembly.active())assembly.toggle();
  if(sideLayout())leaveSides();
  setPhases(false);
  setLevels(next);setPitch(0,true);save();
 };
 function setPhases(on,update=true){
  if(update&&chessMode){chessMode='';focus(-1)}
  if(update)inspector.unpack();
  if(update&&assembly.active())assembly.toggle();
  if(update&&sideLayout())leaveSides();
  phases=on;
  if(update)setLevels([]);
  phaseButton.setAttribute('aria-pressed',String(on));
  if(!update)return;
  const url=new URL(location.href);
  if(on)url.searchParams.set('phases','1');else url.searchParams.delete('phases');
  history.replaceState(history.state,'',url);
  setPitch(0,overview);save();
 }
 phaseButton.onclick=()=>setPhases(sideLayout()||!phases);
 let wide='',nativeOpen=false,zen=false;
 const layouts={sides:[2,2],sides64:[4,4],sides128:[4,8]};
 const layoutKeys={KeyG:'sides',KeyH:'sides64',KeyJ:'sides128'};
 const sideLayout=(name=wide)=>Object.hasOwn(layouts,name);
 // Scope the preference to Spiral, including its shadow-root player.
 // Store text on the control itself so discarded result options can be freed.
 const hintsButton=dialog.querySelector('#sp-hints'),hintsKey=key+':hints';
 let hintsEnabled=false;
 try{hintsEnabled=localStorage.getItem(hintsKey)==='1'}catch{}
 function setViewHint(node,text){
  if(!text||hintsEnabled&&!zen){
   node.removeAttribute('data-sp-hint');
   if(text)node.setAttribute('title',text);else node.removeAttribute('title');
  }else{
   node.setAttribute('data-sp-hint',text);
   node.removeAttribute('title');
  }
 }
 function suppressHints(node){
  if(node.nodeType!==1)return;
  if(node.hasAttribute('title'))setViewHint(node,node.getAttribute('title'));
  for(const child of node.querySelectorAll('[title]'))setViewHint(child,child.getAttribute('title'));
 }
 // Search results, pins and playback controls update their titles after mount.
 const hintsObserver=new MutationObserver(records=>{
  for(const record of records){
   if(record.type==='attributes'){
    const node=record.target;
    if(node.hasAttribute('title'))setViewHint(node,node.getAttribute('title'));
   }else for(const node of record.addedNodes)suppressHints(node);
  }
 });
 // Tool panels can move to another document while their controls stay live.
 const hintScopes=[dialog,root,dialog.querySelector('#sp-find'),dialog.querySelector('#sp-active'),enclosures.panel,dialog.querySelector('#sp-center-window')];
 function syncViewHints(){
  hintsObserver.disconnect();
  const show=hintsEnabled&&!zen;
  hintsButton.setAttribute('aria-pressed',String(hintsEnabled));
  hintsButton.firstElementChild.textContent=hintsEnabled?'Подсказки · вкл':'Подсказки · выкл';
  dialog.classList.toggle('sp-hints',show);
  for(const scope of hintScopes){
   if(show){
    for(const node of scope.querySelectorAll('[data-sp-hint]'))setViewHint(node,node.getAttribute('data-sp-hint'));
   }else{
    for(const node of scope.querySelectorAll('[title]'))setViewHint(node,node.getAttribute('title'));
    hintsObserver.observe(scope,{subtree:true,childList:true,attributeFilter:['title']});
   }
  }
 }
 hintsButton.onclick=()=>{
  hintsEnabled=!hintsEnabled;
  try{localStorage.setItem(hintsKey,hintsEnabled?'1':'0')}catch{}
  syncViewHints();
 };
 // Save a fraction of the available horizontal travel so resizing cannot
 // strand the player off screen. Moving the grip never pans the bit field.
 const grip=byId('sp-grip'),dockKey=key+':player-x';
 let dock=0,dockY=1,drag=null;
 function positionPlayer(value,remember=false,y=dockY){
  dockY=Math.max(0,Math.min(1,Number.isFinite(y)?y:1));
  bar.style.setProperty('--player-y',dockY);
  panes.toggleAttribute('data-player-bottom',dockY===1);
  dock=Math.min(1,Math.max(0,Number.isFinite(value)?value:0));
  bar.style.setProperty('--player-x',dock);
  grip.setAttribute('aria-valuenow',String(Math.round(dock*100)));
  if(remember)try{localStorage.setItem(dockKey,String(dock));localStorage.setItem(dockKey+":y",String(dockY))}catch{}
 }
 try{positionPlayer(Number(localStorage.getItem(dockKey)),false,Number(localStorage.getItem(dockKey+":y")??1))}catch{}
 // Keep taps on the original control. Capture only on the pointer's
 // original target, so a stationary click still activates its button.
 let swallowClick=false;
 bar.addEventListener('pointerdown',e=>{
  if(e.button!==0||!e.isPrimary||drag)return;
  swallowClick=false;
  const target=e.composedPath()[0];
  if(target.closest('input,select,textarea,label,#romb-speed-value,#romb-brand-target-frame'))return;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:dock,startY:dockY};
  target.setPointerCapture(e.pointerId);
 },true);
 bar.addEventListener('pointermove',e=>{
  if(drag?.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.moved&&Math.hypot(dx,dy)<4)return;
  drag.moved=true;bar.toggleAttribute('data-moving',true);
  const inset=key=>parseFloat(view.style.getPropertyValue('--'+key))||0;
  const travel=view.clientWidth-inset('rail-left')-inset('rail-right')-inset('sp-row-inset')-bar.offsetWidth;
  const vertical=view.clientHeight-inset('sp-top')-inset('rail-bottom')-4-bar.offsetHeight;
  positionPlayer(travel>0?drag.start+dx/travel:dock,false,
   vertical>0?drag.startY+dy/vertical:dockY);
 },true);
 bar.addEventListener('lostpointercapture',e=>{
  if(drag?.id!==e.pointerId)return;
  swallowClick=!!drag.moved;
  drag=null;bar.removeAttribute('data-moving');
  if(swallowClick)positionPlayer(dock,true);
 },true);
 bar.addEventListener('click',e=>{
  if(!swallowClick||!e.detail)return;
  swallowClick=false;e.preventDefault();e.stopImmediatePropagation();
 },true);
 grip.ondblclick=()=>positionPlayer(.5,true,1);
 grip.onkeydown=e=>{
  if(e.key==='ArrowUp'||e.key==='ArrowDown'){
   e.preventDefault();e.stopPropagation();positionPlayer(dock,true,dockY+(e.key==='ArrowUp'?-.05:.05));return;
  }
  const move={ArrowLeft:dock-.05,ArrowRight:dock+.05,Home:0,End:1,Enter:.5};
  if(!Object.hasOwn(move,e.key))return;
  e.preventDefault();e.stopPropagation();positionPlayer(move[e.key],true);
 };
 function native(){
  if(document.fullscreenElement||!document.fullscreenEnabled||!view.requestFullscreen)return;
  view.requestFullscreen({navigationUI:'hide'}).catch(()=>{
   setViewHint(get('wide-native'),'Браузер разрешил только размер окна');
  });
 }
 const fold=byId('sp-fold');
 function compactPlayer(compact){
  if(compact)bar.style.setProperty('--expanded-height',bar.getBoundingClientRect().height+'px');
  else bar.style.removeProperty('--expanded-height');
  bar.toggleAttribute('data-compact',compact);
  fold.textContent=compact?'▲':'▼';
  fold.setAttribute('aria-expanded',String(!compact));
  fold.setAttribute('aria-label',compact?'Развернуть плеер':'Свернуть плеер');
 }
 let foldedByOverlay=false;
 function syncOverlayPlayer(){
  const cover=triangles.editing||chessMode==='below'&&matchMedia('(max-width:680px) and (orientation:portrait)').matches;
  if(cover&&!bar.hasAttribute('data-compact')){
   compactPlayer(true);foldedByOverlay=true;
  }else if(!cover&&foldedByOverlay){
   compactPlayer(false);foldedByOverlay=false;
  }
 }
 fold.onclick=()=>{foldedByOverlay=false;compactPlayer(!bar.hasAttribute('data-compact'))};
 function setWide(name,update=true,clean=false){
  if(update&&assembly.active())assembly.toggle();
  cancelTouch();
  wide=wideButtons.some(b=>b.dataset.wide===name)?name:'';
  zen=!!wide&&clean;
  // Side phases use the four-pane geometry with the regular controls.
  const expanded=!!wide&&(!sideLayout()||zen);
  dialog.classList.toggle('sp-wide',expanded);
  dialog.classList.toggle('sp-zen',zen);
  bar.toggleAttribute('data-floating',true);
  groups.wide(expanded);syncViewHints();positionOverlays();
  syncZenButton();
  panes.classList.toggle('sides',sideLayout());
  if(update&&sideLayout())setLevels([]);else syncLevels();
  phaseButton.setAttribute('aria-pressed',String(phases&&!sideLayout()));
  get('wide-native').hidden=!document.fullscreenEnabled||!!document.fullscreenElement;
  const index=wide?viewNames.indexOf(wide):-1;
  if(zen||!wide||index!==focused||!update)setPitch(0,overview);
  focus(index,update);
  if(zen&&update)(bar.hasAttribute('data-compact')?fold:play).focus({preventScroll:true});
  if(!wide&&!screenMode&&document.fullscreenElement===view)document.exitFullscreen().catch(()=>{});
  if(update){
   const url=new URL(location.href);
   if(wide){url.searchParams.delete('alternate');url.searchParams.delete('chess')}
   if(wide)url.searchParams.set('wide',wide);else url.searchParams.delete('wide');
   if(zen)url.searchParams.set('zen','1');else url.searchParams.delete('zen');
   history.replaceState(history.state,'',url);save();
  }
 }
 function leaveSides(){
  if(zen)setWide('four',true,zen);
  else foldSource(true);
 }
 function toggleSides(name){
  inspector.unpack();
  // Closing the menu hides its focused button. Keep the next shortcut in Spiral.
  view.focus({preventScroll:true});
  if(wide===name){leaveSides();return}
  setPitch(0,true);
  setWide(name,true,zen);
 }
 for(const button of alternateButtons)button.onclick=()=>{
  const first=viewNames.indexOf(button.dataset.alternate);
  const enable=alternate!==first;
  if(assembly.active())assembly.toggle();
  if(wide)setWide('');
  focus(enable?first:focused,true,'',enable);
  view.focus({preventScroll:true});save();
 };
 function selectWindow(name){
  if(name==='four'){chessMode='';foldSource(true);return}
  if(isExpandedGrid(name)){foldSource(false,name);return}
  if(wide)setWide('');
  focus(viewNames.indexOf(name));
 }
 for(const button of wideButtons){
  const name=button.dataset.wide;
  button.onclick=()=>sideLayout(name)?toggleSides(name):selectWindow(name);
 }
 // Manual Zen keeps the current pane, camera and both clocks in place.
 let screenMode=0;
 function syncZenButton(){
  const text=zen?'Вернуться из Дзена':screenMode||document.fullscreenElement===view?
   'Дзен · Скрыть все кнопки. Щелчок по полю вернёт их. Esc · Выход':'Дзен · На весь экран с кнопками';
  zenButton.setAttribute('aria-pressed',String(zen||!!screenMode));
  zenButton.setAttribute('aria-label',text);
  setViewHint(zenButton,text);
 }
 function screenStage(mode){
  cancelTouch();
  screenMode=mode;
  if(mode===2){
   if(optics.lensVisible)showLens(false);
   view.focus({preventScroll:true});
  }
  dialog.classList.toggle('sp-clean',mode===2);
  syncZenButton();schedule();
 }
 function leaveScreenMode(){
  screenStage(0);
  if(document.fullscreenElement===view){
   nativeOpen=false;
   document.exitFullscreen().catch(()=>{});
  }
 }
 function toggleZen(){
  if(!zen){
   if(!screenMode&&document.fullscreenElement!==view){
    screenStage(1);native();
   }else screenStage(screenMode===2?1:2);
   return;
  }
  // A direct link can still explicitly request zen=1.
  if(document.fullscreenElement===view)leaveScreenMode();
  setWide(wide);
 }
 const zenButton=get('zen'),zenDock=zenButton.parentElement;
 zenButton.onclick=()=>toggleZen();
 // Middle click toggles once, before the browser can start auto-scrolling.
 dialog.addEventListener('pointerdown',e=>{
  if(e.button!==1||e.composedPath()[0].closest('input,textarea,select,a,.sp-overlay-sheet'))return;
  e.preventDefault();e.stopPropagation();toggleZen();
 },true);
 dialog.addEventListener('auxclick',e=>{
  if(e.button===1&&!e.composedPath()[0].closest('input,textarea,select,a'))e.preventDefault();
 });
 // Wait for a possible double click (play/pause) before restoring the controls.
 const onField=e=>!e.target.closest('.sp-overlay-sheet,#sp-overlay-tools,#hub-bit-lens,#sp-transport,#sp-pendulum,#sp-surround,#sp-details-panel,#sp-assembly,#sp-center-window,#sp-abcd-panel,#sp-pyramid,.sp-screen,button')&&(zen||e.target.closest('canvas'));
 let touchExit=0,lastTap=null,tap=null,ignoreDouble=false;
 const fingers=new Set();
 function cancelTouch(){
  clearTimeout(touchExit);touchExit=0;lastTap=null;
 }
 view.addEventListener('dblclick',e=>{
  if(e.button!==0||ignoreDouble||!onField(e))return;
  cancelTouch();e.preventDefault();e.stopPropagation();play.click();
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
  if(tap&&!fingers.size&&screenMode===2&&e.pointerType!=='touch'){
   touchExit=setTimeout(()=>{if(dialog.open&&screenMode===2)screenStage(1)},400);
  }
  if(tap&&!fingers.size&&e.pointerType==='touch'){
   if(lastTap&&e.timeStamp-lastTap.time<=400&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<=24){
    cancelTouch();play.click();
   }else{
    lastTap={time:e.timeStamp,x:e.clientX,y:e.clientY};
    touchExit=setTimeout(()=>{cancelTouch();if(dialog.open&&(zen||screenMode===2))toggleZen()},400);
   }
  }
  tap=null;
 });
 get('wide-native').onclick=native;
 get('wide-exit').onclick=()=>{if(screenMode)leaveScreenMode();setWide('')};
 get('wide-fit').onclick=()=>triangles.only?triangles.sheet.reset():setPitch(0,true);
 document.addEventListener('fullscreenchange',()=>{
  const active=document.fullscreenElement===view;
  get('wide-native').hidden=active||!document.fullscreenEnabled;
  if(nativeOpen&&!active&&screenMode)screenStage(0);
  else if(nativeOpen&&!active&&wide&&dialog.open)setWide('');
  syncZenButton();
  nativeOpen=active;
  schedule();
 });
 dialog.addEventListener('cancel',e=>{
  if(screenMode){e.preventDefault();leaveScreenMode()}
  else if(wide){e.preventDefault();setWide('')}
 });
 const shiftA=()=>motion==='both'?step:0;
 const indexA=p=>slots[p]<0?-1:mod(slots[p]+shiftA(),count);
 const indexB=p=>{const i=slots[reflect(p)];return i<0?-1:mod(i-step,count)};
 // Левый край задаёт последнее нечётное число, правый — последнее чётное.
 function sourceX(i){
  if(columns)return 0;
  if(source==='triangle'){
   const y=zeroBottom&&i>=topHeight?rows.length-1-i:i;
   return axis-(y%2?y:0);
  }
  return (width-1-(rows[i].length-1)*sourceGap)/2;
 }
 const sourceOffset=(y,x)=>columns?columns[y][x]:x*sourceGap;

 // Размер задаём в пикселях одной клетки. У четырёх проекций общий
 // центр в координатах решётки. У исходных строк своя система координат.
 const viewCenter=[.5,.5],sourceCenter=[.5,.5];
 const centerOf=f=>f===fields[0]?sourceCenter:viewCenter;
 // Keep the four inner corners together in side layouts and four-pane Zen.
 // A deliberate drag may inspect the outer cells until the next zoom.
 const zenInset=[0,0];
 const outward=()=>!chessMode&&focused===-1&&(sideLayout()||zen&&wide==='four'||
  inspector.tight&&!gridMode&&(wide==='four'||!wide&&sourceHidden));
 function cornerOrigin(span,length,end,inset){
  const shift=Math.min(inset,Math.max(0,length-span));
  return end?span-length+shift:-shift;
 }
 // Screen coordinates below are canvas backing pixels, including on
 // fractional-DPR displays. Only the overview may reduce a spiral below 1:1.
 let pitch=0,overview=false;
 const activeField=()=>chessMode==='only'?chess:fields[focused<0?1:focused];
 // Read only the visible raster of the selected pane, including search and phase overlays.
 const lensButton=get('lens');
 function canvasAt(x,y){
  if(triangles.only)return triangles.sheet.canvas;
  let nearest=null,distance=Infinity;
  for(const {section,canvas} of screens){
   if(section.hidden)continue;
   const r=canvas.getBoundingClientRect();
   if(!r.width||!r.height)continue;
   if(x>=r.left&&x<r.right&&y>=r.top&&y<r.bottom)return canvas;
   const d=Math.max(0,r.left-x,x-r.right)+Math.max(0,r.top-y,y-r.bottom);
   if(d<distance){nearest=canvas;distance=d}
  }
  return nearest;
 }
 const blinkButtons=[byId('sp-blink-lens'),byId('sp-blink-quarters')];
 const blink=mountSpiralBlink({byId,globalStrobe:strobe,draw:schedule,refresh:()=>optics.refresh(),
  openLens(){
   if(optics.lensVisible)return;
   showLens(true);
   optics.restore({center:[.5,.5],zoom:2});
  }
 });
 // Work only on the magnifier's private crop. Map colours per pane because
 // e.g. the same blue means 1 in A and 10 in A+B.
 function filterLensPixels(canvas,pixels){
  if(!blink.inverted)return;
  const id=fields.findIndex(f=>f.canvas===canvas);
  const map=swapPalette(id,strobe.rgb?negativePixels:normalPixels,false);
  for(let i=0;i<pixels.length;i++)pixels[i]=map.get(pixels[i])??pixels[i];
 }
 function swapPalette(id,colors,large){
  let swaps=[[[slot.src0,slot.src1]],[[slot.a0,slot.a1]],[[slot.b0,slot.b1]],
   [[0,3],[1,2]],[[slot.xor0,slot.xor1]]][id]||[];
  if(large&&id>=3)swaps=[[slot.zoomA,slot.a1],[slot.zoomB,slot.b1],[0,3]];
  else if(compare!=='off'&&id>0)swaps=[[0,3],[1,2]];
  const map=new Map();
  for(const [a,b] of swaps){
   map.set(colors[a],colors[b]);map.set(colors[b],colors[a]);
  }
  if(rowColors)for(let i=rowStart;i<colors.length;i+=2){
   map.set(colors[i],colors[i+1]);map.set(colors[i+1],colors[i]);
  }
  return map;
 }
 // Keep the source raster untouched. After verifying the permutation, apply
 // the selected triangles in the local coordinates of each displayed tile.
 function swapTile(pixels,swap,mask,width,height,samples,ox=0,oy=0){
  for(let y=0;y<height;y++){
   let p=((oy+y)*side+ox)*samples;
   for(let x=0;x<width;x++,p+=samples){
    if(!(mask&SpiralLayout.sector(x,y,width,height)))continue;
    for(let c=0;c<samples;c++){
     const value=pixels[p+c];
     if(value)pixels[p+c]=swap.get(value)??value;
    }
   }
  }
 }
 const optics=window.HubOptics({
  host:view,canvas:fields[1].canvas,secondary:'.sp-panes section,.sp-triangle-sheet',
  phaseCanvasAt:canvasAt,filterLensPixels,singleLens:true,redraw:schedule,
  sizeKey:key+':lens-size',digitMinScale:Infinity
 });
 function showLens(open){
  if(!open&&blink.mode==='lens')blink.stop();
  lensButton.setAttribute('aria-pressed',String(open));
  if(open){
   const anchor=lensButton.getBoundingClientRect(),source=(triangles.only?triangles.sheet.canvas:activeField().canvas).getBoundingClientRect();
   const radius=Math.min(optics.capture().diameter,innerWidth,innerHeight)/2;
   const cx=anchor.left>innerWidth/2?anchor.left-6-radius:anchor.right+6+radius;
   const within=(p,span)=>Math.max(radius,Math.min(span-radius,p))/span;
   optics.restore({center:[within(cx,innerWidth),within(anchor.top+anchor.height/2,innerHeight)],
    aim:[(source.left+source.width/2)/innerWidth,(source.top+source.height/2)/innerHeight]});
  }
  optics.show(open);
  if(!open&&dialog.open&&!assembly.active())lensButton.focus({preventScroll:true});
 }
 lensButton.onclick=()=>showLens(!optics.lensVisible);
 const zenScale=byId('sp-zen-scale');
 const rawFit=f=>Math.min(f.W/f.cols,f.H/f.rows);
 // Keep the centred source within the visible space between the two players.
 // The pitch is only for the overview. No cell or centre is moved in the grid.
 const sourceTools=[dialog.querySelector('#sp-pendulum'),bar,dialog.querySelector('#sp-window-keys'),dialog.querySelector('#sp-levels'),zenDock];
 function sourceOverview(field,fit){
  if(source!=='pend'||!overview)return fit;
  const area=field.canvas.getBoundingClientRect();
  if(!area.width||!area.height)return fit;
  const cx=area.left+area.width/2,cy=area.top+area.height/2;
  let available=fit;
  for(const tool of sourceTools){
   const r=tool.getBoundingClientRect();
   if(!r.width||!r.height||r.right<=area.left||r.left>=area.right||r.top>=area.bottom||r.bottom<=area.top)continue;
   const dx=Math.max(r.left-cx,cx-r.right)-6,dy=Math.max(r.top-cy,cy-r.bottom)-6;
   const pitch=Math.max(2*dx*field.W/(area.width*field.cols),2*dy*field.H/(area.height*field.rows));
   // A floating panel dragged over the centre cannot be cleared by zooming.
   if(pitch>=fit/3)available=Math.min(available,pitch);
  }
  return available;
 }
 function fitSize(f){
  const fit=rawFit(f);
  if(f===fields[0]){
   if(gridMode&&!overview)return Math.max(1,Math.min(16,Math.floor(f.W/f.cols)));
   return sourceOverview(f,fit);
  }
  if(chessMode&&fit<1)return fit;
  if((overview&&(fit<1||levels.length))||(fit<1&&panes.classList.contains('sp-triangles')))return fit;
  return Math.min(96,Math.max(1,Math.floor(fit)));
 }
 function origin(span,n,u,center){
  const length=n*u;
  if(length<=span)return (span-length)/2;
  return Math.min(0,Math.max(span-length,span/2-center*length));
 }
 function setPitch(value,all=false){
  zenInset.fill(0);
  if(overview!==all&&dialog.open){
   const url=new URL(location.href);
   if(all||levels.length)url.searchParams.set('overview',all?'1':'0');else url.searchParams.delete('overview');
   history.replaceState(history.state,'',url);
  }
  overview=all;
  pitch=value?Math.min(96,Math.max(1,Math.round(value))):0;
  hover=null;
  if(!pitch){viewCenter.fill(.5);sourceCenter.fill(.5)}
  for(const button of [get('overview'),zenScale])button.setAttribute('aria-pressed',String(overview));
  schedule();
 }
 function syncScale(){
  const sheet=triangles.only?triangles.sheet:null;
  const u=sheet?sheet.box?.u||1:activeField().u;
  // Display the actual pixel pitch. Formatting never changes the cell grid.
  const caption=Number.isInteger(u)?(u>1?'+':'')+u:
   u<.01?'<0,01':u<1&&u>.995?'<1':u.toFixed(u<10?2:1).replace('.',',');
  const label=get('fit').firstElementChild;
  if(label.textContent!==caption){
   label.textContent=caption;
   get('fit').setAttribute('aria-label','Квадратные клетки · масштаб '+caption);
  }
  if(zenScale.textContent!==caption)zenScale.textContent=caption;
  const canPan=screens.some(f=>!f.section.hidden&&f.u>rawFit(f));
  panes.classList.toggle('zoomed',canPan);
  const all=sheet ? !sheet.pitch : overview;
  for(const b of [get('overview'),zenScale])if(b.getAttribute('aria-pressed')!==String(all))b.setAttribute('aria-pressed',String(all));
  get('smaller').disabled=sheet?(!sheet.box||u<=Math.min(.125,sheet.box.fit)):overview||u<=1;
  get('larger').disabled=u>=96||!!sheet&&!sheet.box;
 }
 const scaleFactor=f=>gridMode&&(f.delta||f.largeXor)?2:1;
 function resizeAt(f,next,anchor,point){
  const factor=scaleFactor(f);
  setPitch(next/factor);
  const u=pitch*factor,center=centerOf(f);
  const spans=[f.W,f.H],dims=[f.cols,f.rows];
  for(let i=0;i<2;i++){
   const length=dims[i]*u;
   const wanted=(anchor[i]+(spans[i]/2-point[i])/u)/dims[i];
   center[i]=(spans[i]/2-origin(spans[i],dims[i],u,wanted))/length;
  }
 }
 function magnify(f,delta,point){
  if(!f.u||!delta)return;
  const factor=scaleFactor(f),u=pitch||f.u/factor;
  const next=Math.max(1,Math.min(96,delta>0?Math.floor(u)+1:Math.ceil(u)-1));
  if(outward()){
   if(delta<0&&u<=1&&rawFit(f)<1){setPitch(0,true);return}
   if(next!==u||overview)setPitch(next);
   return;
  }
  if(next===u&&!overview)return;
  const center=centerOf(f);
  const size=u*factor;
  const anchor=size===f.u?[(point[0]-f.x)/size+f.dx,(point[1]-f.y)/size+f.dy]:
   [(point[0]-origin(f.W,f.cols,size,center[0]))/size,(point[1]-origin(f.H,f.rows,size,center[1]))/size];
  resizeAt(f,next*factor,anchor,point);
 }
 function zoomBy(delta){
  if(triangles.only){triangles.sheet.zoom(delta);return}
  const f=activeField();
  magnify(f,delta,[f.W/2,f.H/2]);
 }
 function pointer(f,e){
  const rect=f.canvas.getBoundingClientRect();
  return [(e.clientX-rect.left)*f.W/rect.width,(e.clientY-rect.top)*f.H/rect.height];
 }
 get('fit').onclick=()=>triangles.only?triangles.sheet.reset(true):setPitch(0);
 get('overview').onclick=zenScale.onclick=()=>triangles.only?triangles.sheet.reset():setPitch(0,!overview);
 const digitButton=get('digits');
 let cellDigits=true;
 function setDigits(enabled,persist=false){
  cellDigits=enabled;
  digitButton.setAttribute('aria-pressed',String(enabled));
  digitButton.setAttribute('aria-label','Цифры в ячейках');
  setViewHint(digitButton,(enabled?'Скрыть':'Показать')+' цифры в ячейках без изменения масштаба');
  if(persist){
   const url=new URL(location.href);
   url.searchParams.set('digits',enabled?'1':'0');
   history.replaceState(history.state,'',url);
   try{localStorage.setItem(key+':digits',enabled?'1':'0')}catch{}
   center.refreshDigits();schedule();
  }
 }
 digitButton.onclick=()=>setDigits(!cellDigits,true);
 get('larger').onclick=()=>zoomBy(1);
 get('smaller').onclick=()=>zoomBy(-1);
 for(const [i,f] of screens.entries()){
  const c=f.canvas,contacts=new Map();
  let wheel=0,lastWheel=0;
  c.addEventListener('wheel',e=>{
   if(gridMode&&i===0&&!e.ctrlKey)return;
   if(!e.ctrlKey&&!pitch&&!zen&&dialog.scrollHeight>dialog.clientHeight+2)return;
   e.preventDefault();
   const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?100:1);
   if(Math.sign(wheel)!==Math.sign(delta)||e.timeStamp-lastWheel>250)wheel=0;
   lastWheel=e.timeStamp;wheel+=delta;
   if(Math.abs(wheel)>=24||e.ctrlKey){magnify(f,-wheel,pointer(f,e));wheel=0}
  },{passive:false});
  let drag;
  function gesture(){
   const [a,b]=contacts.values();
   if(!a)return null;
   return {point:b?[(a[0]+b[0])/2,(a[1]+b[1])/2]:a,gap:b?Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1])):1};
  }
  function begin(){
   const g=gesture();
   drag=g&&{...g,u:f.u,inset:zenInset.slice(),anchor:[(g.point[0]-f.x)/f.u+f.dx,(g.point[1]-f.y)/f.u+f.dy]};
  }
  c.onpointerdown=e=>{
   if(e.button!==0||!f.u||contacts.size>=2)return;
   inspect(i,e);
   if(gridMode&&i===0&&e.pointerType==='touch')return;
   contacts.set(e.pointerId,pointer(f,e));c.setPointerCapture(e.pointerId);begin();
  };
  c.onpointermove=e=>{
   if(!contacts.has(e.pointerId)){inspect(i,e);return}
   contacts.set(e.pointerId,pointer(f,e));
   if(gridMode&&i===0){
    const point=pointer(f,e);
    const ratio=window.devicePixelRatio||1;
    f.section.scrollBy((drag.point[0]-point[0])/ratio,(drag.point[1]-point[1])/ratio);
    drag.point=point;return;
   }
   if(contacts.size===1&&f.u<=rawFit(f))return;
   const g=gesture();
   if(outward()){
    if(contacts.size===2){setPitch(drag.u*g.gap/drag.gap);return}
    const dx=(g.point[0]-drag.point[0])*(i===1||i===3?1:-1);
    const dy=(g.point[1]-drag.point[1])*(i<=2?1:-1);
    zenInset[0]=Math.max(0,Math.min(f.cols*f.u-f.W,Math.round(drag.inset[0]+dx)));
    zenInset[1]=Math.max(0,Math.min(f.rows*f.u-f.H,Math.round(drag.inset[1]+dy)));
    schedule();return;
   }
   resizeAt(f,drag.u*g.gap/drag.gap,drag.anchor,g.point);
  };
  c.onpointerup=c.onpointercancel=c.onlostpointercapture=e=>{
   if(contacts.delete(e.pointerId))begin();
  };
 }

 // The overview raster and the enlarged cells share the same palette.
 const {slot,rowStart}=SpiralPalette;
 let palette,negative,normalPixels,negativePixels,darkInk;
 const rowPaint={
  tone(id,bit,flip){
   return rowStart+2*((wordColorBase+rowByBit[id])&255)+Number((bit==='1')!==flip);
  },
  xor(i,j,u,v,flip){
   return u===v?(flip?slot.xor1:slot.xor0):rowPaint.tone(u==='1'?i:j,'1',flip);
  },
  // One display pixel cannot hold two separate halves. Average each channel.
  blend(a,b){return (a&b)+(((a^b)&0xfefefefe)>>>1)}
 };
 function updatePalette(next){
  ({palette,negative,normalPixels,negativePixels,darkInk}=next);
  const bg=palette[slot.bg];
  view.style.setProperty('--sp-void',bg);
  optics.setVoidColor(bg);
  SpiralArrivals.setColors([palette[slot.arrowA],palette[slot.arrowB]],
   [palette[slot.baseA],palette[slot.baseB]],[palette[slot.lineA],palette[slot.lineB]]);
  for(const b of pairButtons){
   const color=palette[+b.dataset.pairCode];
   b.style.setProperty('--color',color);
   b.style.setProperty('--text',darkInk.has(color)?'#fff':'#071923');
  }
  for(const [legend,ids] of [[normalKey,[2,1,3,0]],[tripleKey,[slot.t101,slot.t011,slot.t110,slot.t000]],
    [deltaKey,[slot.a1,slot.zoomA,slot.b1,slot.zoomB]],[xorKey,[slot.a1,slot.b1,slot.xor1]]]){
   ids.forEach((id,i)=>{
    const label=legend.children[i],color=palette[id];
    label.style.background=color;
    label.style.color=darkInk.has(color)?'#fff':'#061422';
    label.style.padding='1px 5px';
   });
  }
  schedule();
 }
 // Four disjoint residue classes of the original square. The centre is
 // unchanged. Only the placement of the copies depends on the viewport.
 function phaseBox(w,h,W,H,enabled){
  if(!enabled||w<2)return {cols:w,rows:h,dx:0,dy:0};
  const half=(w+1)>>1,long=w+2*(half+1),short=2*half+1;
  const cols=W>=H?long:Math.max(short,Math.min(long,Math.floor(long*W/H)))|1;
  const rows=W>=H?Math.max(short,Math.min(long,Math.floor(long*H/W)))|1:long;
  return {cols,rows,dx:(cols-w)/2,dy:(rows-h)/2};
 }
 // A second split stays inside its parent tile. For four residues this
 // gives 0,2,1,3; for eight it gives 0,4,2,6,1,5,3,7.
 function offset(r,n){return r*Math.floor(side/n)+Math.min(r,side%n)}
 function phaseAxis(n){
  const starts=[];
  let span=0;
  function place(r,stride){
   if(stride===n){
    starts[r]=span;
    span+=offset(r+1,n)-offset(r,n);
    return;
   }
   place(r,2*stride);
   span+=stride===1?(n===2?2:3):stride===2&&n>4?2:1;
   place(r+stride,2*stride);
  }
  place(0,1);
  return {starts,span};
 }
 function sideBox(i){
  const [nx,ny]=layouts[wide],horizontal=phaseAxis(nx),vertical=phaseAxis(ny);
  const left=i===1||i===3,top=i<=2;
  return {cols:side+horizontal.span+2,rows:vertical.span,dx:left?horizontal.span+2:0,
   dy:top?vertical.span-side:0,left,top,nx,ny,tilesX:left?0:side+2,
   xs:horizontal.starts,ys:vertical.starts};
 }
 // Compare intact levels with layouts in which whole phase tiles can
 // occupy unused rows and columns. Only screen positions change.
 const levelCache=new Map();
 function levelBox(i,W,H){
  const key=[side,i,W,H,...levels].join('/');
  if(levelCache.has(key))return levelCache.get(key);
  const left=i===1||i===3,top=i<=2;
  const groups=levels.map(n=>{
   // Rows split first at intermediate levels (128 = 8×16, 512 = 16×32).
   const nx=2**Math.floor(Math.log2(n)/2),ny=n/nx;
   const x=phaseAxis(nx),y=phaseAxis(ny);
   return {nx,ny,xs:x.starts,ys:y.starts,width:x.span,height:y.span};
  });
  let best=0,result;
  for(const div of [1,2,4]){
   if(div>Math.max(...groups.map(g=>g.nx)))break;
   const chunks=[];
   let unit=0;
   for(const g of groups){
    const d=Math.min(div,g.nx),span=div/d;
    const xs=g.xs.map((_,r)=>r).sort((a,b)=>g.xs[a]-g.xs[b]);
    const ys=g.ys.map((_,r)=>r).sort((a,b)=>g.ys[a]-g.ys[b]);
    for(let j=0;j<d*d;j++){
     const col=j%d,row=Math.floor(j/d);
     const a=xs.slice(col*g.nx/d,(col+1)*g.nx/d),b=ys.slice(row*g.ny/d,(row+1)*g.ny/d);
     const x=g.xs[a[0]],y=g.ys[b[0]],rx=a.at(-1),ry=b.at(-1);
     const w=g.xs[rx]-x+offset(rx+1,g.nx)-offset(rx,g.nx);
     const h=g.ys[ry]-y+offset(ry+1,g.ny)-offset(ry,g.ny);
     unit=Math.max(unit,Math.ceil(Math.max(w,h)/span));
     chunks.push({g,a,b,x,y,w,h,span});
    }
   }
   const gap=Math.max(2,Math.ceil(side/(64*div))),step=unit+gap;
   const area=groups.length*div*div;
   for(let cols=chunks[0].span;cols<=area;cols++){
    if(W/(cols*step-gap)<=best)break;
    const rows=Math.ceil(area/cols),width=cols*step-gap,height=rows*step-gap;
    const fit=Math.min(W/width,H/height);
    if(fit<=best)continue;
    // Scan outwards from the common centre. Keep larger groups together.
    const occupied=new Uint8Array(cols*rows),places=[];
    let cursor=0,prev=0;
    for(const {span} of chunks){
     if(prev!==span){cursor=0;prev=span}
     for(;cursor<occupied.length;cursor++){
      const x=W>=H?Math.floor(cursor/rows):cursor%cols,y=W>=H?cursor%rows:Math.floor(cursor/cols);
      if(x+span>cols||y+span>rows)continue;
      let free=true;
      for(let r=0;r<span;r++)for(let c=0;c<span;c++)if(occupied[(y+r)*cols+x+c])free=false;
      if(!free)continue;
      for(let r=0;r<span;r++)occupied.fill(1,(y+r)*cols+x,(y+r)*cols+x+span);
      places.push([x*step,y*step]);break;
     }
    }
    if(places.length!==chunks.length)continue;
    const blocks=groups.map(g=>({...g,positions:[]}));
    chunks.forEach(({g,a,b,x,y,w,h},j)=>{
     const [u,v]=places[j],positions=blocks[groups.indexOf(g)].positions;
     for(const ry of b)for(const rx of a){
      positions[ry*g.nx+rx]=[(left?width-u-w:u)+g.xs[rx]-x,(top?height-v-h:v)+g.ys[ry]-y];
     }
    });
    const base=blocks[0].nx===1?blocks.shift():null;
    const [dx,dy]=base?base.positions[0]:[0,0];
    result={cols:width,rows:height,dx,dy,noBase:!base,blocks,left,top};
    best=fit;
   }
  }
  if(levelCache.size>=32)levelCache.clear();
  levelCache.set(key,result);
  return result;
 }
 function mountTiles(field,box){
  field.noBase=!!box.noBase;
  field.branches=box.branches?.map(b=>({...b,side,cols:b.tile.w,rows:b.tile.h,
   x:field.x+b.left*field.u,y:field.y+b.top*field.u,
   u:field.u,ctx:field.ctx,W:field.W,H:field.H,flow:field.flow}));
  if(box.blocks){
   field.groups=box.blocks.map(g=>corners(field,{...g,dx:box.dx,dy:box.dy}));
   field.corners=field.groups.length?field.groups.flat():null;
  }else{
   field.corners=corners(field,box);
   field.groups=field.corners?[field.corners]:[];
  }
 }
 function corners(f,box){
  if(!box.dx&&box.tilesX===undefined&&!box.positions)return null;
  const {nx=2,ny=2}=box;
  return Array.from({length:nx*ny},(_,id)=>{
   const rx=id%nx,ry=Math.floor(id/nx),sx=offset(rx,nx),sy=offset(ry,ny);
   const cols=offset(rx+1,nx)-sx,rows=offset(ry+1,ny)-sy;
   const x=box.positions?box.positions[id][0]:box.xs?box.tilesX+box.xs[rx]:(rx?box.cols-cols:0);
   const y=box.positions?box.positions[id][1]:box.ys?(box.tilesY||0)+box.ys[ry]:(ry?box.rows-rows:0);
   return {rx,ry,nx,ny,sx,sy,cols,rows,flow:f.flow,u:f.u,ctx:f.ctx,W:f.W,H:f.H,
    x:f.x+(x-box.dx)*f.u,y:f.y+(y-box.dy)*f.u};
  });
 }
 // When the viewport has one spare pixel, keep it in the right/bottom
 // margin. Never change a lattice index or the origin of a phase within it.
 // Scroll the original rows independently. The backing canvas stays the
 // size of the viewport even for long sources at high magnification.
 const sourcePane=fields[0].section;
 sourcePane.addEventListener('scroll',()=>{
  if(gridMode){hover=null;schedule()}
 });
 function scrollSource(f,w,h,ratio){
  const size=[w,h,f.u,ratio,f.W,f.H].join('/');
  if(size!==scrollSize){
   const cx=sourcePane.scrollWidth>sourcePane.clientWidth?
    (sourcePane.scrollLeft+sourcePane.clientWidth/2)/sourcePane.scrollWidth:.5;
   const top=sourcePane.scrollTop/Math.max(1,sourcePane.scrollHeight);
   sourcePane.style.setProperty('--sheet-width',Math.ceil(w*f.u/ratio)+'px');
   sourcePane.style.setProperty('--sheet-height',Math.ceil(h*f.u/ratio)+'px');
   sourcePane.scrollLeft=cx*sourcePane.scrollWidth-sourcePane.clientWidth/2;
   sourcePane.scrollTop=top*sourcePane.scrollHeight;
   scrollSize=size;
  }
  if(w*f.u>f.W)f.x=-Math.round(sourcePane.scrollLeft*ratio);
  if(h*f.u>f.H)f.y=-Math.round(sourcePane.scrollTop*ratio);
 }
 function prepare(field,w,h){
  const {canvas,ctx}=field,rect=canvas.getBoundingClientRect();
  const ratio=window.devicePixelRatio||1;
  const W=field.W=field.deviceWidth||Math.max(1,Math.round(rect.width*ratio));
  const H=field.H=field.deviceHeight||Math.max(1,Math.round(rect.height*ratio));
  if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
  ctx.clearRect(0,0,W,H);
  const box=field===chess?phaseBox(w,h,W,H,false):inspector.packed&&field!==fields[0]?inspector.box(W,H):levels.length&&field!==fields[0]?levelBox(fields.indexOf(field),W,H):
   sideLayout()&&field!==fields[0]?sideBox(fields.indexOf(field)):
   phaseBox(w,h,W,H,phases&&field!==fields[0]);
  field.cols=box.cols;field.rows=box.rows;field.dx=box.dx;field.dy=box.dy;
  // Scale the projections together, leaving the narrow source independent.
  const compact=gridMode&&field===fields[0];
  const base=compact?Math.min(16,pitch||fitSize(field)):
   gridMode&&field!==fields[1]?fields[1].u:pitch||fitSize(field);
  const u=field.u=base*scaleFactor(field),center=centerOf(field);
  const align=Number.isInteger(u)?Math.floor:x=>x;
  field.x=align(origin(W,box.cols,u,center[0]))+box.dx*u;
  field.y=align(origin(H,box.rows,u,center[1]))+box.dy*u;
  if(compact)scrollSource(field,w,h,ratio);
  if(box.tilesX!==undefined){
   if(box.cols*u<=W)field.x=box.left?W-side*u:0;
   if(box.rows*u<=H)field.y=box.top?H-side*u:0;
  }
  if(box.blocks&&wide==='four'&&!pitch){
   if(box.cols*u<=W)field.x=(box.left?W-box.cols*u:0)+box.dx*u;
   if(box.rows*u<=H)field.y=(box.top?H-box.rows*u:0)+box.dy*u;
  }
  if(outward()&&field!==fields[0]){
   const i=fields.indexOf(field);
   field.x=cornerOrigin(W,box.cols*u,i===1||i===3,zenInset[0])+box.dx*u;
   field.y=cornerOrigin(H,box.rows*u,i<=2,zenInset[1])+box.dy*u;
  }
  mountTiles(field,box);
  field.dense=u<6;
  const id=fields.indexOf(field);
  field.sectors=id>=1&&id<=4?blink.sectors:0;
  if(field.sectors){
   field.swap=swapPalette(id,field.dense?(strobe.rgb?negativePixels:normalPixels):(strobe.rgb?negative:palette),!field.dense);
   field.triangleSwap=field.dense?field.swap:swapPalette(id,strobe.rgb?negativePixels:normalPixels,false);
   if(!field.dense&&field.corners)for(const q of field.corners){
    q.sectors=field.sectors;q.swap=field.swap;
   }
  }
  // A+B stores two samples per lattice site when there is room for both.
  field.dual=field.dense&&(field.delta||u>=2&&rowColors&&field===fields[3]&&!emptyAB);
  if(field.dense){
   const stride=field===fields[0]||field.dual?2*w:w,height=field.delta?2*h:h;
   const layer=field.layer??=document.createElement('canvas');
   if(!field.image||layer.width!==stride||layer.height!==height){
    layer.width=stride;layer.height=height;
    field.image=layer.getContext('2d').createImageData(stride,height);
    field.pixels=new Uint32Array(field.image.data.buffer);
   }else field.pixels.fill(0);
   if(field.corners){
    const atlas=field.atlas??=document.createElement('canvas');
    if(!field.quarters||atlas.width!==stride||atlas.height!==height){
     atlas.width=stride;atlas.height=height;
     field.quarters=atlas.getContext('2d').createImageData(stride,height);
     field.packed=new Uint32Array(field.quarters.data.buffer);
    }
   }
  }else{
   ctx.textAlign='center';ctx.textBaseline='middle';
   ctx.font='bold '+Math.min(32,field.triple||field.delta||field.largeXor||field.pair||field===fields[4]||field===chess?Math.max(6,Math.floor(u*.38)):Math.max(8,Math.floor(u*.52)))+'px monospace';
  }
 }
 // The origin of the spiral is the middle cell of its odd square.
 // A subgrid can have even dimensions. Its centre then lies on a cell boundary.
 function drawCentre({ctx,x,y,u,W,H},cols,rows){
  if(!cols||!rows||u<6)return;
  const cx=x+cols*u/2,cy=y+rows*u/2;
  if(cx+u<0||cy+u<0||cx-u>W||cy-u>H)return;
  ctx.save();ctx.beginPath();
  if(cols%2&&rows%2){
   ctx.rect(cx-u/2,cy-u/2,u,u);
  }else{
   const arm=Math.min(9,u*.45);
   ctx.moveTo(cx-arm,cy);ctx.lineTo(cx+arm,cy);
   ctx.moveTo(cx,cy-arm);ctx.lineTo(cx,cy+arm);
  }
  ctx.strokeStyle='#07121c';ctx.lineWidth=u>=12?4:2;ctx.stroke();
  ctx.strokeStyle='#ffed50';ctx.lineWidth=u>=12?2:1;ctx.stroke();
  ctx.restore();
 }
 function flush(field){
  if(field.section.hidden||!field.dense||field.u<=0)return;
  const {ctx,layer,image,x,y,u}=field;
  ctx.imageSmoothingEnabled=u<(field.delta?2:1);
  if(!field.noBase){
   let display=image;
   if(field.sectors){
    if(!field.local||field.local.width!==image.width||field.local.height!==image.height)
     field.local=ctx.createImageData(image.width,image.height);
    display=field.local;
    display.data.set(image.data);
    swapTile(new Uint32Array(display.data.buffer),field.swap,field.sectors,side,side,field.dual?2:1);
   }
   layer.getContext('2d').putImageData(display,0,0);
   ctx.drawImage(layer,x,y,(field===fields[0]?width:side)*u,(field.delta?side:layer.height)*u);
  }
  if(field.branches)flushBranches(field);
  if(field.corners)for(const tiles of field.groups)packTiles(field,tiles);
 }
 // Each compact branch is a separate image. Shared source cells are
 // copied to each of their destinations without changing the source.
 function flushBranches(f){
  const samples=f.dual?2:1,lines=f.delta?2:1;
  const buffer=f.branchBuffer??=document.createElement('canvas');
  const brush=buffer.getContext('2d');
  for(const q of f.branches){
   const {tile,x,y,u,cols,rows}=q;
   if(x+cols*u<=0||x>=f.W||y+rows*u<=0||y>=f.H)continue;
   const w=cols*samples,h=rows*lines;
   if(buffer.width<w||buffer.height<h){
    buffer.width=Math.max(w,buffer.width);buffer.height=Math.max(h,buffer.height);
    f.branchImage=null;
   }
   if(!f.branchImage){
    f.branchImage=brush.createImageData(buffer.width,buffer.height);
    f.branchPixels=new Uint32Array(f.branchImage.data.buffer);
   }
   const pixels=f.branchPixels;
   for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const p=tile.at(i,j);
    for(let l=0;l<lines;l++){
     const dest=(j*lines+l)*buffer.width+i*samples;
     const src=(p*lines+l*side)*samples;
     pixels[dest]=p<0?0:f.pixels[src];
     if(samples===2)pixels[dest+1]=p<0?0:f.pixels[src+1];
    }
   }
   brush.putImageData(f.branchImage,0,0,0,0,w,h);
   f.ctx.drawImage(buffer,0,0,w,h,x,y,cols*u,rows*u);
  }
 }
 const phaseMaps=new Map();
 function packTiles(field,tiles){
  // Pack the full lattice, including transparent holes, before scaling.
  const {nx,ny}=tiles[0],{ctx,u}=field,samples=field.dual?2:1,lines=field.delta?2:1;
  for(const q of tiles){
   for(let r=0;r<q.rows;r++)for(let l=0;l<lines;l++){
    let p=(((ny*r+q.ry)*lines+l)*side+q.rx)*samples,dst=(((r+q.sy)*lines+l)*side+q.sx)*samples;
    for(let c=0;c<q.cols;c++,p+=nx*samples){
     field.packed[dst++]=field.pixels[p];
     if(field.dual)field.packed[dst++]=field.pixels[p+1];
    }
   }
  }
  // Invert the mapping independently for every cell of the original.
  const code=side+'-'+nx+'-'+ny;
  if(!phaseMaps.has(code)){
   const axis=n=>Int32Array.from({length:side},(_,i)=>offset(i%n,n)+Math.floor(i/n));
   const x=axis(nx),y=axis(ny);
   if(new Set(x).size!==side||new Set(y).size!==side)throw Error('Повтор координат фазы');
   // Verify the permutation on indices, even for identical bits or empty cells.
   for(const q of tiles){
    for(let i=0;i<q.cols;i++)if(x[i*nx+q.rx]!==q.sx+i)throw Error('Столбец фазы');
    for(let j=0;j<q.rows;j++)if(y[j*ny+q.ry]!==q.sy+j)throw Error('Строка фазы');
   }
   phaseMaps.set(code,[x,y]);
  }
  const [backX,backY]=phaseMaps.get(code);
  for(let y=0,k=0;y<side;y++)for(let l=0;l<lines;l++){
   const row=(backY[y]*lines+l)*side;
   for(let x=0;x<side;x++,k++){
    const dst=(row+backX[x])*samples,src=k*samples;
    if(field.packed[dst]!==field.pixels[src]||(field.dual&&field.packed[dst+1]!==field.pixels[src+1]))
     throw Error('Ошибка сборки фаз в клетке '+x+', '+y);
   }
  }
  if(field.sectors)for(const q of tiles)
   swapTile(field.packed,field.swap,field.sectors,q.cols,q.rows,samples,q.sx,q.sy);
  field.atlas.getContext('2d').putImageData(field.quarters,0,0);
  for(const q of tiles)if(q.cols&&q.rows)ctx.drawImage(field.atlas,q.sx*samples,q.sy*lines,q.cols*samples,q.rows*lines,q.x,q.y,q.cols*u,q.rows*u);
 }
 function cell(field,x,y,color,text,outline=false,right=null,zero=palette[0],third=null,fourth=null,swapped=false,original=y*side+x){
  const {ctx,u}=field;
  if(u<=0)return;
  if(field.branches){
   for(const q of field.branches){
    const xy=q.tile.local(original);
    if(xy)cell(q,xy[0],xy[1],color,text,outline,right,zero,third,fourth,swapped,original);
   }
   return;
  }
  if(field.corners){
   for(const tiles of field.groups){
    const {nx,ny}=tiles[0];
    cell(tiles[x%nx+nx*(y%ny)],Math.floor(x/nx),Math.floor(y/ny),color,text,outline,right,zero,third,fourth,swapped,original);
   }
   if(field.noBase)return;
  }
  if(field.tile||field.corners||field.rx!==undefined){
   if(field.x+x*u>=field.W||field.y+y*u>=field.H||field.x+(x+1)*u<=0||field.y+(y+1)*u<=0)return;
  }
  if(field.original!==undefined)original=field.original;
  const at=field.at??step;
  if(field.sectors&&(field.part||field.sectors&SpiralLayout.sector(x,y,field.canvas?side:field.cols,field.canvas?side:field.rows))){
   const map=field.swap;
   color=map.get(color)??color;right=map.get(right)??right;
   third=map.get(third)??third;fourth=map.get(fourth)??fourth;
  }
  const l=field.x+x*u,t=field.y+y*u,gap=cellGrid&&u>=6?(field.canvas||field.tile||field.rx!==undefined?1:.5):0;
  // +, XOR and +⊕ share the top row. A dot denotes a missing sample.
  // Only ordinary + uses arrows. XOR and +Δ supply four digits.
  if(text.length>1&&(u>=6||text.length===4)){
   const half=u/2,split=gap&&u>=12?1:0;
   const size=half-gap-split/2;
   for(let i=0;i<4;i++){
    // Move whole columns only at paint time. Bits, flags and arrows keep their input identity.
    const px=l+((i^swapped)&1?half+split/2:gap),py=t+(i>1?half+split/2:gap);
    if(i>=2&&text.length===2&&text[i-2]!=='·'){
     const direction=(field.axis?.path||arrivals).code(original,i-2,motion,at);
     if(direction){
      SpiralArrivals.paint(ctx,px,py,size,i-2,direction);
      continue;
     }
    }
    if(i>=text.length||text[i]==='·'){
     if(split){
      ctx.strokeStyle='#294052';ctx.lineWidth=1;
      ctx.strokeRect(px+.5,py+.5,size-1,size-1);
     }
     continue;
    }
    const tone=i===3?fourth:i===2&&third?third:right?(i?right:color):text[i]==='1'?color:zero;
    ctx.fillStyle=tone;ctx.fillRect(px,py,size,size);
    if(cellDigits&&u>=12){
     ctx.fillStyle=darkInk.has(tone)?'#fff':'#061422';
     ctx.fillText(text[i],px+size/2,py+size/2,size);
    }
   }
   return;
  }
  if(outline){
   ctx.strokeStyle=color;ctx.lineWidth=Math.min(1.5,u/4);
   ctx.strokeRect(l+u*.1,t+u*.1,u*.8,u*.8);
  }else{
   ctx.fillStyle=color;ctx.fillRect(l+gap,t+gap,u-gap*2,u-gap*2);
  }
  if(arrows&&field.flow&&at&&u>=6){
   const channel=field.flow-1,path=field.axis?.path||arrivals;
   SpiralArrivals.overlay(ctx,l,t,u,channel,path.code(original,channel,motion,at),path.departure(original,channel,motion,at));
  }
  if(cellDigits&&u>=(text.length>1?12:9)){
   ctx.fillStyle=outline?color:darkInk.has(color)?'#fff':'#061422';
   ctx.fillText(text,l+u/2,t+u/2,Math.max(1,u-2));
  }
 }
 // One column per input. Missing samples have no change bit either.
 function changeDigits(a,b,mask){
  return (a==null?'·':String(mask>>1))+(b==null?'·':String(mask&1));
 }
 // The lower digit is a change flag. Its colour represents the reference bit.
 function referenceBit(bit,changed){
  return bit==null?'·':String(bit^changed);
 }
 function inputTone(id,bit,isB,flip){
  if(rowColors&&id>=0)return rowPaint.tone(id,bit,flip);
  const one=(bit==='1')!==flip;
  return isB?(one?slot.b1:slot.zoomB):(one?slot.a1:slot.zoomA);
 }
 function swapInputs(i,j){return sourceOrder&&SpiralLayout.bFirst(i,j)}
 function deltaCell(field,x,y,i,j,ink,rgba,mask,flip,a=bits[i],b=bits[j]){
  const swapped=swapInputs(i,j);
  const topA=inputTone(i,a,false,flip),topB=inputTone(j,b,true,flip);
  const lowerA=inputTone(i,referenceBit(a,mask>>1),false,flip);
  const lowerB=inputTone(j,referenceBit(b,mask&1),true,flip);
  if(field.dense){
   const stride=field.pixelWidth||2*side,p=2*(y*stride+x),pa=p+Number(swapped),pb=p+Number(!swapped);
   if(i>=0){field.pixels[pa]=rgba[topA];field.pixels[pa+stride]=rgba[lowerA]}
   if(j>=0){field.pixels[pb]=rgba[topB];field.pixels[pb+stride]=rgba[lowerB]}
   return;
  }
  const text=(a??'·')+(b??'·')+changeDigits(a,b,mask);
  cell(field,x,y,ink[topA],text,false,ink[topB],ink[0],ink[lowerA],ink[lowerB],swapped);
 }
 // Keep the overview colours separate from the two actual input bits.
 // A+B can have a lone bit on the outer ring. Leave its partner blank.
 function pairInputs(field,x,y,i,j,ink,change,flip,a=bits[i],b=bits[j]){
  let topA=inputTone(i,a,false,flip),topB=inputTone(j,b,true,flip);
  if((i<0||j<0)&&!rowColors&&change===null&&pairMasks.ab!==15)topA=topB=slot.lone;
  const pair=(a??'·')+(b??'·'),swapped=swapInputs(i,j);
  if(change!==null){
   const invert=flip?3:0;
   cell(field,x,y,ink[topA],pair+changeDigits(a,b,change),false,ink[topB],ink[0],
    ink[deltaA[change]^invert],ink[deltaB[change]^invert],swapped);
  }else cell(field,x,y,ink[topA],pair,false,ink[topB],ink[0],null,null,swapped);
 }
 // One colour per valid A,B pair. A missing bit has no XOR, even if
 // the surviving bit is zero. The same projection is used for PNGs.
 function tripleCell(f,x,y,k,i,j,ink,rgba,change,flip,a=bits[i],b=bits[j]){
  if(a==null&&b==null)return;
  const missing=a==null||b==null;
  const code=missing?(a==null?1:2):2*Number(a)+Number(b);
  const color=change===null?slot.t000+(code^(flip?3:0)):change^(flip?3:0);
  const text=missing?(a??'·')+(b??'·')+'·':triples[code];
  if(rowColors){
   const ca=i<0?null:rowPaint.tone(i,a,flip),cb=j<0?null:rowPaint.tone(j,b,flip);
   if(f.dense){
    f.pixels[k]=missing?rgba[ca??cb]:rowPaint.blend(rgba[ca],rgba[cb]);return;
   }
   const cx=missing?null:ink[rowPaint.xor(i,j,a,b,flip)];
   cell(f,x,y,ink[ca??cb],text,false,ink[cb??ca],ink[0],cx);
   return;
  }
  if(f.dense){f.pixels[k]=rgba[missing?slot.lone:color];return}
  if(f.u<6){cell(f,x,y,ink[missing?slot.lone:color],text);return}
  if(change!==null){
   cell(f,x,y,ink[deltaA[change]^(flip?3:0)],text,false,ink[deltaB[change]^(flip?3:0)],
    ink[0],ink[deltaXor[change]^(flip?3:0)]);
  }else cell(f,x,y,ink[color],text,false,null,ink[flip?slot.t110:slot.t000]);
 }
 // Маркеры живут поверх холстов. Наведение не перестраивает карты.
 function mark(field,x,y){
  if(field.section.hidden||field.noBase||field.u<=0)return;
  if(field.x+x*field.u>=field.W||field.y+y*field.u>=field.H||
     field.x+(x+1)*field.u<=0||field.y+(y+1)*field.u<=0)return;
  const marker=field.markers[field.used++];
  const {canvas,u}=field;
  const rect=canvas.getBoundingClientRect(),sx=rect.width/field.W,sy=rect.height/field.H;
  marker.style.left=canvas.offsetLeft+(field.x+(x+.5)*u)*sx+'px';
  marker.style.top=canvas.offsetTop+(field.y+(y+.5)*u)*sy+'px';
  marker.style.width=marker.style.height=Math.max(5,u*sx-1)+'px';
  marker.hidden=false;
 }
 function highlight(){
  for(const f of screens){
   f.used=0;
   for(const marker of f.markers)marker.hidden=true;
  }
  const p=hover?.p,selected=hover?.id;
  const a=p===undefined?selected:indexA(p),b=p===undefined?selected:indexB(p);
  if(hover){
   for(const id of new Set([a,b]))if(id>=0&&(!emptySource||bits[id]!=='0')){
    const row=starts.findLastIndex(start=>start<=id);
    mark(fields[0],sourceX(row)+sourceOffset(row,id-starts[row]),row);
   }
   const place=k=>k<count-layout.capacity?-1:positions[k%layout.capacity];
   const pa=p??place(mod(selected-shiftA(),count));
   const mirrored=p===undefined?place(mod(selected+step,count)):-1;
   const pb=p??(mirrored<0?-1:reflect(mirrored));
   const at=(f,k)=>mark(f,k%side,Math.floor(k/side));
   if(a>=0&&pa>=0)at(fields[1],pa);
   if(b>=0&&pb>=0)at(fields[2],pb);
   for(const k of new Set([pa,pb])){
    if(k<0)continue;
    const ai=indexA(k),bi=indexB(k),paired=ai>=0&&bi>=0;
    const showAB=(!emptyAB||hasPairBit(ai,bi))&&(!paired||pairOn('ab',bits[ai],bits[bi]));
    if(chessMode){
     const pt=board.place(k);
     if(pt.id===1?ai>=0:pt.id===2?bi>=0:pt.id===3?showAB:paired&&pairOn('xor',bits[ai],bits[bi]))mark(chess,pt.x,pt.y);
    }
    if(showAB)at(fields[3],k);
    if(paired&&pairOn('xor',bits[ai],bits[bi])){
     at(fields[4],k);
     if(gridMode==='six')at(fields[largeXorIndex],k);
    }
    if(focused===tripleIndex)at(fields[tripleIndex],k);
    if(gridMode||focused===deltaIndex)at(fields[deltaIndex],k);
   }
  }
  const label=i=>i<0?'пусто':(rowColors?'строка '+(wordPage?wordPage.first+BigInt(rowByBit[i]):rowByBit[i]+1)+' · ':'')+'№'+(i+1)+' = '+bits[i];
  const sample=(id,ch)=>[label(id),arrivals.describe(p,ch,motion,step,arrows)].filter(Boolean).join(' ');
  const order=sourceOrder&&a>=0&&b>=0&&[3,4,deltaIndex,largeXorIndex].includes(hover?.field)
   ?(swapInputs(a,b)?'Слева B · Справа A · ':'Слева A · Справа B · '):'';
  outputs.info.textContent=selected!==undefined?'Исходный бит '+label(selected):
   hover?.field===deltaIndex||hover?.field===4||hover?.field===largeXorIndex||hover?.field===3&&compare!=='off'?order+pairComparison(a,b):
   p!==undefined?order+'A '+sample(a,0)+'   ·   B '+sample(b,1)+
    '   ·   XOR '+(a<0||b<0?'—':Number(bits[a])^Number(bits[b])):
   focused===deltaIndex||gridMode||focused===4?(focused===4?'XOR':gridMode==='six'?'+Δ и XOR':'+Δ')+' · '+baseline()+' → '+step+
    ' · Сверху A и B. Снизу цвет показывает прежний бит, цифра — изменился ли он. 1 — да, 0 — нет.':
   arrows&&(focused===1||focused===2||focused<0)?(step===0?'Кадр 0 · Исходная раскладка без стрелок':
    'A и B · Хвост со стороны входа, наконечник указывает выход · ↩ стык цикла · Видно от 6 пикселей'):
   focused===3&&compare!=='off'?'Сверху A и B · Снизу 1 при изменении, 0 без изменения · Пусто, если бита нет':
   focused===3?(step===0?'Кадр 0 · Исходная раскладка A и B · Нижние четверти пусты':
    '01 · Сверху биты A и B, под ними стрелки к предыдущим клеткам · Обзор возвращает общий вид'):
   focused===tripleIndex?'Сверху A и B · Снизу слева XOR · Справа пусто · 01 приближает до цифр':
   'Из центра ↑ → ↓ ← · 01 приближает до цифр · Потяните для сдвига · Квадраты переключают окна';
  const phase=inspector.describe(p);
  if(phase)outputs.info.textContent=phase+' · '+outputs.info.textContent;
 }
 function inspect(i,e){
  const field=screens[i];
  if((zen&&!details.visible())||!field.u||field.u<=0||pending)return;
  const [px,py]=pointer(field,e);
  let x=(px-field.x)/field.u,y=Math.floor((py-field.y)/field.u);
  if(field===chess&&x>=0&&x<side&&y>=0&&y<side){
   const pt=board.source(Math.floor(x),y);
   i=pt.id;x=pt.p%side;y=Math.floor(pt.p/side);
  }
  if(field.noBase)x=-1;
  if(field.branches)for(const q of field.branches){
   const col=Math.floor((px-q.x)/q.u),row=Math.floor((py-q.y)/q.u);
   if(col<0||col>=q.cols||row<0||row>=q.rows)continue;
   const p=q.tile.at(col,row);
   if(p>=0){x=p%side;y=Math.floor(p/side)}
   break;
  }
  if(field.corners)for(const q of field.corners){
   const col=Math.floor((px-q.x)/q.u),row=Math.floor((py-q.y)/q.u);
   if(col>=0&&col<q.cols&&row>=0&&row<q.rows){x=q.nx*col+q.rx;y=q.ny*row+q.ry;break}
  }
  const last=hover;hover=null;
  if(i===0&&rows[y]){
   const col=columns?columns[y].indexOf(Math.floor(x)):Math.floor(x-sourceX(y))/sourceGap,id=starts[y]+col;
   if(Number.isInteger(col)&&col>=0&&col<rows[y].length&&id<count&&(!emptySource||bits[id]!=='0'))hover={id};
  }else if(i&&x>=0&&x<side&&y>=0&&y<side){
   const p=y*side+Math.floor(x);
   const ai=indexA(p),bi=indexB(p),paired=ai>=0&&bi>=0;
   const shown=i===3?(!emptyAB||hasPairBit(ai,bi))&&(!paired||pairOn('ab',bits[ai],bits[bi])):
    i===4||i===largeXorIndex?paired&&pairOn('xor',bits[ai],bits[bi]):true;
   if(shown&&(ai>=0||bi>=0))hover={p,field:i};
  }
  if(last?.id!==hover?.id||last?.p!==hover?.p||last?.field!==hover?.field)highlight();
 }
 // Compare the same occupied cell at two absolute positions in the cycle.
 // The high bit of the mask is A, the low bit is B. A missing layer never
 // changes. In XOR, changing both inputs leaves the result unchanged.
 const rowButton=dialog.querySelector('#sp-row-colors'),rowKey=dialog.querySelector('.sp-row-key');
 const compareButtons=[...root.querySelectorAll('[data-compare]'),rowButton];
 const changeKey=byId('sp-change-key'),normalKey=dialog.querySelector('.sp-key');
 // Palette indices by mask 00, 01, 10, 11. Screen and PNG share this table.
 const deltaA=[0,0,3,3],deltaB=[0,3,0,3],deltaXor=[0,3,3,0];
 const overviewLabels=Array.from(changeKey.querySelectorAll('span'),node=>node.textContent);
 let compare='off',changes=null,rowColors=false;
 const deltaKey=dialog.querySelector('[data-delta-key]');
 const tripleKey=dialog.querySelector('[data-triple-key]'),xorKey=dialog.querySelector('[data-xor-key]');
 function syncKeys(){
  changeKey.hidden=compare==='off'||focused===deltaIndex;
  const activeKey=focused===deltaIndex||gridMode?deltaKey:focused===tripleIndex?tripleKey:focused===4?xorKey:normalKey;
  for(const label of [normalKey,tripleKey,xorKey,deltaKey])label.hidden=label!==activeKey||rowColors||!changeKey.hidden;
  rowKey.hidden=!rowColors;
 }
 const orderButton=dialog.querySelector('#sp-order'),orderInfo=dialog.querySelector('#sp-order-info');
 let sourceOrder=false;
 function setOrder(enabled){
  sourceOrder=enabled;
  orderButton.setAttribute('aria-pressed',String(enabled));
  orderInfo.textContent='В «+», «+Δ» и увеличенном XOR '+(enabled?
   'слева бит с меньшим номером в источнике. При равенстве слева A. Запись пар и фильтры всегда в порядке AB.':
   'слева A, справа B.');
 }
 orderButton.onclick=()=>{
  setOrder(!sourceOrder);
  const url=new URL(location.href);
  if(sourceOrder)url.searchParams.set('order','source');else url.searchParams.delete('order');
  history.replaceState(history.state,'',url);
  schedule();
 };
 const arrowButton=dialog.querySelector('#sp-arrows');
 let arrows=false;
 function setArrows(enabled,save=false){
  arrows=enabled;
  arrowButton.setAttribute('aria-pressed',String(enabled));
  if(save){
   const url=new URL(location.href);
   if(enabled)url.searchParams.set('arrows','1');else url.searchParams.delete('arrows');
   history.replaceState(history.state,'',url);
   schedule();
  }
 }
 arrowButton.onclick=()=>setArrows(!arrows,true);
 const gridButton=dialog.querySelector('#sp-cell-grid');
 let cellGrid=true;
 function setCellGrid(enabled,save=false){
  cellGrid=enabled;
  gridButton.setAttribute('aria-pressed',String(enabled));
  if(save){
   const url=new URL(location.href);
   url.searchParams.set('grid',enabled?'1':'0');
   history.replaceState(history.state,'',url);
   try{localStorage.setItem(key+':grid',enabled?'1':'0')}catch{}
   schedule();
  }
 }
 gridButton.onclick=()=>setCellGrid(!cellGrid,true);
 const baseline=()=>compare==='zero'?0:mod(step-1,count);
 function changeMask(i,j,ref,at=step){
  const delta=at-ref;
  const a=i>=0&&motion==='both'&&bits[i]!==bits[mod(i-delta,count)];
  const b=j>=0&&bits[j]!==bits[mod(j+delta,count)];
  return (a?2:0)|(b?1:0);
 }
 function pairComparison(i,j){
  const ref=baseline(),a=bits[i],b=bits[j],mask=changeMask(i,j,ref);
  const priorA=referenceBit(a,mask>>1),priorB=referenceBit(b,mask&1);
  return 'Кадры '+ref+' → '+step+' · A+B '+priorA+priorB+' → '+(a??'·')+(b??'·')+
   ' · Изменения '+changeDigits(a,b,mask)+' · XOR '+(i<0||j<0?'—':a^b)+' · A '+(i<0?'пусто':'№'+(i+1))+' · B '+(j<0?'пусто':'№'+(j+1));
 }
 function setCompare(mode,update=true){
  const button=compareButtons.find(b=>b.dataset.compare===mode)||compareButtons[0];
  rowColors=button===rowButton;
  compare=rowColors?'off':button.dataset.compare;
  for(const b of compareButtons)b.setAttribute('aria-pressed',String(b===button));
  syncKeys();
  if(update){
   const url=new URL(location.href);
   if(button.dataset.compare==='off')url.searchParams.delete('compare');else url.searchParams.set('compare',button.dataset.compare);
   history.replaceState(history.state,'',url);
  }
  schedule();
 }
 for(const button of compareButtons)button.onclick=()=>setCompare(button===rowButton&&rowColors?'off':button.dataset.compare);
 function syncChangeKey(ink,flip){
  const title=baseline()+' → '+step;
  if(changeKey.firstElementChild.textContent!==title)changeKey.firstElementChild.textContent=title;
  const enlarged=focused===3&&fields[3].u>=6&&!assembly.active();
  const xorLarge=focused===4&&fields[4].u>=6&&!assembly.active();
  const order=xorLarge?(flip?[slot.zoomA,slot.a1,slot.zoomB,slot.b1]:[slot.a1,slot.zoomA,slot.b1,slot.zoomB]):
   enlarged?[0,3,flip?slot.zoomA:slot.a1,flip?slot.zoomB:slot.b1]:[0,3,2,1];
  const labels=xorLarge?['A · 1','A · 0','B · 1','B · 0']:enlarged?['0 · без смены','1 · смена','A сверху','B сверху']:overviewLabels;
  for(let i=0;i<4;i++){
   const item=changeKey.children[i+1];
   if(item.textContent!==labels[i])item.textContent=labels[i];
   const swatch=item.style,color=ink[order[i]^(flip&&!xorLarge&&(!enlarged||i<2)?3:0)];
   if(swatch.getPropertyValue('--swatch')!==color)swatch.setProperty('--swatch',color);
  }
 }
 let statsKey='';
 function historyScene(colors,flip){
  if(!axisMaps){
   axisMaps=['diag','anti','h','v'].map(id=>({
    id,sign:SpiralAxis.get(id).sign,map:SpiralAxis.map(side,id)
   }));
  }
  if(arrows||triangles.nested||!fields[3].section.hidden)for(const axis of axisMaps){
   axis.path??=SpiralArrivals.path(positions,layout.capacity,side,axis.map,count);
  }
  triangles.log.record(historySource,step,count,stride());
  return {source:historySource,colors,axes:axisMaps,selected:bAxis.id,fields,
   style:[flip,compare,emptyAB,rowColors,sourceOrder,pairMasks.ab,pairMasks.xor,blink.sectors].join('/')};
 }
 function render(){
  // The modal and its 2D inset share this transport and its exact frame.
  // Do not repaint the covered workspaces on every 3D tick.
  if(pyramid.visible()){pyramid.refresh();return}
  strobe.frame(step);
  const flip=strobe.mono,ink=strobe.rgb?negative:palette,rgba=strobe.rgb?negativePixels:normalPixels;
  const src=fields[0],xor=fields[4],triple=fields[tripleIndex],delta=fields[deltaIndex];
  const showDelta=!delta.section.hidden;
  const showTriple=!triple.section.hidden;
  if(!assembly.active()&&!triangles.only&&!src.section.hidden){
   prepare(src,width,rows.length);
   rows.forEach((row,y)=>{
    if(!src.dense&&(src.y+y*src.u>=src.H||src.y+(y+1)*src.u<=0))return;
    const left=sourceX(y);
    const from=src.dense||columns?0:Math.max(0,Math.floor((-src.x/src.u-left)/sourceGap));
    const end=src.dense||columns?row.length:Math.min(row.length,Math.ceil(((src.W-src.x)/src.u-left)/sourceGap));
    for(let x=from;x<end&&starts[y]+x<count;x++){
     if(emptySource&&row[x]==='0')continue;
     const color=rowColors?rowPaint.tone(starts[y]+x,row[x],flip):(row[x]==='1')!==flip?slot.src1:slot.src0;
     if(src.dense){
      const pos=2*(y*width+left+sourceOffset(y,x));
      src.pixels[pos]=src.pixels[pos+1]=rgba[color];
     }else cell(src,left+sourceOffset(y,x),y,ink[color],row[x]);
    }
   });
  }
  const targets=fields.map(f=>f.section.hidden?null:f);
  const visible=fields.slice(1).filter(f=>!f.section.hidden);
  const xorViews=visible.filter(f=>f===xor||f.largeXor);
  if(!assembly.active())for(const f of triangles.nested?fields.slice(1):visible){
   if(!triangles.only){prepare(f,side,side);continue}
   const id=fields.indexOf(f);
   f.sectors=id<=4?blink.sectors:0;
   if(f.sectors){
    f.swap=swapPalette(id,ink,true);
    f.triangleSwap=swapPalette(id,rgba,false);
   }
  }
  if(chessMode&&!assembly.active())prepare(chess,side,side);
  // Статистика всегда по всему потоку, при панорамировании не меняется.
  const splitChanges=showDelta||!!chessMode&&!chess.dense||triangles.nested||xorViews.some(f=>triangles.only||!f.dense);
  const key=count+'-'+motion+'-'+step+'-'+compare+'-'+showTriple+'-'+splitChanges;
  if(compare!=='off')syncChangeKey(ink,flip);
  if(statsKey!==key){
   let same=0,diff=0,alone=0,diagonal=0;
   const totals=[0,0,0,0];
   const ref=baseline();
   let changedA=0,changedB=0,changedXor=0;
   if(compare==='off')changes=null;
   else if(changes?.length!==slots.length)changes=new Uint8Array(slots.length);
   for(let k=0;k<slots.length;k++){
    const i=indexA(k),j=indexB(k);
    if(changes){
     const mask=changes[k]=changeMask(i,j,ref);
     if(mask&2)changedA++;
     if(mask&1)changedB++;
     if(i>=0&&j>=0&&(mask===1||mask===2))changedXor++;
    }
    if(i<0||j<0){if(i>=0||j>=0)alone++;continue}
    if(showTriple)totals[2*bits[i]+Number(bits[j])]++;
    if(k===reflect(k))diagonal++;
    if(bits[i]===bits[j])same++;else diff++;
   }
   const pairs=!step&&same+diff>diagonal?
    'Совпало пар '+bAxis.sign+' '+(same-diagonal)/2+' из '+(same+diff-diagonal)/2+' · ':'';
   outputs.current.textContent='Кадр '+(changes||splitChanges?ref+' → ':'')+step;
   outputs.stats.textContent=changes?
    'Изменилось · A '+changedA+' из '+layout.capacity+' · B '+changedB+' из '+layout.capacity+' · XOR '+changedXor+' из '+(same+diff):
    pairs+'Клетки XOR 0 · '+same+' / XOR 1 · '+diff+' / Без пары · '+alone;
   if(showTriple)outputs.stats.textContent=(changes?outputs.stats.textContent+' · ':'')+
    triples.map((text,i)=>text+' × '+totals[i]).join(' · ')+' · Без пары '+alone;
   if(keepSquare)outputs.stats.textContent='Квадрат '+side+' × '+side+' · Заменено '+(count-layout.capacity)+' · '+outputs.stats.textContent;
   statsKey=key;
  }
  if(assembly.active()){
   assembly.frame(side,bits,indexA,indexB,changes,flip,rgba,deltaA,deltaB,deltaXor,emptyAB,rowColors?rowPaint:null);
   outputs.info.textContent='Сборка · Четыре центра остаются на месте. Поиск и статистика относятся к исходным спиралям.';
   return;
  }
  let x0=side,y0=side,x1=0,y1=0;
  if(!triangles.only)for(const f of visible){
   if(f.dense||f.corners||f.branches){x0=y0=0;x1=y1=side;break}
   x0=Math.max(0,Math.min(x0,Math.floor(-f.x/f.u)));
   y0=Math.max(0,Math.min(y0,Math.floor(-f.y/f.u)));
   x1=Math.min(side,Math.max(x1,Math.ceil((f.W-f.x)/f.u)));
   y1=Math.min(side,Math.max(y1,Math.ceil((f.H-f.y)/f.u)));
  }
  function paintSquares(dest,left,top,right,bottom,tile,quarter){
   const negate=!!tile?.negate;
   const [,A,B,both,xor,triple,delta,largeXor]=dest;
   const xorViews=[xor,largeXor].filter(Boolean);
   const r=(side-1)/2,mirror=tile?.axis?.map||reflect,steps=tile?.steps;
   const history=!!tile?.axis,cols=tile?.cols??2*r;
   const ownFrame=tile?.at??step,peer=tile?.peer;
   let at=ownFrame,offset=motion==='both'?at:0,ref=compare==='zero'?0:mod(at-1,count);
   const lifted=tile?.alignment==='diamond'||tile?.alignment==='up',last=steps?steps.length-1:0;
   const level=tile?.level||0;
   const parity=tile?.parity,origin=tile?.first??0,linear=steps&&!lifted&&!parity;
   for(let y=top;y<bottom;y++){
    const start=(level?SpiralEdges.offset(level,y,r,tile.early):0)-origin;
    const row=tile?.rowParity?SpiralTriangles.originalIndex(y,r,tile.rowParity):y;
    const shift=tile?SpiralTriangles.stripShift(r,row,tile.alignment):0;
    const edge=linear?r-1-row+start-shift:start;
    const end=linear?Math.min(right,edge+(tile.added||steps.length+2*row+1)):
     tile?Math.min(right,start+2*r+last):right;
    for(let x=Math.max(left,edge);x<end;x++){
     // Undo the block order before looking up the source cell and its frame.
     const column=parity?SpiralTriangles.originalIndex(x-start,2*r+last,parity):x-start;
     let tx=column+shift;
     const ty=lifted?row+SpiralTriangles.columnLift(r,tx,last,tile.alignment):row;
     if(steps){
      const age=SpiralTriangles.stripAge(r,tx,ty,last);
      if(age<0)continue;
      tx-=age;
      at=tile.at=steps.at(age);
     }else if(peer!==undefined){
      at=tile.at=SpiralTriangles.exchangeCell(column,row,tile.swapCols,tile.swapRows)?peer:ownFrame;
     }
     if(steps||peer!==undefined){
      offset=motion==='both'?at:0;
      ref=compare==='zero'?0:mod(at-1,count);
     }
     const p=quarter?quarter.origin+2*(y*side+x):!tile?y*side+x:tile.invert?SpiralTriangles.nestAddress(tile.part,r,tx,y,tile.turn):
      SpiralTriangles.address(tile.part,r,tx,ty);
     if(p<0)continue;
     if(tile)tile.original=p;
     if(quarter)chess.original=p;
     const k=quarter?y*side+x:history?y*cols+x:p;
     const a=slots[p],b=slots[mirror(p)];
     const i=a<0?-1:mod(a+offset,count),j=b<0?-1:mod(b-at,count);
     if(i<0&&j<0)continue;
     // Store the raw bits independently of the current ink, strobe and zoom.
     // High two bits mark the channels present, low two bits hold their values.
     if(tile?.codes){
      const a=Number(bits[i]==='1'),b=Number(bits[j]==='1');
      const at=y*tile.codes.width+x+tile.codes.start;
      if(A&&i>=0)tile.codes.values[at]=8+2*a;
      if(B&&j>=0)tile.codes.values[at]=4+b;
      if(both&&(i>=0&&j>=0?(!emptyAB||a!==b)&&pairOn('ab',bits[i],bits[j]):!emptyAB))
       tile.codes.values[at]=(i>=0?8+2*a:0)+(j>=0?4+b:0);
      if(xor&&i>=0&&j>=0&&pairOn('xor',bits[i],bits[j]))tile.codes.values[at]=4+(a^b);
      continue;
     }
     const u=negate?SpiralTriangles.opposite(bits[i]):bits[i];
     const v=negate?SpiralTriangles.opposite(bits[j]):bits[j];
     const changed=changes&&!history?changes[p]:changes||splitChanges?changeMask(i,j,ref,at):0;
     const mask=negate&&changes?changed^((i>=0?2:0)|(j>=0?1:0)):changed;
     const ca=rowColors&&i>=0?rowPaint.tone(i,u,flip):0;
     const cb=rowColors&&j>=0?rowPaint.tone(j,v,flip):0;
     if(i>=0&&A){
      const color=rowColors?ca:changes?(deltaA[mask]^(flip?3:0)):((u==='1')!==flip?slot.a1:slot.a0);
      if(A.dense)A.pixels[k]=rgba[color];else cell(A,x,y,ink[color],u);
     }
     if(j>=0&&B){
      const color=rowColors?cb:changes?(deltaB[mask]^(flip?3:0)):((v==='1')!==flip?slot.b1:slot.b0);
      if(B.dense)B.pixels[k]=rgba[color];else cell(B,x,y,ink[color],v);
     }
     if(triple){
      tripleCell(triple,x,y,k,i,j,ink,rgba,changes?mask:null,flip,u,v);
      continue;
     }
     if(delta)deltaCell(delta,x,y,i,j,ink,rgba,mask,flip,u,v);
     if(i<0||j<0){
      if(both&&!emptyAB){
       if(!both.dense)pairInputs(both,x,y,i,j,ink,changes?mask:null,flip,u,v);
       else{
        const color=rowColors?ca||cb:changes?mask^(flip?3:0):loneColor(i);
        if(both.dual)both.pixels[2*k]=both.pixels[2*k+1]=rgba[color];
        else both.pixels[k]=rgba[color];
       }
      }
      continue;
     }
     const bit=u!==v;
     if(both&&(!emptyAB||bit)&&pairOn('ab',u,v)){
      if(!both.dense)pairInputs(both,x,y,i,j,ink,changes?mask:null,flip,u,v);
      else if(both.dual){
       const swapped=swapInputs(i,j);
       both.pixels[2*k]=rgba[swapped?cb:ca];both.pixels[2*k+1]=rgba[swapped?ca:cb];
      }
      else if(rowColors&&!emptyAB)both.pixels[k]=rowPaint.blend(rgba[ca],rgba[cb]);
      else{
       const color=rowColors?ca:changes?mask^(flip?3:0):((u==='1')!==flip?2:0)+((v==='1')!==flip?1:0);
       both.pixels[k]=rgba[color];
      }
     }
     if(xorViews.length&&pairOn('xor',u,v))for(const target of xorViews){
      if(target.dense){
       // A compact XOR cell shows one output bit. Enlarged cells show the two inputs.
       const xorFlip=flip!==negate;
       const color=rowColors?rowPaint.xor(i,j,bits[i],bits[j],xorFlip):changes?(deltaXor[changed]^(xorFlip?3:0)):(bit!==xorFlip?slot.xor1:slot.xor0);
       target.pixels[k]=rgba[color];
      }else deltaCell(target,x,y,i,j,ink,rgba,mask,flip,u,v);
     }
    }
   }
  }
  if(!triangles.only)paintSquares(targets,x0,y0,x1,y1);
  if(chessMode){
   // Select the source pane before painting. Hidden originals need no backing canvas.
   for(const q of board.quarters){
    const dest=[];dest[q.id]=chess;chess.flow=fields[q.id].flow;
    let left=q.x,top=q.y,right=q.x+q.w,bottom=q.y+q.h;
    if(!chess.dense){
     left=Math.max(left,Math.floor(-chess.x/chess.u));
     top=Math.max(top,Math.floor(-chess.y/chess.u));
     right=Math.min(right,Math.ceil((chess.W-chess.x)/chess.u));
     bottom=Math.min(bottom,Math.ceil((chess.H-chess.y)/chess.u));
    }
    paintSquares(dest,left,top,right,bottom,null,q);
   }
   flush(chess);
  }
  if(!triangles.timeline&&triangles.alternateParity&&dialog.open)triangles.log.record(historySource,step,count,stride());
  triangles.draw(targets,side,paintSquares,triangles.timeline?historyScene(rgba,flip):null);
  syncScale();
  if(triangles.only){
   search.paint(fields);
   if(optics.lensVisible)optics.refresh();
   return;
  }
  for(const field of fields)flush(field);
  inspector.project(visible);
  enclosures.render(fields,slots,enclosureKey(),!emptyAB,false,step);
  center.render(fields,slots,step,motion,side);
  search.paint(fields);inspector.draw(step);
  for(const f of visible)inspector.labels(f);
  for(const f of visible)if(f.u>=6){
   if(!f.noBase)drawCentre(f,side,side);
   if(f.corners)for(const tile of f.corners)drawCentre(tile,tile.cols,tile.rows);
  }
  inspector.outline(fields);
  triangles.highlight();
  highlight();
  if(optics.lensVisible)optics.refresh();
 }
 // A screen tick advances at most once. First paint any outstanding
 // manual change or search result, and never catch up missed intervals.
 let paintTicket=null;
 function queuePaint(){
  if(paintTicket!==null)return;
  paintTicket=requestAnimationFrame(()=>{
   if(!dialog.open){paintTicket=null;pending=false;return}
   if(!pending&&canAdvance()){
    // Independent timers may expire in the same display interval. Consume
    // both requests together so the faster player cannot starve the other.
    const spiralTick=timer==='screen'||spiralDue;
    spiralDue=false;
    if(pendulum.takeTick())pendulum.advance(spiralTick?stride():0);
    else if(spiralTick)transportTick();
   }
   paintTicket=null;
   if(pending){pending=false;render()}
   if(timer==='screen')queuePaint();
  });
 }
 function schedule(){
  if(!dialog.open)return;
  pending=true;queuePaint();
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
 dialog.querySelector('#sp-sources').onclick=()=>{
  const n=source.startsWith('serp')&&source!=='serp-carpet'?+size.value:5;
  window.open('../spiral-512/index.html?v=52&depth='+n+'#sources','_blank','noopener');
 };
 // Copy the current frame into the new tab only. Its construction clock
 // stays independent of both players, even if the pendulum keeps moving.
 dialog.querySelector('#sp-build').onclick=()=>{
  const url=layout.write(SpiralAxis.write(new URL('../spiral-512/index.html?v=52&source=current#build',location.href),bAxis.id));
  const tab=window.open('','_blank');
  try{
   (tab||window).sessionStorage.setItem('kvadrotron:build:v1',JSON.stringify({
    state:stateOfFrame(),title:fields[0].title,rows,width,gap:sourceGap,offsets:rows.map((_,i)=>sourceX(i))
   }));
  }catch{
   tab?.close();
   alert('Не удалось сохранить кадр для построения. Проверьте доступ к хранилищу вкладки.');
   return;
  }
  if(tab){tab.opener=null;tab.location.replace(url.href)}
  else location.assign(url.href);
 };
 function stateOfFrame(){
  const n=wordPage?String(wordPage.total):size.value;
  const state=[source,Number.isSafeInteger(+n)?+n:n,count,motion,step];
  if(wordPage&&(wordPage.first!==1n||wordPage.bit!==1n))state.push(wordPage.first+'.'+wordPage.bit);
  if(source==='may-frame')state.push(imported.token);
  if(source==='custom')state.push(custom.join('.'));
  if(isCycle(source))state.push(cyclePeriod);
  if(tableKinds.has(source))state.push(tableCode);
  if(source==='pend')state.push(...pendulum.state());
  if(zeroBottom)state.push('bottom=0');
  return state;
 }
 // Keep historical searches and centre snapshots distinct without
 // changing any positional fields in the old player links.
 function withAxis(state){
  if(keepSquare)state=[...state,'square=1'];
  return bAxis.id==='diag'?state:[...state,'bAxis='+bAxis.id];
 }
 function currentState(){
  const state=stateOfFrame();
  // A short pendulum frame may temporarily contain fewer bits than the user's cap.
  if(source==='pend'&&pendLimit&&count===bits.length)state.splice(8,0,pendLimit);
  return state;
 }
 const share=byId('sp-link');
 let shareReset;
 share.onclick=async()=>{
  const url=layout.write(SpiralAxis.write(new URL(location.href),bAxis.id));
  url.hash='spiral/'+currentState().join('/');
  const params=url.searchParams;
  writePlayback(params);
  params.set('v','332');params.set('grid',cellGrid?'1':'0');
  params.set('digits',cellDigits?'1':'0');
  params.set('empty',String(Number(emptySource)+2*Number(emptyAB)));
  params.set('overview',overview?'1':'0');
  for(const name of ['pitch','spot','pan','lens','compact'])params.delete(name);
  if(pitch){
   params.set('pitch',String(pitch));
   params.set('pan',[...viewCenter,...sourceCenter].join(','));
  }
  if(bar.hasAttribute('data-compact'))params.set('compact','1');
  const lens=optics.capture();
  if(lens.visible&&lens.center){
   params.set('lens',[lens.zoom,lens.diameter,...lens.center,...(lens.aim||lens.center)].join(','));
  }
  try{
   await navigator.clipboard.writeText(url.href);
   clearTimeout(shareReset);
   share.textContent='Готово ✓';share.dataset.copied='';
   shareReset=setTimeout(()=>{share.textContent='Ссылка';delete share.dataset.copied},1600);
  }catch{window.prompt('Скопируйте ссылку на кадр',url.href)}
 };
 function save(){
  const state=currentState();
  if(!temporaryVolume)try{localStorage.setItem(key,JSON.stringify(withAxis(state)))}catch{}
  if(direct()||dialog.open){
   const url=new URL(location.href);
   writePlayback(url.searchParams);
   url.hash='spiral/'+state.join('/');
   history.replaceState(history.state,'',url);
  }
 }
 function open(transfer,restoring=false){
  let state=[];
  if(transfer)state=transfer;
  else if(direct())state=location.hash.split('/').slice(1);
  else try{state=JSON.parse(localStorage.getItem(key))||[]}catch{}
  const tag=Array.isArray(state)&&String(state.at(-1)).match(/^bAxis=(diag|anti|h|v)$/);
  if(tag)state=state.slice(0,-1);
  const squareTag=Array.isArray(state)&&state.at(-1)==='square=1';
  if(squareTag)state=state.slice(0,-1);
  zeroBottom=Array.isArray(state)&&state.at(-1)==='bottom=0';
  if(zeroBottom)state=state.slice(0,-1);
  const axisParam=new URLSearchParams(location.search).get('bAxis');
  setAxis(tag?tag[1]:restoring?'diag':axisParam,restoring||!!tag);
  keepSquare=squareTag||(!restoring&&new URLSearchParams(location.search).get('square')==='1');
  const [src,n,take,mode,at,text]=Array.isArray(state)?state:[];
  showPanel(null);
  let error='';
  if(src==='may-frame'){
   editCode='';
   try{imported=SpiralFrame.decode(text)}
   catch{error='Не удалось прочитать кадр Маятника.'}
   try{
    const back=JSON.parse(sessionStorage.getItem('kvadrotron:may-return'));
    if(back?.token===text&&/^[01]\.[A-Za-z0-9_-]+$/.test(back.code))editCode=back.code;
   }catch{}
  }
  if(tableKinds.has(src)){
   tableLine=decodeTable(text);
   if(!tableLine)error='В ссылке неверная строка таблицы.';
   else tableCode=encodeTable(tableLine);
  }
  if(isCycle(src)){
   if(!Number.isInteger(+n)||n<1||n>1001||n%2!==1||typeof text!=='string'||(src==='cycle3'?text.length>1001**2:text.length>n*n||!text.startsWith(src==='cycle2'?'01':'010'))||!/^[01]+$/.test(text))
    error='Неверный цикл АктвПоиска.';
   else cyclePeriod=text;
  }
  if(src==='custom'&&text){
   try{custom=parseRows(text.replaceAll('.','\n'))}catch{error='В ссылке неверная последовательность.'}
  }
  if(src==='pend')pendulum.configure(state);
  let page;
  if(src==='fib-word'&&text){
   const address=String(text).match(/^([1-9]\d*)\.([1-9]\d{0,1023})$/);
   if(address&&positive(n))try{page=fibonacciWordPage(n,address[1],address[2])}catch{}
   if(!page)error='В ссылке неверная позиция в слове Фибоначчи.';
  }
  setMotion(mode);readSource(error?'triangle':src,n,take,undefined,page);
  if(restoring||squareTag)history.replaceState(history.state,'',layout.write(new URL(location.href)));
  if(source==='pend'&&state[8]!==undefined&&count===bits.length){
   pendLimit=number(state[8],count,Number.MAX_SAFE_INTEGER,undefined);
  }
  move(number(at,0,count-1,0));
  if(!dialog.open){
   dialog.showModal();
   dialog.dispatchEvent(new Event('spiralopen'));
  }
  const params=new URLSearchParams(location.search);
  strideInput.value=number(params.get('stride')??'',1,maxStride(),1);
  syncStride();
  readPairFilters(params);
  let grid=params.get('grid');
  if(grid===null)try{grid=localStorage.getItem(key+':grid')}catch{}
  setCellGrid(grid!=='0');
  let digits=params.get('digits');
  if(digits===null)try{digits=localStorage.getItem(key+':digits')}catch{}
  setDigits(digits!=='0');
  setOrder(params.get('order')==='source');
  setArrows(params.get('arrows')==='1');
  setCompare(params.get('compare'),false);
  chessMode='';
  triangles.set(params.get('triangles'),params);
  enclosures.load(params);
  setPitch(0,params.get('overview')==='1');
  const requested=(params.get('levels')||'').split(',').map(Number);
  levels=counts.filter(n=>requested.includes(n));
  if(levels.some(n=>n>1)&&!params.has('overview'))setPitch(0,true);
  setPhases(!levels.length&&params.get('phases')==='1',false);
  setWide(params.get('wide')||(params.get('zen')==='1'?'four':''),false,params.get('zen')==='1');
  const selected=viewNames.indexOf(params.get('pane'));
  if(!wide&&selected>=0)focus(selected,false,'',params.get('alternate')==='1');
  else if(!wide&&isExpandedGrid(params.get('pane')))focus(-1,false,params.get('pane'));
  if(triangles.only&&focused===0)focus(-1,false);
  if(!wide&&!phases&&!levels.length&&!panes.classList.contains('sp-triangles')&&['below','only'].includes(params.get('chess'))){
   chessMode=params.get('chess');focus(-1,false);
  }
  assembly.load(params,side);
  const initialPitch=Number(params.get('pitch'));
  if(!restoring&&Number.isInteger(initialPitch)&&initialPitch>=1&&initialPitch<=96){
   setPitch(initialPitch);
   const pan=params.get('pan')?.split(',').map(Number);
   if(pan?.length===4&&pan.every(v=>Number.isFinite(v)&&Math.abs(v)<=10)){
    [viewCenter[0],viewCenter[1],sourceCenter[0],sourceCenter[1]]=pan;
   }
   const spot=params.get('spot')?.match(/^(\d+),(\d+)$/);
   if(spot&&+spot[1]<side&&+spot[2]<side&&!sideLayout()&&!phases&&!levels.length){
    viewCenter[0]=(+spot[1]+.5)/side;viewCenter[1]=(+spot[2]+.5)/side;
   }
  }
  if(!restoring){search.opened();center.opened(params);paletteEditor.show(params.get('palette')==='1')}
  if(!restoring&&!transfer){
   if(params.get('compact')==='1')compactPlayer(true);
   syncOverlayPlayer();
   // One clean view for shared phase examples. A tap restores the controls.
   if(params.get('phaseMap')==='full'&&!error&&!assembly.active()){
    const url=new URL(location.href);url.searchParams.set('phaseMap','1');
    history.replaceState(history.state,'',url);
    screenStage(2);
   }
   const lens=params.get('lens')?.split(',').map(Number);
   if(!assembly.active()&&lens?.length===6&&[2,4,8,16,32].includes(lens[0])&&lens[1]>=113&&lens[1]<=8192&&
    lens.slice(2).every(v=>v>=0&&v<=1)){
    if(!optics.lensVisible)showLens(true);
    optics.restore({zoom:lens[0],diameter:lens[1],center:lens.slice(2,4),aim:lens.slice(4),pinned:true});
   }
  }
  if(!error&&!restoring&&params.has('pyramid')&&!transfer)pyramid.open(params.get('pyramid'),null,params.get('play3d')==='1');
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
  edit.hidden=panel!==edit;
  get('custom').setAttribute('aria-expanded',!edit.hidden);
  if(!panel)return;
  pendulum.stopAll();
  if(panel===edit){
   editor.value=custom.join('\n');check();editor.focus();editor.select();
  }
 }
 get('custom').onclick=()=>showPanel(edit.hidden?edit:null);
 get('cancel').onclick=()=>{showPanel(null);groups.focusSource()};
 editor.oninput=check;
 get('import').onclick=()=>{
  editor.value=sourceText().join('\n');check();editor.focus();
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
  if(kind==='pend'){
   if(source!=='pend'){
    const rowsCount=source==='triangle'?topHeight:source==='custom'||tableKinds.has(source)||source==='serp-carpet'?32:+size.value;
    const previous=step;
    readSource('pend',rowsCount);move(previous);save();
   }
   if(fields[0].section.hidden)showAll();
   if(triangles.only)triangles.showSquares();
   pendulum.expand();return;
  }
  if(kind===source)return
  // Для сравнения источников сохраняем число рядов в пределах нового режима.
  const byRows=kind==='fib'||kind==='fib-word'||kind.startsWith('serp')&&kind!=='serp-carpet';
  const n=byRows&&source!=='serp-carpet'&&source!=='custom'&&!tableKinds.has(source)
   ?(source==='triangle'?topHeight:+size.value):undefined;
  readSource(kind,n);save();
 };
 for(const b of dialog.querySelectorAll('[data-motion]'))b.onclick=()=>{
  stop();setMotion(b.dataset.motion);move(step,'hold');save();
 };
 size.onchange=()=>{
  if(wordPage&&!positive(size.value)){
   size.value=wordPage.total;
   size.setCustomValidity('Введите целое число рядов от 1.');
   size.reportValidity();
   return;
  }
  size.setCustomValidity('');
  if(source==='pend')pendulum.resize(size.valueAsNumber);
  else{readSource(source,size.value);save()}
 };
 for(const field of [size,length])field.onfocus=()=>{if(source==='pend')pausePlayers()};
 length.onchange=()=>{build(number(length.value,1,bits.length,count));save()};
 limit.oninput=()=>build(+limit.value);limit.onchange=save;
 get('full').onclick=()=>{build(bits.length);save()};
 function showAll(){
  if(homeGrid&&focused>=0){foldSource(sourceHidden,homeGrid);return}
  if(wide)setWide('');
  foldSource(false);
 }
 get('all').onclick=showAll;
 get('grid-home').onclick=()=>{view.focus({preventScroll:true});setPitch(0,overview);showAll()};
 frame.onfocus=()=>{if(timer){stop();save()}};
 function seekInput(value){
  if(value===0){
   pendulum.stopAll();
   triangles.clearHistory();
  }else stop();
  move(value);
 }
 function restartHistory(){seekInput(0);save()}
 frame.onchange=()=>{seekInput(number(frame.value,0,count-1,step));save()};
 slider.oninput=()=>seekInput(+slider.value);slider.onchange=save;
 function jump(to,action){stop();move(to,action);save()}
 byId('romb-reset').onclick=restartHistory;
 back.onclick=()=>jump(step-stride(),'turn');
 next.onclick=()=>jump(step+stride(),'turn');
 play.onclick=()=>{if(timer){stop();save()}else setPlaying(true)};
 function changeSpeed(){
  syncSpeed();
  if(timer)setPlaying(true);else strobe.refresh();
 }
 // Only a press that starts on the end grip can toggle the fastest mode.
 // Capture before the range handler changes the speed on the first press.
 let tipPress=null;
 speed.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0)return;
  const r=speed.getBoundingClientRect();
  const thumbWidth=parseFloat(getComputedStyle(speed).getPropertyValue('--slider-thumb-width'));
  if(speed.valueAsNumber>=116&&e.clientX>=r.right-thumbWidth*r.width/speed.clientWidth)
   tipPress={id:e.pointerId,x:e.clientX,y:e.clientY};
 },true);
 speed.addEventListener('pointermove',e=>{
  if(tipPress?.id===e.pointerId&&Math.hypot(e.clientX-tipPress.x,e.clientY-tipPress.y)>3)
   tipPress=null;
 });
 speed.addEventListener('pointerup',e=>{
  if(tipPress?.id!==e.pointerId)return;
  const click=Math.hypot(e.clientX-tipPress.x,e.clientY-tipPress.y)<=3;
  tipPress=null;
  if(click&&speed.valueAsNumber>=116){
   speed.value=speed.valueAsNumber===117?'116':'117';
   changeSpeed();
  }
 });
 for(const name of ['pointercancel','lostpointercapture'])speed.addEventListener(name,e=>{
  if(tipPress?.id===e.pointerId)tipPress=null;
 });
 speed.oninput=()=>{
  if(speed.valueAsNumber>116)speed.value='116';
  changeSpeed();
 };
 strideInput.onchange=syncStride;
 for(const input of [strideInput,frame]){
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();input.blur()}};
 }
 dialog.onkeydown=e=>{
  e.stopPropagation();
  const target=e.composedPath()[0];
  if(e.defaultPrevented)return;
  if(spiralPickerOpen(target))return;
  if(e.key==='Escape'&&paletteEditor.visible()&&!dialog.classList.contains('sp-clean')){
   e.preventDefault();paletteEditor.show(false);return;
  }
  if(target.closest('#sp-palette'))return;
  if(triangles.editing&&!target.matches('input,textarea,select')&&!target.isContentEditable&&triangles.sheet.keydown(e))return;
  if(e.key==='Escape'&&blink.mode){e.preventDefault();blink.stop();return}
  if(e.key==='Escape'&&screenMode){e.preventDefault();leaveScreenMode();return}
  if(e.key==='Escape'&&center.escape()){e.preventDefault();return}
  if(e.key==='Escape'&&optics.lensVisible){e.preventDefault();showLens(false);return}
  if(e.key==='Escape'&&details.visible()){e.preventDefault();details.close();return}
  if(e.key==='Escape'&&assembly.active()){e.preventDefault();assembly.toggle();return}
  if(e.key==='Escape'&&!zen&&groups.escape()){e.preventDefault();return}
  if(target.closest('.zgh-head')&&e.key!=='Escape')return;
  if(!e.ctrlKey&&!e.altKey&&!e.metaKey&&!target.closest('input,textarea,select')){
   if(!e.shiftKey&&!target.isContentEditable&&!assembly.active()&&(e.key==='1'||e.key==='2')){
    e.preventDefault();if(!e.repeat)blinkButtons[Number(e.key)-1].click();return;
   }
   if(e.code==='KeyL'&&!assembly.active()){e.preventDefault();if(!e.repeat)lensButton.click();return}
   if(e.code==='KeyC'){e.preventDefault();if(!e.repeat)setCompare(compare==='off'?'prev':compare==='prev'?'zero':'off');return}
   if(e.code==='KeyO'){e.preventDefault();if(!e.repeat)get('overview').click();return}
   if(layoutKeys[e.code]){
    e.preventDefault();if(!e.repeat)toggleSides(layoutKeys[e.code]);return;
   }
   if(e.code==='KeyF'){e.preventDefault();if(!e.repeat)setPhases(sideLayout()||!phases);return}
   if(e.code==='KeyZ'){e.preventDefault();if(!e.repeat)toggleZen();return}
   if((e.code==='Space'||e.key===' ')&&!target.closest('#sp-find,#sp-active,#sp-groups,#sp-window-keys,#sp-levels,#sp-pair-filters,#sp-overlay-tools,#sp-edge-tools,#sp-edge-rows,#sp-row-popup')){e.preventDefault();if(!e.repeat)play.click();return}
  }
  if(e.key==='Escape'&&zen){e.preventDefault();toggleZen();return}
  if(e.key==='Escape'&&wide){e.preventDefault();setWide('');return}
  if(e.key==='Escape'&&!edit.hidden){
   e.preventDefault();showPanel(null);return;
  }
  if(e.key==='Escape'&&search.escape()){e.preventDefault();return}
  if(e.target.closest('#sp-find,#sp-active'))return;
  if(e.target===editor){
   if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();get('apply').click()}
   return;
  }
  if(target.matches('input,textarea,select'))return;
  if(e.key==='Home'){e.preventDefault();toTop();return}
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
   e.preventDefault();jump(step+(e.key==='ArrowRight'?stride():-stride()),'turn');
  }
 };
 document.getElementById('spiral-open').onclick=()=>{
  returnHash=location.hash;
  open();save();
 };
 // A plain click returns to the existing construction. Modified clicks use the link.
 get('close').onclick=e=>{
  if(document.documentElement.dataset.kvModel?.startsWith('spiral/'))return;
  if(e.button||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  e.preventDefault();dialog.close();
 };
 // A reset can disable the focused button. Chrome then sends a native
 // cancel without a keydown on the dialog.
 dialog.addEventListener('cancel',e=>{
  if(paletteEditor.visible()&&!dialog.classList.contains('sp-clean')){
   e.preventDefault();paletteEditor.show(false);
  }
 });
 dialog.onclose=()=>{
  blink.stop();
  if(screenMode)leaveScreenMode();
  if(optics.lensVisible)showLens(false);
  if(pyramid.visible())pyramid.close();
  details.close();center.close();enclosures.close();assembly.close();
  strobe.stop();pendulum.stopAll();search.close();if(wide)setWide('');save();
  if(direct())history.replaceState(history.state,'',location.pathname+location.search+returnHash);
  returnHash='';temporaryVolume=false;
 };
 window.addEventListener('pagehide',()=>{if(dialog.open){strobe.stop();pendulum.stopAll();save()}});
 window.addEventListener('hashchange',()=>{
  if(direct())open();
  else if(dialog.open)dialog.close();
 });
 function spiralPath(field,grid,dir){
  if(field)return dir==='cw'?positions:(mirroredPath??=positions.map(reflect));
  if(sourcePaths[dir])return sourcePaths[dir];
  // Rectangular source: rank occupied sites on the doubled lattice, so
  // the geometric centre and half-column offsets stay exact.
  const {width:w,height:h,scale,values}=grid,cells=[],order=new Float64Array(values.length);
  for(let p=0;p<values.length;p++){
   if(values[p]<0)continue;
   let x=2*(p%w)-(w-1),y=(2*Math.floor(p/w)-(h-1))*scale;
   if(dir==='ccw')[x,y]=[y,x];
   const d=Math.max(Math.abs(x),Math.abs(y));
   order[p]=d===0?0:(2*d-1)**2-1+(y===-d&&x>-d?d+x:x===d?3*d+y:y===d?5*d-x:7*d-y);
   cells.push(p);
  }
  return sourcePaths[dir]=Int32Array.from(cells).sort((a,b)=>order[a]-order[b]);
 }
 // The grid uses the same slot indices as render, including partial rings.
 function triangleQuery(config,action){
  const axes=action==='sample'?[bAxis.id]:SpiralTriangleQuery.axes;
  if(action==='validate')return SpiralTriangleQuery.plan(config,side);
  return SpiralTriangleQuery.exact({...config,axes},side,(id,reading,axis)=>{
   const mirror=axis?SpiralAxis.map(side,axis):reflect;
   return p=>{
    const i=indexA(p),slot=slots[mirror(p)],j=slot<0?-1:mod(slot-step,count);
    if(id===1)return i<0?null:bits[i];
    if(id===2)return j<0?null:bits[j];
    if(i<0||j<0)return null;
    const a=bits[i],b=bits[j];
    if(id===4)return String(a^b);
    if(reading==='empty')return a===b?null:a;
    if(reading==='or')return String(a|b);
    if(reading==='and')return String(a&b);
    return a+b;
   };
  },action==='sample');
 }
 function plane(field,axisId){
  if(field===0){
   const scale=rows.some((_,y)=>!Number.isInteger(sourceX(y)))?2:1;
   const w=(width-1)*scale+1;
   const values=new Int8Array(w*rows.length).fill(-1);
   rows.forEach((row,y)=>{
    const offset=y*w+sourceX(y)*scale;
    for(let x=0;x<row.length&&starts[y]+x<count;x++)if(!emptySource||row[x]!=='0')values[offset+scale*sourceOffset(y,x)]=+row[x];
   });
   return {width:w,height:rows.length,values,scale};
  }
  const mirror=axisId&&axisId!==bAxis.id?SpiralAxis.map(side,axisId):null;
  const readB=mirror?p=>{const i=slots[mirror(p)];return i<0?-1:mod(i-step,count)}:indexB;
  const values=new Int8Array(slots.length).fill(-1);
  for(let p=0;p<values.length;p++){
   if(field===1){const a=indexA(p);if(a>=0)values[p]=+bits[a]}
   else if(field===2){const b=readB(p);if(b>=0)values[p]=+bits[b]}
   else{
    const a=indexA(p),b=readB(p);
    if(field===3){if(hasPairBit(a,b))values[p]=+bits[a]}
    else if(a>=0&&b>=0)values[p]=bits[a]^bits[b];
   }
  }
  return {width:side,height:side,scale:1,values};
 }
 function snapshot(){
  const state=stateOfFrame();
  // Keep the run independent of both clocks. Zero means all available
  // bits, even when the next pendulum frame has a different length.
  const frameKey=source==='pend'?state[5]+'/'+step:step;
  state[4]=0;
  if(source==='pend'){state[2]=pendLimit??0;state[5]=0}
  const name=fields[0].title.replace('Источник · ','');
  return {state:withAxis(state),step,frameKey,title:name+(keepSquare?' · Квадрат '+side+' × '+side:'')+' · B '+bAxis.sign+' · '+count+' бит · '+(motion==='both'?'навстречу':'только B')};
 }
 function reveal(i,points,phaseName,branchNames,hit){
  if(i&&(triangles.only||hit?.tri)&&points.some(([x,y])=>x!==(side-1)/2||y!==(side-1)/2)){
   if(fields[i].section.hidden)setWide(viewNames[i]);
   triangles.locate(hit,points,bAxis.id);
   return;
  }
  if(triangles.only)triangles.showSquares();
  focus(i);
  if(i&&inspector.packed){
   const f=fields[i],rect=f.canvas.getBoundingClientRect(),ratio=devicePixelRatio||1;
   const W=rect.width*ratio,H=rect.height*ratio,box=inspector.box(W,H);
   const q=box.branches.find(b=>b.tile.id===phaseName);
   if(!q&&!branchNames){setPitch(0,true);return}
   const byName=new Map(box.branches.map(b=>[b.name,b]));
   const local=points.map(([x,y],j)=>{
    const block=branchNames?byName.get(branchNames[j]):q;
    const xy=block?.tile.local(y*side+x);
    return xy&&[xy[0]+block.left,xy[1]+block.top];
   }).filter(Boolean);
   if(!local.length)return;
   const xs=local.map(v=>v[0]),ys=local.map(v=>v[1]);
   const l=Math.min(...xs),t=Math.min(...ys),w=Math.max(...xs)-l+1,h=Math.max(...ys)-t+1;
   setPitch(Math.max(1,Math.floor(Math.min(32,(W-12)/(w+2),(H-12)/(h+2)))));
   const c=centerOf(f);c[0]=(l+w/2)/box.cols;c[1]=(t+h/2)/box.rows;
   return;
  }
  const f=fields[i],xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
  const l=Math.min(...xs),t=Math.min(...ys),w=Math.max(...xs)-l+1,h=Math.max(...ys)-t+1;
  const rect=f.canvas.getBoundingClientRect(),ratio=window.devicePixelRatio||1;
  const W=Math.round(rect.width*ratio),H=Math.round(rect.height*ratio);
  const box=phaseBox(side,side,W,H,phases&&i);
  const cols=i?box.cols:width,nrows=i?box.rows:rows.length;
  setPitch(Math.max(1,Math.floor(Math.min(32,(W-12)/(w+2),(H-12)/(h+2)))));
  const c=centerOf(f);
  c[0]=(box.dx+l+w/2)/cols;c[1]=(box.dy+t+h/2)/nrows;
  f.section.scrollIntoView({block:'nearest'});
 }
 // A separate canvas keeps the full lattice in the PNG, even at 96× zoom.
 // Source pitch is even so a half-cell origin is an integer pixel.
 function image(title,at,paint){
  const output=document.createElement('canvas'),ctx=output.getContext('2d');
  const box=inspector.packed?inspector.box(2,1):levels.length?levelBox(1,2,1):sideLayout()?sideBox(1):phaseBox(side,side,1,1,phases);
  const unit=Math.max(inspector.packed?1:levels.length?(rowColors?2:1):phases?2:4,Math.min(24,Math.floor(1500/(inspector.packed?Math.max(box.cols,box.rows):box.cols))));
  const srcUnit=2*Math.max(1,Math.min(12,Math.floor(1700/Math.max(width,rows.length)/2)));
  const col=Math.max(360,box.cols*unit+24),first=Math.max(360,width*srcUnit+24);
  const row=Math.max(180,box.rows*unit+56);
  const body=Math.max(2*row,rows.length*srcUnit+56);
  const withLargeXor=gridMode==='six',withDelta=!!gridMode||focused===deltaIndex;
  output.width=first+col*(withLargeXor?6:withDelta?4:2);output.height=body+64;
  ctx.fillStyle=palette[slot.bg];ctx.fillRect(0,0,output.width,output.height);
  ctx.font='bold 20px system-ui';ctx.fillStyle=darkInk.has(palette[slot.bg])?'#ecf6ff':'#061422';
  ctx.fillText('Спираль · Кадр '+at+' · '+title,16,33,output.width-32);
  const comparing=compare!=='off',ref=baseline();
  const splitLabel=withDelta?(unit>=6||withLargeXor&&unit>=3?'XOR и +Δ':'+Δ'):focused===4&&unit>=6?'XOR':'';
  if(comparing||splitLabel||sourceOrder&&unit>=6){
   ctx.font='14px system-ui';
   const hint=splitLabel?splitLabel+' · Сверху A и B. Снизу цвет показывает прежний бит, цифра 1 — изменение, 0 — без изменения.':
    unit>=6&&focused!==tripleIndex?'В A+B сверху текущие биты, снизу изменения. 1 — изменился, 0 — без изменений.':
    'В A+B маска изменений 00 — нет, 10 — только A, 01 — только B, 11 — оба.';
   const note=sourceOrder?'В +, +Δ и XOR слева меньший № в источнике. ':'';
   ctx.fillText(note+(comparing||splitLabel?ref+' → '+at+' · '+hint:''),16,54,output.width-32);
  }
  const withTriple=focused===tripleIndex;
  const originalPair=!withTriple&&unit<6;
  const exported=fields.slice(0,tripleIndex);
  if(withTriple)exported[3]=fields[tripleIndex];
  if(withDelta)exported.push(fields[deltaIndex]);
  if(withLargeXor)exported.push(fields[largeXorIndex]);
  const maps=exported.map((f,i)=>{
   const big=f.delta||f.largeXor;
   const column=big?(withLargeXor&&f.delta?0:2):(withLargeXor?4:0)+(i%2?0:1);
   const x=i?first+col*column:0,y=64+(i>2&&!big?row:0),u=big?2*unit:i?unit:srcUnit;
   ctx.fillStyle='#122331';ctx.fillRect(x+1,y,(big?2*col:i?col:first)-2,32);
   ctx.fillStyle='#b2eaff';ctx.font='bold 15px system-ui';
   ctx.fillText(f.title,x+12,y+22,(i?col:first)-24);
   const layout=inspector.packed?box:levels.length&&i?levelBox(i,2,1):sideLayout()&&i?sideBox(i):box;
   const map={ctx,u,cols:layout.cols,rows:layout.rows,x:x+12+(i?layout.dx*u:0),y:y+44+(i?layout.dy*u:0),W:output.width,H:output.height,section:{hidden:false},flow:f.flow,triple:f.triple,pair:f.pair,delta:f.delta,largeXor:f.largeXor};
   if(i)mountTiles(map,layout);
   return map;
  });
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='bold '+Math.max(8,Math.floor(srcUnit*.52))+'px monospace';
  rows.forEach((row,y)=>{
   for(let x=0;x<row.length&&starts[y]+x<count;x++)if(!emptySource||row[x]!=='0')cell(maps[0],sourceX(y)+sourceOffset(y,x),y,palette[rowColors?rowPaint.tone(starts[y]+x,row[x],false):slot.src0+(+row[x])],row[x]);
  });
  ctx.font='bold '+Math.max(8,Math.floor(unit*.52))+'px monospace';
  for(let k=0;k<slots.length;k++){
   const x=k%side,y=Math.floor(k/side),a=indexA(k),b=indexB(k),u=bits[a],v=bits[b];
   if(rowColors){
    const ca=a>=0?palette[rowPaint.tone(a,u,false)]:null,cb=b>=0?palette[rowPaint.tone(b,v,false)]:null;
    if(ca)cell(maps[1],x,y,ca,u);
    if(cb)cell(maps[2],x,y,cb,v);
    if(ca&&cb){
     if(originalPair&&pairOn('ab',u,v)){
      if(!emptyAB)cell(maps[3],x,y,ca,u+v,false,cb);
      else if(u!==v)cell(maps[3],x,y,ca,u);
     }
     if(unit<6&&pairOn('xor',u,v))cell(maps[4],x,y,palette[rowPaint.xor(a,b,u,v,false)],u===v?'0':'1');
    }else if(originalPair&&!emptyAB&&(ca||cb))cell(maps[3],x,y,ca||cb,u??v,true);
    continue;
   }
   const mask=comparing?changeMask(a,b,ref):0;
   if(a>=0)cell(maps[1],x,y,palette[comparing?deltaA[mask]:(u==='1'?slot.a1:slot.a0)],u);
   if(b>=0)cell(maps[2],x,y,palette[comparing?deltaB[mask]:(v==='1'?slot.b1:slot.b0)],v);
   if(a>=0&&b>=0){
    if(originalPair&&pairOn('ab',u,v)&&(!emptyAB||u!==v))cell(maps[3],x,y,palette[comparing?mask:2*(+u)+(+v)],emptyAB?u:u+v);
    if(unit<6&&pairOn('xor',u,v))cell(maps[4],x,y,palette[comparing?deltaXor[mask]:(u===v?slot.xor0:slot.xor1)],u===v?'0':'1');
   }else if(originalPair&&!emptyAB&&(a>=0||b>=0))cell(maps[3],x,y,palette[comparing?mask:loneColor(a)],u??v,true);
  }
  // Use the smaller quarter-cell font for all enlarged composites.
  if(!originalPair||unit>=6){
   ctx.font='bold '+Math.max(6,Math.floor(unit*.38))+'px monospace';
   for(let k=0;k<slots.length;k++){
    const a=indexA(k),b=indexB(k),u=bits[a],v=bits[b];
    if(a<0&&b<0)continue;
    const x=k%side,y=Math.floor(k/side),mask=comparing?changeMask(a,b,ref):null;
    if(unit>=6&&a>=0&&b>=0&&pairOn('xor',u,v))deltaCell(maps[4],x,y,a,b,palette,null,mask??changeMask(a,b,ref),false);
    if(originalPair)continue;
    if(withTriple){tripleCell(maps[3],x,y,k,a,b,palette,null,mask,false);continue}
    if(emptyAB&&!hasPairBit(a,b))continue;
    if(a>=0&&b>=0&&!pairOn('ab',u,v))continue;
    pairInputs(maps[3],x,y,a,b,palette,mask,false);
   }
  }
  if(withDelta){
   const delta=maps.find(f=>f.delta),large=maps.find(f=>f.largeXor);
   ctx.font='bold '+Math.max(6,Math.floor(delta.u*.38))+'px monospace';
   for(let k=0;k<slots.length;k++){
    const a=indexA(k),b=indexB(k);
    if(a<0&&b<0)continue;
    const x=k%side,y=Math.floor(k/side),mask=changeMask(a,b,ref);
    deltaCell(delta,x,y,a,b,palette,null,mask,false);
    if(!large||a<0||b<0||!pairOn('xor',bits[a],bits[b]))continue;
    if(large.u>=6)deltaCell(large,x,y,a,b,palette,null,mask,false);
    else{
     const bit=bits[a]!==bits[b];
     const color=rowColors?rowPaint.xor(a,b,bits[a],bits[b],false):comparing?deltaXor[mask]:bit?slot.xor1:slot.xor0;
     cell(large,x,y,palette[color],bit?'1':'0');
    }
   }
  }
  for(const f of maps)inspector.labels(f);
  enclosures.render(maps,slots,enclosureKey(),!emptyAB,true);
  paint(maps,true);
  return output;
 }
 function canAdvance(){
  return dialog.open&&!document.hidden&&!pyramid.waiting()&&!search.waiting()&&!center.waiting();
 }
 function transportTick(){
  if(pyramid.visible()&&pyramid.tick()){schedule();return}
  if(pendulum.linked())pendulum.advance(stride());
  else move(step+stride(),'turn');
 }
 function updatePendulum(n,delta){
  const next=step+delta;
  readSource('pend',n,pendLimit,next);
 }
 function pausePlayers(){
  if(!timer&&!pendulum.running())return;
  pendulum.stopAll();save();
 }
 const pendulum=mountSpiralPendulum(dialog,{
  clearBottom:()=>{zeroBottom=false;pendLimit=undefined},
  ready:canAdvance,queue:queuePaint,playing:()=>!!timer,
  start:()=>setPlaying(true),stop,stride,save,update:updatePendulum
 });
 const paletteEditor=SpiralPalette.mount(view,dialog.querySelector('#sp-colors'),key+':palette',updatePalette,rowButton);
 const groups=mountSpiralGroups(dialog,enclosures);
 const nav=dialog.querySelector('#sp-groups');
 const overlayObserver=new ResizeObserver(positionOverlays);
 view.addEventListener('spiraldock',positionOverlays);
 overlayObserver.observe(header);
 overlayObserver.observe(nav);
 overlayObserver.observe(assembly.tools);
 const inspector=mountSpiralPhases(view,{side:()=>side,plane,draw:schedule,empty:()=>emptyAB,
  layout(packed){
   if(packed&&assembly.active())assembly.toggle();
   syncLevels();setPitch(0,true);
  }});
 const search=createSpiralSearch(dialog,{inspector,side:()=>side,
  phaseViewport(){
   const rect=fields[focused>0?focused:1].canvas.getBoundingClientRect();
   return [rect.width||innerWidth,rect.height||innerHeight];
  },plane,setEmpties,spiralPath,snapshot,reveal,image,draw:schedule,triangleQuery,
  triangleView:()=>triangles.only,historyVisible:()=>triangles.timeline&&!triangles.joined,
  markTriangle:(hit,cells,selected)=>triangles.mark(hit,cells,selected,bAxis.id),
  sierpinski,
  stop:pausePlayers,
  setCycle(period,edge,kind){
   cyclePeriod=period;
   readSource(kind,edge,edge*edge,0);
   save();
  },
  moveCycle:move,saveCycle:save,
  restore(state,at){
   if(state[0]==='pend'&&typeof at==='string'){
    const [k,shift]=at.split('/').map(Number);
    state[5]=k;state[4]=shift;
    // The optional limit must come before the saved square and axis tags.
    if(state[2])state.splice(8,0,state[2]);else state[2]=undefined;
   }else state[4]=at;
   open(state,true);save();
  }
 });
 const pyramid=mountSpiralPyramid(view,{
  prepare(){search.pauseFor3D()},schedule,words:search.words,
  capture(){
   const hit=inspector.selected;
   return {step,side,bits,slots,count,reflect,motion,axis:bAxis.sign,axisId:bAxis.id,hit:hit?.field?hit:null,
    source:fields[0].canvas.getAttribute('aria-label').replace('Источник · ',''),
    playing:!!timer,speed:speed.valueAsNumber,delay:speedText.textContent,stride:stride(),
    plane:hit?.field||(!view.querySelector('#sp-abcd-panel').hidden?inspector.layer:focused>=1&&focused<=4?focused:1)};
  },
  pause(){pausePlayers();schedule()},
  play(){if(!timer)setPlaying(true);schedule()},
  toggle(){play.click();schedule()},
  seek(n){pausePlayers();jump(n)},
  setMotion(value){setMotion(value);move(step,'hold');save()},
  setSpeed(n){speed.value=n;changeSpeed();schedule()},
  setStride(n){strideInput.value=n;syncStride();schedule()},
  leave(toModel){
   if(!dialog.open)return;
   if(toModel){pausePlayers();dialog.close();return}
   temporaryVolume=false;search.returnFrom3D();save();schedule();
  }
 });
 dialog.addEventListener('spiralvolume',({detail})=>{
  if(dialog.open)return;
  returnHash=location.hash;
  const n=detail.side;
  let saved;
  try{saved=JSON.parse(localStorage.getItem(key))}catch{}
  const demo=new URLSearchParams(location.search).has('find3d');
  const reuse=!demo&&Array.isArray(saved)&&Number.isSafeInteger(saved[2])&&saved[2]>0&&
   SpiralLayout.plan(saved[2],saved.includes('square=1')).side===n;
  temporaryVolume=!reuse;
  open(reuse?saved:['serp90',n,n*n,'both',0]);
  pyramid.open('volume',side===n?detail:null,true);
 });
 view.querySelector('#sp-phase-3d').onclick=view.querySelector('[data-pyramid]').onclick=()=>pyramid.open();
 const center=mountSpiralCenter(dialog,byId('sp-center-open'),{
  showDigits:()=>cellDigits,
  plane,draw:schedule,playing:()=>!!timer,toggle:()=>play.click(),step:delta=>jump(step+delta,'turn'),
  assembly:assembly.active,leaveAssembly:assembly.toggle,
  input:()=>({state:withAxis(stateOfFrame()),bAxis:bAxis.id,keepSquare,text:(zeroBottom?rows:sourceText()).join('\n')+'\n'}),
  stop:pausePlayers,
  restore(state,at,mode){const target=state.slice();target[3]=mode;target[4]=at;open(target,true);save()}
 });
 const sourceToolsObserver=new ResizeObserver(()=>{
  panes.style.setProperty('--sp-player-height',bar.offsetHeight+'px');
  if(source==='pend'&&overview&&!pitch)schedule();
 });
 for(const tool of sourceTools)sourceToolsObserver.observe(tool);
 const pixelsObserver=new ResizeObserver(entries=>{
  for(const entry of entries){
   const field=screens.find(f=>f.canvas===entry.target);
   const size=entry.devicePixelContentBoxSize?.[0];
   field.deviceWidth=size?.inlineSize;field.deviceHeight=size?.blockSize;
  }
  schedule();
 });
 for(const {canvas} of screens){
  try{pixelsObserver.observe(canvas,{box:'device-pixel-content-box'})}
  catch{pixelsObserver.observe(canvas)}
 }
 window.addEventListener('resize',schedule);
 if(direct())open();
 else if(location.hash==='#abcdef'&&new URLSearchParams(location.search).has('find3d')){
  const live=document.getElementById('sq-py-live');
  if(live&&!live.hidden)live.click();
 }
 // Передаём весь поток напрямую. Ранее записанная «Своя» остаётся отдельной.
 return (text,diagonal)=>{
  if(!text||/[^01]/.test(text))return 'Для Спирали нужны только 0 и 1. Проверьте значения ячеек.';
  if(text.length>maxBits)return 'Для Спирали допустимо до 524 288 бит. Уменьшите число рядов.';
  returnHash=location.hash;
  open([diagonal?'table-diagonal':'table-rows',1,text.length,motion,0,text]);
  save();
 };
})();
