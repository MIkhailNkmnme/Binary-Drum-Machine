"use strict";
(() => {
const $=id=>document.getElementById(id);
const scene=$("scene"),sky=$("sky"),light=$("light"),ctx=light.getContext("2d");
const waves=[...document.querySelectorAll("#waves button")],help=$("help");
const D=64,W=2*D-1,H=80,hz=60,beat=204;
// Run the same clock for every launch. Linger near a crest so the XOR holes can be read.
function flightTime(at){
  return (at-.84*beat/(2*Math.PI)*Math.sin(2*Math.PI*at/beat))/hz;
}
const mod=(v,m)=>((v%m)+m)%m,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const roll=i=>{const x=Math.sin(i*127.1+311.7)*43758.5453;return x-Math.floor(x)};
const names=["Шкалы вверх","Серпинский","Серпинский вниз","Шкалы вниз"];
const schemes=[
  ["#ff3357","#ff763d","#ffd272","#fff1cb"],
  ["#2759ff","#079efe","#17e6da","#d0ffef"],
  ["#a876ff","#ff528d","#ff8c49","#ffe79d"],
  ["#28d6de","#3578fe","#9961ff","#ffc1fb"]
];
const prefs="zerk.salut.1";
let saved={};
try{saved=JSON.parse(localStorage.getItem(prefs))||{}}catch{}
let xor=saved.xor!==false,pairs=saved.pairs===true,floor=[0,8,16,24].includes(saved.floor)?saved.floor:0;
let power=Number.isInteger(saved.power)?clamp(saved.power,-3,2):0;
function save(){
  try{localStorage.setItem(prefs,JSON.stringify({xor,pairs,floor,power}))}catch{}
}
let tick=beat,playing=!matchMedia("(prefers-reduced-motion: reduce)").matches;
let frameId=0,last=0,lastTick=-1,hideTimer,drag,quiet=false;
let width,height,scale,left,ground,dx,dy;
const packets=[],shots=[],grid=new Uint16Array(W*H),hue=new Uint8Array(W*H);
const velocity=new Float32Array(W*H);
const cone=MAYATNIK.field(W,D,"empty");
MAYATNIK.cone(cone,D-1,D,null,undefined,null,undefined,"xor");
const parent=(r,x)=>x>=0&&x<W&&cone.val[r*W+x]===1?1:0;
// Store both incoming contributions. A zero in a row can be two parents or none.
for(let r=0;r<D;r++){
  for(let c=D-1-r;c<=D-1+r;c+=2){
    const parents=r===0?1:parent(r-1,c-1)+parent(r-1,c+1);
    packets.push({r,c,parents});
  }
}
function place(c,y,v,color){
  const row=Math.round(y);
  if(row<0||row>=H)return;
  const i=row*W+c;
  grid[i]++;
  hue[i]=color;
  velocity[i]=v;
}
// A shared acceleration in cells per second squared. Both parents hit the
// same integer height at t=0, arriving from opposite sides of their apices.
function volley(index,time){
  const fractal=index===1||index===2,inverted=index>=2;
  for(const {r,c,parents} of packets){
    const count=fractal?parents:1;
    if(!count)continue;
    const level=inverted?r:D-1-r;
    const target=10+level;
    const tint=index*16+Math.round(15*level/(D-1));
    const stagger=.16*Math.cos((c-63)*.143)+.09*Math.sin(r*.31);
    for(let k=0;k<count;k++){
      const offset=count===2?(k?1:-1)*.068:stagger;
      const y=target+12*time*(2*offset-time);
      const v=24*(offset-time);
      if(y>=0&&(v>=0||y>=Math.min(floor,target)))place(c,y,v,tint);
    }
  }
}
function populate(){
  grid.fill(0);
  const now=flightTime(tick);
  const closest=Math.round(tick/beat);
  for(let i=closest-1;i<=closest+1;i++){
    const t=now-beat*i/hz;
    if(Math.abs(t)<2.9)volley(mod(i,4),t);
  }
  for(const shot of shots){
    const t=now-shot.start;
    const y=shot.top-12*t*t;
    if(y>=0&&(t<=0||y>=floor))place(shot.c,y,-24*t,15);
  }
}
function colorAt(i){
  const t=(i%16)/5,s=schemes[Math.floor(i/16)],k=Math.min(2,Math.floor(t));
  return [1,3,5].map(p=>{
    const a=parseInt(s[k].slice(p,p+2),16),b=parseInt(s[k+1].slice(p,p+2),16);
    return Math.round(a+(b-a)*(t-k));
  });
}
const palette=Array.from({length:64},(_,i)=>colorAt(i));
palette.push([255,60,122]);
const inks=palette.map(rgb=>"rgb("+rgb.join(",")+")");
function glow(rgb){
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=64;
  const pen=canvas.getContext("2d"),g=pen.createRadialGradient(32,32,0,32,32,32);
  for(const [r,a] of [[0,.96],[.12,.65],[.32,.26],[.6,.065],[1,0]])
    g.addColorStop(r,"rgba("+rgb.join(",")+","+a+")");
  pen.fillStyle=g;pen.fillRect(0,0,64,64);return canvas;
}
const flares=palette.map(glow);
function halo(pen,i,x,y,w,h,alpha){
  pen.globalAlpha=alpha;
  pen.drawImage(flares[i],x-w/2,y-h/2,w,h);
}
function city(){
  const pen=sky.getContext("2d");
  pen.setTransform(scale,0,0,scale,0,0);
  const night=pen.createLinearGradient(0,0,0,height);
  for(const [pos,col] of [[0,"#030510"],[.45,"#090e25"],[.73,"#18203c"],[.88,"#382538"],[1,"#040610"]])
    night.addColorStop(pos,col);
  pen.fillStyle=night;pen.fillRect(0,0,width,height);
  for(let i=0;i<width*height/3400;i++){
    const x=roll(i)*width,y=roll(i+500)*ground;
    pen.fillStyle=i%4?"#9fb2ea":"#ffe5be";pen.globalAlpha=.16+roll(i+800)*.54;
    const s=.4+roll(i+2300);pen.fillRect(x,y,s,s);
  }
  for(let i=0;i<8;i++)halo(pen,i%2?4:17,roll(87+i)*width,ground,width*.43,height*.33,.1);
  for(let layer=0;layer<3;layer++){
    let x=-2;
    for(let i=0;x<width;i++){
      const seed=layer*1900+i*9,w=11+roll(seed+1)*(22+layer*19);
      const edge=Math.abs(x/width-.5)*2;
      const y=ground+height*(layer*.035+.006-(.024+edge*.115)*roll(seed+3));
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
  pen.globalAlpha=1;
  const shade=pen.createLinearGradient(0,ground,0,height);
  shade.addColorStop(0,"#03061100");shade.addColorStop(.75,"#030611ec");shade.addColorStop(1,"#030611");
  pen.fillStyle=shade;pen.fillRect(0,ground,width,height-ground);
}
function resize(){
  width=scene.clientWidth;height=scene.clientHeight;
  scale=Math.min(devicePixelRatio||1,2,Math.sqrt(3800000/(width*height)));
  for(const canvas of [sky,light]){
    canvas.width=Math.ceil(width*scale);canvas.height=Math.ceil(height*scale);
  }
  ctx.setTransform(scale,0,0,scale,0,0);
  const top=$("scene").querySelector("header").getBoundingClientRect().bottom+10;
  ground=Math.min(height*.855,scene.querySelector("footer").getBoundingClientRect().top-10);
  dy=Math.max(1,(ground-top)/H);
  dx=Math.min(dy*1.14,(width-28)/W);
  left=(width-(W-1)*dx)/2;
  city();syncSpeed();draw();
}

// Keep the light at odd cells. Only the optional pink overlay reveals a cancelled pair.
function draw(){
  populate();
  ctx.clearRect(0,0,width,height);
  ctx.globalCompositeOperation="lighter";
  const wave=mod(Math.round(tick/beat),4);
  const t=tick/hz,cell=Math.min(dx,dy),unit=Math.min(dx*1.4,dy);
  let total=0,removed=0,lit=0;
  const top=new Int16Array(W).fill(-1);
  for(let i=0;i<grid.length;i++){
    const count=grid[i];
    if(!count)continue;
    total+=count;removed+=count>>1;
    const visible=!xor||count%2;
    if(visible)lit++;
    if(!visible&&!(pairs&&count>=2))continue;
    const c=i%W,r=Math.floor(i/W),x=left+c*dx,y=ground-r*dy;
    const color=pairs&&count>=2?64:hue[i];
    const v=velocity[i],speed=Math.min(1,Math.abs(v)/49);
    const shimmer=.79+.2*Math.sin(t*6.7+c*9+r*13);
    top[c]=r;
    const burst=r===73||c===0||c===W-1;
    const radius=cell*(burst?10:5.6);
    halo(ctx,color,x,y,radius,radius,.42*shimmer);
    // The trailing end points towards the previous position.
    if(speed>.045){
      const tail=(v>0?1:-1)*speed*dy*(1.35+roll(i)*2.4);
      ctx.globalAlpha=.28*shimmer;ctx.fillStyle=inks[color];
      ctx.fillRect(x-cell*.073,y,cell*.146,tail);
      halo(ctx,color,x,y+tail*.38,cell*1.5,Math.abs(tail)*1.9,.29);
    }
    ctx.fillStyle=inks[color];ctx.globalAlpha=shimmer;
    const w=Math.max(.9,Math.min(dx*.86,unit*.64)),h=Math.max(1,unit*.72);
    if(unit>=6){
      // A tiny numeral one in every lit cell.
      const line=Math.max(1,unit*.15);
      ctx.fillRect(x-line/2,y-h/2,line,h);
      ctx.fillRect(x-w*.39,y-h*.31,w*.42,line);
      ctx.fillRect(x-w/2,y+h/2-line,w,line);
    }else ctx.fillRect(x-w*.5,y-h*.5,w,h);
    ctx.globalAlpha=.74*shimmer;
    ctx.fillStyle="#fffae8";ctx.fillRect(x-.55,y-h*.43,1.1,Math.max(.9,h*.31));
    if(burst||roll(i+13)>.964){
      const ray=cell*(burst?2.3:.85)*shimmer;
      ctx.globalAlpha=burst ? .83 : .5;
      ctx.fillRect(x-ray,y-.45,ray*2,.9);
      ctx.fillRect(x-.4,y-ray,.8,ray*2);
    }
  }
  // Embers from the crest of each column. They do not contribute to the bit grid.
  for(let c=0;c<W;c++){
    if(top[c]<0)continue;
    const i=top[c]*W+c,color=hue[i],x=left+c*dx,y=ground-top[c]*dy;
    if(top[c]<9)halo(ctx,color,x,ground,5*dx,6*dy,.32);
    if(c%2)continue;
    for(let j=0;j<5;j++){
      const seed=c*17+j,age=mod(t*.91+roll(seed)*3,1);
      const spread=(roll(seed+731)-.5)*cell*9;
      const ex=x+age*spread,ey=y+cell*(6*age*age-5*age*roll(seed+411));
      ctx.globalAlpha=(1-age)*.85;ctx.fillStyle=inks[color];
      ctx.fillRect(ex,ey,Math.max(.7,cell*.15),Math.max(1,cell*.21));
    }
  }
  ctx.globalAlpha=1;ctx.globalCompositeOperation="source-over";
  const text=lit+" / "+total+" · "+removed+" "+(removed%10===1&&removed%100!==11?"пара":
    [2,3,4].includes(removed%10)&&![12,13,14].includes(removed%100)?"пары":"пар");
  if($("counts").textContent!==text)$("counts").textContent=text;
  if($("waveName").textContent!==names[wave]){
    $("waveName").textContent=names[wave];
    waves.forEach((b,i)=>b.setAttribute("aria-pressed",String(i===wave)));
  }
}
let audio,master,enabled=false;
function silence(){
  if(!master)return;
  master.gain.cancelScheduledValues(audio.currentTime);
  master.gain.setTargetAtTime(0,audio.currentTime,.025);
}
function chime(){
  if(!enabled||!audio||!master||document.hidden)return;
  let bits=0,moment=0,center=0;
  for(let i=0;i<grid.length;i++){
    if(!(xor?grid[i]%2:grid[i]))continue;
    bits++;moment+=Math.floor(i/W);center+=Math.abs(i%W-(D-1));
  }
  if(!bits)return;
  const now=audio.currentTime;
  master.gain.setTargetAtTime(.22,now,.015);
  const pitch=110*[1,9/8,5/4,3/2,5/3,2,9/4,5/2][Math.min(7,Math.floor(moment/bits/10))];
  const octave=center/bits>28?1:2;
  for(const [ratio,gain] of [[1,.16],[octave*2,.055],[3+(bits%2),.022]]){
    const osc=audio.createOscillator(),amp=audio.createGain();
    osc.frequency.value=pitch*ratio;
    amp.gain.setValueAtTime(0,now);
    amp.gain.linearRampToValueAtTime(gain,now+.018);
    amp.gain.exponentialRampToValueAtTime(.0001,now+.95);
    osc.connect(amp).connect(master);
    osc.start(now);osc.stop(now+1);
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
function loop(now){
  frameId=0;
  if(!playing||document.hidden)return;
  if(last)tick+=Math.min(100,now-last)*hz*.001*2**power;
  last=now;
  const step=Math.floor(tick);
  if(step!==lastTick){
    draw();
    if(Math.floor(step/17)!==Math.floor(lastTick/17))chime();
    lastTick=step;
  }
  frameId=requestAnimationFrame(loop);
}
function syncPlay(){
  $("play").textContent=playing?"Ⅱ":"▶";
  $("play").setAttribute("aria-pressed",String(playing));
  $("play").setAttribute("aria-label",playing?"Пауза":"Пуск");
  $("play").title=(playing?"Пауза":"Пуск")+" · Пробел";
  if(frameId)cancelAnimationFrame(frameId);
  last=frameId=0;
  if(playing&&!document.hidden)frameId=requestAnimationFrame(loop);
  else silence();
}
function stopAt(value){
  playing=false;syncPlay();reveal();tick=value;lastTick=-1;draw();
}
function step(delta){stopAt(Math.round(tick)+delta)}
waves.forEach((button,i)=>button.onclick=()=>{
  shots.length=0;stopAt(i*beat);chime();
});
$("prev").onclick=()=>step(-1);
$("next").onclick=()=>step(1);
$("play").onclick=()=>{playing=!playing;syncPlay();reveal()};
function syncSpeed(){
  $("rate").value=power;
  $("speed").textContent=ZerkPult.label(2**power);
  $("rate").setAttribute("aria-valuetext",$("speed").textContent);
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
function syncBits(){
  $("xor").setAttribute("aria-pressed",String(xor));
  $("pairs").setAttribute("aria-pressed",String(pairs));
  $("floor").firstElementChild.textContent="↓ "+floor;
  $("floor").title="Исчезновение при падении на уровне "+floor;
  $("counts").title="Светящихся клеток / единиц в полёте · совпавших пар";
}
$("xor").onclick=()=>{xor=!xor;syncBits();save();draw()};
$("pairs").onclick=()=>{pairs=!pairs;syncBits();save();draw()};
$("floor").onclick=()=>{floor=(floor+8)%32;syncBits();save();draw()};
let noteId=0;
function note(text){
  $("annotation").textContent=text;$("annotation").hidden=false;
  clearTimeout(noteId);noteId=setTimeout(()=>$("annotation").hidden=true,1650);
}
light.onclick=e=>{
  if(quiet){reveal();return}
  if(e.clientX<left-dx||e.clientX>left+W*dx){
    hide();return;
  }
  const c=clamp(Math.round((e.clientX-left)/dx),0,W-1);
  const top=clamp(Math.round((ground-e.clientY)/dy),1,H-1);
  if(shots.length>=512)shots.shift();
  shots.push({c,top,start:flightTime(tick)+(playing?Math.sqrt(top/12):0)});
  draw();chime();
  if(!playing){
    const count=grid[top*W+c];
    note("Столбец "+(c+1)+" · ряд "+top+" · "+count+" → "+(xor?count%2:1));
  }
};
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
  if(e.code==="Space"&&!e.target.closest("button,a")){
    e.preventDefault();if(!e.repeat)$("play").click();
  }
  if(e.target===$("rate"))return;
  if(e.key==="ArrowLeft"||e.key==="ArrowRight"){
    e.preventDefault();step(e.key==="ArrowLeft"?-1:1);reveal();
  }
});
document.addEventListener("visibilitychange",syncPlay);
window.addEventListener("resize",resize);
syncBits();$("waveName").textContent="";resize();syncPlay();
})();
