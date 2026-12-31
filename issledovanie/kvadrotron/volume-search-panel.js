// One worker request per displayed frame. Never race the next player tick.
function mountVolumeSearch(box,host){
 'use strict';
 const panel=box.querySelector('.py-find');
 panel.innerHTML=`
  <div class="py-row">
   <button data-live-run title="Проверять строки по очереди на кадрах Спирали" aria-pressed="false">АктивПоиск</button>
   <button data-live-clear title="Очистить подсветку и вернуться к первой строке">Сброс</button>
  </div>
  <div class="py-row">
   <button data-live-list aria-expanded="false" title="Выбрать последовательности Спирали">Последоват. ▾</button>
   <button data-live-import title="Взять текущие строки поиска Спирали">Из Спирали</button>
  </div>
  <div class="py-options" data-live-sets hidden></div>
  <textarea rows="2" spellcheck="false" placeholder="По одной строке из 0 и 1" aria-label="Что искать в движущейся пирамиде"></textarea>
  <div class="py-options"><select aria-label="Направление поиска"></select><select aria-label="Фаза основания"></select></div>
  <div class="py-row"><button data-live-pause title="Переключить паузу на следующей находке">Пауза при находке</button></div>
  <div role="status"></div>`;
 const get=id=>panel.querySelector('[data-live-'+id+']');
 const run=get('run'),words=panel.querySelector('textarea'),pauseKey=get('pause');
 const shared=document.getElementById('sq-py-pause'),list=get('list'),sets=get('sets');
 const [dir,phase]=panel.querySelectorAll('select'),status=panel.querySelector('[role=status]');
 for(const [target,id] of [[dir,'dir'],[phase,'phase']]){
  for(const option of document.getElementById('sq-py-'+id).options)target.add(option.cloneNode(true));
 }
 phase.options[0].text='Все фазы';
 const url=new URL('volume-search.js?v=285',location.href);
 let worker=null,pending=false,last=-1,first=0,checked=0,hit=null,index=0,rows=[],repeat=false;
 let found=0,recent='',omitted=0;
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
  run.setAttribute('aria-pressed','false');run.textContent='АктивПоиск';
 }
 function reset(){
  stop();hit=null;index=0;repeat=false;found=0;recent='';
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
  const choice=new URLSearchParams(location.search).get('pause3d');
  setPause(choice==null?!!query||shared.getAttribute('aria-pressed')==='true':choice==='1');
  phase.value=query?'0':selection?.phase||'0';dir.value=query?'all':selection?.dir||'all';
 }
 function pause(note){
  stop();host.pause();setNote(note);
 }
 function progress(note){
  setNote(note+' · Находок '+found+(omitted?' · Пропущено строк '+omitted:'')+(recent?'\n'+recent:''));
 }
 function send(state,config){
  if(!worker||pending||state.step===last)return;
  last=state.step;pending=true;
  const note='Ищу №'+(index+1)+' / '+rows.length+' · Кадр '+last;
  if(paused())setNote(note);else progress(note);
  worker.postMessage({config,step:last,word:rows[index]});
 }
 function update(state){
  if(hit&&hit.step!==state.step){
   hit=null;repeat=false;
   if(!worker){run.textContent=index?'Далее · №'+(index+1):'АктивПоиск';progress('Кадр изменился')}
  }
  send(state);
 }
 function start(){
  if(worker){stop();host.pause();progress('Остановлено · Проверено '+checked);return}
  host.pause();
  const state=host.capture(),plane=host.plane(),pair=plane===3;
  const lines=words.value.split(/\r?\n/).map(s=>s.replace(/\s/g,'')).filter(Boolean);
  if(!lines.length||lines.some(s=>!/^[01]+$/.test(s)))return setNote('Введите строки из 0 и 1');
  rows=lines.filter(s=>s.length<=state.side*(pair?2:1)&&(!pair||s.length%2===0));
  omitted=lines.length-rows.length;
  if(!rows.length)return setNote(pair&&lines.some(s=>s.length%2)?'A+B · введите чётное число битов':'Строка длиннее стороны основания');
  if(index>=rows.length)index=0;
  const {slots,side,count,motion,bits,axisId,stride}=state;
  const config={slots,side,count,motion,bits,axisId,plane,dir:dir.value,phase:phase.value,...host.options()};
  if(!config.active.length)return setNote('Включите хотя бы одну шахматку');
  if(config.filter==='pair'&&!['CD','EF'].some(pair=>[...pair].every(ch=>config.active.includes(ch))))
   return setNote('Включите обе части C и D или E и F');
  const skip=repeat&&hit?.step===state.step&&count>1;
  hit=null;repeat=false;checked=0;last=-1;host.redraw();
  let engine;
  try{engine=new Worker(url)}catch{return setNote('Не удалось запустить поиск по кадрам')}
  worker=engine;
  run.setAttribute('aria-pressed','true');run.textContent='Стоп';
  engine.onerror=e=>{if(worker===engine)pause('Ошибка проверки кадра · '+e.message)};
  engine.onmessage=({data})=>{
   if(worker!==engine||data.step!==last)return;
   pending=false;checked++;
   const next=(last+stride)%count;
   if(data.hit){
    hit=data.hit;found++;
    const route=hit.names.length?' · '+hit.names.join(' ∩ '):'';
    const ends=[hit.cells[0],hit.cells.at(-1)].map(p=>'('+[p.x,p.y,p.z].join(', ')+')');
    recent='Найдено №'+(index+1)+' · Кадр '+last+' · '+hit.word+route;
    index=(index+1)%rows.length;
    if(paused()||count===1){
     pause(recent+' · '+ends.join(' → ')+(omitted?' · Пропущено строк '+omitted:''));
     repeat=index===0;
     run.textContent=repeat?'Искать дальше':'Далее · №'+(index+1);
     host.mark(hit);return;
    }
    first=next;
    progress('Далее №'+(index+1)+' / '+rows.length);
    host.showHit();
   }else if(next===first||plane===1&&motion==='mirror'){
    if(paused()||count===1){pause('Совпадений нет · Проверено кадров '+checked);return}
    // A missing row must not block the remaining list.
    index=(index+1)%rows.length;first=next;
   }
  };
  first=skip?(state.step+stride)%count:state.step;
  if(skip)host.seek(first);
  send({...state,step:first},config);
  if(count>1)host.play();
 }
 run.onclick=start;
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
 return {open,start,update,paint,reset,stop,waiting:()=>pending,running:()=>!!worker};
}
