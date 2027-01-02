// Ordinary XOR pendulum. Each vertex touches one parity of the lattice.
// Row y, column c uses bit (c+y)/2 rounded down. Its parents in the
// previous row are bits i-1 and i in the same parity plane. The occupied
// span is known separately, so zero bits never create new cells in a gap.
function spiralPendulumSource(core){
 'use strict';
 core??=MAYATNIK;
 let field,anchor,height,direction,current,interval,stride;
 const checkpoints=new Map();
 function cone(a){
  const start=a>>>1,first=start>>>5,low=~0<<(start&31);
  let row=(a&1)*height*stride;
  field[row+first]|=1<<(start&31);
  for(let y=1;y<height;y++){
   const last=(start+y)>>>5,high=~0>>>(31-((start+y)&31));
   // A parent immediately outside the cone also contributes at the edge.
   let carry=first?field[row+first-1]>>>31:0;
   for(let j=first;j<=last;j++){
    const word=field[row+j],incoming=word^((word<<1)|carry);
    field[row+stride+j]^=incoming&(j===first?low:~0)&(j===last?high:~0);
    carry=word>>>31;
   }
   row+=stride;
  }
 }
 function seek(n,order,k){
  const limit=2*n-1;
  if(n!==height||order!==direction){
   const geometry=core.geometry(order,limit,n);
   anchor=geometry.anchor;
   stride=Math.ceil((geometry.W+n-1)/64);
   checkpoints.clear();
   field=new Uint32Array(2*n*stride);
   height=n;direction=order;current=0;
   // Keep checkpoint storage bounded even for long runs on large fields.
   const copies=Math.min(16,Math.floor(64*1024*1024/field.byteLength));
   interval=copies?Math.ceil(limit/copies):limit+1;
  }
  const start=k-k%interval;
  if(k<current||current<start&&checkpoints.has(start)){
   if(start)field.set(checkpoints.get(start));else field.fill(0);
   current=start;
  }
  while(current<k){
   cone(anchor+core.offset(order,current));
   current++;
   if(current%interval===0&&!checkpoints.has(current))checkpoints.set(current,field.slice());
  }
  const last=core.offset(order,k-1);
  const first=anchor+Math.min(last,k>1?core.offset(order,k-2):0);
  const gap=k===1?2:1;
  const lines=[],buffer=new Uint8Array(k+2*(n-1)),decoder=new TextDecoder();
  for(let y=0;y<n;y++){
   const end=first+k+2*y,row=y*stride;
   let count=0;
   for(let c=first;c<end;c+=gap){
    const i=row+(c&1)*height*stride+(c>>>6);
    buffer[count++]=48+((field[i]>>>(c>>>1))&1);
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
  pause();
  const requested=Number.isSafeInteger(value)&&value>=1?value:n;
  host.update(requested,0);host.save();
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
if(typeof module!=='undefined')module.exports={spiralPendulumSource,spiralPendulumLength};
