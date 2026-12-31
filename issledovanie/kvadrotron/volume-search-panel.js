// One worker request per displayed frame. Never race the next player tick.
function mountVolumeSearch(box,host){
 'use strict';
 const panel=box.querySelector('.py-find');
 panel.innerHTML=`
  <div class="py-row">
   <button data-live-run title="Проверять кадры Спирали и остановиться на первом совпадении" aria-pressed="false">АктивПоиск</button>
   <button data-live-clear title="Очистить подсветку и вернуться к первой строке">Сброс</button>
  </div>
  <textarea rows="2" spellcheck="false" placeholder="По одной строке из 0 и 1" aria-label="Что искать в движущейся пирамиде"></textarea>
  <div class="py-options"><select aria-label="Направление поиска"></select><select aria-label="Фаза основания"></select></div>
  <div role="status"></div>`;
 const run=panel.querySelector('[data-live-run]'),words=panel.querySelector('textarea');
 const [dir,phase]=panel.querySelectorAll('select'),status=panel.querySelector('[role=status]');
 for(const [target,id] of [[dir,'dir'],[phase,'phase']]){
  for(const option of document.getElementById('sq-py-'+id).options)target.add(option.cloneNode(true));
 }
 phase.options[0].text='Все фазы';
 const url=new URL('volume-search.js?v=284',location.href);
 let worker=null,pending=false,last=-1,first=0,checked=0,hit=null,index=0,rows=[],repeat=false;
 const setNote=s=>status.textContent=s;
 function stop(){
  worker?.terminate();worker=null;pending=false;
  run.setAttribute('aria-pressed','false');run.textContent='АктивПоиск';
 }
 function reset(){
  stop();hit=null;index=0;repeat=false;
  setNote(host.plane()===3?'A+B · по два бита на кубик':'По кадрам · Пауза при находке');
  host.redraw();
 }
 function open(selection,query){
  reset();
  words.value=query||selection?.text||'010';
  phase.value=query?'0':selection?.phase||'0';dir.value=query?'all':selection?.dir||'all';
 }
 function pause(note){
  stop();host.pause();setNote(note);
 }
 function send(state,config){
  if(!worker||pending||state.step===last)return;
  last=state.step;pending=true;
  setNote('Ищу №'+(index+1)+' · Кадр '+last+' · Проверено '+checked);
  worker.postMessage({config,step:last});
 }
 function update(state){
  if(hit&&hit.step!==state.step){hit=null;repeat=false;run.textContent=index?'Далее · №'+(index+1):'АктивПоиск';setNote('Кадр изменился')}
  send(state);
 }
 function start(){
  if(worker){pause('Остановлено · Проверено '+checked);return}
  host.pause();
  const state=host.capture(),plane=host.plane();
  rows=words.value.split(/\r?\n/).map(s=>s.replace(/\s/g,'')).filter(Boolean);
  if(!rows.length||rows.some(s=>!/^[01]+$/.test(s)))return setNote('Введите строки из 0 и 1');
  if(index>=rows.length)index=0;
  const word=rows[index],pair=plane===3;
  if(pair&&word.length%2)return setNote('A+B · введите чётное число битов');
  if(word.length>state.side*(pair?2:1))return setNote('Строка длиннее стороны основания');
  const {slots,side,count,motion,bits,axisId,stride}=state;
  const config={slots,side,count,motion,bits,axisId,plane,word,dir:dir.value,phase:phase.value,...host.options()};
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
   if(data.hit){
    hit=data.hit;
    const route=hit.names.length?' · '+hit.names.join(' ∩ '):'';
    const ends=[hit.cells[0],hit.cells.at(-1)].map(p=>'('+[p.x,p.y,p.z].join(', ')+')');
    pause('Найдено №'+(index+1)+' · Кадр '+last+' · '+hit.word+route+' · '+ends.join(' → '));
    index++;
    if(index===rows.length){index=0;repeat=true}
    run.textContent=repeat?'Искать дальше':'Далее · №'+(index+1);
    host.mark(hit);
   }else if((last+stride)%count===first||plane===1&&motion==='mirror'){
    pause('Совпадений нет · Проверено кадров '+checked);
   }
  };
  first=skip?(state.step+stride)%count:state.step;
  if(skip)host.seek(first);
  send({...state,step:first},config);
  if(count>1)host.play();
 }
 run.onclick=start;
 panel.querySelector('[data-live-clear]').onclick=reset;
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
