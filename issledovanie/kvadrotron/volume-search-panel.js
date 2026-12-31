// Advance once per input row. Keep original line numbers through filters.
function volumeSearchRows(text,side,pair,seed=''){
 const lines=[],queue=[];
 for(const [i,line] of text.split(/\r?\n/).entries()){
  const word=line.replace(/\s/g,'');
  if(!word)continue;
  if(!/^[01]+$/.test(word))throw Error('Строка №'+(i+1)+' · Введите только 0 и 1');
  const reason=word.length>side*(pair?2:1)?'Длинная':pair&&word.length%2?'Нечётная':'';
  const row={number:i+1,word,reason,step:null};
  lines.push(row);
  if(!reason)queue.push(row);
 }
 if(!lines.length)throw Error('Введите строки из 0 и 1');
 let index=0,found=0,period=seed;
 const stage={bits:seed,step:0};
 function load(length=period.length,step=0){
  stage.bits=period.slice(0,length);stage.step=step;
 }
 return {
  seed,stage,load,
  get period(){return period},
  lines,total:queue.length,omitted:lines.length-queue.length,
  get current(){return queue[index]},
  get found(){return found},
  get missed(){return index-found},
  get left(){return queue.length-index},
  finish(step,match){
   if(index>=queue.length)return;
   const row=queue[index++];
   row.step=step;
   if(step===null)row.reason='Нет';
   else{
    found++;row.match=match;row.before=period.length;
    if(seed)period+=match.word;
   }
  }
 };
}
if(typeof module!=='undefined')module.exports=volumeSearchRows;

