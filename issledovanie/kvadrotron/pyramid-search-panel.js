kvCatalog.mountPyramidSearch=function(host,model,redraw){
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
 function info(text){status.textContent=text}
 function halt(){
  clearTimeout(timer);timer=0;
  worker?.terminate();worker=null;pressed(run,false);
  run.textContent=job&&!job.done?'Продолжить':'АктвПоиск';run.title=job&&!job.done?'Продолжить с текущей строки':'Начать с 010';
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
  info(!roots.length?'Спираль от A по поверхности · Затем от B внутри':
   currentHeight<roots[0].y+2?'Для поиска нужно рядов от '+(roots[0].y+2):
   'Центров между битами · '+roots.length+' · Первый квадрат под точкой 2 × 2');
 }
 function sync(visible,height,identity){
  currentHeight=height;
  toggle.hidden=!visible;bar.hidden=!visible||!enabled;
  pressed(toggle,!bar.hidden);
  if(identity!==modelKey){
   modelKey=identity;clear();
   if(preset)words.value=defaults();
   countBits();
  }else if(bar.hidden&&worker){halt();info('Пауза')}
 }
 toggle.onclick=()=>{
  enabled=!enabled;bar.hidden=!enabled;pressed(toggle,enabled);
  if(!enabled&&worker){halt();info('Пауза')}
  redraw();
 };
 for(const el of [scope,phase,dir])el.onchange=()=>{clear();remember();redraw()};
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
   message.config={scope:scope.value,phase:phase.value,dir:dir.value};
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
 function paint(ctx,visible,cube,axes){
  if(bar.hidden)return;
  paintHit(ctx,visible,cube);
  const roots=corners();
  if(!roots.length)return;
  const active=job?.hits[+log.value]?.vertex;
  ctx.save();
  const anchors=new Map(visible.filter(v=>v.d.y===roots[0].y&&v.d.members==='A')
   .map(v=>[code(v.d.x,v.d.y,v.d.z),v]));
  for(const t of roots){
   const anchor=anchors.get(code(t.x,t.y,t.z));
   if(!anchor)continue;
   const project=i=>anchor.edge*((t.X-t.x)*axes[0][i]+.5*axes[1][i]+(t.Z-t.z)*axes[2][i]);
   const x=anchor.x+project(0),y=anchor.y+project(1),lit=active?.name===t.name;
   const radius=Math.min(6,Math.max(2,anchor.edge*.14));
   ctx.beginPath();ctx.arc(x,y,radius,0,Math.PI*2);
   ctx.fillStyle=lit?'#ffff83':'#ff5047';ctx.fill();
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
 return {sync,paint,get selected(){return !bar.hidden&&(!!selection||scope.value.startsWith('between'))}};
};
