// Кватроскоп I · автономный показ одной шахматки, без записи в редактор.
function kvPremiere(options){
 'use strict';
 const {layers,sizes,rows,quarters,corner,color,render,hardware}=options;
 document.title='Премьера · Девять уровней ромба · Кватроскоп I';
 const stage=document.getElementById('kv-show'),get=s=>stage.querySelector(s);
 const canvas=get('canvas'),c=canvas.getContext('2d',{willReadFrequently:!hardware}),timeline=get('input');
 const toggle=get('[data-play]'),screen=get('[data-screen]'),readout=get('output');
 const poses=new Float32Array(4*sizes.length),duration=36;
 const clamp=x=>Math.min(1,Math.max(0,x));
 function ease(x){x=clamp(x);return x*x*(3-2*x)}
 let time=0,playing=!matchMedia('(prefers-reduced-motion: reduce)').matches;
 let yaw=0,pitch=0,zoom=1,drag=null,raf=0,last=null,stamp='';
 const levels=sizes.map((size,i)=>{
  const b=document.createElement('button');
  b.type='button';b.textContent=size;b.style.setProperty('--tone',color(size));
  b.title='Показать уровни от 1 до '+size;b.setAttribute('aria-label',b.title);
  b.onclick=()=>seek(2*i+1);
  get('[data-levels]').append(b);return b;
 });
 // Семь ступеней Хаба. Партия строится по активному уровню и углу
 // единицы. В каждом двухсекундном такте обход поднимается, затем идёт вниз.
 const music=get('[data-music]'),frequencies=[261.626,293.665,329.628,349.228,391.995,440,493.883];
 const density=sizes.map(size=>{
  const n=layers.find(l=>l.size===size)?.cubes.length||0;
  return Math.sqrt(n)*size/(2*rows);
 });
 let audio=null,sounding=false,beat=-1;
 const notes=new Set();
 function quiet(){
  beat=-1;
  for(const {osc,env} of notes){
   const now=audio.currentTime;
   env.gain.cancelScheduledValues(now);
   env.gain.setTargetAtTime(0,now,.008);osc.stop(now+.04);
  }
  notes.clear();
 }
 function tone(degree,octave,volume,pan,duration){
  const osc=audio.createOscillator(),env=audio.createGain(),stereo=audio.createStereoPanner();
  const now=audio.currentTime,note={osc,env};
  osc.frequency.value=frequencies[degree%7]*2**(octave+Math.floor(degree/7));
  stereo.pan.value=pan;
  env.gain.setValueAtTime(0,now);
  env.gain.linearRampToValueAtTime(volume,now+.018);
  env.gain.exponentialRampToValueAtTime(.0001,now+duration);
  osc.connect(env).connect(stereo).connect(audio.destination);
  osc.onended=()=>{notes.delete(note);osc.disconnect();env.disconnect();stereo.disconnect()};
  notes.add(note);osc.start(now);osc.stop(now+duration+.01);
 }
 function score(q){
  const k=Math.floor(time*2);
  if(!sounding||!playing||document.hidden||beat===k)return;
  beat=k;
  const bar=Math.floor(k/4),i=Math.min(bar,17-bar);
  if(!density[i])return;
  const root=i*4%7,gain=.075+.06*density[i],pan=(2*q.x-1)*.38;
  if(k%4===0)tone(root,-1,.105,0,1.96);
  const degree=root+2*q.x-4*q.y;
  tone(degree,0,gain,pan,.63);
  tone(degree,1,gain*.17,-pan,.29);
 }
 music.onclick=async()=>{
  if(sounding){sounding=false;quiet()}
  else try{
   audio??=new (window.AudioContext||window.webkitAudioContext)();
   await audio.resume();sounding=true;beat=-1;
   if(!playing)play(true);
  }catch{
   music.title='Звук недоступен в этом браузере';music.textContent='×';return;
  }
  music.setAttribute('aria-pressed',String(sounding));
  music.setAttribute('aria-label',music.title=sounding?'Выключить музыку ромба':'Включить музыку ромба');
 };
 function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const ratio=Math.min(devicePixelRatio||1,2);
  if(canvas.width!==Math.round(w*ratio))canvas.width=Math.round(w*ratio);
  if(canvas.height!==Math.round(h*ratio))canvas.height=Math.round(h*ratio);
  c.resetTransform();c.clearRect(0,0,canvas.width,canvas.height);
  const step=Math.floor(time*2)%4,q=quarters[corner(step)],base=quarters[corner(0)];
  score(q);
  const gap=48*ease((time-18)/4)*ease((30-time)/4);
  // Девять двухсекундных тактов. На обратном пути остаётся первый слой.
  const level=Math.min(9,1+Math.floor(time/2),1+Math.ceil(8*clamp((36-time)/4)));
  for(const [i,size] of sizes.entries()){
   const j=4*i;
   poses[j]=(q.x-base.x)*size/2;
   poses[j+1]=(q.y-base.y)*size/2;
   poses[j+2]=(4-i)*gap;
   poses[j+3]=i?ease((time-2*i)/.65)*ease((36-time-(i-1)*.5)/.5):1;
  }
  // Равные позиции камеры на концах цикла. В разнесённом виде центр
  // вращения остаётся в середине объёма, отдельно от хода битов.
  const turn=2*Math.PI*time/duration;
  const a=yaw-.42+.83*Math.sin(turn)+2*Math.PI*ease((time-16)/16);
  const e=pitch+.22+.16*Math.sin(2*turn);
  const ca=Math.cos(a),sa=Math.sin(a),ce=Math.cos(e),se=Math.sin(e);
  const axes=[[ca,sa*se,sa*ce],[0,ce,-se],[-sa,ca*se,ca*ce]];
  const scale=zoom*.46*Math.min(w,h)/Math.hypot(rows+.5,128+4*gap);
  if(!render(c,axes,w/2,h/2,scale,ratio,poses)){
   c.setTransform(ratio,0,0,ratio,ratio*w/2,ratio*h/2);
   software(axes,scale);
  }
  const key=[level,step,Math.floor(time),playing].join('/');
  if(key!==stamp){
   stamp=key;
   const chapter=time<18?'Построение':time<22?'Раскрытие':time<26?'Вращение':time<30?'Сборка':time<32?'Ромб':'Возврат';
   readout.textContent=chapter+' · '+level+'/9 · '+(step+1)+' '+['↙','↗','↘','↖'][step];
   get('time').textContent='0:'+String(Math.floor(time)).padStart(2,'0')+' / 0:36';
   levels.forEach((b,i)=>{
    b.toggleAttribute('data-lit',i<level);
    b.setAttribute('aria-pressed',String(i===level-1));
   });
  }
  timeline.value=time;timeline.style.setProperty('--progress',time/duration*100+'%');
 }
 // Без WebGL рисуем видимые грани от дальних плоскостей к ближним.
 // Для кубиков меньше двух пикселей достаточно цветной точки.
 function software(axes,scale){
  const [X,Y,Z]=axes;
  for(const layer of Z[2]>=0?[...layers].reverse():layers){
   const i=sizes.indexOf(layer.size)*4;
   const half=layer.size*poses[i+3]*scale/4;
   if(!half)continue;
   const fill=color(layer.size),z=layer.rhombZ+poses[i+2];
   c.fillStyle=fill;
   const visible=[];
   // На узком экране доля пикселя иначе почти исчезает. Для точек
   // сохраняем цвет и ослабляем яркость по линейному размеру проекции.
   const ratio=c.getTransform().a,point=2*half*ratio<1;
   if(point)c.globalAlpha=2*half*ratio;
   for(const d of layer.cubes){
    const x=d.x+poses[i],y=d.y+(d.reflectedRow?-1:1)*poses[i+1];
    const u=scale*(X[0]*x+Y[0]*y+Z[0]*z),v=scale*(X[1]*x+Y[1]*y+Z[1]*z);
    if(point)c.fillRect((Math.floor(u*ratio+canvas.width/2)-canvas.width/2)/ratio,
     (Math.floor(v*ratio+canvas.height/2)-canvas.height/2)/ratio,1/ratio,1/ratio);
    else if(half<1)c.fillRect(u-half,v-half,half*2,half*2);
    else visible.push([u,v,X[2]*x+Y[2]*y]);
   }
   c.globalAlpha=1;
   if(!visible.length)continue;
   const faces=[];
   for(let k=0;k<3;k++){
    const n=axes[k],a=axes[(k+1)%3],b=axes[(k+2)%3],s=Math.sign(n[2]);
    if(!s)continue;
    const path=new Path2D();
    for(const [j,l] of [[1,1],[-1,1],[-1,-1],[1,-1]])
     path.lineTo(half*(s*n[0]+j*a[0]+l*b[0]),half*(s*n[1]+j*a[1]+l*b[1]));
    path.closePath();faces.push([path,[.24,s<0?0:.45,0][k]]);
   }
   for(const [x,y] of visible.sort((a,b)=>a[2]-b[2])){
    c.save();c.translate(x,y);
    for(const [p,shade] of faces){
     c.fillStyle=fill;c.fill(p);
     if(shade){c.fillStyle='rgba(0,0,0,'+shade+')';c.fill(p)}
    }
    c.restore();
   }
  }
 }
 function tick(now){
  raf=0;
  if(playing&&last!==null)time=(time+(now-last)/1000)%duration;
  last=now;draw();
  if(playing)request();
 }
 function request(){if(!raf&&!document.hidden)raf=requestAnimationFrame(tick)}
 function play(value){
  quiet();playing=value;last=null;
  toggle.setAttribute('aria-label',toggle.title=playing?'Пауза':'Продолжить');
  toggle.textContent=playing?'Ⅱ':'▶';request();
 }
 function seek(t){time=Math.min(35.999,Math.max(0,t));play(false)}
 toggle.onclick=()=>play(!playing);
 get('[data-restart]').onclick=()=>{time=yaw=pitch=0;zoom=1;play(true)};
 timeline.oninput=()=>seek(+timeline.value);
 screen.hidden=!document.fullscreenEnabled;
 screen.onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch{screen.hidden=true}
 };
 document.addEventListener('fullscreenchange',()=>{
  screen.setAttribute('aria-pressed',String(!!document.fullscreenElement));request();
 });
 canvas.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return;
  canvas.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,yaw,pitch};
 };
 canvas.onpointermove=e=>{
  if(!drag||!canvas.hasPointerCapture(e.pointerId))return;
  yaw=drag.yaw+(e.clientX-drag.x)*.008;pitch=drag.pitch+(e.clientY-drag.y)*.008;request();
 };
 canvas.onlostpointercapture=()=>{drag=null};
 canvas.onwheel=e=>{e.preventDefault();zoom=Math.max(.4,Math.min(8,zoom*Math.exp(-e.deltaY*.001)));request()};
 window.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey||e.isComposing)return;
  e.stopImmediatePropagation();
  if(e.code==='Space'&&!e.target.closest('[data-screen],[data-restart],[data-music]')){e.preventDefault();play(!playing)}
  if(['ArrowLeft','ArrowRight'].includes(e.key)){
   e.preventDefault();seek((Math.floor(time*2)+(e.key==='ArrowRight'?1:-1)+72)%72/2);
  }
 },true);
 document.addEventListener('visibilitychange',()=>{
  last=null;
  if(document.hidden){quiet();cancelAnimationFrame(raf);raf=0}else request();
 });
 new ResizeObserver(request).observe(canvas);
 stage.oncancel=e=>{e.preventDefault();if(!document.fullscreenElement)location.href=get('a').href};
 stage.showModal();canvas.focus();play(playing);
}