// One worker request per displayed frame. Never race the next player tick.
function mountVolumeSearch(box,host){
 'use strict';
 const panel=box.querySelector('.py-find');
 panel.innerHTML=`
  <div class="py-row">
   <button data-live-run title="Проверять строки по очереди на кадрах Спирали" aria-pressed="false">По кадрам</button>
   <button data-live-edit hidden title="Открыть список для редактирования">Править</button>
   <button data-live-clear title="Очистить подсветку и вернуться к первой строке">Сброс</button>
  </div>
  <div class="py-row">
   <button data-live-seed="010" title="АктивПоиск · начать с 010 и дописывать найденные биты" aria-pressed="false">АктивПоиск · 010</button>
   <button data-live-seed="01" title="АктивПоиск2 · начать с 01 и дописывать найденные биты" aria-pressed="false">АктивПоиск2 · 01</button>
  </div>
  <div data-live-cycle hidden><button title="Показать накопленный цикл в объёме">Цикл</button><input readonly aria-label="Накопленный цикл пирамиды"></div>
  <div class="py-row">
   <button data-live-list aria-expanded="false" title="Выбрать последовательности Спирали">Последоват. ▾</button>
   <button data-live-import title="Взять текущие строки поиска Спирали">Из Спирали</button>
  </div>
  <div class="py-options" data-live-sets hidden></div>
  <div data-live-results hidden tabindex="0" role="list" aria-label="Результаты по строкам"></div>
  <textarea wrap="off" rows="2" spellcheck="false" placeholder="По одной строке из 0 и 1" aria-label="Что искать в движущейся пирамиде"></textarea>
  <div role="status"></div>
  <div class="py-options"><select aria-label="Направление поиска"></select><select aria-label="Фаза основания"></select></div>
  <div class="py-row"><button data-live-inverse aria-pressed="false" title="Искать также инверсию и дописывать найденный вариант">Инверсия</button><button data-live-reverse aria-pressed="false" title="Искать также реверс и дописывать найденный вариант">Реверс</button></div>
  <div class="py-row"><button data-live-pause title="Переключить паузу на следующей находке">Пауза при находке</button></div>
  `;
 const get=id=>panel.querySelector('[data-live-'+id+']');
 const run=get('run'),words=panel.querySelector('textarea'),pauseKey=get('pause');
 const edit=get('edit'),results=get('results');
 const periodBox=get('cycle'),period=periodBox.querySelector('input'),cycleButton=periodBox.querySelector('button');
 const actions=[run,...panel.querySelectorAll('[data-live-seed]')];
 for(const button of actions){
  const label=button.textContent;
  button.onclick=()=>{
   if(button!==action){reset();action=button}
   start();
  };
  button.dataset.label=label;
 }
 let action=run;
 const pressed=button=>button.getAttribute('aria-pressed')==='true';
 const shared=document.getElementById('sq-py-pause'),list=get('list'),sets=get('sets');
 const [dir,phase]=panel.querySelectorAll('select'),status=panel.querySelector('[role=status]');
 for(const [target,id] of [[dir,'dir'],[phase,'phase']]){
  for(const option of document.getElementById('sq-py-'+id).options)target.add(option.cloneNode(true));
 }
 phase.options[0].text='Все фазы';
 const url=new URL('volume-search.js?v=286',location.href);
 let worker=null,pending=false,last=-1,first=0,checked=0,hit=null,rows=null;
 let recent='',following=true,sentPeriod='',viewing=null;
 const cycling=()=>!!rows?.seed;
 function syncPeriod(){
  periodBox.hidden=!cycling();
  if(periodBox.hidden)return;
  period.value=rows.period;period.scrollLeft=period.scrollWidth;
  cycleButton.textContent='Цикл · '+rows.period.length;
 }
 function frame(state){
  if(!cycling())return state;
  const {bits,step}=rows.stage;
  return {...state,bits,count:bits.length,step,stride:1,cycle:true,hit:null,
   source:(viewing?'До №'+viewing.number:'АктивПоиск'+(rows.seed==='01'?'2':''))+' · '+rows.seed};
 }
 // Reuse the player clock, but keep the original Spiral and its slot map intact.
 function tick(){
  if(!cycling())return false;
  const {stage,period}=rows;
  if(worker&&stage.bits!==period){
   rows.load();last=-1;hit=null;
  }else stage.step=(stage.step+1)%stage.bits.length;
  return true;
 }
 function seek(step){
  if(worker)start();
  host.pause();hit=null;
  const s=rows.stage;
  s.step=(step+s.bits.length)%s.bits.length;host.showHit();
 }
 function review(row){
  if(worker)start();
  host.pause();
  viewing=row;hit=row.match;
  if(cycling())rows.load(row.before,row.step);
  else host.seek(row.step);
  host.showHit();host.mark(hit);
  progress('Просмотр №'+row.number+' · Кадр '+row.step,hit.word+(hit.names.length?' · '+hit.names.join(' ∩ '):''));
 }
 period.onclick=()=>period.select();
 cycleButton.onclick=()=>{
  if(worker)start();
  host.pause();viewing=hit=null;rows.load();host.showHit();progress('Цикл · '+rows.period.length+' бит');
 };

 const nodes=new Map();
 function showResults(show){
  results.hidden=!show;words.hidden=show;edit.hidden=!rows;
  edit.textContent=show?'Править':'К итогам';
  edit.title=show?'Открыть список для редактирования':'Показать результаты поиска';
 }
 function buildResults(){
  const batch=document.createDocumentFragment();
  nodes.clear();
  for(const row of rows.lines){
   const line=document.createElement('div'),n=document.createElement('span');
   const word=document.createElement('span'),label=document.createElement('span');
   line.setAttribute('role','listitem');
   n.textContent=row.number;word.textContent=row.word;label.textContent=row.reason||'·';
   line.append(n,word,label);
   if(row.reason)line.className='omitted';
   else nodes.set(row,line);
   batch.append(line);
  }
  results.replaceChildren(batch);results.scrollTop=0;following=true;
 }
 function markRow(row,state,label){
  const line=nodes.get(row);
  if(!line)return;
  line.className=state;
  line.lastChild.textContent=label;
  if(state==='found'){
   line.tabIndex=0;line.setAttribute('role','button');
   line.setAttribute('aria-label','Строка '+row.number+' · '+row.match.word+' · кадр '+row.step);
   line.title='Показать находку №'+row.number+' в объёме · '+row.match.word;
   line.onclick=()=>review(row);
   line.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();review(row)}};
  }
  if(following&&state==='current'){
   const y=line.offsetTop;
   if(y<results.scrollTop||y+line.offsetHeight>results.scrollTop+results.clientHeight)
    results.scrollTop=y-Math.floor(results.clientHeight/2);
  }
 }
 for(const event of ['wheel','pointerdown','keydown'])results.addEventListener(event,()=>{following=false});
 edit.onclick=()=>{
  if(worker)start();
  showResults(results.hidden);
  if(!words.hidden)words.focus();
 };
 const setNote=s=>status.textContent=s;
 const paused=()=>pauseKey.getAttribute('aria-pressed')==='true';
 function setPause(on){
  pauseKey.setAttribute('aria-pressed',String(on));
  pauseKey.textContent='Пауза при находке · '+(on?'Вкл':'Выкл');
 }
 pauseKey.onclick=()=>{
  setPause(!paused());
  if(shared.getAttribute('aria-pressed')!==String(paused()))shared.click();
 };
 function stop(){
  worker?.terminate();worker=null;pending=false;
  action.setAttribute('aria-pressed','false');action.textContent=action.dataset.label;
 }
 function reset(){
  if(cycling()){host.pause();host.showHit()}
  stop();action=run;viewing=null;hit=null;rows=null;syncPeriod();recent='';checked=0;nodes.clear();results.replaceChildren();
  showResults(false);
  setNote(host.plane()===3?'A+B · по два бита на кубик':'По кадрам · По одной строке из 0 и 1');
  host.redraw();
 }
 function menu(on){
  sets.hidden=!on;list.setAttribute('aria-expanded',String(on));
 }
 function fill(text,name){
  menu(false);reset();words.value=text;words.scrollTop=0;
  setNote(name+' · Строк '+text.split(/\r?\n/).filter(s=>s.trim()).length+' · Нажмите «АктивПоиск»');
 }
 list.onclick=()=>{
  const limit=host.capture().side*(host.plane()===3?2:1);
  if(sets.dataset.limit!==String(limit)){
   sets.dataset.limit=limit;sets.replaceChildren();
   for(const [name,lines,skip] of kvSequenceChoices(KvSearchSource.sierpinski,limit)){
    const b=document.createElement('button');
    b.textContent=/^\d+$/.test(name)?'Правило '+name:name;
    const title=skip?'Начальная · без первого бита каждой строки':b.textContent;
    b.title=title;
    b.onclick=()=>fill((skip?lines.map(s=>s.slice(1)):lines).filter(s=>s.length&&s.length<=limit).join('\n'),title);
    sets.append(b);
   }
  }
  menu(sets.hidden);
 };
 get('import').onclick=()=>{
  const text=host.words();
  if(!text?.trim()){setNote('Список Спирали пуст');return}
  fill(text,'Из Спирали');
 };
 function open(selection,query){
  reset();menu(false);
  words.value=query?.replaceAll('.','\n')||selection?.text||'010';
  const params=new URLSearchParams(location.search),choice=params.get('pause3d');
  if(query)action=actions.find(b=>b.dataset.liveSeed===params.get('cycle3d'))||run;
  setPause(choice==null?!!query||shared.getAttribute('aria-pressed')==='true':choice==='1');
  phase.value=query?'0':selection?.phase||'0';dir.value=query?'all':selection?.dir||'all';
 }
 function pause(note){
  stop();host.pause();setNote(note);
 }
 function progress(note,detail=recent){
  const stats='Строк найдено '+rows.found+' из '+rows.total+' · Осталось '+rows.left;
  const extra=[rows.missed?'Без совпадения '+rows.missed:'',rows.omitted?'Пропущено строк '+rows.omitted:''].filter(Boolean);
  setNote(note+'\n'+stats+(extra.length?'\n'+extra.join(' · '):'')+(detail?'\n'+detail:''));
 }
 function send(state,config){
  if(!worker||pending||state.step===last)return;
  last=state.step;pending=true;
  const row=rows.current;
  progress('Ищу №'+row.number+' · Кадр '+last,paused()?'':recent);
  const cycle=cycling()&&sentPeriod!==state.bits?state.bits:undefined;
  if(cycle)sentPeriod=cycle;
  worker.postMessage({config,step:last,word:row.word,cycle});
 }
 function update(state){
  if(hit&&hit.step!==state.step)hit=null;
  send(state);
 }
 function start(){
  if(worker){
   if(cycling()&&rows.stage.bits===rows.period)rows.current.resume=rows.stage.step;
   stop();host.pause();
   markRow(rows.current,'','Пауза');
   action.textContent='Продолжить';progress('Остановлено · Проверено кадров '+checked);return;
  }
  host.pause();
  const raw=host.capture(),plane=host.plane(),pair=plane===3;
  if(!rows?.left){
   try{rows=volumeSearchRows(words.value,raw.side,pair,action.dataset.liveSeed)}
   catch(error){return setNote(error.message)}
   recent='';checked=0;buildResults();
  }
  if(!rows.total){
   const odd=rows.lines.some(r=>r.reason==='Нечётная');
   rows=null;showResults(false);
   return setNote(odd?'A+B · введите чётное число битов':'Строка длиннее стороны основания');
  }
  viewing=null;sentPeriod='';
  if(cycling()){
   rows.load(rows.period.length,rows.current.resume??0);host.showHit();
  }
  syncPeriod();showResults(true);
  const state=frame(raw);

  const {slots,side,count,motion,bits,axisId,stride}=state;
  const config={slots,side,count,motion,bits,axisId,plane,inverse:pressed(get('inverse')),reverse:pressed(get('reverse')),dir:dir.value,phase:phase.value,...host.options()};
  if(!config.active.length)return setNote('Включите хотя бы одну шахматку');
  if(config.filter==='pair'&&!['CD','EF'].some(pair=>[...pair].every(ch=>config.active.includes(ch))))
   return setNote('Включите обе части C и D или E и F');
  hit=null;last=-1;host.redraw();
  let engine;
  try{engine=new Worker(url)}catch{return setNote('Не удалось запустить поиск по кадрам')}
  worker=engine;
  action.setAttribute('aria-pressed','true');action.textContent='Стоп'+(rows.seed?' · '+rows.seed:'');
  engine.onerror=e=>{if(worker===engine)pause('Ошибка проверки кадра · '+e.message)};
  engine.onmessage=({data})=>{
   if(worker!==engine||data.step!==last)return;
   pending=false;checked++;
   const next=(last+stride)%(cycling()?rows.stage.bits.length:count),row=rows.current;
   let detail='';
   if(data.hit){
    hit=data.hit;
    const route=hit.names.length?' · '+hit.names.join(' ∩ '):'';
    const ends=[hit.cells[0],hit.cells.at(-1)].map(p=>'('+[p.x,p.y,p.z].join(', ')+')');
    recent='Найдено №'+row.number+' · Кадр '+last+' · '+hit.word+route;
    detail=recent+' · '+ends.join(' → ');
    rows.finish(last,hit);syncPeriod();
    markRow(row,'found','✓ '+(hit.variant?hit.variant+' · ':'')+'кадр '+last);
   }else if(next===first||plane===1&&motion==='mirror'){
    markRow(row,'miss','Нет');rows.finish(null);
   }else return;
   if(!rows.left){
    stop();host.pause();action.textContent='Заново'+(rows.seed?' · '+rows.seed:'');
    if(cycling()){rows.load();hit=null;host.showHit()}
    progress(rows.found?'Список пройден':'Совпадений нет · Проверено кадров '+checked,detail||recent);
    if(hit)host.mark(hit);
    return;
   }
   if(hit&&paused()){
    stop();host.pause();progress('Пауза перед №'+rows.current.number,detail);
    action.textContent='Далее · №'+rows.current.number;
    host.mark(hit);return;
   }
   first=cycling()&&hit?0:next;
   markRow(rows.current,'current','Ищу');
   progress('Далее №'+rows.current.number);
   if(hit)host.showHit();
   // A single-frame source has no transport tick to trigger the next row.
   if(count===1){last=-1;hit=null;send(state)}
  };
  first=cycling()?0:state.step;
  markRow(rows.current,'current','Ищу');
  send(state,config);
  if(count>1)host.play();
 }
 for(const key of ['inverse','reverse']){
  const button=get(key);
  button.onclick=()=>{button.setAttribute('aria-pressed',String(!pressed(button)));reset()};
 }
 get('clear').onclick=reset;
 words.oninput=dir.onchange=phase.onchange=reset;
 panel.onkeydown=e=>{
  e.stopPropagation();
  if(e.ctrlKey&&e.key==='Enter'){e.preventDefault();start()}
 };
 function paint(ctx,project,scale,faceShift){
  if(!hit)return;
  const points=hit.cells.map(p=>project(p.x,p.y,p.z));
  ctx.save();ctx.translate(0,-faceShift);ctx.lineJoin='round';ctx.lineCap='round';
  ctx.beginPath();for(const [x,y] of points)ctx.lineTo(x,y);
  for(const [width,color] of [[6,'#07131e'],[3,'#88ffab']]){
   ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
  }
  const size=Math.max(3,Math.min(14,scale*.37));
  ctx.font='bold '+Math.max(9,size)+'px monospace';
  ctx.textAlign='center';ctx.textBaseline='middle';
  points.forEach(([x,y],i)=>{
   ctx.beginPath();ctx.arc(x,y,size,0,2*Math.PI);
   ctx.fillStyle=i?'#8dffb5':'#ffdc61';ctx.fill();
   ctx.lineWidth=1.5;ctx.strokeStyle='#081323';ctx.stroke();
   if(size>=6){ctx.fillStyle='#081323';ctx.fillText(hit.cells[i].value,x,y,size*1.65)}
  });
  ctx.restore();
 }
 return {open,start,update,paint,reset,stop,frame,tick,seek,waiting:()=>pending,running:()=>!!worker};
}
