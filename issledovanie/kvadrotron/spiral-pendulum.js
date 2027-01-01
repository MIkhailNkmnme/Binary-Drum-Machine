// Occupied cells of the ordinary XOR pendulum, in the same order as
// «Стыковка». Keep a small number of checkpoints for backwards seeking.
function spiralPendulumSource(){
 'use strict';
 let field,anchor,height,direction,current,interval;
 const checkpoints=new Map();
 function seek(n,order,k){
  const limit=2*n-1;
  if(n!==height||order!==direction){
   height=n;direction=order;
   const geometry=MAYATNIK.geometry(order,limit,n);
   anchor=geometry.anchor;
   field=MAYATNIK.field(geometry.W,n,'empty');
   current=0;checkpoints.clear();
   interval=Math.ceil(limit/16);
  }
  const start=k-k%interval;
  if(k<current||current<start&&checkpoints.has(start)){
   if(start)field.val.set(checkpoints.get(start));else field.val.fill(-1);
   current=start;
  }
  while(current<k){
   MAYATNIK.cone(field,anchor+MAYATNIK.offset(order,current),n);
   current++;
   if(current%interval===0&&!checkpoints.has(current))checkpoints.set(current,field.val.slice());
  }
  // Vertices occupy adjacent columns. On frame one, the unoccupied
  // cells between neighbours have no bit and must not enter the stream.
  const last=MAYATNIK.offset(order,k-1);
  const first=anchor+Math.min(last,k>1?MAYATNIK.offset(order,k-2):0);
  const gap=k===1?2:1;
  const lines=[],buffer=new Uint8Array(k+2*(n-1)),decoder=new TextDecoder();
  for(let y=0;y<n;y++){
   const left=first-y,length=k+2*y;
   let count=0;
   for(let x=0;x<length;x++){
    const bit=field.val[y*field.W+left+x];
    if(x%gap){
     if(bit!==-1)throw Error('Маятник · ожидалась пустая клетка');
     continue;
    }
    if(bit!==0&&bit!==1)throw Error('Маятник · отсутствует бит в строке '+(y+1));
    buffer[count++]=48+bit;
   }
   lines.push(decoder.decode(buffer.subarray(0,count)));
  }
  return {lines,gap};
 }
 return seek;
}

function spiralPendulumLength(n,k,mirrored){
 return k===1?(mirrored?n*n:n*(n+1)/2):
  (mirrored?(2*n-1)*k+2*(n-1)**2:n*(n+k-1));
}

