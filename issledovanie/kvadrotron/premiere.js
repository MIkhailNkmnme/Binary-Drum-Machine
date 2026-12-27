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
  b.onclick=()=>seek(solo?order.indexOf(i)/hz:2*i+1);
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
 function score(q,k,idx){
  if(!sounding||!playing||document.hidden||beat===k)return;
  beat=k;
  const bar=Math.floor(time/2),i=idx>=0?idx:Math.min(bar,17-bar);
  if(!density[i])return;
  const root=i*4%7,gain=(.075+.06*density[i])*Math.min(1,2/rate),pan=(2*q.x-1)*.38;
  if(k%4===0)tone(root,-1,.105*Math.min(1,2/rate),0,1.96);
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
 // Для Фильмоскопа две шкалы. time — секунды сюжета либо круга,
 // pulse — непрерывный счётчик шагов, в том числе на стыке кругов.
 let held='',solo=false,loop=true,strobe=false,hz=1,rate=2,pulse=0,elapsed=0,view='film',lastView='front';
 const orders={up:[0,1,2,3,4,5,6,7,8],down:[8,7,6,5,4,3,2,1,0],
  bounce:[0,1,2,3,4,5,6,7,8,7,6,5,4,3,2,1],swap:[0,8,1,7,2,6,3,5,4]};
 let order=orders.up;
 const period=()=>solo?order.length/hz:duration;
 const frontView=()=>{yaw=pitch=0;zoom=1;stamp='';request()};
 const pointers=new Map();
 function newTime(t){
  time=Math.max(0,Math.min(period()-.00001,t));
  elapsed=time;pulse=time*rate;stamp='';last=null;
 }
 function refresh(){
  if(!film)return;
  for(const [k,v] of Object.entries({solo,loop,strobe,auto:view==='auto'}))get('[data-'+k+']').setAttribute('aria-pressed',v);
  get('[data-view]').value=view;
  timeline.max=period();
  levels.forEach((b,i)=>{b.title=(solo?'Остановиться на уровне ':'Показать уровни от 1 до ')+sizes[i];b.setAttribute('aria-label',b.title)});
  stamp='';request();
 }
 function chooseSolo(on){
  solo=on;view=on?'front':'film';newTime(0);frontView();refresh();
 }
 function startFilm(mode,sound){
  showPoster(false);chooseSolo(mode);
  if(sound)music.onclick();else play(true);
 }
 function changeZoom(z){
  zoom=Math.max(.4,Math.min(8,z));
  if(film)get('[data-fit]').textContent=Number(zoom.toFixed(1))+'×';
  request();
 }
 if(film){
  const select=get('[data-view]'),rhythm=get('[data-hz]'),speed=get('[data-rate]');
  for(const o of [rhythm,speed]){
   for(const v of (o===rhythm?[.125,.25,.5,1,1.5,2,2.5]:[.25,.5,1,1.5,2,3,4,6,8,12,16]))
    o.add(new Option(String(v).replace('.',','),v));
   o.value=o===rhythm?hz:rate;
  }
  get('[data-solo]').onclick=()=>{chooseSolo(!solo);play(true)};
  get('[data-loop]').onclick=()=>{loop=!loop;refresh()};
  get('[data-strobe]').onclick=()=>{strobe=!strobe;refresh();if(!playing)play(true)};
  get('[data-auto]').onclick=()=>{
   if(view==='auto')view=lastView;
   else{lastView=view;view='auto';elapsed=0}
   frontView();refresh();if(!playing)play(true);
  };
  select.onchange=()=>{
   if(view!=='auto')lastView=view;
   view=select.value;elapsed=0;frontView();refresh();
  };
  get('[data-order]').onchange=e=>{
   order=orders[e.target.value];if(!solo)chooseSolo(true);else newTime(0);
   refresh();play(true);
  };
  rhythm.onchange=()=>{
   const at=solo?time*hz:0;hz=+rhythm.value;
   if(!solo)chooseSolo(true);else time=at/hz;
   refresh();if(!playing)play(true);
  };
  speed.onchange=()=>{rate=+speed.value;refresh()};
  get('[data-minus]').onclick=()=>changeZoom(zoom/1.25);
  get('[data-plus]').onclick=()=>changeZoom(zoom*1.25);
  get('[data-fit]').onclick=()=>{frontView();changeZoom(1)};
  get('[data-watch]').onclick=()=>startFilm(false,true);
  get('[data-silent]').onclick=()=>startFilm(false,false);
  get('[data-nine]').onclick=()=>startFilm(true,false);
  get('[data-return]').onclick=()=>showPoster(true);
 }
 function draw(){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const ratio=Math.min(devicePixelRatio||1,2);
  if(canvas.width!==Math.round(w*ratio))canvas.width=Math.round(w*ratio);
  if(canvas.height!==Math.round(h*ratio))canvas.height=Math.round(h*ratio);
  const tickNo=poster?Math.floor(time*2):Math.floor(pulse);
  const step=tickNo%4,q=quarters[corner(step)],base=quarters[corner(0)];
  const single=solo&&!poster;
  const slot=single?Math.min(order.length-1,Math.floor(time*hz+1e-9)):0;
  const idx=single?order[slot]:-1;
  score(q,tickNo,idx);
  const sampled=strobe&&!poster?rate:0;
  const sample=t=>sampled?Math.floor(t*sampled)/sampled:t;
  const t=sample(time),clock=sample(elapsed);
  const level=single?idx+1:Math.min(9,1+Math.floor(t/2),1+Math.ceil(8*clamp((36-t)/4)));
  const gap=single?0:48*ease((t-18)/4)*ease((30-t)/4);
  for(const [i,size] of sizes.entries()){
   const j=4*i;
   poses[j]=(q.x-base.x)*size/2;
   poses[j+1]=(q.y-base.y)*size/2;
   poses[j+2]=(4-i)*gap;
   poses[j+3]=single?Number(i===idx):i?ease((t-2*i)/.65)*ease((36-t-(i-1)*.5)/.5):1;
  }
  const turn=2*Math.PI*(single?clock:t)/duration;
  let a=yaw,e=pitch,magnify=1;
  if(poster){a=2.13;e=.34}
  else if(view==='film'){
   a+=-.42+.83*Math.sin(turn)+2*Math.PI*ease(((single?clock%36:t)-16)/16);
   e+=.22+.16*Math.sin(2*turn);
  }else if(view==='rear')a+=Math.PI;
  else if(view==='turn'){a+=clock*Math.PI/5;e+=.14*Math.sin(clock*Math.PI/5)}
  else if(view==='auto'){
   // В каждом 18-секундном круге девять секунд прямо перед зрителем.
   const s=clock%18;
   a+=Math.PI*(ease((s-6)/3)+ease((s-12)/3));
   e+=.24*Math.sin(a-yaw);
   magnify=1-.24*Math.sin(Math.PI*s/9)**2;
  }else if(view!=='front'){
   const p=single?t*hz%1:(t%4)/4;
   magnify=view==='wave'?.84+.16*Math.cos(clock*Math.PI/2):.58+.42*ease(view==='in'?p:1-p);
  }
  const ca=Math.cos(a),sa=Math.sin(a),ce=Math.cos(e),se=Math.sin(e);
  const axes=[[ca,sa*se,sa*ce],[0,ce,-se],[-sa,ca*se,ca*ce]];
  let scale=zoom*magnify*.46*Math.min(w,h)/Math.hypot(rows+.5,128+4*gap),cx=w/2,cy=h/2;
  if(single){
   // Удаляем сдвиг отдельной плоскости по Z при повороте.
   // Общая рамка для всех четырёх фаз уровня сохраняет видимый ход.
   const planes=layers[idx],s=planes.size,z=planes.rhombZ;
   const radius=Math.max(rows+.5,3*s/4+Math.abs(planes.cubes[0].y));
   scale=zoom*magnify*.476*Math.min(w,h)/radius;
   cx-=scale*axes[2][0]*z;cy-=scale*axes[2][1]*z;
  }
  if(film&&get('[data-fit]').textContent!==Number(zoom.toFixed(1))+'×')get('[data-fit]').textContent=Number(zoom.toFixed(1))+'×';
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
  // Стробоскоп удерживает снимок между шагами. Изменение уровня,
  // поворот рукой, масштаб и размер окна обновляют картинку немедленно.
  const snapshot=[w,h,ratio,zoom,yaw,pitch,idx,step,t,clock,view,poster].join('/');
  if(!strobe||snapshot!==held){
   held=snapshot;
   c.resetTransform();c.clearRect(0,0,canvas.width,canvas.height);
   if(!render?.(c,axes,cx,cy,scale,ratio,poses)){
    c.setTransform(ratio,0,0,ratio,ratio*cx,ratio*cy);
    software(axes,scale);
   }
  }
  const key=[level,step,Math.floor(time),playing,single].join('/');
  if(key!==stamp){
   stamp=key;
   const chapter=time<18?'Построение':time<22?'Раскрытие':time<26?'Вращение':time<30?'Сборка':time<32?'Ромб':'Возврат';
   readout.textContent=(single?'Ромб '+sizes[idx]:chapter)+' · '+level+'/9 · '+(step+1)+' '+['↙','↗','↘','↖'][step];
   const format=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
   get('time').textContent=single?(slot+1)+' / '+order.length:format(time)+' / 0:36';
   levels.forEach((b,i)=>{
    b.toggleAttribute('data-lit',single?i===idx:i<level);
    b.setAttribute('aria-pressed',String(i===level-1));
   });
  }
  // Не округлять последнюю сотую до начала следующего цикла.
  timeline.value=Math.floor(time*100)/100;timeline.style.setProperty('--progress',time/period()*100+'%');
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
  if(playing&&last!==null){
   const delta=(now-last)/1000;
   time+=delta;elapsed+=delta;pulse+=delta*rate;
   if(time>=period()){
    if(loop)time%=period();
    else{newTime(period());play(false)}
   }
  }
  last=now;draw();
  if(playing)request();
 }
 function request(){if(!raf&&!document.hidden)raf=requestAnimationFrame(tick)}
 function play(value){
  if(value&&!loop&&time>=period()-.000011)newTime(0);
  quiet();playing=value;last=null;
  toggle.setAttribute('aria-label',toggle.title=playing?'Пауза':'Продолжить');
  toggle.textContent=playing?'Ⅱ':'▶';request();
 }
 function seek(t){newTime(t);play(false)}
 toggle.onclick=()=>play(!playing);
 get('[data-restart]').onclick=()=>{newTime(0);frontView();play(true)};
 timeline.oninput=()=>seek(+timeline.value);
 screen.hidden=!document.fullscreenEnabled;
 screen.onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch{screen.hidden=true}
 };
 document.addEventListener('fullscreenchange',()=>{
  screen.setAttribute('aria-pressed',String(!!document.fullscreenElement));request();
 });
 function gesture(){
  const [a,b]=pointers.values();
  drag=b?{span:Math.max(1,Math.hypot(b.x-a.x,b.y-a.y)),zoom}:a?{...a,yaw,pitch}:null;
 }
 canvas.onpointerdown=e=>{
  if(poster||e.button!==0||pointers.size>=2)return;
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});gesture();
 };
 canvas.onpointermove=e=>{
  if(!drag||!pointers.has(e.pointerId))return;
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  const [a,b]=pointers.values();
  if(b){changeZoom(drag.zoom*Math.hypot(a.x-b.x,a.y-b.y)/drag.span);return}
  yaw=drag.yaw+(a.x-drag.x)*.008;pitch=drag.pitch+(a.y-drag.y)*.008;request();
 };
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
  if(pointers.delete(e.pointerId))gesture();
 };
 canvas.onwheel=e=>{if(poster)return;e.preventDefault();changeZoom(zoom*Math.exp(-e.deltaY*.001))};
 window.addEventListener('keydown',e=>{
  if(poster||e.target.closest("select")||e.altKey||e.metaKey||e.ctrlKey||e.isComposing)return;
  e.stopImmediatePropagation();
  if(e.code==='Space'&&!e.target.closest('button:not([data-play])')){e.preventDefault();play(!playing)}
  if(['ArrowLeft','ArrowRight'].includes(e.key)){
   e.preventDefault();const dt=1/(solo?hz:rate);seek((time+(e.key==='ArrowRight'?dt:-dt)+period())%period());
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
 if(film){showPoster(true);if(location.hash==='#nine')startFilm(true,false)}
 else{canvas.focus();play(playing)}
}
