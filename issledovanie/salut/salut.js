"use strict";
(() => {
const $=id=>document.getElementById(id);
const scene=$("scene"),light=$("light"),ctx=light.getContext("2d"),help=$("help");
const N=64,period=2*(N-1),stepsPerSecond=8;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const triangle=Array.from({length:N},(_,row)=>
  Uint8Array.from({length:row+1},(_,k)=>MAYATNIK.seedConeBit(row,k)));

// Store one row per column. A zero keeps the position from the row below.
// In duet mode sample every other column. Centre odd-width rows on that
// parity so that the apex and the odd-width rows cannot fall between lanes.
function buildFrames(paired){
  const frames=[];
  for(let row=N-1;row>=0;row--){
    const positions=row===N-1?new Uint8Array(N):frames[row+1].positions.slice();
    let offset=Math.floor((N-1-row)/2);
    if(paired && row%2===0 && offset%2===1)offset++;
    let ones=0;
    for(let k=0;k<=row;k++){
      const c=k+offset;
      if(triangle[row][k]===1 && (!paired || c%2===0)){
        positions[c]=row;
        ones++;
      }
    }
    frames[row]={positions,ones};
  }
  return frames;
}
const single=buildFrames(false),paired=buildFrames(true);
// The full triangle precedes the repeating 126-step motion.
let phase=-1,playing=!matchMedia("(prefers-reduced-motion: reduce)").matches;
let opening=playing;
const currentRow=()=>Math.abs(N-1-phase);
const prefs="zerk.salut.2";
let power=0,duet=false,blend=false,zeroColor=$("zeroColor").value;
try{
  const saved=Number(localStorage.getItem(prefs));
  if(Number.isInteger(saved))power=clamp(saved,-3,2);
  const options=JSON.parse(localStorage.getItem("zerk.salut.display"))||{};
  duet=options.duet===true;
  blend=options.blend===true;
  if(/^#[0-9a-f]{6}$/i.test(options.zeroColor))zeroColor=options.zeroColor;
}catch{}
function save(){
  try{
    localStorage.setItem(prefs,String(power));
    localStorage.setItem("zerk.salut.display",JSON.stringify({duet,blend,zeroColor}));
  }catch{}
}
let frameId=0,last=null,elapsed=0,hideTimer,drag,quiet=false;
let width,height,scale,left,top,dx,dy,unit;
let zeros,seedZeros,seedOnes;
const zeroLayer=document.createElement("canvas");
function paintZeros(){
  zeroLayer.width=light.width;
  zeroLayer.height=light.height;
  const pen=zeroLayer.getContext("2d");
  pen.setTransform(scale,0,0,scale,0,0);
  pen.fillStyle=zeroColor;
  pen.fill(zeros,"evenodd");
}
function glyph(path,c,r,bit){
  const x=left+(c+.5)*dx,y=top+(r+.5)*dy;
  const stroke=Math.max(.85/scale,unit*.14),w=Math.min(dx*.72,unit*.56),h=unit*.8;
  if(bit){
    path.rect(x-stroke/2,y-h/2,stroke,h);
    path.rect(x-w*.42,y-h*.32,w*.42,stroke);
    path.rect(x-w/2,y+h/2-stroke,w,stroke);
  }else{
    const rim=Math.min(stroke,w*.27,h*.25);
    path.rect(x-w/2,y-h/2,w,h);
    path.rect(x-w/2+rim,y-h/2+rim,w-2*rim,h-2*rim);
  }
}
function prepareDigits(){
  zeros=new Path2D();
  seedZeros=new Path2D();
  seedOnes=new Path2D();
  for(let r=0;r<N;r++){
    for(let c=0;c<N;c++)glyph(zeros,c,r,0);
    const offset=Math.floor((N-1-r)/2);
    triangle[r].forEach((bit,k)=>glyph(bit?seedOnes:seedZeros,offset+k,r,bit));
  }
}
function resize(){
  width=scene.clientWidth;height=scene.clientHeight;
  scale=Math.min(devicePixelRatio||1,2,Math.sqrt(3800000/(width*height)));
  light.width=Math.ceil(width*scale);light.height=Math.ceil(height*scale);
  ctx.setTransform(scale,0,0,scale,0,0);
  top=scene.querySelector("header").getBoundingClientRect().bottom+10;
  const bottom=scene.querySelector("footer").getBoundingClientRect().top-10;
  dy=Math.max(1,(bottom-top)/N);
  dx=Math.min(dy*1.8,(width-24)/N);
  left=(width-N*dx)/2;
  unit=Math.min(dx*1.35,dy);
  prepareDigits();paintZeros();syncSpeed();draw();
}
function draw(){
  const origin=phase===-1;
  ctx.clearRect(0,0,width,height);
  ctx.shadowBlur=0;
  if(!blend){
    ctx.fillStyle=zeroColor;
    if(origin)ctx.fill(seedZeros,"evenodd");
    else ctx.drawImage(zeroLayer,0,0,light.width/scale,light.height/scale);
  }
  $("origin").setAttribute("aria-pressed",String(origin));
  scene.classList.toggle("duet",duet&&!origin);
  if(origin){
    ctx.fillStyle="#94eeff";
    ctx.fill(seedOnes);
    $("firstLabel").textContent="Серпинский";
    $("secondLabel").textContent="Треугольник";
    $("waveName").textContent="Шаг 0";
    $("counts").textContent="64 строки";
    light.setAttribute("aria-label","Шаг 0. Полный треугольник Серпинского.");
    return;
  }
  const row=currentRow(),other=N-1-row,up=phase<N-1;
  const first=(duet?paired:single)[row];
  const second=paired[other];
  ctx.shadowBlur=unit*scale*.5;
  for(let c=0;c<N;c++){
    // Odd indices use the reflected track, half a period later.
    const orange=duet && c%2===1;
    const r=orange?second.positions[N-1-c]:first.positions[c];
    const level=1-r/(N-1);
    if(!blend)ctx.clearRect(left+c*dx,top+r*dy,dx,dy);
    ctx.shadowColor=orange?"#ff843d":"#398fff";
    ctx.fillStyle=orange?"hsl(28 100% "+(65+level*14)+"%)":
      "hsl("+(207-level*44)+" 100% "+(70+level*22)+"%)";
    ctx.beginPath();
    glyph(ctx,c,r,1);
    ctx.fill();
  }
  $("firstLabel").textContent=duet?"Первая волна":"Серпинский";
  $("secondLabel").textContent=duet?"Вторая волна":"64 столбца";
  $("waveName").textContent=(up?"↑ ":"↓ ")+"Строка "+(row+1);
  $("counts").textContent=duet?(up?"↓ ":"↑ ")+"Строка "+(other+1):"В строке "+first.ones+" из "+N;
  light.setAttribute("aria-label",duet?"Две встречные волны, по одной единице в каждом столбце.":"Волна Серпинского, по одной единице в каждом столбце.");
}
function syncDisplay(){
  $("duet").setAttribute("aria-pressed",String(duet));
  $("blend").setAttribute("aria-pressed",String(blend));
  $("zeroColor").value=zeroColor;
  $("swatch").style.backgroundColor=zeroColor;
}
function updateDisplay(){
  syncDisplay();save();draw();reveal();
}
$("duet").onclick=()=>{duet=!duet;updateDisplay()};
$("blend").onclick=()=>{blend=!blend;updateDisplay()};
$("zeroColor").oninput=e=>{zeroColor=e.target.value;blend=false;updateDisplay()};
$("origin").onclick=()=>stopAt(-1);
let audio,master,enabled=false;
function silence(){
  if(!master)return;
  master.gain.cancelScheduledValues(audio.currentTime);
  master.gain.setTargetAtTime(0,audio.currentTime,.025);
}
function chime(){
  if(!enabled||!audio||!master||document.hidden||phase===-1)return;
  master.gain.setTargetAtTime(.22,audio.currentTime,.008);
  const row=currentRow();
  if(duet){
    tone(row,paired[row].ones/(N/2),.5);
    tone(N-1-row,paired[N-1-row].ones/(N/2),.5);
  }else tone(row,single[row].ones/N,1);
}
function tone(row,density,volume){
  const now=audio.currentTime;
  const pitch=110*2**(2*(N-1-row)/(N-1));
  const decay=Math.min(.36,1.6/(stepsPerSecond*2**power));
  for(const [ratio,gain] of [[1,.16],[2,.08*density],[3,.035]]){
    const osc=audio.createOscillator(),amp=audio.createGain();
    osc.frequency.value=pitch*ratio;
    amp.gain.setValueAtTime(0,now);
    amp.gain.linearRampToValueAtTime(gain*volume,now+.006);
    amp.gain.exponentialRampToValueAtTime(.0001,now+decay);
    osc.connect(amp).connect(master);
    osc.start(now);osc.stop(now+decay);
    osc.onended=()=>{osc.disconnect();amp.disconnect()};
  }
}
$("sound").onclick=async()=>{
  if(enabled){enabled=false;silence()}
  else{
    try{
      if(!audio){
        audio=new AudioContext();
        master=audio.createGain();master.gain.value=0;master.connect(audio.destination);
      }
      await audio.resume();
      enabled=true;chime();
    }catch{note("Звук недоступен в этом браузере")}
  }
  $("sound").setAttribute("aria-pressed",String(enabled));
};
function showPhase(value){
  opening=false;
  phase=value===-1?-1:(value+period)%period;
  draw();chime();
}
function loop(now){
  frameId=0;
  if(!playing||document.hidden)return;
  // No skipped rows, including after a slow frame.
  const interval=opening?2400:1000/(stepsPerSecond*2**power);
  if(last!==null)elapsed+=now-last;
  last=now;
  if(elapsed>=interval){
    elapsed=opening?0:elapsed%interval;
    showPhase(phase+1);
  }
  frameId=requestAnimationFrame(loop);
}
function syncPlay(){
  $("play").textContent=playing?"Ⅱ":"▶";
  $("play").setAttribute("aria-pressed",String(playing));
  $("play").setAttribute("aria-label",playing?"Пауза":"Пуск");
  $("play").title=(playing?"Пауза":"Пуск")+" · Пробел";
  if(frameId)cancelAnimationFrame(frameId);
  last=null;elapsed=frameId=0;
  if(playing&&!document.hidden)frameId=requestAnimationFrame(loop);
  else silence();
}
function stopAt(value){
  playing=false;syncPlay();reveal();showPhase(value);
}
function step(delta){
  const value=phase+delta;
  stopAt(value<-1?period-1:value===period?-1:value);
}
$("prev").onclick=()=>step(-1);
$("next").onclick=()=>step(1);
$("play").onclick=()=>{opening=false;playing=!playing;syncPlay();reveal()};
function syncSpeed(){
  $("rate").value=power;
  $("speed").textContent=ZerkPult.label(2**power);
  $("rate").setAttribute("aria-valuetext",$("speed").textContent);
  $("speed").title=(stepsPerSecond*2**power)+" шаг/с";
  ZerkPult.sync($("tempo"),(power+3)/5);
}
$("rate").oninput=()=>{power=+$("rate").value;syncSpeed();save()};
$("play").onpointerdown=e=>{
  if(e.button!==0)return;
  drag={id:e.pointerId,x:e.clientX,start:power,moved:false};
  $("play").setPointerCapture(e.pointerId);
};
$("play").onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const shift=e.clientX-drag.x;
  if(Math.abs(shift)<5&&!drag.moved)return;
  drag.moved=true;
  power=clamp(drag.start+Math.round(5*shift/ZerkPult.trackWidth($("tempo"))),-3,2);
  syncSpeed();
};
$("play").onpointerup=$("play").onpointercancel=e=>{
  if(!drag||e.pointerId!==drag.id)return;
  if(drag.moved){
    save();
    const suppress=click=>{click.stopImmediatePropagation();click.preventDefault()};
    $("play").addEventListener("click",suppress,{once:true,capture:true});
    setTimeout(()=>$("play").removeEventListener("click",suppress,true),0);
  }
  drag=null;
};
let noteId=0;
function note(text){
  $("annotation").textContent=text;$("annotation").hidden=false;
  clearTimeout(noteId);noteId=setTimeout(()=>$("annotation").hidden=true,1650);
}
light.onclick=()=>quiet?reveal():hide();
function hide(){
  clearTimeout(hideTimer);
  if(help.open)return;
  quiet=true;scene.classList.add("quiet");
}
function reveal(){
  quiet=false;scene.classList.remove("quiet");
  clearTimeout(hideTimer);
  if(document.fullscreenElement&&playing&&!help.open)hideTimer=setTimeout(hide,3400);
}
function full(){
  if(document.fullscreenElement)document.exitFullscreen();
  else if(scene.requestFullscreen)scene.requestFullscreen().catch(()=>note("Полный экран недоступен"));
  else hide();
}
$("expand").onclick=full;
document.addEventListener("fullscreenchange",()=>{reveal();resize()});
scene.addEventListener("pointermove",e=>{if(document.fullscreenElement&&e.pointerType==="mouse")reveal()});
let resume=false;
$("about").onclick=()=>{resume=playing;playing=false;syncPlay();help.showModal()};
help.onclose=()=>{playing=resume;syncPlay();reveal()};
document.addEventListener("keydown",e=>{
  if(help.open||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.target===$("zeroColor"))return;
  if(e.code==="KeyH"){quiet?reveal():hide();return}
  if(e.code==="KeyF"){full();return}
  if(e.key==="Escape")reveal();
  if(e.code==="Space"&&!e.target.closest("header button,a")){
    e.preventDefault();if(!e.repeat)$("play").click();
  }
  if(e.target===$("rate"))return;
  if(e.key==="Home"||e.key==="End"){
    e.preventDefault();stopAt(e.key==="Home"?-1:N-1);return;
  }
  if(e.key==="ArrowLeft"||e.key==="ArrowRight"){
    e.preventDefault();step(e.key==="ArrowLeft"?-1:1);
  }
});
document.addEventListener("visibilitychange",syncPlay);
window.addEventListener("resize",resize);
syncDisplay();resize();syncPlay();
})();
