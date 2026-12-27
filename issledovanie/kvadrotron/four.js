// Четыре четверти. Все расчёты до экранного поворота, в центрах клеток.
const kvFour=(()=>{
 'use strict';
 // Горизонтальный совместный ход Ромба-2, N=512, ширина 2N−1.
 // Частный случай initializeMotion, moveBranch, drawPass и drawLowerPass
 // mayatnik-rhomb-pendulum.js. Две независимые истории от пустого поля.
 function rhomb(side,triangles){
  const depth=256,anchor=511,W=2*anchor+1,H=2*depth-1,cache=new Map();
  let field,at=0;
  return n=>{
   if(cache.has(n))return cache.get(n);
   if(!field||n<at){field=MAYATNIK.field(W,H);at=0}
   const bits=field.val;
   while(at<n){
    // До кадра 512 ветви не достигают отражения.
    const x=anchor+side*MAYATNIK.offset('pend',at++);
    MAYATNIK.cone(field,x,depth,null,undefined,null,undefined,'xor');
    for(let row=depth;row<H;row++){
     const r=H-1-row;
     for(let c=x-r;c<=x+r;c+=2){
      const i=row*W+c;
      const bit=(bits[i-W-1]===1)^(bits[i-W+1]===1);
      bits[i]=MAYATNIK.accumulateBit(bits[i],bit,'xor');
     }
    }
   }
   const f={W,H,anchor,half:depth-1,n:side*n,val:bits.slice(),holes:triangles(field,anchor)};
   cache.set(n,f);
   if(cache.size>6)cache.delete(cache.keys().next().value);
   return f;
  };
 }
 const rotate=(x,y,q)=>[[x,y],[-y,x],[-x,-y],[y,-x]][q];
 const key=(x,y)=>y*16384+x;
 // Верхняя вершина (x,y), правая (x+d,y+d), нижняя (x,y+2d),
 // левая (x−d,y+d). Отрицательное d обращает направление всех углов.
 function corners(layers,pivot,min){
  const tips=[new Map(),new Map(),new Map(),new Map()],diagonal=new Map();
  for(const {f,q,on} of layers)if(on)for(const {x,top,h} of f.holes){
   if(h<min)continue;
   const [u,v]=rotate(x,top+h-1-pivot,q);
   tips[q].set(key(u,v),{x:u,y:v,h});
  }
  for(const p of tips[1].values()){
   const k=p.x-p.y;
   if(!diagonal.has(k))diagonal.set(k,[]);
   diagonal.get(k).push(p);
  }
  const squares=[];
  for(const a of tips[0].values())for(const b of diagonal.get(a.x-a.y)||[]){
   const d=b.x-a.x;
   if(!d)continue;
   const c=tips[2].get(key(a.x,a.y+2*d)),e=tips[3].get(key(a.x-d,a.y+d));
   if(c&&e)squares.push({d,points:[a,b,c,e]});
  }
  return {tips,squares:squares.sort((a,b)=>Math.abs(b.d)-Math.abs(a.d))};
 }
 // На первом шаге между соседними записями шахматки ещё нет бита.
 // Для видимого просвета учитываем промежуток только внутри ряда.
 const gaps=new WeakMap();
 function visible(f,triangles){
  if(Math.abs(f.n)!==1)return f;
  if(!gaps.has(f)){
   const val=f.val.slice();
   for(let row=0;row<f.H;row++)for(let x=1;x<f.W-1;x++){
    const i=row*f.W+x;
    if(val[i]<0&&f.val[i-1]>=0&&f.val[i+1]>=0)val[i]=0;
   }
   gaps.set(f,{...f,holes:triangles({...f,val},f.anchor)});
  }
  return gaps.get(f);
 }
 function combine(layers,pivot,min){
  const {tips,squares}=corners(layers,pivot,min);
  const radius=Math.max(...layers.map(({f})=>Math.max(f.H-1-pivot,pivot,
    (f.half??(f.H-1))+Math.floor(Math.abs(f.n)/2))));
  const w=2*radius+1,mask=new Uint8Array(w*w),ink=new Uint8Array(w*w);
  const origin=radius*(w+1),sx=[1,w,-1,-w],sy=[w,-1,-w,1];
  for(const [k,{f,q,on}] of layers.entries())if(on){
   for(let y=0;y<f.H;y++){
    let i=origin+(y-pivot)*sy[q]-f.anchor*sx[q];
    for(let x=0,j=y*f.W;x<f.W;x++,j++,i+=sx[q]){
     if(f.val[j]<0)continue;
     ink[i]|=1<<k;
     if(f.val[j])mask[i]|=1<<k;
    }
   }
  }
  // Фактические единицы объединения во всех узлах четырёх отрезков.
  for(const s of squares){
   s.boundary=0;
   for(let k=0;k<4;k++){
    const a=s.points[k],b=s.points[(k+1)%4];
    const step=Math.sign(b.x-a.x)+w*Math.sign(b.y-a.y);
    for(let i=origin+a.y*w+a.x,t=0;t<Math.abs(s.d);t++,i+=step)if(mask[i])s.boundary++;
   }
  }
  const counts=new Uint32Array(5),line=new Uint16Array(w+1);
  let max=0;
  for(let y=0,i=0;y<w;y++){
   let prev=0;
   for(let x=1;x<=w;x++,i++){
    const m=mask[i],up=line[x];
    if(ink[i])counts[(m&1)+(m>>1&1)+(m>>2&1)+(m>>3)]++;
    line[x]=m?1+Math.min(prev,up,line[x-1]):0;
    max=Math.max(max,line[x]);prev=up;
   }
  }
  return {mask,ink,counts,w,radius,tips,squares,max};
 }
 function mount(dialog,{rows,streams,triangles,limit,preset,n,direction}){
  const el=k=>dialog.querySelector('[data-'+k+']'),canvas=dialog.querySelector('canvas');
  const ctx=canvas.getContext('2d'),image=document.createElement('canvas'),ic=image.getContext('2d');
  const src=el('src'),num=el('n'),pivot=el('pivot'),min=el('min'),pick=el('pick');
  const ctrl=new AbortController(),listen=(a,k,fn)=>a.addEventListener(k,fn,{signal:ctrl.signal});
  const click=(k,fn)=>listen(el(k),'click',fn);
  const colors=['#263644','#64bfff','#ffcc66','#ff7694','#84ffbd'],fmt=n=>n.toLocaleString('ru-RU');
  const palette=colors.map(c=>parseInt(c.slice(1),16));
  const plus=rhomb(1,triangles),minus=rhomb(-1,triangles),isR=()=>src.value==='romb';
  const read=i=>Math.max(+i.min,Math.min(+i.max,Math.trunc(i.valueAsNumber||0)));
  let model,zoom=1,dx=0,dy=0,drag=null,turn=true,timer=0;
  const controls=el('layers');
  controls.replaceChildren();
  const layers=Array.from('ABCD',(id,i)=>{
   const label=document.createElement('label'),on=document.createElement('input'),follow=document.createElement('select');
   const value=document.createElement('input'),angle=document.createElement('select');
   label.style.color=colors[i+1];on.type='checkbox';label.append(on,id);
   value.type='number';
   for(const [v,t] of [['now','Кадр К'],['last','К−1'],['anti','−К'],['fixed','Свой']])follow.add(new Option(t,v));
   for(let j=0;j<4;j++)angle.add(new Option(j*90+'°',j));
   for(const [o,name] of [[follow,'Связь'],[value,'Кадр'],[angle,'Угол']])o.setAttribute('aria-label',name+' '+id);
   controls.append(label,follow,value,angle);
   listen(value,'change',()=>{follow.value='fixed'});
   return {on,follow,value,angle};
  });
  function stop(){
   clearInterval(timer);timer=0;
   el('play').firstChild.textContent='▶ Пуск';
  }
  function setup(mode){
   stop();
   if(mode==='first'||mode==='pm'){
    src.value='romb';num.value=mode==='pm'?3:1;
   }else if(mode==='prev')src.value=direction;
   if(mode!=='same'){
    pivot.value=isR()?255:rows-1;
    min.value=isR()||rows>=128?8:2;
   }
   for(const [i,l] of layers.entries()){
    l.on.checked=true;l.angle.value=i;
    l.follow.value=i%2&&mode!=='same'?(isR()?'anti':'last'):'now';
   }
   turn=true;el('kind').value='gap';el('holes').checked=true;
   zoom=1;dx=dy=0;build();
  }
  function build(){
   const r=isR(),height=r?511:rows;
   num.max=r?512:limit;num.value=read(num);
   pivot.max=height-1;pivot.value=read(pivot);
   min.max=Math.max(2,height);min.value=read(min);
   const k=+num.value;
   el('minus').disabled=k===0;el('plus').disabled=k===+num.max;
   const frames=layers.map(({on,value,angle,follow})=>{
    value.min=r?-512:0;value.max=num.max;follow.options[2].disabled=!r;
    if(follow.value==='now')value.value=k;
    if(follow.value==='last')value.value=Math.max(0,k-1);
    if(follow.value==='anti')value.value=-k;
    value.value=read(value);
    const t=+value.value;
    const f=r?(t<0?minus(-t):plus(t)):streams[src.value](t);
    return {f:el('kind').value==='gap'?visible(f,triangles):f,q:+angle.value,on:on.checked};
   });
   model=combine(frames,+pivot.value,+min.value);
   const {mask,ink,counts,w,tips,squares,max}=model;
   image.width=image.height=w;
   const pixels=ic.createImageData(w,w),rgba=pixels.data;
   for(let i=0;i<ink.length;i++)if(ink[i]){
    const m=mask[i],c=palette[(m&1)+(m>>1&1)+(m>>2&1)+(m>>3)];
    rgba[4*i]=c>>16;rgba[4*i+1]=c>>8&255;rgba[4*i+2]=c&255;rgba[4*i+3]=255;
   }
   ic.putImageData(pixels,0,0);
   el('counts').replaceChildren(...colors.slice(1).map((color,i)=>{
    const s=document.createElement('span');s.style.color=color;
    s.textContent=(i+1)+' × 1  ·  '+fmt(counts[i+1]);return s;
   }));
   const complete=squares.filter(s=>s.boundary===4*Math.abs(s.d)).length;
   el('report').textContent='Вершины по углам 0°, 90°, 180°, 270°\n'+tips.map(t=>fmt(t.size)).join('  /  ')+
     '\nКвадратов из вершин · '+fmt(squares.length)+'   Сплошных границ · '+fmt(complete)+
     '\nБлок единиц по сетке до поворота · '+max+' × '+max;
   pick.replaceChildren();
   if(!squares.length)pick.add(new Option('Нет точного квадрата',''));
   squares.forEach(({boundary,d},i)=>pick.add(new Option('№ '+(i+1)+'  ·  '+boundary+' / '+4*Math.abs(d)+' узлов',i)));
   pick.disabled=el('left').disabled=el('right').disabled=!squares.length;
   el('hover').textContent='';
   select(0);
  }
  function select(index){
   const s=model.squares;
   pick.selectedIndex=s.length?(index+s.length)%s.length:0;
   const a=s[pick.selectedIndex];
   el('detail').textContent=a?'Сторона '+Math.abs(a.d)+'√2 · высоты дыр '+a.points.map(p=>p.h).join(', ')+
    '\n'+a.points.map(p=>'('+p.x+', '+p.y+')').join('  '):'Нет четырёх подходящих вершин. Попробуйте «Первая дырка».';
   draw();
  }
  function draw(){
   if(!model)return;
   const width=canvas.clientWidth,height=canvas.clientHeight,dpr=window.devicePixelRatio||1;
   canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
   const {w,tips,squares}=model;
   const scale=Math.max(1,Math.min(width-26,height-68))*zoom/(turn&&(!isR()||+pivot.value!==255)?w*Math.SQRT2:w);
   ctx.scale(dpr,dpr);ctx.translate(width/2+dx,height/2-14+dy);
   if(turn)ctx.rotate(Math.PI/4);
   el('turn').setAttribute('aria-pressed',turn);
   ctx.scale(scale,scale);
   ctx.imageSmoothingEnabled=false;
   ctx.drawImage(image,-w/2,-w/2);
   if(scale>9){
    ctx.beginPath();
    for(let i=0;i<=w;i++){
     ctx.moveTo(i-w/2,-w/2);ctx.lineTo(i-w/2,w/2);
     ctx.moveTo(-w/2,i-w/2);ctx.lineTo(w/2,i-w/2);
    }
    ctx.lineWidth=.6/scale;ctx.strokeStyle='#ceeaff40';ctx.stroke();
   }
   const square=squares[pick.selectedIndex];
   const mark=(p,q,selected)=>{
    const [x,y]=rotate(0,1,q),r=p.h-1;
    ctx.beginPath();ctx.moveTo(p.x,p.y);
    ctx.lineTo(p.x-r*x-r*y,p.y-r*y+r*x);ctx.lineTo(p.x-r*x+r*y,p.y-r*y-r*x);ctx.closePath();
    ctx.strokeStyle=colors[q+1];ctx.lineWidth=(selected?1.7:.85)/scale;
    ctx.globalAlpha=selected?1:.63;ctx.stroke();ctx.globalAlpha=1;
    if(selected){ctx.fillStyle=colors[q+1]+'25';ctx.fill()}
   };
   if(el('holes').checked){
    tips.forEach((set,q)=>{for(const p of set.values())mark(p,q,false)});
    square?.points.forEach((p,q)=>mark(p,q,true));
   }
   if(square){
    ctx.beginPath();square.points.forEach(p=>ctx.lineTo(p.x,p.y));ctx.closePath();
    const full=square.boundary===4*Math.abs(square.d);
    ctx.lineWidth=2/scale;ctx.strokeStyle=full?'#70ffae':'#ffdc73';
    if(!full)ctx.setLineDash([6/scale,4/scale]);ctx.stroke();ctx.setLineDash([]);
    square.points.forEach(({x,y},q)=>{
     ctx.beginPath();ctx.arc(x,y,4.5/scale,0,Math.PI*2);ctx.fillStyle=colors[q+1];ctx.fill();
     ctx.lineWidth=1/scale;ctx.strokeStyle='#09141d';ctx.stroke();
    });
   }
  }
  function fit(){zoom=1;dx=dy=0;draw()}
  function magnify(by,x=0,y=0){
   const next=Math.min(128,Math.max(.25,zoom*by));
   dx=x-(x-dx)*next/zoom;dy=y-(y-dy)*next/zoom;zoom=next;draw();
  }
  function step(d){
   num.value=+num.value+d;build();
   if(+num.value===+num.max)stop();
  }
  click('minus',()=>{stop();step(-1)});click('plus',()=>{stop();step(1)});
  click('zero',()=>{stop();num.value=0;build()});
  click('play',()=>{
   if(timer)return stop();
   if(+num.value===+num.max){num.value=0;build()}
   el('play').firstChild.textContent='Ⅱ Пауза';timer=setInterval(()=>step(1),800);
  });
  for(const mode of ['first','pm','same'])click(mode,()=>setup(mode));
  click('pair',()=>{
   stop();
   if(!isR())setup('pm');
   layers.forEach((l,i)=>{l.on.checked=i<2;l.follow.value=i%2?'anti':'now';l.angle.value=i<2?0:i});
   build();
  });
  click('prevset',()=>setup('prev'));
  click('turn',()=>{turn=!turn;draw()});
  click('back',()=>dialog.close());click('in',()=>magnify(1.5));click('out',()=>magnify(1/1.5));click('fit',fit);
  click('left',()=>select(pick.selectedIndex-1));click('right',()=>select(pick.selectedIndex+1));
  listen(pick,'change',()=>select(pick.selectedIndex));
  listen(el('holes'),'change',draw);
  listen(src,'change',()=>{
   if(!isR())direction=src.value;
   setup(isR()?'signed':'prev');
  });
  for(const o of [controls,num,pivot,min,el('kind')])listen(o,'change',()=>{stop();build()});
  listen(canvas,'wheel',e=>{
   e.preventDefault();magnify(e.deltaY<0?1.25:.8,e.offsetX-canvas.clientWidth/2,e.offsetY-canvas.clientHeight/2+14);
  });
  listen(canvas,'pointerdown',e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX-dx,e.clientY-dy]});
  listen(canvas,'lostpointercapture',()=>{drag=null});
  listen(canvas,'pointermove',e=>{
   if(drag){dx=e.clientX-drag[0];dy=e.clientY-drag[1];draw();return}
   const dpr=window.devicePixelRatio||1;
   const p=ctx.getTransform().inverse().transformPoint({x:e.offsetX*dpr,y:e.offsetY*dpr});
   const x=Math.round(p.x),y=Math.round(p.y),{radius,w,mask,ink}=model,index=(radius+y)*w+radius+x;
   el('hover').textContent=Math.max(Math.abs(x),Math.abs(y))>radius?'':'X '+x+' · Y '+y+'   '+Array.from('ABCD',(id,k)=>id+' '+(mask[index]>>k&1?'1':ink[index]>>k&1?'0':'·')).join('  ');
  });
  listen(dialog,'keydown',e=>{
   e.stopPropagation();
   if(e.key==='Enter'&&e.target.matches('input'))e.target.blur();
   if(!e.target.matches('input,select')&&['ArrowLeft','ArrowRight'].includes(e.key)){
    e.preventDefault();stop();step(e.key==='ArrowLeft'?-1:1);
   }
  });
  const observer=new ResizeObserver(draw);
  listen(dialog,'close',()=>{stop();observer.disconnect();ctrl.abort();canvas.width=1;controls.replaceChildren()});
  dialog.showModal();src.value=direction;num.value=n;
  setup(preset==='#four45'?'first':preset==='#fourpm'?'pm':'prev');
  observer.observe(canvas);
 }
 return mount;
})();
