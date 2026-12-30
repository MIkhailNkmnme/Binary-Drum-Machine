'use strict';
// Shared Romb-2 buttons, local clock for the displayed spiral frames.
function mountSpiralStrobe({root,byId,player,playing,delay,draw}){
 const bits=byId('romb-strobe-bits'),paint=byId('romb-strobe-paint');
 const numerator=byId('romb-strobe-numerator'),denominator=byId('romb-strobe-denominator');
 const group=byId('romb-strobe-group');
 let mono=false,rgb=false,automatic=false,inverted=false,n=1,d=1;
 let lastFrame=null,units=0,anchor=0,raf=0,paused=false;
 const {strobeManualButton:manual,strobeAutoButton:auto}=player.mountStrobe({
  root,byId,draftTwo:true,grouped:true,fieldId:'sp-player',
  manual(){defaultChannel();setMode(false,!inverted)},
  auto(){defaultChannel();setMode(!automatic,false)}
 });
 function defaultChannel(){if(!mono&&!rgb)mono=true}
 function sync(){
  for(const [button,on] of [[bits,mono],[paint,rgb],[manual,!automatic&&inverted],[auto,automatic]]){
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
 return {frame,refresh,autoButton:auto,stopAuto(){if(automatic)setMode(false,false)},stop:()=>setMode(false,false),
  get mono(){return mono&&inverted},get rgb(){return rgb&&inverted}};
}

// Independent of the playback clock. These modes also work on a still frame.
function mountSpiralBlink({byId,openLens,refresh,draw,globalStrobe}){
 const lens=byId('sp-blink-lens'),quarters=byId('sp-blink-quarters');
 let mode='',phase=0,clock,selected=15;
 const sectors=byId('sp-sectors');
 for(const button of sectors.querySelectorAll('[data-sector]'))button.onclick=()=>{
  const bit=Number(button.dataset.sector);
  selected^=bit;
  button.setAttribute('aria-pressed',String(!!(selected&bit)));
  draw();
 };
 function set(next){
  const previous=mode;
  clearInterval(clock);mode=next;phase=0;
  // Only one clock at a time. Manual phase is the baseline for local inversions.
  if(next)globalStrobe.stopAuto();
  if(next==='lens')openLens();
  lens.setAttribute('aria-pressed',String(next==='lens'));
  quarters.setAttribute('aria-pressed',String(next==='quarters'));
  sectors.hidden=next!=='quarters';
  if(previous==='quarters'||next==='quarters')draw();
  else if(previous==='lens')refresh();
  if(next)clock=setInterval(()=>{
   phase^=1;
   if(mode==='lens')refresh();else draw();
  },500);
 }
 const stop=()=>{if(mode)set('')};
 lens.onclick=()=>set(mode==='lens'?'':'lens');
 quarters.onclick=()=>set(mode==='quarters'?'':'quarters');
 globalStrobe.autoButton.addEventListener('click',stop,true);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 window.addEventListener('pagehide',stop);
 return {stop,get mode(){return mode},get inverted(){return mode==='lens'&&phase===1},
  get sectors(){return mode==='quarters'?selected&(phase?10:5):0}};
}
