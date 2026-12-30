'use strict';
// Shared Romb-2 buttons, local clock for the displayed spiral frames.
function mountSpiralStrobe({root,byId,player,playing,delay,draw}){
 const bits=byId('romb-strobe-bits'),paint=byId('romb-strobe-paint');
 const numerator=byId('romb-strobe-numerator'),denominator=byId('romb-strobe-denominator');
 const group=byId('romb-strobe-group');
 let quarters=null;
 let mono=false,rgb=false,automatic=false,inverted=false,n=1,d=1;
 let lastFrame=null,units=0,anchor=0,raf=0,paused=false;
 const {strobeManualButton:manual,strobeAutoButton:auto}=player.mountStrobe({
  root,byId,draftTwo:true,grouped:true,fieldId:'sp-player',
  manual(){if(quarters)return quarters.step();defaultChannel();setMode(false,!inverted)},
  auto(){if(quarters)return quarters.toggle();defaultChannel();setMode(!automatic,false)}
 });
 const titles=[manual.title,auto.title];
 function defaultChannel(){if(!mono&&!rgb)mono=true}
 function sync(){
  manual.title=quarters?'Остановить автоматику и один раз поменять пару треугольников':titles[0];
  auto.title=quarters?'Чередовать пары каждые полсекунды или остановить на текущей паре':titles[1];
  const running=quarters?quarters.running:automatic;
  for(const [button,on] of [[bits,mono],[paint,rgb],[manual,!running&&(!!quarters||inverted)],[auto,running]]){
   button.setAttribute('aria-pressed',String(on));
  }
  group.toggleAttribute('data-inverted',inverted);
 }
 function setMode(on,phase){
  cancelAnimationFrame(raf);raf=0;
  automatic=on;inverted=phase;
  units=0;lastFrame=null;anchor=0;
  sync();draw();
 }
 for(const button of [bits,paint])button.onclick=()=>{
  if(button===bits)mono=!mono;else rgb=!rgb;
  if(!mono&&!rgb)setMode(false,false);
  else{sync();draw()}
 };
 for(const input of [numerator,denominator]){
  input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();input.blur()}};
  input.onchange=()=>{
   const value=input.valueAsNumber;
   if(Number.isInteger(value)&&value>=1&&value<=9999){
    if(input===numerator)n=value;else d=value;
    if(automatic)setMode(true,false);
   }
   input.value=input===numerator?n:d;
  };
 }
 // Count only positions actually drawn. A pan, a search highlight and
 // the four corner copies all use the same phase as the centre.
 function update(now){
  if(!automatic||document.hidden||lastFrame===null)return;
  const still=!playing();
  if(still!==paused){
   paused=still;anchor=now;
   if(d===1)units=Number(inverted);
  }
  let extra=0;
  if(still?d===1:n>d){
   const elapsed=(now-anchor)/Math.max(1000/60,delay());
   extra=still?Math.floor(elapsed*n):Math.min(n-1,Math.floor(elapsed*n));
   if(!raf&&(still||extra<n-1))raf=requestAnimationFrame(t=>{raf=0;update(t)});
  }
  const phase=(units+extra)%(2*d)>=d;
  if(phase!==inverted){inverted=phase;group.toggleAttribute('data-inverted',phase);draw()}
 }
 function frame(step){
  if(!automatic)return;
  const now=performance.now();
  if(step!==lastFrame){
   if(lastFrame!==null)units=(units+n)%(2*d);
   lastFrame=step;anchor=now;paused=!playing();
  }
  update(now);
 }
 function refresh(){
  if(!automatic)return;
  cancelAnimationFrame(raf);raf=0;anchor=performance.now();
  if(d===1)units=Number(inverted);
  draw();
 }
 document.addEventListener('visibilitychange',refresh);
 return {frame,refresh,autoButton:auto,setQuarters(value){quarters=value;sync()},stopAuto(){if(automatic)setMode(false,false)},stop:()=>setMode(false,false),
  get mono(){return mono&&inverted},get rgb(){return rgb&&inverted}};
}

// Both standalone pages embed this same switch. Only «Авто» starts the clock.
function makeQuarterSwitch(changed){
 let pair=5,clock=null;
 function pause(){if(clock!==null)clearInterval(clock);clock=null}
 function advance(){pair^=15;changed()}
 return {
  get running(){return clock!==null},
  get pair(){return pair},
  reset(){pause();pair=5},
  step(){pause();advance()},
  toggle(){if(clock===null)clock=setInterval(advance,500);else pause();changed()}
 };
}
if(typeof module!=='undefined')module.exports={makeQuarterSwitch};
// Independent of the playback clock. These modes also work on a still frame.
function mountSpiralBlink({byId,openLens,refresh,draw,globalStrobe}){
 const lens=byId('sp-blink-lens'),quarters=byId('sp-blink-quarters');
 let mode='',phase=0,clock,selected=15;
 const sectors=byId('sp-sectors');
 const buttons=sectors.querySelectorAll('[data-sector]');
 const control=makeQuarterSwitch(()=>{globalStrobe.setQuarters(control);showPair();draw()});
 function showPair(){
  for(const b of buttons)b.toggleAttribute('data-current',!!(selected&control.pair&Number(b.dataset.sector)));
 }
 for(const button of buttons)button.onclick=()=>{
  const bit=Number(button.dataset.sector);
  selected^=bit;
  button.setAttribute('aria-pressed',String(!!(selected&bit)));
  showPair();draw();
 };
 function set(next){
  const previous=mode;
  clearInterval(clock);mode=next;phase=0;
  control.reset();
  globalStrobe.setQuarters(next==='quarters'?control:null);
  if(next==='quarters')showPair();
  if(next)globalStrobe.stopAuto();
  if(next==='lens')openLens();
  lens.setAttribute('aria-pressed',String(next==='lens'));
  quarters.setAttribute('aria-pressed',String(next==='quarters'));
  sectors.hidden=next!=='quarters';
  if(previous==='quarters'||next==='quarters')draw();
  else if(previous==='lens')refresh();
  if(next==='lens')clock=setInterval(()=>{phase^=1;refresh()},500);
 }
 const stop=()=>{if(mode)set('')};
 lens.onclick=()=>set(mode==='lens'?'':'lens');
 quarters.onclick=()=>set(mode==='quarters'?'':'quarters');
 globalStrobe.autoButton.addEventListener('click',()=>{if(mode==='lens')stop()},true);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 window.addEventListener('pagehide',stop);
 return {stop,get mode(){return mode},get inverted(){return mode==='lens'&&phase===1},
  get sectors(){return mode==='quarters'?selected&control.pair:0}};
}