function mountSpiralPendulum(dialog,host){
 'use strict';
 const panel=dialog.querySelector('#sp-pendulum'),view=panel.parentElement;
 const el=id=>panel.querySelector('[data-m="'+id+'"]');
 const order=el('order'),rhomb=el('rhomb'),rows=el('rows'),frame=el('frame'),slider=el('slider');
 const play=el('play'),both=el('both'),speed=el('speed'),fold=el('fold');
 const source=spiralPendulumSource(),prefsKey='kvadrotron:spiral:pendulum:v1';
 let n=32,k=1,limit=63,mirrored=false,linked=false,solo=null,due=false,prefs={};
 const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
 try{prefs=JSON.parse(localStorage.getItem(prefsKey))||{}}catch{}
 const savePrefs=()=>{try{localStorage.setItem(prefsKey,JSON.stringify(prefs))}catch{}};
 if([...speed.options].some(o=>o.value===prefs.speed))speed.value=prefs.speed;
 const active=()=>!panel.hidden;
 const running=()=>linked||solo!==null;
 function sync(){
  if(!active())return;
  const together=linked;
  play.textContent=running()?'Ⅱ Пауза':'▶ Пуск';
  play.setAttribute('aria-pressed',String(running()));
  both.textContent=together?'Ⅱ Оба':'▶ Вместе';
  both.setAttribute('aria-pressed',String(together));
  speed.disabled=linked;
  el('status').textContent=k+' / '+limit+(linked?' · Вместе':solo!==null?' · ▶':'')+(mirrored?' · ◇':'');
 }
 function configure(state){
  k=Number.isSafeInteger(+state[5])?+state[5]:1;
  order.value=state[6]==='pendR'?'pendR':'pend';
  mirrored=state[7]==='rhomb';
 }
 function read(height,zeroBottom=false){
  if(zeroBottom)mirrored=false;
  n=height;limit=2*n-1;k=clamp(k,1,limit);
  const {lines,gap}=source(n,order.value,k);
  if(mirrored)for(let i=n-2;i>=0;i--)lines.push(lines[i]);
  // A reflected half reuses the row contents once, excluding the base.
  const expected=spiralPendulumLength(n,k,mirrored);
  if(lines.reduce((sum,row)=>sum+row.length,0)!==expected)throw Error('Маятник · расхождение длины потока');
  rows.value=n;frame.max=slider.max=limit;frame.value=slider.value=k;
  el('total').textContent='/ '+limit;
  rhomb.setAttribute('aria-pressed',String(mirrored));
  for(const b of [play,both,slider,frame,el('prev'),el('next'),el('first'),el('tick')])b.disabled=limit===1;
  sync();
  const title='Маятник · '+order.selectedOptions[0].text+' · кадр '+k+(mirrored?' · Ромб':'');
  return {rows:lines,gap,title};
 }
 function pause(){
  due=false;
  if(solo!==null){clearInterval(solo);solo=null}
  if(linked){linked=false;host.stop()}
  sync();
 }
 function stopAll(){pause();if(host.playing())host.stop()}
 function advance(delta=0){
  k=k===limit?1:k+1;host.update(n,delta);
 }
 function single(){
  solo=setInterval(()=>{if(host.ready()){due=true;host.queue()}},Number(speed.value));
  sync();
 }
 play.onclick=()=>{
  if(running()){pause();host.save()}else single();
 };
 both.onclick=()=>{
  const stop=linked;
  stopAll();
  if(stop){host.save();return}
  linked=true;host.start();sync();
 };
 el('tick').onclick=()=>{stopAll();advance(host.stride());host.save()};
 speed.onchange=()=>{
  prefs.speed=speed.value;savePrefs();
  if(solo!==null){pause();single()}
 };
 function seek(value,save=true){
  pause();k=clamp(value,1,limit);host.update(n,0);
  if(save)host.save();
 }
 el('first').onclick=()=>seek(1);
 el('prev').onclick=()=>seek(k===1?limit:k-1);
 el('next').onclick=()=>seek(k===limit?1:k+1);
 slider.oninput=()=>seek(+slider.value,false);
 slider.onchange=host.save;
 frame.onchange=()=>seek(Number.isSafeInteger(frame.valueAsNumber)?frame.valueAsNumber:k);
 rows.onchange=()=>resize(rows.valueAsNumber);
 function resize(value){
  pause();host.update(Number.isSafeInteger(value)?clamp(value,1,512):n,0);host.save();
 }
 for(const input of [frame,rows]){
  input.onfocus=()=>{if(running()){pause();host.save()}};
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();input.blur()}};
 }
 order.onchange=()=>{host.update(n,0);host.save()};
 rhomb.onclick=()=>{host.clearBottom();mirrored=!mirrored;host.update(n,0);host.save()};
 // Keep the player inside the usable part of the view after resizing,
 // switching fields, changing the assembly toolbar or entering fullscreen.
 const grip=el('drag'),head=grip.parentElement;
 let drag=null;
 function travel(){
  const inset=key=>parseFloat(view.style.getPropertyValue('--'+key))||0;
  const left=inset('rail-left'),top=inset('sp-top')+4;
  return {left,top,w:Math.max(0,view.clientWidth-left-inset('rail-right')-panel.offsetWidth),
   h:Math.max(0,view.clientHeight-top-inset('rail-bottom')-panel.offsetHeight)};
 }
 function place(){
  if(!active()||!dialog.open||!prefs.pos)return;
  panel.dataset.placed='';
  const {left,top,w,h}=travel();
  panel.style.setProperty('--spm-x',left+prefs.pos[0]*w+'px');
  panel.style.setProperty('--spm-y',top+prefs.pos[1]*h+'px');
 }
 function position(x,y){
  const {left,top,w,h}=travel();
  prefs.pos=[clamp((x-left)/Math.max(1,w),0,1),clamp((y-top)/Math.max(1,h),0,1)];place();
 }
 function home(){
  delete prefs.pos;delete panel.dataset.placed;
  panel.style.removeProperty('--spm-x');panel.style.removeProperty('--spm-y');
  savePrefs();
 }
 grip.ondblclick=home;
 head.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||e.target.closest('[data-m=fold]'))return;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:panel.offsetLeft,top:panel.offsetTop};
  e.target.setPointerCapture(e.pointerId);
 };
 head.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(Math.hypot(dx,dy)>=4)position(drag.left+dx,drag.top+dy);
 };
 head.onlostpointercapture=()=>{if(drag)savePrefs();drag=null};
 grip.onkeydown=e=>{
  if(!e.key.startsWith('Arrow'))return;
  e.preventDefault();e.stopPropagation();
  position(panel.offsetLeft+12*((e.key==='ArrowRight')-(e.key==='ArrowLeft')),
   panel.offsetTop+12*((e.key==='ArrowDown')-(e.key==='ArrowUp')));
  savePrefs();
 };
 grip.onclick=e=>{if(!e.detail)home()};
 function compact(on){
  panel.toggleAttribute('data-fold',on);
  fold.setAttribute('aria-expanded',String(!on));fold.textContent=on?'▲':'▼';
  fold.setAttribute('aria-label',(on?'Развернуть':'Свернуть')+' плеер Маятника');place();
 }
 fold.onclick=()=>{prefs.fold=!prefs.fold;compact(prefs.fold);savePrefs()};
 compact(!!prefs.fold);
 panel.addEventListener('keydown',e=>{if(e.key!=='Escape')e.stopPropagation()});
 const observer=new ResizeObserver(place);
 observer.observe(view);observer.observe(panel);
 return {configure,read,resize,sync,pause,stopAll,running,advance,place,
  linked:()=>linked,
  takeTick(){const tick=due;due=false;return tick},
  state:()=>[k,order.value,mirrored?'rhomb':'top'],
  show(on){if(active()!==on){panel.hidden=!on;if(on)place()}},
  spiral(on){if(!on)linked=false;sync()},
  expand(){prefs.fold=false;compact(false);savePrefs()}
 };
}
