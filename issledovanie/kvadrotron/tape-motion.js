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
 // Join adjacent bands at their facing edges. A painted zero is opaque.
 // Move whole cells, including all subpixels and any internal blank rows.
 function joinCopies(pixels,w,h,count,f=1,map=null){
  const stride=w*f*f,band=h*stride;
  const column=new Uint32Array(h*count*f*f);
  const first=new Int32Array(count),length=new Int32Array(count);
  for(let x=0;x<w;x++){
   const left=x*f;
   for(let b=0;b<count;b++){
    const start=b*band+left;
    let lo=0,hi=h;
    while(lo<hi&&!occupied(start+lo*stride))lo++;
    while(hi>lo&&!occupied(start+(hi-1)*stride))hi--;
    first[b]=lo;length[b]=hi-lo;
   }
   // With two copies, keep the original centred and attach both neighbours.
   let dest=(count===2?h:h+Math.floor((h-length[1])/2))-length[0];
   column.fill(0);
   for(let b=0;b<count;b++){
    const source=b*h+first[b];
    if(map){
     const i=(x*count+b)*3;
     map[i]=dest;map[i+1]=dest+length[b];map[i+2]=source-dest;
    }
    for(let r=0;r<length[b]*f;r++){
     const p=(source*f+r)*w*f+left,q=(dest*f+r)*f;
     column[q]=pixels[p];
     if(f===2)column[q+1]=pixels[p+1];
    }
    dest+=length[b];
   }
   for(let y=0;y<h*count*f;y++){
    const p=y*w*f+left;
    pixels[p]=column[y*f];
    if(f===2)pixels[p+1]=column[y*f+1];
   }
  }
  function occupied(p){
   return pixels[p]||f===2&&(pixels[p+1]||pixels[p+2*w]||pixels[p+2*w+1]);
  }
 }
 function originalRow(map,count,x,y){
  for(let b=0;b<count;b++){
   const i=(x*count+b)*3;
   if(y>=map[i]&&y<map[i+1])return y+map[i+2];
  }
  return -1;
 }
 // Both the standalone field and the study use the same gestures. The
 // fullscreen target inside a modal must be an element other than <dialog>.
 function bindField(root,area,run,zen){
  let watcher,stage=0,native=false,reveal=0,point=null,dragged=false;
  root.tabIndex=-1;
  function display(next){
   clearTimeout(reveal);
   if(!next){watcher?.destroy();watcher=null}
   stage=next;
   root.classList.toggle('tape-full',!!next);
   root.classList.toggle('tape-clean',next===2);
   zen.setAttribute('aria-pressed',String(!!next));
   zen.title=next?'Скрыть или вернуть кнопки · колёсико или Z. Выход · Esc':'Дзен на весь экран с кнопками · колёсико или Z';
   if(next)root.focus({preventScroll:true});
  }
  function exit(){
   display(0);
   if(document.fullscreenElement===root)document.exitFullscreen().catch(()=>{});
  }
  function toggle(){
   if(stage){display(stage===2?1:2);return}
   display(1);
   // A separate close request exits fullscreen before either modal is dismissed.
   if(window.CloseWatcher){
    watcher=new CloseWatcher();
    watcher.onclose=exit;
   }
   if(document.fullscreenEnabled&&root.requestFullscreen){
    // If the browser refuses, retain the in-window fullscreen layout.
    root.requestFullscreen().catch(()=>{});
   }
  }
  document.addEventListener('fullscreenchange',()=>{
   const active=document.fullscreenElement===root;
   if(native&&!active)display(0);
   native=active;
  });
  // Chrome can send cancel to the modal instead of delivering Escape.
  root.closest('dialog')?.addEventListener('cancel',e=>{
   if(stage){e.preventDefault();exit()}
  });
  zen.onclick=toggle;
  root.addEventListener('pointerdown',e=>{
   if(e.button!==1||e.target.closest('a,input,select,textarea'))return;
   e.preventDefault();e.stopPropagation();toggle();
  },true);
  for(const event of ['mousedown','auxclick'])root.addEventListener(event,e=>{
   if(e.button===1&&!e.target.closest('a,input,select,textarea'))e.preventDefault();
  });
  root.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&stage){e.preventDefault();e.stopPropagation();exit();return}
   if(e.altKey||e.ctrlKey||e.metaKey||e.target.closest('input,textarea,select'))return;
   if(e.code!=='KeyZ'&&(e.code!=='Space'||e.target.closest('button')))return;
   e.preventDefault();e.stopPropagation();
   if(!e.repeat)e.code==='KeyZ'?toggle():run.click();
  });
  area.addEventListener('pointerdown',e=>{
   clearTimeout(reveal);
   if(e.button!==0)return;
   point=[e.clientX,e.clientY];dragged=false;
   root.focus({preventScroll:true});
  });
  area.addEventListener('pointermove',e=>{
   if(point&&Math.hypot(e.clientX-point[0],e.clientY-point[1])>5)dragged=true;
  });
  area.addEventListener('pointercancel',()=>{point=null;dragged=true});
  area.addEventListener('pointerup',()=>{point=null});
  // Defer a single click in clean mode so a double click never opens the bar.
  area.addEventListener('click',e=>{
   if(!dragged&&stage===2&&e.detail<=1)reveal=setTimeout(()=>display(1),400);
  });
  area.addEventListener('dblclick',e=>{
   if(e.button!==0||dragged)return;
   clearTimeout(reveal);e.preventDefault();e.stopPropagation();run.click();
  });
  display(0);
  return exit;
 }
 function mount(host,width,redraw,change){
  host.innerHTML=`<button data-run>▶ Пуск</button>
   <button data-zen>Дзен</button>
   <button data-dir="-1" aria-label="Движение влево">←</button><button data-dir="1" aria-label="Движение вправо">→</button>
   <label><input data-speed type="number" step="any" min="0" value="32" aria-label="Клеток в секунду"> кл/с</label>
   <button data-rewind title="В начало ленты">↺</button>
   <button data-xor title="Каждая лента движется поверх своего неподвижного оригинала. При нулевом сдвиге все биты совпадают">Аниматрица · XOR</button>
   <button data-swing title="Движение туда и обратно между двумя сдвигами">Маятник</button>
   <span data-limits hidden>от <input data-lo type="number" value="-64" aria-label="Левый сдвиг"> до <input data-hi type="number" value="64" aria-label="Правый сдвиг"></span>
   <label>Сдвиг <input data-phase type="number" value="0" aria-label="Сдвиг в клетках"></label>`;
  const get=k=>host.querySelector('[data-'+k+']');
  const run=get('run'),speed=get('speed'),dirs=host.querySelectorAll('[data-dir]');
  const root=host.closest('.tape-stage,#field');
  const exitZen=bindField(root,root.querySelector('#screens,canvas[data-tape]'),run,get('zen'));
  run.title='Двойной щелчок по ленте или пробел';
  const limits=get('limits'),left=get('lo'),right=get('hi'),phase=get('phase');
  let rate=32,dir=-1,position=0,playing=false,stamp=0,request=0,xor=false,bounce=false,lo=-64,hi=64;
  let stride=1,carry=0,screen=false,notify=()=>{};
  const constrain=v=>bounce?Math.min(hi,Math.max(lo,v)):v;
  const current=()=>Math.round(position);
  function sync(){
   notify();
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
   carry+=screen?stride:(now-stamp)/1000*rate;
   const distance=Math.floor(carry/stride)*stride;
   carry-=distance;
   if(bounce){
    const [p,d]=swing(position,distance,dir,lo,hi);
    position=p;if(dir!==d)select(d);
   }else{
    position+=dir*distance;
    // A tape field has many different row periods. Its clock must not
    // restart when only the longest row has completed a revolution.
    if(n)position%=n;
   }
   stamp=now;
   if(old!==current()){sync();redraw()}
   if(playing)request=requestAnimationFrame(tick);
  }
  function set(on){
   playing=on;cancelAnimationFrame(request);
   run.textContent=on?'Ⅱ Пауза':'▶ Пуск';run.setAttribute('aria-pressed',String(on));
   carry=0;notify();
   if(on){stamp=performance.now();request=requestAnimationFrame(tick)}
  }
  function reset(){set(false);position=constrain(0);sync()}
  function defaults(){
   read(new URLSearchParams());
   select(-1);
  }
  function refresh(rebuild=false){
   position=constrain(position);carry=0;stamp=performance.now();sync();
   change(rebuild);redraw();
  }
  function read(params){
   set(false);
   const cells=Number(params.get('tapeStep')),velocity=Number(params.get('tapeRate'));
   stride=Number.isSafeInteger(cells)&&cells>0?cells:1;
   rate=Number.isFinite(velocity)&&velocity>0?velocity:32;
   screen=params.get('tapeRate')==='screen';
   speed.value=screen?'':+rate.toPrecision(12);speed.placeholder=screen?'Экран':'';
   const bounds=(params.get('tapeSwing')||'').split(',').map(Number);
   bounce=bounds.length===2&&bounds.every(Number.isSafeInteger)&&bounds[0]<bounds[1];
   [lo,hi]=bounce?bounds:[-64,64];left.value=lo;right.value=hi;
   xor=params.get('tapeXor')==='1';
   const start=Number(params.get('tapeAt'));
   position=constrain(Number.isSafeInteger(start)?start:0);sync();
  }
  function write(params,active=true){
   for(const [key,v] of Object.entries({tapeStep:stride===1?'':stride,tapeRate:screen?'screen':rate===32?'':rate,tapeXor:xor?'1':'',tapeSwing:bounce?[lo,hi].join(','):'',tapeAt:current()})){
    if(active&&v)params.set(key,v);else params.delete(key);
   }
  }
  speed.oninput=()=>{
   const value=speed.valueAsNumber;
   if(Number.isFinite(value)&&value>0){screen=false;rate=value;carry=0;stamp=performance.now();notify()}
  };
  speed.onchange=()=>{speed.value=screen?'':+rate.toPrecision(12);change(false)};
  function seek(v){
   if(!Number.isSafeInteger(v))return;
   set(false);position=v;refresh();
  }
  function timing(cells,ms){
   stride=cells;screen=ms===0;
   if(!screen)rate=1000*stride/ms;
   speed.value=screen?'':+rate.toPrecision(12);speed.placeholder=screen?'Экран':'';
   refresh();
  }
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
  return {get offset(){return wrap(current(),width()||1)},get displacement(){return current()},
   get xor(){return xor},get stride(){return stride},get delay(){return screen?0:1000*stride/rate},
   get playing(){return playing},get limits(){return bounce?[lo,hi]:null},
   connect(fn){notify=fn},toggle:()=>run.click(),seek,timing,reset,defaults,read,write,exitZen};

 }
 return {mount,advance,swing,joinCopies,originalRow};
})();
if(typeof module!=='undefined')module.exports=TapeMotion;
