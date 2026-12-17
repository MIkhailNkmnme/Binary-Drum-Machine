"use strict";
(() => {
const $=id=>document.getElementById(id);
const scene=$("scene"),sky=$("sky"),light=$("light"),ctx=light.getContext("2d"),help=$("help");
const N=64,period=2*(N-1),stepsPerSecond=8;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const roll=i=>{const x=Math.sin(i*127.1+311.7)*43758.5453;return x-Math.floor(x)};

// Pack Pascal's rows without spacers. Outside the triangle the bit is zero.
// Row 63 (displayed as 64) is all ones. Each snapshot stores exactly one
// occupied row per column. A zero copies the previous position unchanged.
const frames=[];
for(let row=N-1;row>=0;row--){
  const positions=row===N-1?new Uint8Array(N):frames[row+1].positions.slice();
  const offset=Math.floor((N-1-row)/2);
  let ones=0;
  for(let c=0;c<N;c++){
    const k=c-offset;
    const bit=k>=0&&k<=row?MAYATNIK.seedConeBit(row,k):0;
    if(bit===1){
      positions[c]=row;
      ones++;
    }
  }
  frames[row]={positions,ones};
}

let phase=0,playing=!matchMedia("(prefers-reduced-motion: reduce)").matches;
// 64, 63, ..., 2, 1, 2, ..., 63. Both directions read the very same snapshots.
const currentRow=()=>Math.abs(N-1-phase);
const prefs="zerk.salut.2";
let power=0;
try{
  const saved=Number(localStorage.getItem(prefs));
  if(Number.isInteger(saved))power=clamp(saved,-3,2);
}catch{}
function save(){
  try{localStorage.setItem(prefs,String(power))}catch{}
}
let frameId=0,last=null,elapsed=0,hideTimer,drag,quiet=false;
let width,height,scale,left,top,ground,dx,dy;
function city(){
  const pen=sky.getContext("2d");
  pen.setTransform(scale,0,0,scale,0,0);
  const night=pen.createLinearGradient(0,0,0,height);
  for(const [pos,col] of [[0,"#030510"],[.45,"#090e25"],[.73,"#18203c"],[.88,"#382538"],[1,"#040610"]])
    night.addColorStop(pos,col);
  pen.fillStyle=night;pen.fillRect(0,0,width,height);
  for(let i=0;i<width*height/3400;i++){
    const x=roll(i)*width,y=roll(i+500)*ground;
    if(x>=left&&x<=left+N*dx&&y>=top)continue;
    pen.fillStyle=i%4?"#9fb2ea":"#ffe5be";pen.globalAlpha=.16+roll(i+800)*.54;
    const s=.4+roll(i+2300);pen.fillRect(x,y,s,s);
  }
  pen.save();
  pen.beginPath();
  pen.rect(0,0,width,height);
  pen.rect(left,top,N*dx,N*dy);
  pen.clip("evenodd");
  for(let layer=0;layer<3;layer++){
    let x=-2;
    for(let i=0;x<width;i++){
      const seed=layer*1900+i*9,w=11+roll(seed+1)*(22+layer*19);
      const edge=Math.abs(x/width-.5)*2;
      const y=ground+(height-ground)*(layer*.15+.29-(.24+edge*.4)*roll(seed+3));
      pen.globalAlpha=1;pen.fillStyle=["#101633","#090e21","#040712"][layer];
      pen.fillRect(x,y,w+1,height-y);
      if(roll(seed+4)<.3){
        pen.fillRect(x+w*.35,y-4,w*.32,5);
        pen.fillRect(x+w*.5,y-12,1,12);
        if(i%3===0){pen.fillStyle="#ec7660";pen.fillRect(x+w*.5,y-12,1.6,1.6)}
      }
      const spacing=4+layer*2;
      for(let v=y+4;v<height;v+=spacing)for(let u=x+3;u<x+w-3;u+=spacing){
        const s=roll(Math.floor(v)*311+Math.floor(u));
        if(s>.21)continue;
        pen.fillStyle=s>.07?"#ffc384":"#a0dfff";pen.globalAlpha=.15+s*2.1;
        pen.fillRect(u,v,1+layer*.65,1.5);
      }
      x+=w;
    }
  }
  pen.restore();
  pen.globalAlpha=1;
  const shade=pen.createLinearGradient(0,ground,0,height);
  shade.addColorStop(0,"#03061100");shade.addColorStop(.75,"#030611ec");shade.addColorStop(1,"#030611");
  pen.fillStyle=shade;pen.fillRect(0,ground,width,height-ground);
}

function lattice(){
  const pen=sky.getContext("2d");
  pen.fillStyle="#04091e80";
  pen.fillRect(left,top,dx*N,dy*N);
  pen.lineWidth=1/scale;
  for(let i=0;i<=N;i++){
    pen.strokeStyle=i%8===0?"#89ceff2b":"#89ceff10";
    pen.beginPath();
    pen.moveTo(left+i*dx,top);pen.lineTo(left+i*dx,ground);
    pen.moveTo(left,top+i*dy);pen.lineTo(left+N*dx,top+i*dy);
    pen.stroke();
  }
}
function resize(){
  width=scene.clientWidth;height=scene.clientHeight;
  scale=Math.min(devicePixelRatio||1,2,Math.sqrt(3800000/(width*height)));
  for(const canvas of [sky,light]){
    canvas.width=Math.ceil(width*scale);canvas.height=Math.ceil(height*scale);
  }
  ctx.setTransform(scale,0,0,scale,0,0);
  top=scene.querySelector("header").getBoundingClientRect().bottom+10;
  ground=Math.max(top+N,Math.min(height*.86,scene.querySelector("footer").getBoundingClientRect().top-10));
  dy=(ground-top)/N;
  dx=Math.min(dy*1.8,(width-24)/N);
  left=(width-N*dx)/2;
  city();lattice();syncSpeed();draw();
}

function draw(){
  const row=currentRow(),{positions,ones}=frames[row];
  ctx.clearRect(0,0,width,height);
  const unit=Math.min(dx*1.35,dy);
  const stroke=Math.max(1/scale,unit*.15),w=Math.min(dx*.72,unit*.56),h=unit*.8;
  ctx.shadowBlur=unit*scale*.65;
  for(let c=0;c<N;c++){
    const r=positions[c],x=left+(c+.5)*dx,y=top+(r+.5)*dy;
    const level=1-r/(N-1);
    ctx.shadowColor="hsl("+(216-level*55)+" 100% 58%)";
    ctx.fillStyle="hsl("+(207-level*44)+" 100% "+(70+level*22)+"%)";
    // A single numeral, drawn inside the cell even on a narrow screen.
    ctx.beginPath();
    ctx.rect(x-stroke/2,y-h/2,stroke,h);
    ctx.rect(x-w*.42,y-h*.32,w*.42,stroke);
    ctx.rect(x-w/2,y+h/2-stroke,w,stroke);
    ctx.fill();
  }
  $("waveName").textContent=(phase<N-1?"↑ ":"↓ ")+"Строка "+(row+1);
  $("counts").textContent="В строке "+ones+" из "+N;
}
let audio,master,enabled=false;
function silence(){
  if(!master)return;
  master.gain.cancelScheduledValues(audio.currentTime);
  master.gain.setTargetAtTime(0,audio.currentTime,.025);
}
function chime(){
  if(!enabled||!audio||!master||document.hidden)return;
  const row=currentRow(),{ones}=frames[row];
  const now=audio.currentTime;
  master.gain.setTargetAtTime(.22,now,.008);
  const pitch=110*2**(2*(N-1-row)/(N-1));
  const decay=Math.min(.36,1.6/(stepsPerSecond*2**power));
  for(const [ratio,gain] of [[1,.16],[2,.08*ones/N],[3,.035]]){
    const osc=audio.createOscillator(),amp=audio.createGain();
    osc.frequency.value=pitch*ratio;
    amp.gain.setValueAtTime(0,now);
    amp.gain.linearRampToValueAtTime(gain,now+.006);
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
  phase=(value+period)%period;
  draw();chime();
}
function loop(now){
  frameId=0;
  if(!playing||document.hidden)return;
  // No skipped rows, including after a slow frame.
  const interval=1000/(stepsPerSecond*2**power);
  if(last!==null)elapsed+=now-last;
  last=now;
  if(elapsed>=interval){
    elapsed%=interval;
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
function step(delta){stopAt(phase+delta)}
$("prev").onclick=()=>step(-1);
$("next").onclick=()=>step(1);
$("play").onclick=()=>{playing=!playing;syncPlay();reveal()};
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
  if(e.code==="KeyH"){quiet?reveal():hide();return}
  if(e.code==="KeyF"){full();return}
  if(e.key==="Escape")reveal();
  if(e.code==="Space"&&!e.target.closest("header button,a")){
    e.preventDefault();if(!e.repeat)$("play").click();
  }
  if(e.target===$("rate"))return;
  if(e.key==="Home"||e.key==="End"){
    e.preventDefault();stopAt(e.key==="Home"?0:N-1);return;
  }
  if(e.key==="ArrowLeft"||e.key==="ArrowRight"){
    e.preventDefault();step(e.key==="ArrowLeft"?-1:1);
  }
});
document.addEventListener("visibilitychange",syncPlay);
window.addEventListener("resize",resize);
resize();syncPlay();
})();
