// В ссылке хранится самостоятельная копия. Она не пишет в рабочее состояние браузера.
const kvCatalog=(()=>{
 'use strict';
 const id=s=>document.getElementById(s);
 const classic=document.documentElement.dataset.edition!=='quarters';
 const namespace=classic?'kvadrotron:classic:':'kvadrotron:';
 const storage=namespace+'catalog:v1',prefix='#kv1=';
 const dialog=id('sq-catalog'),name=id('sq-build-name'),url=id('sq-url');
 const status=id('sq-catalog-status'),list=id('sq-saved');
 // У отдельных страниц собственные начальные модели. Явная ссылка
 // на кадр или сохранённую сборку имеет приоритет.
 const {kvModel,kvOptions}=document.documentElement.dataset;
 const route=location.hash||(kvModel?'#'+kvModel:'');
 if(!location.hash&&(kvOptions||kvModel?.startsWith('spiral/'))){
  const url=new URL(location.href);
  for(const [key,value] of new URLSearchParams(kvOptions))if(!url.searchParams.has(key))url.searchParams.set(key,value);
  if(kvModel.startsWith('spiral/'))url.hash=route;
  history.replaceState(history.state,'',url);
 }
 const site=document.querySelector('link[rel=canonical]').href+(classic?'?v=336':'?v=138');
 const local=location.href.split(/[?#]/)[0];
 const home=kvModel!==undefined?new URL('index.html?v=336',location.href).href:location.protocol==='file:'||['127.0.0.1','localhost','[::1]'].includes(location.hostname)?local:site;
 id('sq-example-pyramid').href=home+'#pyramid256';
 const phases=new Map();
 for(const board of [1,2]){
  const row=id('sq-phases-'+board);
  ['снизу слева','сверху справа','снизу справа','сверху слева'].forEach((corner,step)=>{
   const hash='#phase-'+board+'-'+(step+1);
   const label=(classic?'Ромб · ':'')+'Шахматка '+board+' · Фаза '+(step+1)+' · Единица '+corner;
   phases.set(hash,{board,step,label});
   const link=document.createElement('a');
   link.href=home+hash;link.target='_blank';link.rel='noopener';
   link.setAttribute('aria-label',label);
   link.textContent=(step+1)+' '+['↙','↗','↘','↖'][step];
   row.append(link);
  });
 }
 id('sq-example-atlas').href=home+'#atlas';
 id('sq-atlas-full').href=home+'#atlas';
 id('sq-example-frames').href=home+'#frames';
 id('sq-example-rainbow').href=home+'#rainbow32';
 id('sq-example-origin').href=home+'#origin8';
 id('sq-example-alternate').href=home+'#alternate8';
 id('sq-example-text').href=home+'#text8';
 id('sq-example-xor').href=classic?'../kvadrotron-quarters/index.html?v=138#xor1':home+'#xor1';
 id('sq-example-face-bits').href=home+'#bits8';
 id('sq-example-transfer').href=home+'#transfer';
 id('sq-example-transfer8').href=home+'#transfer8';
 id('sq-example').href=home+'#iso16';
 id('sq-example-strobe').href=home+'#strobe4';
 id('sq-example-solid').href=home+'#solid4';
 id('sq-example-strips').href=home+'#strips';
 id('sq-example-branch').href=home+'#branch16';
 id('sq-example-centers').href=home+'#centers16';
 id('sq-example-cut').href=home+'#cut16';
 id('sq-example-rows').href=home+'#rows16';
 id('sq-example-down').href=home+'#down16';
 id('sq-example-mirror').href=home+'#mirror16';
 id('sq-example-maps').href=home+'#maps16';
 id('sq-example-views').href=home+'#views16';
 const shareIcon='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8 6l3-3a4.24 4.24 0 0 1 6 6l-3 3M12 14l-3 3a4.24 4.24 0 0 1-6-6l3-3M6 14l8-8"/></svg>';
 const encode=data=>{
  const bytes=new TextEncoder().encode(JSON.stringify(data));
  let text='';
  for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(text).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
 };
 function decode(text){
  if(!/^[A-Za-z0-9_-]+$/.test(text))throw Error();
  const bytes=Uint8Array.from(atob(text.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
  const state=JSON.parse(new TextDecoder().decode(bytes));
  if(typeof state?.name!=='string'||!state.build?.modelContent||!state.type||!state.palette)throw Error();
  for(const record of [state.build,state.build.locked].filter(Boolean)){
   const m=record.modelContent;
   if(!Number.isInteger(m?.rowLimit)||m.rowLimit<1||m.rowLimit>512)throw Error();
   for(const [k,v] of Object.entries(m)){
    if(v===null&&(k==='faceMask'||k==='moveNumbers'))continue;
    if(['pan2','pan3'].includes(k)){
     if(!Number.isFinite(v?.x)||!Number.isFinite(v?.y))throw Error();
    }else if(['picked','frameMasks','faceFills','scroll','mirrorMasks','visibleRows','shellHidden','tallFilter','branches','snapLine','placements','spinBasis','figureShift','originSteps'].includes(k)){
     if(!Array.isArray(v)||!v.every(Number.isFinite))throw Error();
    }else if(!['number','string','boolean'].includes(typeof v))throw Error();
   }
   for(const v of Object.values(record.privateContent?.changes??{})){
    if(typeof v!=='string'&&typeof v!=='number')throw Error();
   }
  }
  return state;
 }
 let initial=null,badLink=false;
 const classicStart={mode:'space',shape:'cross',rowLimit:4,level:0,layerMask:3,
  stepMode:'half',rule:'parity',frameMasks:[0,3,0,0,0,0,0,0,0],target:2,
  direction:'',yaw:-.42,pitch:.38,showAxes:false,faceOpacity:1,
  zoom:Math.max(1,Math.min(48,Math.floor((innerWidth-160)/8),Math.floor((innerHeight-160)/5)))};
 // В восьми масках старого файла первый размер 2×2. Сейчас начинаем с 1×1.
 const start103={...classicStart,shape:'cross103',rowLimit:256,frameMasks:[0,3,3,3,3,3,0,0,0],
  right:false,left:true,target:32,showAxes:true,yaw:-.73,pitch:.47,
  zoom:Math.max(1,Math.min(48,Math.floor((innerWidth-36)/521),Math.floor((innerHeight-144)/257)))};
 const fiveStart={...start103,mode:'grid',fiveOpen:true,zoom:innerWidth<680?13:innerWidth<1060?24:32};
 const examples=[...(classic?['#layers','#four','#four45','#fourpm','#dock35','#dock','#levels9','#premiere','#rhomb3d','#rhomb256','#compare','#abcdef','#abcdef-six','#abcdef-center','#k103','#k103-table','#k103-5','#k103-match','#k103-7']:[]),'#cross2','#table2','#direct2','#rowCross2','#units4','#even4','#cubes4','#front4','#levels4','#origin8','#alternate8','#text8','#xor1','#rainbow32','#bits8','#pyramid256',...phases.keys(),'#transfer','#transfer8','#atlas','#frames','#iso16','#strobe4','#solid4','#strips','#branch16','#cut16','#centers16','#mirror16','#maps16','#views16','#rows16','#down16'];
 const comparisonStart=classic&&(route==='#compare'||
  (!route&&!location.search&&document.documentElement.hasAttribute('data-compare')));
 const rhombStart=classic&&(route==='#rhomb4'||
  (!route&&!location.search&&document.documentElement.hasAttribute('data-rhomb')));
 const fresh=route==='#new'||(classic&&route==='#new103');
 const movesStart=classic&&['#moves4','#anti4'].includes(route);
 const premiere=classic&&route==='#premiere';
 const levels9=classic&&route==='#levels9';
 const dock=classic&&['#dock','#dock35','#four','#four45','#fourpm'].includes(route);
 const rhombSpace=dock||levels9||premiere||classic&&route==='#rhomb3d';
 const cycleStart=classic&&route==='#cycle256';
 if(cycleStart||movesStart||fresh||rhombStart||comparisonStart||examples.includes(route)){
  initial={name:'Изометрия +−−',buttons:'32',type:{face:'system',style:'full'},palette:{mode:'rainbow'},
   build:{modelContent:{mode:'space',shape:'cross',direction:'iso+--',rowLimit:16,level:0,layerMask:3,
    frameMasks:[3,0,0,0,0,0,0,0],stepMode:'half',rule:'any',showAxes:true,faceOpacity:1}}};
  if(movesStart){
   initial.name='Ходы единиц · 4 ряда';
   initial.build.modelContent={...classicStart,rule:'any',frameMasks:[3,3,0,0,0,0,0,0,0],
    allFrames:true,moveNumbers:true,walk:route==='#anti4'?'anti':'first',yaw:-.54,pitch:.36};
   initial.panels={rail:'right',build:{x:1,y:0,docked:true,closed:true}};
  }
  if(fresh){
   const old=route==='#new103';
   initial.name=old?'Квадротрон 0.103':classic?'Кватроскоп I':'Кватроскоп II';
   initial.build.modelContent={...classicStart,shape:old?'cross103':'cross',rowLimit:8,
    frameMasks:[3,3,0,0,0,0,0,0,0],target:2,rule:'any'};
  }
  if(comparisonStart){
   initial.name='Три креста · 8 рядов';
   initial.build.modelContent={...classicStart,rowLimit:8,rule:'any',target:8,
    frameMasks:[3,3,3,3,0,0,0,0,0],yaw:-.61,pitch:.54};
  }
  if(['#k103','#k103-table','#k103-5','#k103-match','#k103-7'].includes(route)){
   const small=route==='#k103-7',match=route==='#k103-match';
   const five=match||route==='#k103-5',table=five||route==='#k103-table';
   initial.name='Квадротрон 0.103 · '+(table?'Таблица':'Крест')+' · '+(small?7:256);
   initial.build.modelContent=small?{...start103,rowLimit:7,frameMasks:classicStart.frameMasks,target:2,zoom:classicStart.zoom}
    :{...start103,mode:table?'grid':'space'};
   if(five)initial.build.modelContent={...fiveStart};
   if(match){
    initial.name='Квадротрон 0.103 · Соответствие битов и кубиков';
    Object.assign(initial.build.modelContent,{allFrames:true,frameStep:0,target:4,
     frameMasks:[3,3,3,0,0,0,0,0,0],zoom:innerWidth>=1080?48:fiveStart.zoom});
   }
   initial.panels={rail:'right',build:{x:1,y:0,docked:true,closed:true}};
   if(five)initial.panels.levels={x:1,y:0,docked:true,closed:true};
  }
  if(route==='#abcdef-center'){
   const q=new URLSearchParams(location.search),pieces=q.get('pieces')||'ABCDEF';
   const mask=/^[A-F]+$/.test(pieces)?[...pieces].reduce((m,c)=>m|1<<'ABCDEF'.indexOf(c),0):63;
   const menger=q.get('menger')==='1',even=!menger&&q.get('even')==='1';
   initial.name='ABCDEF · Из центра'+(menger?' · 3×3':even?' · Чётный':'');
   initial.build.modelContent={...classicStart,shape:'center',shellEven:even,shellMenger:menger,shellOutline:q.get('outline')==='1',shellHoles:q.get('holes')==='1',shellContacts:q.get('contacts')==='1',shellOuter:q.get('outer')==='1',shellRadius:Number(q.get('radius')??4),shellMask:mask,
    shellSlice:['1','X','Y','Z'].includes(q.get('slice')),shellAxis:q.get('slice'),shellOffset:q.has('offset')?Number(q.get('offset')):undefined,
    shellCut:q.get('cut')||(q.has('slice')&&(q.get('slice')==='1'||Number(q.get('v')??300)<300)?'eq':'gt'),
    shellCorners:q.get('corners')||'',shellCommon:q.get('common')||'',shellHidden:(q.get('hide')||'').split('.').filter(s=>/^\d+$/.test(s)).map(Number)};
   initial.panels={rail:'right',build:{x:1,y:0,docked:true,closed:true}};
  }
  if(route==='#abcdef'||route==='#abcdef-six'){
   const six=route==='#abcdef-six',params=new URLSearchParams(location.search);
   const rows=Number(params.get('rows')),letters=params.get('pieces')||'ABCDEF';
   const abcMask=/^[A-F]+$/.test(letters)?[...letters].reduce((mask,c)=>mask|(1<<'ABCDEF'.indexOf(c)),0):63;
   initial.name=six?'ABCDEF · Шесть направлений':'ABCDEF · Пирамида';
   initial.build.modelContent={...classicStart,shape:six?'six':'pyramid6',direction:params.get('path')==='1'?'':'iso+-+',abcMask,
    numberPath:params.get('path')==='1',pathBits:params.get('bits')||'',
    rowLimit:Number.isInteger(rows)&&rows>0&&rows<=64?rows:7};
   const boards=params.get('boards');
   if(!six&&/^[0-4]$/.test(params.get('bSides'))){
    initial.build.modelContent.faceMask=(2<<Number(params.get('bSides')))-1|(params.get('bTop')==='1'?32:0);
    Object.assign(initial.build.modelContent,{direction:'',yaw:-.57,pitch:.37});
   }
   if(!six&&['4','16'].includes(boards))
    initial.build.modelContent.cornerBoards={scope:boards==='4'?'between':'between16',choice:params.get('board'),common:params.get('common')};
   if(!six&&(initial.build.modelContent.cornerBoards||['between','between16'].includes(params.get('active3d'))))
    Object.assign(initial.build.modelContent,{direction:'',yaw:Math.PI+.25,pitch:.9});
   initial.panels={rail:'right',build:{x:1,y:0,docked:true,closed:true}};
  }
  if(['#units4','#even4','#cubes4','#front4','#levels4'].includes(route)){
   const mode=['#cubes4','#levels4'].includes(route)?'space':route==='#front4'?'front':'grid';
   initial.name=mode==='grid'?'Единицы в рамках 2×2':'3D из таблицы · 4 ряда';
   Object.assign(initial.build.modelContent,{mode,shape:'single',direction:'',yaw:-.5,pitch:.28,rowLimit:4,layerMask:route==='#even4'?2:3,
    frameMasks:[3,0,0,0,0,0,0,0,0],target:1,showAxes:false,faceBits:true,
    zoom:Math.max(1,Math.min(48,Math.floor((innerWidth-160)/8),Math.floor((innerHeight-160)/5))),
    hideLeft:true,left:false,right:false,rule:'parity'});
   if(route==='#levels4'){
    initial.name='3D из таблицы · уровни 1, 2 и 4';
    Object.assign(initial.build.modelContent,{frameMasks:[3,3,3,0,0,0,0,0,0],target:4,rule:'any'});
   }
   initial.panels={rail:'right',build:{x:1,y:0,docked:true,closed:true}};
  }
  if(route==='#layers'){
   initial.name='Полосы';
   initial.build.modelContent={...classicStart,shape:'layers',mode:'top'};
   initial.panels={rail:'right',build:{x:1,y:0,docked:true,closed:true}};
  }
  if(['#cross2','#table2','#direct2'].includes(route)){
   initial.name=({'#cross2':'Крест','#table2':'Таблица','#direct2':'3D из таблицы'})[route]+' · Уровень 2';
   initial.build.modelContent={...classicStart,mode:route==='#table2'?'grid':'space',
    shape:route==='#cross2'?'cross':'single'};
   initial.panels={rail:'right',build:{x:1,y:0,docked:true,closed:true}};
  }
  if(route==='#rowCross2'){
   initial.name='Уровень 2 · Крест сверху по рядам · X и Z';
   initial.build.modelContent={...classicStart,mode:'grid',shape:'cross',rowLimit:6,rule:'any',
    zoom:Math.max(1,Math.min(64,Math.floor((innerWidth-160)/21),Math.floor((innerHeight-160)/7)))};
   initial.panels={rail:'right',build:{x:1,y:0,docked:true,closed:true}};
  }
  if(route==='#rainbow32'){
   initial.name='Радуга · 32 ряда · Равные шаги';
   Object.assign(initial.build.modelContent,{rowLimit:32,frameMasks:[3,3,3,3,3,3,0,0,0],target:32,faceBits:true,
    showAxes:false,steppedSpin:true,subdivisions:12,degreesPerSecond:90});
   initial.panels={rail:'right',build:{x:1,y:0,docked:true,closed:true}};
  }
  if(['#bits8','#xor1','#alternate8','#text8','#origin8'].includes(route)){
   initial.name='3D · Цифры на гранях 1×1 · 8 рядов';
   Object.assign(initial.build.modelContent,{rowLimit:8,frameMasks:[3,0,0,0,0,0,0,0,0],target:1,faceBits:true,showAxes:false});
   initial.panels={rail:'right',build:{x:1,y:0,docked:true,closed:true}};
  }
  if(route==='#origin8'){
   initial.name='Вид сверху · Начало осей в первом ряду';
   Object.assign(initial.build.modelContent,{mode:'top',showAxes:true,frameRange:8,allFrames:true});
  }
  if(route==='#text8'||route==='#alternate8'){
   initial.name='Текст · Восемь рядов и проверка цикла';
   Object.assign(initial.build.modelContent,{mode:'front',frameRange:8,magnify:.58});
  }
  if(route==='#alternate8'){
   initial.name='Шахматки по очереди · Восемь шагов';
   Object.assign(initial.build.modelContent,{walk:'alternate',allFrames:true});
  }
  if(route==='#xor1'){
   initial.name='Крест · Первый ряд · XOR';
   Object.assign(initial.build.modelContent,{rowLimit:1,allFrames:true,frameStep:2,frameRange:4,magnify:.72});
  }
  const phase=phases.get(rhombSpace?'#phase-1-2':route);
  const rhombTable=classic&&(!!phase||route==='#rhomb256'||cycleStart);
  if(phase||route==='#pyramid256'||rhombTable){
   initial.name=phase?.label??((rhombTable?'Ромб':'Пирамида')+' · 256 рядов · Проекции девяти уровней');
   // На второй шахматке первая полная рамка 256 начинается на 129-м ряду.
   // Для сравнения сохраняем одинаковый размер поля во всех восьми примерах.
   Object.assign(initial.build.modelContent,{mode:'grid',zoom:1,hideLeft:true,showAxes:false,
    left:false,right:false,frameMasks:Array(9).fill(3),target:256,layerMask:phase?.board??1,
    tableRhomb:rhombTable,rowLimit:phase?384:256,rule:phase?'any':'parity',solidBits:!!phase,allFrames:!!phase,frameStep:phase?.step??0});
   if(rhombTable)Object.assign(initial.build.modelContent,{shape:'single',direction:'',yaw:-.42,pitch:.24});
   if(rhombSpace){
    initial.name='Ромб в 3D · 384 + 383 ряда · Шахматка 1';
    Object.assign(initial.build.modelContent,{mode:'space',frameRange:4,walk:'together'});
   }
   if(premiere||levels9||dock)initial.build.modelContent.frameStep=0;
   if(cycleStart){
    initial.name='Ромб · Цикл таблицы · 256 рядов';
    Object.assign(initial.build.modelContent,{allFrames:true,frameStep:3,frameRange:4,walk:'together',
     zoom:1,zx:256,zy:0});
   }
   initial.panels={levels:{x:1,y:0,docked:true,closed:true},scale:{x:1,y:1,hidden:true}};
  }
  if(route==='#transfer'||route==='#transfer8'){
   const frameRange=route==='#transfer8'?8:4;
   initial.name=frameRange===8?'Кадропуск · Два прохода':'Кадропуск · Четыре положения единицы';
   const zoom=Math.max(2,Math.min(64,Math.floor((innerWidth-56)/5),Math.floor((innerHeight-200)/5)));
   Object.assign(initial.build.modelContent,{mode:'grid',shape:'layers',zoom,rowLimit:4,allFrames:true,frameRange,
    hideLeft:true,left:false,right:false,frameMasks:[0,0,1,0,0,0,0,0,0],target:4,showAxes:false});
  }
  if(route==='#atlas'||route==='#frames'){
   const atlas=route==='#atlas';
   initial.name=atlas?'Карта рамок 1–256':'Кадропуск · Все уровни';
   const zoom=innerWidth>=1200&&innerHeight>=800?2:1;
   Object.assign(initial.build.modelContent,{mode:'grid',zoom,rowLimit:256,solidBits:true,allFrames:true,
    fold:atlas,frameMasks:Array(9).fill(3),target:256,showAxes:false});
   if(atlas)initial.build.gallery={mapKind:'atlas',mapLayout:'all'};
  }
  if(route==='#maps16'||route==='#views16'){
   const views=route==='#views16';
   initial.name=views?'Ракурсы · 16 рядов':'Уровни · 16 рядов';
   Object.assign(initial.build.modelContent,{fold:true,frameMasks:views?[3,0,0,0,0,0,0,0]:[0,3,0,0,0,0,0,0]});
   initial.build.gallery={mapKind:views?'views':'levels',mapLayout:'many',
    selections:{levels:[2,4,8,16],views:['front','top','side','iso+--']},
    focusMap:{levels:4,views:'iso+--'}};
  }
  if(route==='#strobe4'||route==='#solid4'){
   initial.name='Кадропускатор · 4×4';
   Object.assign(initial.build.modelContent,{direction:'iso+-+',frameMasks:[0,0,3,0,0,0,0,0,0],target:4,showAxes:false});
   if(route==='#solid4'){
    initial.name='Кадропуск · только единицы';
    const zoom=Math.max(2,Math.min(24,Math.floor((innerWidth-76)/41),Math.floor((innerHeight-180)/17)));
    Object.assign(initial.build.modelContent,{mode:'grid',solidBits:true,zoom,rule:'parity'});
   }
  }
  if(route==='#strips'){
   initial.name='Таблица · виды сверху и справа';
   const zoom=Math.max(2,Math.min(20,Math.floor((innerWidth-48)/55),Math.floor((innerHeight-160)/26)));
   Object.assign(initial.build.modelContent,{mode:'grid',zoom,rowLimit:32,visibleRows:Array.from({length:18},(_,i)=>i+1),
    frameMasks:[0,0,3,3,3,3,0,0,0],target:32,rule:'parity',right:false});
  }
  if(route==='#branch16'){
   initial.name='Пирамида от куба · X+';
   Object.assign(initial.build.modelContent,{direction:'iso+-+',branchLength:7,branches:[10,5,0,0,1,2,7,13,13]});
  }
  if(route==='#centers16'){
   initial.name='Центры кубиков';
   Object.assign(initial.build.modelContent,{marksOnly:true,frameMasks:[0,3,3,0,0,0,0,0,0]});
  }
  if(route==='#cut16'){
   initial.name='Сечение · уровни 1 и 4';
   Object.assign(initial.build.modelContent,{cutOn:true,cutName:'X=Z',cutShift:1,frameMasks:[3,0,3,0,0,0,0,0,0]});
  }
  if(route==='#rows16'){
   initial.name='Ряды 4–8 из 16';
   initial.build.modelContent.visibleRows=[4,5,6,7,8];
  }
  if(rhombStart){
   initial.name='Ромб · Цвета верхней половины';
   initial.build.modelContent={...classicStart,rule:'any',frameMasks:[3,3,0,0,0,0,0,0,0],
    growDown:true,growSingle:false,yaw:-.10,pitch:.035};
   initial.panels={rail:'right',build:{x:1,y:0,docked:true,closed:true}};
  }
  if(route==='#down16'){
   initial.name='Достройка вниз · 16 рядов';
   Object.assign(initial.build.modelContent,{growDown:true,direction:'xz++'});
  }
  if(route==='#mirror16'){
   initial.name='Достройка и отражение · 16 рядов';
   Object.assign(initial.build.modelContent,{growDown:true,reflect:true,planeName:'YZ',planeEdge:1,
    mirrorMasks:[3,0,0,0,0,0,0,0],direction:'xz++'});
  }
  // Примеры таблицы открываются в прямом 3D. Для демонстраций креста
  // и разнесённых слоёв сохранены их собственные режимы.
  const model=initial.build.modelContent;
  if((model.mode==='grid'&&model.shape==='cross')||route==='#bits8')model.shape='single';
 }else if(location.hash.startsWith(prefix)){
  try{initial=decode(location.hash.slice(prefix.length))}catch{badLink=true}
 }
 // При F5 продолжить работу именно этой вкладки, включая пример из ссылки.
 const resumeKey=namespace+'reload',openedURL=location.href;
 let resume=null;
 try{
  const record=JSON.parse(sessionStorage.getItem(resumeKey));
  sessionStorage.removeItem(resumeKey);
  if(!premiere&&performance.getEntriesByType('navigation')[0]?.type==='reload'&&record?.url===location.href&&record.state?.build)
   resume=record.state;
 }catch{}
 const api={classic,comparisonStart,premiere,levels9,dock,rhombSpace,classicStart:document.documentElement.hasAttribute('data-start103')?fiveStart:classicStart,namespace,initial,resume,start:resume??initial,positions:{}};
 // В отдельной вкладке произвольный размер занимает место следующей степени двойки.
 function levelsFor(n){
  const levels=[1,2,4,8,16,32,64,128,256];
  if(Number.isInteger(n)&&n>=1&&n<=256)levels[levels.findIndex(s=>s>=n)]=n;
  return levels;
 }
 api.levels=levelsFor(api.start?.build.modelContent.atlasSize);
 api.frameLink=(n,frameStep)=>{
  const data=capture(),m=data.build.modelContent;
  data.name='Рамка '+n+'×'+n;
  Object.assign(m,{mode:'grid',fold:false,overview:false,atlasSize:n,target:n,allFrames:true,frameStep,solidBits:true,
   frameMasks:levelsFor(n).map(s=>s===n?3:0),zoom:1,zx:m.rowLimit,zy:0,pan2:{x:0,y:0,left:0},
   marksOnly:false,markMask:0,viewLocked:false,reflect:false,tableRhomb:false,growDown:false,cutOn:false,branches:[],placements:[],figureShift:[0,0,0],originSteps:[0,0,0]});
  return home+prefix+encode(data);
 };
 function entries(){
  const saved=JSON.parse(localStorage.getItem(storage)||'[]');
  if(!Array.isArray(saved))throw Error();
  return saved;
 }
 function capture(){
  const build=api.build(),m=build.modelContent;
  const label=name.value.trim()||((m.shape==='center'?'Из центра · '+(m.shellMenger?'3×3':m.shellEven?'Чётный':'Нечётный')+' · шаг '+m.shellRadius:'Построение · '+m.rowLimit+' ряд.')+' · '+new Date().toLocaleString('ru-RU'));
  return {name:label,build,type:kvFonts.snapshot(),palette:kvPalette.snapshot(),
    buttons:id('sq-buttons').value,panels:api.positions};
 }
 window.addEventListener('pagehide',()=>{
  if(!api.build||premiere)return;
  try{
   const state=capture();
   state.partsOpen=id('sq-parts-toggle').getAttribute('aria-expanded')==='true'&&!id('sq-parts').hasAttribute('data-preview');
   state.settingsOpen=!id('sq-settings').hidden&&!id('sq-settings').hasAttribute('data-preview');
   sessionStorage.setItem(resumeKey,JSON.stringify({url:openedURL,state}));
  }catch{}
 });
 // Миниатюра остаётся в этом браузере, ссылка содержит только параметры.
 function preview(){
  const src=document.querySelector('#sq-result:not([hidden]) #sq-map-stage article[data-current] canvas, #sq-result:not([hidden]) #sq-map-stage>canvas')||
   document.querySelector('#sq-space:not([hidden]) canvas, #sq-zoom:not([hidden]) canvas');
  if(!src?.width||!src.height||!id('sq-overview').hidden)return;
  try{
   const thumb=document.createElement('canvas');thumb.width=128;thumb.height=96;
   const ctx=thumb.getContext('2d'),ratio=Math.min(128/src.width,96/src.height);
   ctx.fillStyle=kvPalette.field;ctx.fillRect(0,0,128,96);
   const w=src.width*ratio,h=src.height*ratio;
   ctx.drawImage(src,(128-w)/2,(96-h)/2,w,h);
   return thumb.toDataURL('image/webp',.78);
  }catch{return}
 }
 function message(text){url.hidden=true;status.textContent=text}
 async function copy(code){
  const link=site+prefix+code;
  try{
   await navigator.clipboard.writeText(link);
   message('Ссылка скопирована');
  }catch{
   message('Скопируйте выделенную ссылку');
   url.hidden=false;url.value=link;url.focus();url.select();
  }
 }
 function tool(title,action){
  const button=document.createElement('button');
  button.type='button';button.setAttribute('aria-label',title);
  button.onclick=action;return button;
 }
 function draw(){
  list.replaceChildren();
  try{
   const saved=entries();
   if(!saved.length)message('Введите название и нажмите + для сохранения.');
   for(const entry of saved){
    const row=document.createElement('article'),a=document.createElement('a'),meta=document.createElement('small');
    a.textContent=entry.name;a.href=home+prefix+entry.code;
    a.title='Открыть в новой вкладке';a.target='_blank';a.rel='noopener';
    meta.textContent=new Date(entry.date).toLocaleString('ru-RU')+' · '+(Number.isInteger(entry.radius)?(entry.menger?'3×3 · ':entry.even?'Чётный · ':'')+'шаг '+entry.radius:entry.rows+' ряд.');
    a.append(meta);
    const share=tool('Скопировать ссылку · '+entry.name,()=>copy(entry.code));
    share.innerHTML=shareIcon;
    const remove=tool('Удалить из каталога · '+entry.name,()=>{
     if(!remove.dataset.confirm){
      remove.dataset.confirm='1';remove.textContent='✓';
      message('Нажмите ✓ для удаления «'+entry.name+'»');
      setTimeout(()=>{delete remove.dataset.confirm;remove.textContent='×'},4000);return;
     }
     try{
      localStorage.setItem(storage,JSON.stringify(entries().filter(e=>e.date!==entry.date)));
      draw();message('Удалено из каталога');
     }catch{message('Не удалось удалить запись.')}
    });
    remove.className='remove';remove.textContent='×';
    if(/^data:image\/(webp|png);base64,/.test(entry.thumb)){
     const img=new Image();img.alt='';img.src=entry.thumb;row.append(img);
    }
    row.append(a,share,remove);list.append(row);
   }
  }catch{message('Каталог недоступен. Можно скопировать ссылку на текущее поле.')}
 }
 function storeEntry(data,thumb){
  const saved=entries();
  const m=data.build.modelContent;
  saved.unshift({name:data.name,rows:m.rowLimit,even:m.shape==='center'&&m.shellEven,menger:m.shape==='center'&&m.shellMenger,radius:m.shape==='center'?m.shellRadius:undefined,date:Date.now(),code:encode(data),thumb});
  localStorage.setItem(storage,JSON.stringify(saved));
 }
 api.savePart=(label,build,thumb)=>storeEntry({...capture(),name:label,build},thumb);
 id('sq-store').onsubmit=e=>{
  e.preventDefault();
  try{
   const data=capture();
   storeEntry(data,preview());
   name.value='';draw();message('Сохранено · '+data.name);
  }catch{message('Сохранить не удалось. Проверьте место в браузере или скопируйте ссылку.')}
 };
 id('sq-share').innerHTML=shareIcon;
 id('sq-share').onclick=()=>copy(encode(capture()));
 if(id('sq-copy-frame')){
  id('sq-copy-frame').innerHTML=shareIcon;
  id('sq-copy-frame').onclick=()=>{
   id('sq-library').click();
   id('sq-share').click();
  };
 }
 id('sq-dismiss').onclick=()=>dialog.close();
 // Подложка модального окна и его внутренние отступы имеют одну цель события.
 function onBackdrop(e){
  if(e.target!==dialog)return false;
  const box=dialog.getBoundingClientRect();
  return e.clientX<box.left||e.clientX>=box.right||e.clientY<box.top||e.clientY>=box.bottom;
 }
 let startedOutside=false;
 dialog.addEventListener('pointerdown',e=>{
  startedOutside=e.isPrimary&&e.button===0&&onBackdrop(e);
 },true);
 dialog.addEventListener('pointercancel',()=>{startedOutside=false});
 dialog.addEventListener('click',e=>{
  const dismiss=startedOutside&&onBackdrop(e);
  startedOutside=false;
  if(dismiss)dialog.close();
 });
 id('sq-return').href=home;id('sq-return').hidden=!initial&&!badLink;
 if(initial)name.value=initial.name;
 id('sq-library').onclick=()=>{
  message('');draw();dialog.showModal();
 };
 if(badLink)window.addEventListener('load',()=>{
  id('sq-library').click();message('Ссылка повреждена. Открыто ваше рабочее поле.');
 });
 // Ссылка может измениться без загрузки документа, если её вставили в адресную строку.
 window.addEventListener('hashchange',e=>{
  if([location.hash,new URL(e.oldURL).hash].some(h=>h.startsWith(prefix)||examples.includes(h)||['#new','#new103','#rhomb4','#moves4','#anti4','#cycle256'].includes(h)))location.reload();
 });
 return api;
})();
