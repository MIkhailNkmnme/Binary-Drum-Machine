kvCatalog.mountPyramidSearch=function(host,model,redraw,commit){
 'use strict';
 const get=id=>host.querySelector('#sq-py-'+id);
 const toggle=get('toggle'),bar=get('bar'),words=get('words'),run=get('run'),status=get('status');
 function select(id,title,values,before){
  const el=document.createElement('select');el.id='sq-py-'+id;el.setAttribute('aria-label',title);el.title=title;
  for(const [value,name] of values)el.add(new Option(name,value));
  before.before(el);
 }
 select('scope','Выберите части пирамиды',[
  ['parts','A–F отдельно'],['between','Между · 4'],['between16','Углы · 4 × 4'],['shared','Общие 3D'],['CD','Только C∩D'],['EF','Только E∩F'],
  ...[...'ABCDEF'].map(c=>[c,'Часть '+c]),['volume','Весь объём']],run);
 select('phase','Фазы по чётности столбца и ряда основания',[
  ['0','Все фазы'],['each','1–4 отдельно'],...[1,2,3,4].map(f=>[f,'Фаза '+f])],run);
 select('dir','Направления в обе стороны',[
  ['all','26 направлений'],...['X','Y','Z','XY','XZ','YZ','XYZ'].map(d=>[d,d.length===1?'Ось '+d:'Диаг. '+d])],run);
 select('log','Выделить найденную строку',[],get('period'));
 const period=get('period'),pause=get('pause'),detail=get('detail'),log=get('log');
 const scope=get('scope'),phase=get('phase'),dir=get('dir');
 const url=new URLSearchParams(location.search),direct=url.get('active3d');
 const key=kvCatalog.namespace+'pyramid-search:v1';
 const workerURL=host.ownerDocument.getElementById('sq-py-engine').src;
 let enabled=!!direct,worker=null,job=null,selection=null,timer=0,modelKey='';
 let preset='serp90',currentHeight=0;
 const label=hit=>hit.vertex?.name||(hit.part?hit.part.split('').join('∩'):'Объём');
 const corners=()=>PyramidSearch.corners(scope.value);
 const defaults=()=>KvSearchSource.sierpinski(preset,Math.min(64,currentHeight)).join('\n');
 function remember(){
  try{sessionStorage.setItem(key,JSON.stringify({scope:scope.value,phase:phase.value,dir:dir.value,
   preset,text:preset?null:words.value,pause:pause.getAttribute('aria-pressed')==='true'}))}catch{}
 }
 const pressed=(el,v)=>el.setAttribute('aria-pressed',String(v));
 function restore(){
  let saved={};
  try{saved=JSON.parse(sessionStorage.getItem(key))||{}}catch{}
  if(direct&&url.get('serp3d')==='90')saved={};
  for(const [el,value] of [[scope,direct||saved.scope],[phase,url.get('phase3d')||saved.phase],[dir,saved.dir]]){
   if([...el.options].some(o=>o.value===value))el.value=value;
  }
  if(saved.preset==='serp')preset='serp';
  if(saved.text!=null){words.value=saved.text;preset=''}
  pressed(pause,saved.pause!==false);
 }
 restore();
 // Быстрый просмотр в самой пирамиде. A–F остаются фильтром исходных кубиков.
 const boards=get('boards'),buttons=get('corners'),four=get('four'),sixteen=get('sixteen');
 const originalCount=host.querySelector('#sq-abcdef-count'),pathToggle=host.querySelector('#sq-path-toggle');
 const colors=['#58dcff','#ff92ac','#80edbc','#c9a3ff','#ffac6d','#8dacf9','#cbef65','#f796fc',
  '#4ce6dd','#ff8070','#b2d4ff','#d4ba90','#89e971','#fc91cc','#9fc7bf','#d8d9f7'];
 const overlaps=['#ff713d','#93a3ff','#19e5ad','#fd68bc','#bbe33c','#d69cff','#ffeaa2',
  '#6bdefc','#ef9494','#a9c9d9','#e287ff','#82f577','#ffb9d0','#e1efd1'];
 const gold='#ffcd65',legend=get('legend');
 const overview=boards.querySelector('[data-board=""]'),any=boards.querySelector('[data-board=common]'),
  every=boards.querySelector('[data-board=all]');
 let boardScope='',roots=[],cached=null,previousScope=scope.value;
 let selected=[],choice='',common='';
 function syncBoards(){
  four.hidden=sixteen.hidden=get('live').hidden=toggle.hidden;
  boards.hidden=toggle.hidden||!boardScope;
  originalCount.hidden=pathToggle.hidden=!boards.hidden;
  const label=boards.hidden?'Все фазы':'Любая чётность';
  if(phase.options[0].text!==label)phase.options[0].text=label;
  pressed(four,boardScope==='between');pressed(sixteen,boardScope==='between16');
  pressed(overview,!choice);pressed(any,common==='any');pressed(every,common==='all');
  any.disabled=selected.length<2;
  any.textContent=selected.length>2?'Общие ≥2':'Общие';
  every.hidden=selected.length<3;
  for(const btn of buttons.children)pressed(btn,!!choice&&selected.some(v=>v.name===btn.dataset.board));
 }
 function setBoards(kind,pick='',filter=''){
  if(kind!==boardScope){
   if(!boardScope)previousScope=scope.value;
   boardScope=kind;
   roots=PyramidSearch.corners(kind);
   buttons.replaceChildren();
   for(const [i,v] of roots.entries()){
    const b=document.createElement('button');
    b.type='button';b.textContent=b.dataset.board=v.name;
    v.color=colors[i];
    b.style.setProperty('--c',v.color);
    b.title='Включить или убрать '+v.name+' · Центр ('+[v.X,v.Y,v.Z].join(', ')+')';
    buttons.append(b);
   }
  }
  ({selected,choice,common}=PyramidSearch.boardSelection(roots,pick,filter));
  scope.value=kind||previousScope;
  cached=null;legend.replaceChildren();syncBoards();clear();
 }
 function choose(kind,pick,filter){
  setBoards(kind,pick,filter);remember();commit();
 }
 four.onclick=()=>choose(boardScope==='between'?'':'between');
 sixteen.onclick=()=>choose(boardScope==='between16'?'':'between16');
 get('close').onclick=()=>choose('');
 overview.onclick=()=>choose(boardScope);
 any.onclick=()=>choose(boardScope,choice,common==='any'?'':'any');
 every.onclick=()=>choose(boardScope,choice,common==='all'?'':'all');
 buttons.onclick=e=>{
  const b=e.target.closest('[data-board]');
  if(!b)return;
  const names=new Set(choice?choice.split(','):[]);
  if(!names.delete(b.dataset.board))names.add(b.dataset.board);
  choose(boardScope,[...names].join(','),common);
 };
 function restoreBoards({cornerBoards}){
  const kind=cornerBoards?.scope;
  if(kind==='between'||kind==='between16')setBoards(kind,cornerBoards.choice,cornerBoards.common);
  else if(boardScope)setBoards('');
 }
 function snapshot(){
  return boardScope?{cornerBoards:{scope:boardScope,choice,common}}:{};
 }
 // Up to four boards give at most ten partial intersections. For larger sets,
 // group by multiplicity so that the legend stays readable even with 16 phases.
 function intersection(bits){
  const names=selected.filter((v,i)=>bits&(1<<i)).map(v=>v.name);
  if(names.length===selected.length)return {label:'У всех',color:gold};
  if(selected.length>4)return {label:'×'+names.length,color:overlaps[names.length-2]};
  const index=[3,5,6,9,10,12,7,11,13,14].indexOf(bits);
  return {label:names.join('∩'),color:overlaps[index]};
 }
 function boardView(layer){
  if(cached?.layer===layer)return cached.view;
  const {include}=model(),cubes=[],inks=new Map(),labels=new Map();
  const anchored=layer.cubes.some(d=>d.y===roots[0].y&&d.members==='A'&&include(d));
  if(anchored)for(const d of layer.cubes){
   if(!include(d))continue;
   const bits=PyramidSearch.boardMask(selected,d.x,d.y,d.z);
   if(!PyramidSearch.matchesBoards(bits,selected.length,common))continue;
   const shared=!!(bits&(bits-1));
   if(shared&&!inks.has(bits)){
    const {label,color}=intersection(bits);
    inks.set(bits,color);labels.set(label,color);
   }
   const tint=shared?inks.get(bits):selected[31-Math.clz32(bits)].color;
   cubes.push({...d,shared,tint});
  }
  legend.replaceChildren();
  for(const [label,color] of labels){
   const tag=document.createElement('span');
   tag.textContent=label;tag.style.color=color;
   if(label.startsWith('×'))tag.title='Число выбранных шахматок с этой ячейкой';
   legend.append(tag);
  }
  const view={...layer,cubes};
  cached={layer,view,anchored};
  return view;
 }
 function empty(){
  if(currentHeight<roots[0].y+2)return 'Нужно рядов от '+(roots[0].y+2);
  if(!cached?.anchored)return 'Включите A и ряд '+(roots[0].y+1);
  if(common)return 'В выбранных рядах нет таких общих ячеек';
  return 'Нет кубиков в выборе · Проверьте A–F и ряды';
 }
 function targetName(){
  const group=!choice?'Все':selected.length===1?choice:'Выбрано '+selected.length;
  return group+(common==='all'?' · У всех':common?' · Общие':'');
 }
 function summary(n,shared){
  legend.hidden=!n;
  const text=targetName()+' · Кубиков '+n+(!common&&selected.length>1?' · Из них общих '+shared:'');
  const caption=selected.length===1?text+' · Нажмите ещё одну шахматку':text;
  if(get('summary').textContent!==caption)get('summary').textContent=caption;
 }
 function info(text){status.textContent=text}
 function halt(){
  clearTimeout(timer);timer=0;
  worker?.terminate();worker=null;pressed(run,false);
  run.textContent=job&&!job.done?'Продолжить':'АктивПоиск';run.title=job&&!job.done?'Продолжить с текущей строки':'Начать с 010';
 }
 function countBits(){
  const rows=words.value.split(/\r?\n/).map(s=>s.replace(/\s/g,'')).filter(Boolean),n=rows.join('').length;
  get('count').textContent='Строк '+rows.length+' · Бит '+n+' · С 010 — '+(n+3);
 }
 function clear(){
  const refresh=!!selection;
  job=null;halt();selection=null;log.replaceChildren(new Option('Находки',''));log.disabled=true;
  detail.textContent='';period.value='010';run.title='Начать поиск с цикла 010';
  if(refresh)redraw();
  const roots=corners();
  const target=boardScope?targetName():'Центров между битами · '+roots.length;
  info(!roots.length?'Спираль от A по поверхности · Затем от B внутри':
   currentHeight<roots[0].y+2?'Для поиска нужно рядов от '+(roots[0].y+2):
   target+' · Первый квадрат под точкой 2 × 2');
 }
 function sync(visible,height,identity){
  currentHeight=height;
  toggle.hidden=!visible;bar.hidden=!visible||!enabled;
  pressed(toggle,!bar.hidden);syncBoards();
  if(identity!==modelKey){
   modelKey=identity;cached=null;clear();
   if(preset)words.value=defaults();
   countBits();
  }else if(bar.hidden&&worker){halt();info('Пауза')}
 }
 function openBits(find){
  const {height,cubes,include}=model();
  const regions=boardScope?selected:find?corners():[];
  const anchored=!regions.length||cubes.some(d=>d.y===regions[0].y&&d.members==='A'&&include(d));
  const visible=boardScope?boardView({cubes}).cubes:cubes.filter(d=>include(d)&&
   (!regions.length||anchored&&PyramidSearch.boardMask(regions,d.x,d.y,d.z)));
  if(!visible.length){info(boardScope?empty():'Включите шахматку и ряд');return}
  if(worker){halt();info('Пауза для 3D')}
  const side=2*height-1,r=height-1;
  // Keep the original coordinates. A visibility mask never renumbers bits.
  const mask=new Uint8Array(height*side*side);
  const parts=['','A','B','C','D','E','F','CD','EF'];
  for(const {x,y,z,members} of visible)mask[y*side*side+(z+r)*side+x+r]=parts.indexOf(members);
  const label=boardScope?targetName():'ABCDEF';
  document.getElementById('spiral').dispatchEvent(new CustomEvent('spiralvolume',
   {detail:{side,mask,parts,label,count:visible.length,roots:regions,
    text:words.value,phase:phase.value,dir:dir.value,find,
    separate:!boardScope&&scope.value==='parts'&&find,
    region:!boardScope&&find?scope.value:''}}));
 }
 get('live').onclick=()=>openBits(false);
 get('frames').onclick=()=>openBits(true);
 toggle.onclick=()=>{
  enabled=!enabled;bar.hidden=!enabled;pressed(toggle,enabled);
  if(!enabled&&worker){halt();info('Пауза')}
  redraw();
 };
 scope.onchange=()=>{
  if(boardScope){previousScope=scope.value;choose('')}
  else{clear();remember();redraw()}
 };
 for(const el of [phase,dir])el.onchange=()=>{clear();remember();redraw()};
 function edit(kind){
  preset=kind;
  if(preset)words.value=defaults();
  clear();countBits();remember();
 }
 words.oninput=()=>edit('');
 get('compact').onclick=()=>edit('serp');
 get('preset').onclick=()=>edit('serp90');
 get('import').onclick=()=>{
  let text=host.ownerDocument.querySelector('#sp-words')?.value;
  try{text=JSON.parse(localStorage.getItem('kvadrotron:spiral:search:v1'))?.text??text}catch{}
  if(!text){info('Список Спирали пуст');return}
  words.value=text;words.oninput();
 };
 get('reset').onclick=clear;
 bar.onkeydown=e=>e.stopPropagation();
 pause.onclick=()=>{pressed(pause,pause.getAttribute('aria-pressed')!=='true');remember()};
 period.onclick=()=>period.select();
 const code=(x,y,z)=>y*16384+(z+63)*128+x+63;
 function show(i){
  const hit=job.hits[i],word=job.rows[i];
  log.value=String(i);
  const points=hit.cells.map(v=>'('+v.join(', ')+')');
  const text='№'+(i+1)+' · '+label(hit)+(hit.phase?' · Фаза '+hit.phase:'')+' · Сдвиг '+hit.shift+' · '+word;
  const v=hit.vertex;
  detail.textContent=text+(v?' · Центр ('+[v.X,v.Y,v.Z].join(', ')+')':'')+' · XYZ '+points[0]+(points.length>1?' → '+points.at(-1):'');
  detail.title=points.map((p,j)=>p+' = '+word[j]).join('\n');
  selection=new Map(hit.cells.map((v,j)=>[code(...v),{i:j,bit:word[j]}]));
  period.value=job.plan.prefix(i+1);period.scrollLeft=period.scrollWidth;
  if(!worker||job.done||pause.getAttribute('aria-pressed')==='true')redraw();
 }
 log.onchange=()=>{if(log.value!=='')show(+log.value)};
 function scan(){
  timer=0;
  const index=job.hits.length,word=job.rows[index],prefix=job.plan.prefix(index);
  const message={period:prefix,word,from:job.from};
  if(!worker){
   const {height,cubes,include}=model();
   message.grid=PyramidSearch.geometry(height,cubes,KvSearchSource.squarePath,include);
   message.config={scope:scope.value,board:choice,common,phase:phase.value,dir:dir.value};
   const task=worker=new Worker(workerURL);
   task.onerror=()=>{if(task===worker){halt();info('Ошибка потока поиска. Обновите страницу.')}};
   task.onmessage=({data})=>{if(task===worker)receive(data)};
  }
  info('Ищу №'+(index+1)+' из '+job.rows.length+' · '+word);
  worker.postMessage(message);
 }
 function receive({progress,hit,empty}){
  const i=job.hits.length;
  if(progress!=null){
   job.from=progress;info('Ищу №'+(i+1)+' · Сдвиг '+progress+' из '+job.plan.prefix(i).length);return;
  }
  if(!hit){
   job.done=true;halt();redraw();
   const root=corners()[0];
   info(root&&currentHeight<root.y+2?'Для поиска нужно рядов от '+(root.y+2):empty?'Нет ячеек · Проверьте A–F, ряды и фазы':'№'+(i+1)+' не найдена · Дальше не искали');
   return;
  }
  job.from=0;job.hits.push(hit);
  const item=new Option('№'+(i+1)+' · '+label(hit)+(hit.phase?' · Ф'+hit.phase:'')+' · '+job.rows[i],String(i));
  if(!i)log.replaceChildren();
  job.done=job.hits.length===job.rows.length;
  log.append(item);log.disabled=false;show(i);
  if(job.done||pause.getAttribute('aria-pressed')==='true'){
   halt();info(job.done?'Все строки найдены · '+(i+1):'Найдена №'+(i+1)+' · Пауза перед №'+(i+2));
  }else timer=setTimeout(scan,40);
 }
 run.onclick=()=>{
  if(worker){halt();redraw();info('Пауза · №'+(job.hits.length+1));return}
  try{
   if(!job||job.done){
    clear();
    const rows=words.value.split(/\r?\n/).map(s=>s.replace(/\s/g,'')).filter(Boolean);
    if(!rows.length||rows.length>4096||rows.some(s=>!/^[01]{1,4096}$/.test(s))||rows.join('').length>1000000)
     throw Error('Нужны строки из 0 и 1 · до 4096 строк по 4096 бит, всего до 1 000 000 бит');
    job={rows,plan:SpiralLayout.cyclePlan(rows),hits:[],from:0,done:false};
   }
   pressed(run,true);run.textContent='Пауза';run.title='Приостановить поиск';
   scan();
  }catch(e){halt();info(e.message)}
 };
 // Draw the exact selected centres after the depth pass, even inside a solid.
 function paint(ctx,visible,cube,axes,ox,oy,scale){
  if(bar.hidden&&boards.hidden)return;
  paintHit(ctx,visible,cube);
  const points=boards.hidden?corners():roots;
  if(!points.length)return;
  const active=job?.hits[+log.value]?.vertex;
  ctx.save();
  const anchors=boards.hidden?new Set(visible.filter(v=>v.d.y===points[0].y&&v.d.members==='A')
   .map(v=>code(v.d.x,v.d.y,v.d.z))):null;
  const solo=selected.length===1;
  for(const t of anchors?points:selected){
   if(anchors&&!anchors.has(code(t.x,t.y,t.z)))continue;
   const project=i=>scale*(t.X*axes[0][i]+t.Y*axes[1][i]+t.Z*axes[2][i]);
   const x=ox+project(0),y=oy+project(1),lit=!bar.hidden&&active?.name===t.name;
   const radius=Math.min(6,Math.max(2,scale*.14));
   if(!anchors&&(bar.hidden||!selection)&&(solo||scale>=(points.length===4?38:46))){
    const compact=!solo&&points.length===16&&scale<66;
    const w=points.length===4?22:compact?25:34;
    ctx.fillStyle='#071523';ctx.fillRect(x-w/2-1,y-9,w+2,18);
    ctx.fillStyle=t.color;ctx.fillRect(x-w/2,y-8,w,16);
    ctx.fillStyle='#071523';ctx.font=compact?'bold 9px monospace':'bold 11px monospace';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(t.name,x,y);continue;
   }
   ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);
   ctx.fillStyle=lit?'#ffff83':t.color||'#ff5047';ctx.fill();
   ctx.lineWidth=lit?2:1.25;ctx.strokeStyle=lit?'#fff':'#451725';ctx.stroke();
   if(lit){ctx.beginPath();ctx.arc(x,y,radius+4,0,Math.PI*2);ctx.stroke()}
  }
  ctx.restore();
 }
 function paintHit(ctx,visible,cube){
  if(!selection||bar.hidden)return;
  const path=[];
  for(const v of visible){
   const {x,y,z}=v.d,p=selection.get(code(x,y,z));
   if(p)path.push({...v,...p});
  }
  if(!path.length)return;
  path.sort((a,b)=>a.i-b.i);
  ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#071422b8';
  ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);ctx.restore();
  ctx.save();ctx.strokeStyle='#ffdc70';ctx.lineWidth=2;ctx.beginPath();
  path.forEach(({x,y,i},j)=>{if(j&&path[j-1].i===i-1)ctx.lineTo(x,y);else ctx.moveTo(x,y)});
  ctx.stroke();
  for(const {x,y,edge,d,mesh,bit,i} of path){
   const ink=bit==='1'?'#6af5cb':'#9dcfff';
   ctx.save();ctx.translate(x,y);ctx.scale(edge,edge);
   cube(ctx,edge,d.phase,1,2,ink,mesh,true);ctx.restore();
   const size=Math.min(21,Math.max(9,edge*.5));
   ctx.fillStyle='#091722';ctx.fillRect(x-size*.5,y-size*.6,size,size*1.2);
   if(!i){ctx.strokeStyle='#ffdc70';ctx.strokeRect(x-size*.5,y-size*.6,size,size*1.2)}
   ctx.fillStyle=ink;ctx.font='bold '+size+'px monospace';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(bit,x,y);
  }
  ctx.restore();
 }
 return {sync,paint,restoreBoards,snapshot,boardView,summary,empty,
  get boards(){return !boards.hidden},
  get selected(){return !boards.hidden||!bar.hidden&&(!!selection||scope.value.startsWith('between'))}};
};
