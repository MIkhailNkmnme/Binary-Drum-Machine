// Кватроскоп I · автономный показ одной шахматки, без записи в редактор.
function kvPremiere(options){
 'use strict';
 const {layers,sizes,rows,quarters,corner,color,render,hardware}=options;
 const stage=document.getElementById('kv-show'),get=s=>stage.querySelector(s);
 const film=stage.hasAttribute('data-filmoskop');
 if(!film)document.title='Премьера · Девять уровней ромба · Кватроскоп I';
 let poster=film;
 const canvas=get('canvas'),c=canvas.getContext('2d',{willReadFrequently:!hardware}),timeline=get('input');
 const toggle=get('[data-play]'),screen=get('[data-screen]'),readout=get('output');
 const poses=new Float32Array(4*sizes.length),duration=36;
 const clamp=x=>Math.min(1,Math.max(0,x));
 function ease(x){x=clamp(x);return x*x*(3-2*x)}
 let time=poster?23.5:0,playing=!poster&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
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
 function syncMusic(){
  music.setAttribute('aria-pressed',String(sounding));
  music.setAttribute('aria-label',music.title=sounding?'Выключить музыку ромба':'Включить музыку ромба');
 }
 music.onclick=async()=>{
  if(sounding){sounding=false;quiet()}
  else try{
   audio??=new (window.AudioContext||window.webkitAudioContext)();
   await audio.resume();
   if(poster)return;
   sounding=true;beat=-1;
   if(!playing)play(true);
  }catch{
   music.title='Звук недоступен в этом браузере';music.textContent='×';
   if(film&&!poster){
    const notice=get('[data-notice]');
    notice.textContent='Браузер не запустил звук. Показ продолжается без музыки.';
    notice.hidden=false;setTimeout(()=>notice.hidden=true,4500);
    play(true);
   }
   return;
  }
  syncMusic();
 };
 function showPoster(on){
  poster=on;stage.toggleAttribute('data-poster',on);
  time=on?23.5:0;yaw=pitch=0;zoom=1;stamp='';
  sounding=false;syncMusic();play(false);
  stage.scrollTop=0;get('[data-notice]').hidden=true;
  (on?get('[data-watch]'):canvas).focus({preventScroll:true});
 }
 if(film){
  get('[data-watch]').onclick=()=>{showPoster(false);music.onclick()};
  get('[data-silent]').onclick=()=>{showPoster(false);play(true)};
  get('[data-return]').onclick=()=>showPoster(true);
 }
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
  const a=poster?2.13:yaw-.42+.83*Math.sin(turn)+2*Math.PI*ease((time-16)/16);
  const e=poster ? .34 : pitch+.22+.16*Math.sin(2*turn);
  const ca=Math.cos(a),sa=Math.sin(a),ce=Math.cos(e),se=Math.sin(e);
  const axes=[[ca,sa*se,sa*ce],[0,ce,-se],[-sa,ca*se,ca*ce]];
  let scale=zoom*.46*Math.min(w,h)/Math.hypot(rows+.5,128+4*gap),cx=w/2,cy=h/2;
  if(poster){
   // Центрируем афишу по проекции крайних граней, включая толщину слоёв.
   const [X,Y,Z]=axes;
   let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
   for(const layer of layers){
    const j=sizes.indexOf(layer.size)*4,z=layer.rhombZ+poses[j+2];
    const dx=layer.size/4*(Math.abs(X[0])+Math.abs(Y[0])+Math.abs(Z[0]));
    const dy=layer.size/4*(Math.abs(X[1])+Math.abs(Y[1])+Math.abs(Z[1]));
    for(const d of layer.cubes){
     const x=d.x+poses[j],y=d.y+(d.reflectedRow?-1:1)*poses[j+1];
     const u=X[0]*x+Y[0]*y+Z[0]*z,v=X[1]*x+Y[1]*y+Z[1]*z;
     l=Math.min(l,u-dx);r=Math.max(r,u+dx);t=Math.min(t,v-dy);b=Math.max(b,v+dy);
    }
   }
   scale=Math.min(.9*w/(r-l),Math.max(1,h-72)/(b-t));
   cx-=scale*(l+r)/2;cy-=scale*(t+b)/2;
  }
  if(!render?.(c,axes,cx,cy,scale,ratio,poses)){
   c.setTransform(ratio,0,0,ratio,ratio*cx,ratio*cy);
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
  // Не округлять последнюю сотую до начала следующего цикла.
  timeline.value=Math.floor(time*100)/100;timeline.style.setProperty('--progress',time/duration*100+'%');
 }
 // Без WebGL рисуем видимые грани от дальних плоскостей к ближним.
 // Для кубиков меньше двух пикселей достаточно цветной точки.
 // Для мелких точек суммируем покрытие в буфере вместо отдельного
 // вызова холста на каждый бит. Порядок слоёв тот же, что для граней.
 function dots(image,layer,i,axes,scale,transform,half,fill){
  const {width:w,height:h,data}=image,[X,Y,Z]=axes;
  const unit=scale*transform.a,radius=half*transform.a;
  const z=layer.rhombZ+poses[i+2],u0=transform.e+unit*Z[0]*z,v0=transform.f+unit*Z[1]*z;
  const red=parseInt(fill.slice(1,3),16),green=parseInt(fill.slice(3,5),16),blue=parseInt(fill.slice(5),16);
  for(const d of layer.cubes){
   const x=d.x+poses[i],y=d.y+(d.reflectedRow?-1:1)*poses[i+1];
   const u=u0+unit*(X[0]*x+Y[0]*y),v=v0+unit*(X[1]*x+Y[1]*y);
   if(u+radius<0||v+radius<0||u-radius>=w||v-radius>=h)continue;
   const point=radius<.5;
   const x0=Math.max(0,Math.floor(point?u:u-radius)),x1=Math.min(w,point?x0+1:Math.ceil(u+radius));
   const y0=Math.max(0,Math.floor(point?v:v-radius)),y1=Math.min(h,point?y0+1:Math.ceil(v+radius));
   for(let py=y0;py<y1;py++){
    const dy=point?2*radius:Math.min(py+1,v+radius)-Math.max(py,v-radius);
    for(let px=x0;px<x1;px++){
     const a=point?dy:dy*(Math.min(px+1,u+radius)-Math.max(px,u-radius));
     const k=(py*w+px)*4,back=(1-a)*data[k+3]/255,total=a+back;
     if(!total)continue;
     data[k]=(red*a+data[k]*back)/total;
     data[k+1]=(green*a+data[k+1]*back)/total;
     data[k+2]=(blue*a+data[k+2]*back)/total;
     data[k+3]=255*total;
    }
   }
  }
 }
 const tile=document.createElement('canvas'),brush=tile.getContext('2d');
 function software(axes,scale){
  const [X,Y,Z]=axes,transform=c.getTransform();
  let image=null;
  for(const layer of Z[2]>=0?[...layers].reverse():layers){
   const i=sizes.indexOf(layer.size)*4;
   const half=layer.size*poses[i+3]*scale/4;
   if(!half)continue;
   const fill=color(layer.size),z=layer.rhombZ+poses[i+2];
   if(half<1){
    image??=c.getImageData(0,0,canvas.width,canvas.height);
    dots(image,layer,i,axes,scale,transform,half,fill);
    continue;
   }
   if(image){c.putImageData(image,0,0);image=null}
   const visible=[];
   for(const d of layer.cubes){
    const x=d.x+poses[i],y=d.y+(d.reflectedRow?-1:1)*poses[i+1];
    const u=scale*(X[0]*x+Y[0]*y+Z[0]*z),v=scale*(X[1]*x+Y[1]*y+Z[1]*z);
    visible.push([u,v,X[2]*x+Y[2]*y]);
   }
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
   function cube(ctx){
    for(const [p,shade] of faces){
     ctx.fillStyle=fill;ctx.fill(p);
     if(shade){ctx.fillStyle='rgba(0,0,0,'+shade+')';ctx.fill(p)}
    }
   }
   visible.sort((a,b)=>a[2]-b[2]);
   if(visible.length>200){
    // Все кубики уровня видны под одним углом. Один раз за кадр
    // строим их грани с текущим освещением, затем рисуем по глубине.
    const ratio=transform.a,r=Math.ceil(half*ratio*Math.sqrt(3))+1;
    if(tile.width!==r*2)tile.width=tile.height=r*2;
    brush.setTransform(ratio,0,0,ratio,r,r);
    brush.clearRect(-r/ratio,-r/ratio,2*r/ratio,2*r/ratio);cube(brush);
    const side=2*r/ratio;
    for(const [x,y] of visible)c.drawImage(tile,x-side/2,y-side/2,side,side);
   }else for(const [x,y] of visible){
    c.save();c.translate(x,y);cube(c);c.restore();
   }
  }
  if(image)c.putImageData(image,0,0);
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
  if(poster||!e.isPrimary||e.button!==0)return;
  canvas.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,yaw,pitch};
 };
 canvas.onpointermove=e=>{
  if(!drag||!canvas.hasPointerCapture(e.pointerId))return;
  yaw=drag.yaw+(e.clientX-drag.x)*.008;pitch=drag.pitch+(e.clientY-drag.y)*.008;request();
 };
 canvas.onlostpointercapture=()=>{drag=null};
 canvas.onwheel=e=>{if(poster)return;e.preventDefault();zoom=Math.max(.4,Math.min(8,zoom*Math.exp(-e.deltaY*.001)));request()};
 window.addEventListener('keydown',e=>{
  if(poster||e.altKey||e.metaKey||e.ctrlKey||e.isComposing)return;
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
 stage.oncancel=e=>{
  e.preventDefault();
  if(document.fullscreenElement)return;
  if(!film)location.href=get('a').href;
  else if(!poster)showPoster(true);
 };
 stage.showModal();
 if(film)showPoster(true);
 else{canvas.focus();play(playing)}
}
