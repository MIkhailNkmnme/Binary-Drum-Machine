// Display phase only. A full revolution preserves the original data.
const TapeMotion=(()=>{
 'use strict';
 const wrap=(v,n)=>((v%n)+n)%n;
 function advance(position,elapsed,speed,direction,width){
  return wrap(position+direction*(elapsed/1000*speed),width);
 }
 // Fold the full elapsed distance, even if one tick crosses many endpoints.
 function swing(position,distance,dir,lo,hi){
  const span=hi-lo,phase=wrap(dir*(position-lo)+distance,2*span);
  return phase<span?[lo+phase,1]:[hi-(phase-span),-1];
 }
 function mount(host,width,redraw,change){
  host.innerHTML=`<button data-run>▶ Пуск</button>
   <button data-dir="-1" aria-label="Движение влево">←</button><button data-dir="1" aria-label="Движение вправо">→</button>
   <label><input data-speed type="number" step="any" min="0" value="32" aria-label="Клеток в секунду"> кл/с</label>
   <button data-rewind title="В начало ленты">↺</button>
   <button data-xor title="Каждая лента движется поверх своего неподвижного оригинала. При нулевом сдвиге все биты совпадают">Аниматрица · XOR</button>
   <button data-swing title="Движение туда и обратно между двумя сдвигами">Маятник</button>
   <span data-limits hidden>от <input data-lo type="number" value="-64" aria-label="Левый сдвиг"> до <input data-hi type="number" value="64" aria-label="Правый сдвиг"></span>
   <label>Сдвиг <input data-phase type="number" value="0" aria-label="Сдвиг в клетках"></label>`;
  const get=k=>host.querySelector('[data-'+k+']');
  const run=get('run'),speed=get('speed'),dirs=host.querySelectorAll('[data-dir]');
  const limits=get('limits'),left=get('lo'),right=get('hi'),phase=get('phase');
  let rate=32,dir=-1,position=0,playing=false,stamp=0,request=0,xor=false,bounce=false,lo=-64,hi=64;
  const constrain=v=>bounce?Math.min(hi,Math.max(lo,v)):v;
  const current=()=>Math.round(position);
  function sync(){
   if(document.activeElement!==phase)phase.value=current();
   limits.hidden=!bounce;
   get('xor').setAttribute('aria-pressed',String(xor));
   get('swing').setAttribute('aria-pressed',String(bounce));
  }
  function select(n){
   dir=n;
   for(const b of dirs)b.setAttribute('aria-pressed',String(+b.dataset.dir===n));
  }
  function tick(){
   const now=performance.now(),n=width(),old=current();
   if(bounce){
    const [p,d]=swing(position,(now-stamp)/1000*rate,dir,lo,hi);
    position=p;if(dir!==d)select(d);
   }else position=(position+dir*((now-stamp)/1000*rate))%n;
   stamp=now;
   if(old!==current()){sync();redraw()}
   if(playing)request=requestAnimationFrame(tick);
  }
  function set(on){
   playing=on;cancelAnimationFrame(request);
   run.textContent=on?'Ⅱ Пауза':'▶ Пуск';run.setAttribute('aria-pressed',String(on));
   if(on){stamp=performance.now();request=requestAnimationFrame(tick)}
  }
  function reset(){set(false);position=constrain(0);sync()}
  function refresh(rebuild=false){
   position=constrain(position);stamp=performance.now();sync();
   change(rebuild);redraw();
  }
  function read(params){
   set(false);
   const bounds=(params.get('tapeSwing')||'').split(',').map(Number);
   bounce=bounds.length===2&&bounds.every(Number.isSafeInteger)&&bounds[0]<bounds[1];
   [lo,hi]=bounce?bounds:[-64,64];left.value=lo;right.value=hi;
   xor=params.get('tapeXor')==='1';
   const start=Number(params.get('tapeAt'));
   position=constrain(Number.isSafeInteger(start)?start:0);sync();
  }
  function write(params,active=true){
   for(const [key,v] of Object.entries({tapeXor:xor?'1':'',tapeSwing:bounce?[lo,hi].join(','):'',tapeAt:current()})){
    if(active&&v)params.set(key,v);else params.delete(key);
   }
  }
  speed.oninput=()=>{
   const value=speed.valueAsNumber;
   if(Number.isFinite(value)&&value>0){rate=value;stamp=performance.now()}
  };
  speed.onchange=()=>{speed.value=rate};
  run.onclick=()=>{set(!playing);if(!playing)change(false)};
  for(const b of dirs)b.onclick=()=>{select(+b.dataset.dir);stamp=performance.now()};
  get('rewind').onclick=()=>{reset();refresh()};
  get('xor').onclick=()=>{xor=!xor;refresh(true)};
  get('swing').onclick=()=>{bounce=!bounce;refresh()};
  for(const el of [left,right,phase]){
   el.onkeydown=e=>{if(e.key==='Enter')el.blur()};
   el.onchange=()=>{
    const v=el.valueAsNumber;
    if(Number.isSafeInteger(v)){
     if(el===phase){set(false);position=constrain(v)}
     if(el===left&&v<hi)lo=v;
     if(el===right&&v>lo)hi=v;
    }
    left.value=lo;right.value=hi;phase.value=current();refresh();
   };
  }
  select(-1);read(new URL(location.href).searchParams);
  return {get offset(){return wrap(current(),width())},get xor(){return xor},reset,read,write};
 }
 return {mount,advance,swing};
})();
if(typeof module!=='undefined')module.exports=TapeMotion;
