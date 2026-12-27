// Стыковка. Координаты сравниваем до проекции камеры в половинах клетки.
// Начало XY — центр первой единицы, ось Y вниз. Кадр n — n конусов.
const kvDock=(()=>{
 'use strict';
 const green='#5af5ab',red='#ff737e',blue='#9ad9ff',gold='#ffdc85';
 const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
 const key=(x,y)=>y*16384+x;
 const names=['Слева','Снизу','Справа','Отражение'];
 // h(r,c) — наибольшее число нулевых рядов с концом в (r,c).
 // Если треугольник вложен в больший, он вложен и в один из трёх
 // треугольников с концом на следующей строке. Пропускаем эти копии.
 function triangles({W,H,val},anchor){
  let prev=new Uint16Array(W+2),line=new Uint16Array(W+2);
  const holes=[];
  for(let r=0;r<=H;r++){
   line.fill(0);
   if(r<H)for(let c=1;c<=W;c++)if(val[r*W+c-1]===0)
    line[c]=1+Math.min(prev[c-1],prev[c],prev[c+1]);
   for(let c=1;c<=W;c++){
    const h=prev[c];
    if(h<2||Math.max(line[c-1],line[c],line[c+1])>h)continue;
    holes.push({x:c-1-anchor,top:r-h,h});
   }
   [line,prev]=[prev,line];
  }
  return holes.sort((a,b)=>b.h-a.h||a.top-b.top||a.x-b.x);
 }
 // Размер окна не влияет на координаты. При перемотке назад повторяем
 // ходы от пустого поля. Кэш содержит только кадры рядом с окном.
 function pendulum(rows,limit,direction='pend'){
  const {W,anchor}=MAYATNIK.geometry(direction,limit,rows),cache=new Map();
  let f,at=0;
  return n=>{
   if(cache.has(n))return cache.get(n);
   if(!f||n<at){f=MAYATNIK.field(W,rows,'empty');at=0}
   while(at<n)MAYATNIK.cone(f,anchor+MAYATNIK.offset(direction,at++),rows);
   const frame={n,direction,W,anchor,H:rows,val:f.val.slice(),holes:triangles(f,anchor)};
   cache.set(n,frame);
   if(cache.size>12)cache.delete(cache.keys().next().value);
   return frame;
  };
 }
 function match(frame,layers,min,outer,bottom){
  const points=new Map(),links=new Set();
  const holes=frame.holes.filter(h=>h.h>=min&&(bottom||h.top+h.h<frame.H)).map(({x,top,h})=>{
   // По центрам крайних нулей либо по внешним верхним углам
   // основания. Во втором случае продолжение под 45° даёт тот же низ.
   const cx=2*x,cy=2*top-Number(outer),r=2*(h-1)+Number(outer);
   const vertices=[[cx-r,cy],[cx,cy+r],[cx+r,cy],[cx,cy-r]].map(([u,v])=>{
    const k=key(u,v);
    if(!points.has(k))points.set(k,{x:u,y:v,cubes:[]});
    return points.get(k);
   });
   return {x,top,h,vertices};
  });
  // Не материализуем все восемь вершин каждого кубика. Две вершины
  // на одной прямой вдоль Z дают одну точку XY одной и той же грани.
  if(points.size)for(const {size:s,positions,z,colors} of layers){
   for(let i=0;i<positions.length;i+=3){
    const x=positions[i],y=positions[i+1];
    let cube;
    for(let corner=0;corner<4;corner++){
     const p=points.get(key(x+(corner&1)*s,y+(corner>>1)*s));
     if(!p)continue;
     cube??={x,y,s,z,color:colors[positions[i+2]]};
     p.cubes.push(cube);
    }
   }
  }
  let corners=0,edges=0,faces=0,diagonals=0,linked=0,all=0;
  for(const hole of holes){
   const v=hole.vertices;
   hole.hits=v.filter(p=>p.cubes.length).length;
   corners+=hole.hits;linked+=Number(hole.hits>0);all+=Number(hole.hits===4);
   hole.edges=v.map((p,i)=>{
    const q=v[(i+1)%4];
    const shared=p.cubes.filter(c=>q.cubes.includes(c));
    // Пара на одной грани может оказаться концами диагонали.
    return shared.length?(p.x===q.x||p.y===q.y?'edge':'diagonal'):'';
   });
   edges+=hole.edges.filter(e=>e==='edge').length;
   diagonals+=hole.edges.filter(e=>e==='diagonal').length;
   hole.face=hole.edges.every(e=>e==='edge')&&v[0].cubes.some(c=>v.every(p=>p.cubes.includes(c)));
   faces+=Number(hole.face);
   for(const [j,p] of v.entries())for(const c of p.cubes)
    links.add([hole.x,hole.top,hole.h,j,c.s,c.x,c.y].join('/'));
  }
  return {frame,holes,links,layers,corners,edges,faces,diagonals,linked,all};
 }
 function mount(dialog,source){
  const el=k=>dialog.querySelector('[data-'+k+']'),strip=el('strip'),scene=el('scene');
  const {rows,cycle}=source,limit=Math.max(6,2*rows-1);
  const streams={pend:pendulum(rows,limit),pendR:pendulum(rows,limit,'pendR')},models=new Map(),stop=new AbortController();
  const listen=(o,t,fn)=>o.addEventListener(t,fn,{signal:stop.signal});
  const size=el('size'),start=el('start'),length=el('length'),min=el('min'),pick=el('hole');
  const fromLevels=document.getElementById('kv-levels').open;
  const parent=document.getElementById('kv-levels');
  if(fromLevels&&parent.querySelector('[data-play]').getAttribute('aria-pressed')==='true')
   parent.querySelector('[data-play]').click();
  const number=(field,lo,hi)=>Math.trunc(clamp(field.valueAsNumber||lo,lo,hi));
  const direction=el('direction'),pairMode=()=>el('pair').getAttribute('aria-pressed')==='true';
  const orderName=d=>d==='pendR'?'ПравЛев':'ЛевПрав';
  let singleStart,singleOrder;
  direction.value='pend';
  size.replaceChildren(new Option('Все ('+source.levels.length+')','0'));
  for(const s of source.levels)size.add(new Option(s,s));
  start.max=limit;min.max=Math.max(2,rows);
  start.value=fromLevels?Number(parent.querySelector('article+article .first')?.dataset.index||0)+1+
   (Number(parent.querySelector('[aria-label="Кадры · Круг"]')?.value||1)-1)*cycle:
   kvCatalog.dock?2:source.step+1;
  length.value=fromLevels?parent.querySelector('[aria-label="Кадры · Окно"]').value:4;
  min.value=rows>=128?8:rows>=32?4:2;
  let results=[],active=0,chosen=0,only=false,bottom=false,playing=false,timer=0,focus=null,hover=-1;
  let yaw=0,pitch=0,zoom=1,detail=-1,drag=null,selectedCubes=[],version=0;
  const press=(k,v)=>{el(k).setAttribute('aria-pressed',v);el(k).classList.toggle('gz-on',v)};
  function togglePair(enabled){
   if(enabled){
    singleStart=start.value;singleOrder=direction.value;
    start.value=5;direction.value='both';
   }else if(singleStart!==undefined){
    start.value=singleStart;direction.value=singleOrder;
   }
   press('pair',enabled);
   length.parentElement.hidden=enabled;
   el('caption').textContent=enabled?'Маятник у К5':'С кадра';
   el('source').textContent=enabled?rows+' ряд. · К — кубы, М — Маятник · '+source.walk:
    rows+' ряд. · '+source.walk+' · '+cycle+' фазы · XY';
   active=0;focus=null;
  }
  function pause(){
   clearTimeout(timer);playing=0;
   press('play',false);press('reverse',false);
   el('play').firstChild.textContent='▶ Пуск';el('reverse').firstChild.textContent='◀ Назад';
  }
  function move(d){
   const next=clamp(+start.value+d,0,+start.max);
   if(next===+start.value){pause();return}
   start.value=next;run();
  }
  function play(d){
   const running=playing===d;pause();
   if(running)return;
   playing=d;
   const k=d===1?'play':'reverse';
   press(k,true);el(k).firstChild.textContent='Ⅱ Пауза';
   if(d===1&&el('next').disabled){start.value=0;run()}
   else if(d===-1&&el('prev').disabled){start.value=pairMode()?5:Math.min(5,+start.max);run()}
   else move(d);
  }
  async function run(){
   clearTimeout(timer);
   const seq=++version,paired=pairMode(),both=direction.value==='both';
   length.max=both?3:6;
   const span=paired?2:number(length,1,+length.max),low=number(min,2,Math.max(2,rows));
   start.max=paired?5:limit-span+1;
   const first=number(start,0,+start.max);
   start.value=first;if(!paired)length.value=span;min.value=low;
   el('prev').disabled=first===0;el('next').disabled=first===+start.max;
   const batch=[],filter=+size.value,outer=el('rule').value==='outer';
   el('status').textContent='Расчёт Маятника…';
   // В паре движется только Маятник. Отступ от 3 и от 5 один
   // и тот же. После достижения пустого поля остаёмся на нуле.
   for(let i=0;i<span;i++){
    await new Promise(resolve=>setTimeout(resolve,0));
    if(!dialog.open||seq!==version)return;
    const cube=paired?(i===0?3:5):first+i;
    const n=paired?Math.max(0,cube-(5-first)):cube,k=(cube-1)%cycle;
    if(cube&&!models.has(k))models.set(k,source.cubes(k));
    const layers=cube?models.get(k).filter(l=>!filter||l.size===filter):[];
    for(const mode of both?['pend','pendR']:[direction.value]){
     const result=match(streams[mode](n),layers,low,outer,bottom);
     result.cube=cube;batch.push(result);
    }
   }
   results=batch;active=Math.min(active,batch.length-1);
   if(both){
    const labels=[];
    for(let i=0;i<batch.length;i+=2){
     const l=batch[i],r=batch[i+1],id=o=>[o.x,o.top,o.h].join('/');
     const right=new Set(r.holes.map(id));
     const shared=l.holes.filter(o=>right.has(id(o))).length;
     labels.push('К'+l.cube+' · '+shared+' / '+l.holes.length);
    }
    el('common').textContent='Треугольники на тех же местах · '+labels.join('   |   ');
   }else{
    const same=[...batch[0].links].filter(link=>batch.every(r=>r.links.has(link)));
    el('common').textContent=span>1?'Одна и та же вершина и куб во всех кадрах · '+same.length:'';
   }
   el('status').textContent='';
   cards();selectFrame(active,focus);
   if(playing&&(playing<0?first===0:first===+start.max))pause();
   if(playing)timer=setTimeout(()=>move(playing),950);
  }
  function surface(canvas){
   const w=canvas.clientWidth,h=canvas.clientHeight,d=Math.min(devicePixelRatio||1,2);
   canvas.width=Math.max(1,Math.round(w*d));canvas.height=Math.max(1,Math.round(h*d));
   const ctx=canvas.getContext('2d');ctx.scale(d,d);
   return {ctx,w,h};
  }
  function path(ctx,points,color,width=1,dash=[],fill=''){
   ctx.beginPath();
   for(const [x,y] of points)ctx.lineTo(x,y);
   if(fill){ctx.fillStyle=fill;ctx.fill()}
   ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);
  }
  function marker(ctx,[x,y],hit,r){
   ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
   ctx.fillStyle=hit?green:'#1d1019';ctx.fill();
   ctx.strokeStyle=hit?'#062a22':red;ctx.lineWidth=1.3;ctx.stroke();
   if(!hit&&r>=4){
    path(ctx,[[x-2,y-2],[x+2,y+2]],red,1.5);
    path(ctx,[[x-2,y+2],[x+2,y-2]],red,1.5);
   }
  }
  function raster(frame){
   if(frame.image)return frame.image;
   const c=document.createElement('canvas'),g=c.getContext('2d');
   c.width=frame.W;c.height=rows;
   const image=g.createImageData(c.width,c.height);
   for(const [i,b] of frame.val.entries()){
    if(b<0)continue;
    const j=4*i;
    image.data[j]=b?128:13;image.data[j+1]=b?190:32;
    image.data[j+2]=b?224:47;image.data[j+3]=255;
   }
   g.putImageData(image,0,0);frame.image=c;return c;
  }
  const visible=r=>only?r.holes.filter(h=>h.hits):r.holes;
  function cards(){
   strip.replaceChildren();strip.style.setProperty('--count',results.length);
   for(const [i,r] of results.entries()){
    const b=document.createElement('button'),n=r.frame.n;
    b.className='dock-frame';
    const address=pairMode()?'К'+r.cube+' · М'+n:'Кадр '+n+(n?' · Ф'+((n-1)%cycle+1):'');
    b.innerHTML='<b>'+address+' <small>'+orderName(r.frame.direction)+'</small></b><canvas></canvas>'+
     '<span>Треуг. со связью <em>'+r.linked+' / '+r.holes.length+'</em></span>'+
     '<span>Вершин <em>'+r.corners+' / '+(4*r.holes.length)+'</em></span>'+
     '<span>Все 4 угла <em>'+r.all+'</em></span><span>Рёбер '+r.edges+' · Граней '+r.faces+'</span>';
    b.title='Выберите кадр или укажите на нужный ромб';
    const c=b.querySelector('canvas');
    b.onclick=e=>{
     pause();selectFrame(i,e.target===c?c.nearest(e.offsetX,e.offsetY):focus);
    };
    strip.append(b);
   }
  }
  function drawMap(i){
   const b=strip.children[i],r=results[i],c=b.querySelector('canvas'),{ctx,w,h}=surface(c);
   b.setAttribute('aria-pressed',String(i===active));
   const {frame}=r,z=Math.min((w-12)/(2*rows+(pairMode()?5:results.at(-1).frame.n)),(h-14)/rows);
   if(!frame.n){
    ctx.fillStyle=blue;ctx.textAlign='center';ctx.fillText('0 · Пустое поле',w/2,h/2);
   }
   const project=p=>[w/2+p.x*z/2,h/2+(p.y+1-rows)*z/2];
   ctx.imageSmoothingEnabled=z<1;
   ctx.drawImage(raster(frame),w/2-(frame.anchor+.5)*z,(h-rows*z)/2,frame.W*z,rows*z);
   const list=visible(r),picked=i===active?list[chosen]:null;
   function draw(o){
    const a=o.vertices.map(project),bright=o===picked;
    const color=bright?gold:o.hits?green:red;
    path(ctx,a.slice(0,3),color,bright?2:1,[],bright?'#ffc0494a':'');
    path(ctx,[a[2],a[3],a[0]],color,bright?2:1,[3,3]);
    if(bright||o.h*z>=14)for(const [j,p] of a.entries())marker(ctx,p,o.vertices[j].cubes.length,bright?4:2);
   }
   for(const o of list)if(o!==picked)draw(o);
   if(picked)draw(picked);
   c.nearest=(x,y)=>{
    let best=null,d=Infinity;
    for(const o of list){
     const [u,v]=project({x:2*o.x,y:o.vertices[0].y});
     const distance=Math.abs(x-u)+Math.abs(y-v);
     if(distance<d){d=distance;best=o}
    }
    return best;
   };
  }
  function selectFrame(i,target){
   active=i;
   const list=visible(results[i]);
   let j=target?list.findIndex(o=>o.x===target.x&&o.top===target.top&&o.h===target.h):-1;
   if(j<0)j=list.findIndex(o=>o.hits===4);
   if(j<0)j=list.findIndex(o=>o.hits);
   pick.replaceChildren();
   for(const [k,o] of list.entries())pick.add(new Option('№ '+(k+1)+' · h '+o.h+' · '+o.hits+'/4',k));
   if(!list.length)pick.add(new Option('Нет подходящих дыр',''));
   pick.disabled=el('left').disabled=el('right').disabled=!list.length;
   selectHole(Math.max(0,j));
   const b=strip.children[active];
   if(b.offsetLeft<strip.scrollLeft)strip.scrollLeft=b.offsetLeft;
   else if(b.offsetLeft+b.offsetWidth>strip.scrollLeft+strip.clientWidth)
    strip.scrollLeft=b.offsetLeft+b.offsetWidth-strip.clientWidth;
  }
  function selectHole(index){
   const r=results[active],list=visible(r);
   chosen=list.length?(index+list.length)%list.length:0;
   pick.selectedIndex=chosen;focus=list[chosen]||null;hover=-1;detail=-1;zoom=1;
   results.forEach((_,i)=>drawMap(i));
   el('title').textContent='К'+r.cube+' · М'+r.frame.n+' · '+orderName(r.frame.direction)+' · Все углы у '+r.all+' из '+r.holes.length;
   const tbody=dialog.querySelector('tbody');tbody.replaceChildren();
   el('geometry').textContent=focus?'Дыра № '+(chosen+1)+' · '+(2*focus.h-1)+' × '+focus.h+' клеток · '+focus.hits+' из 4 углов':
    !r.frame.n?'Нулевой кадр Маятника. Конусы ещё не построены.':only?'Среди выбранных дыр совпадений нет.':'Нет треугольников такой высоты. Уменьшите порог или выберите другой кадр.';
   el('result').textContent='Совпадения в кадре · рёбра '+r.edges+' · диагонали '+r.diagonals+' · грани '+r.faces;
   selectedCubes=[];
   if(focus){
    const cubes=new Set();
    for(const [i,p] of focus.vertices.entries()){
     const tr=tbody.insertRow();tr.className=p.cubes.length?'yes':'no';
     const magnify=document.createElement('button');
     magnify.className='gz-hx';magnify.innerHTML='<span>'+names[i]+' ⌕</span>';
     magnify.title='Приблизить вершину в XY';
     magnify.onclick=()=>{
      pause();
      const next=detail===i?-1:i;
      reset(false);detail=next;drawScene();
     };
     tr.insertCell().append(magnify);
     tr.insertCell().textContent=p.x/2+', '+p.y/2;
     tr.insertCell().textContent=[...new Set(p.cubes.map(c=>c.s))].join(', ')||'×';
     tr.onpointerenter=()=>{hover=i;drawScene()};
     tr.onpointerleave=()=>{hover=-1;drawScene()};
     for(const cube of p.cubes)cubes.add(cube);
    }
    // Контекст при отсутствии контакта — ближайший угол каждого
    // уровня к любому из четырёх концов. Координаты куба не меняем.
    for(const {size:s,colors,positions,z} of r.layers){
     if([...cubes].some(c=>c.s===s))continue;
     let best=Infinity,near;
     for(let j=0;j<positions.length;j+=3){
      const x=positions[j],y=positions[j+1];
      for(const p of focus.vertices){
       const dx=Math.min(Math.abs(x-p.x),Math.abs(x+s-p.x));
       const dy=Math.min(Math.abs(y-p.y),Math.abs(y+s-p.y));
       const d=dx*dx+dy*dy;
       if(d<best){best=d;near={x,y,s,z,color:colors[positions[j+2]],context:true}}
      }
     }
     if(near)cubes.add(near);
    }
    selectedCubes=[...cubes];
   }
   drawScene();
  }
  function drawScene(){
   const {ctx,w,h}=surface(scene);
   if(!focus||!w||!h)return;
   const ca=Math.cos(yaw),sa=Math.sin(yaw),ce=Math.cos(pitch),se=Math.sin(pitch);
   const rotate=([x,y,z])=>[ca*x-sa*z,se*(sa*x+ca*z)+ce*y,ce*(sa*x+ca*z)-se*y];
   const verts=focus.vertices.map(p=>rotate([p.x/2,p.y/2,0]));
   const boxes=selectedCubes.map(c=>{
    const a=Array.from({length:8},(_,i)=>rotate([(c.x+(i&1)*c.s)/2,(c.y+((i>>1)&1)*c.s)/2,c.z-(i>>2)*c.s/2]));
    return {a,c};
   });
   const all=verts.concat(boxes.flatMap(b=>b.a)),xs=all.map(p=>p[0]),ys=all.map(p=>p[1]);
   const left=Math.min(...xs),top=Math.min(...ys),right=Math.max(...xs),bottom=Math.max(...ys);
   const point=focus.vertices[detail];
   const radius=point?Math.min(...point.cubes.map(c=>c.s),4):0;
   const [mx,my]=point?verts[detail]:[(left+right)/2,(top+bottom)/2];
   const scale=zoom*(point?Math.min(w,h)/(2*radius):
    Math.min((w-54)/Math.max(1,right-left),(h-58)/Math.max(1,bottom-top)));
   const xy=([x,y])=>[w/2+(x-mx)*scale,h/2+(y-my)*scale];
   const a=verts.map(xy);
   ctx.font='12px system-ui';ctx.lineJoin='round';
   for(const {a:corners,c} of boxes.sort((u,v)=>u.a[0][2]-v.a[0][2])){
    const b=corners.map(xy);
    ctx.globalAlpha=c.context ? .48 : .96;
    path(ctx,[b[0],b[1],b[3],b[2],b[0]],c.color,1,[],c.color+'26');
    for(let j=0;j<8;j++)for(const d of [1,2,4])if(!(j&d))
     path(ctx,[b[j],b[j+d]],c.color,c.context?1:1.6);
    if(scale*c.s>40)ctx.fillText('×'+c.s,b[0][0]+3,b[0][1]-4);
    ctx.globalAlpha=1;
   }
   path(ctx,[a[0],a[1],a[2],a[0]],blue,1,[],blue+'25');
   path(ctx,[a[2],a[3],a[0]],blue,1.5,[4,4]);
   for(const [i,p] of focus.vertices.entries()){
    const edge=focus.edges[i];
    if(edge)path(ctx,[a[i],a[(i+1)%4]],edge==='edge'?green:gold,3);
    for(const c of p.cubes){
     const q=xy(rotate([p.x/2,p.y/2,c.z]));
     path(ctx,[a[i],q],green,1.5,[4,3]);marker(ctx,q,true,3);
    }
    marker(ctx,a[i],p.cubes.length,hover===i?9:5);
   }
   ctx.fillStyle='#b8d3e8';
   ctx.fillText(point?names[detail]+' · XY ('+point.x/2+', '+point.y/2+') · Кубов '+point.cubes.length:
    'Тусклый контур — ближайший куб без стыковки',10,h-8);
  }
  function reset(space){
   detail=-1;yaw=space?-.64:0;pitch=space ? .35 : 0;zoom=1;
   press('turn',space);drawScene();
  }
  function openFour(preset){
   pause();
   const f=results[active]?.frame;
   kvFour(document.getElementById('kv-four'),{rows,streams,triangles,limit,preset,
    n:preset?3:(f?.n??+start.value),direction:f?.direction||(direction.value==='pendR'?'pendR':'pend')});
  }
  listen(el('four'),'click',()=>openFour());
  listen(el('back'),'click',()=>dialog.close());
  listen(el('prev'),'click',()=>{pause();move(-1)});
  listen(el('next'),'click',()=>{pause();move(1)});
  listen(el('play'),'click',()=>play(1));
  listen(el('reverse'),'click',()=>play(-1));
  listen(el('zero'),'click',()=>{pause();start.value=0;run()});
  listen(el('pair'),'click',()=>{pause();togglePair(!pairMode());run()});
  for(const input of [start,length,min,size,direction,el('rule')])listen(input,'change',()=>{pause();run()});
  listen(el('bottom'),'click',()=>{pause();bottom=!bottom;press('bottom',bottom);run()});
  listen(el('only'),'click',()=>{only=!only;press('only',only);if(results.length)selectFrame(active,focus)});
  listen(el('left'),'click',()=>{pause();if(results.length)selectHole(chosen-1)});
  listen(el('right'),'click',()=>{pause();if(results.length)selectHole(chosen+1)});
  listen(pick,'change',()=>{pause();selectHole(+pick.value)});
  listen(el('turn'),'click',()=>reset(!(yaw||pitch)));
  listen(el('reset'),'click',()=>reset(false));
  listen(scene,'pointerdown',e=>{scene.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY]});
  listen(scene,'pointermove',e=>{
   if(!drag)return;
   detail=-1;yaw+=(e.clientX-drag[0])*.01;pitch-=(e.clientY-drag[1])*.01;
   drag=[e.clientX,e.clientY];press('turn',true);drawScene();
  });
  listen(scene,'lostpointercapture',()=>{drag=null});
  listen(scene,'wheel',e=>{e.preventDefault();zoom=clamp(zoom*(e.deltaY<0?1.2:1/1.2),.25,64);drawScene()});
  listen(dialog,'keydown',e=>{
   e.stopPropagation();
   if(e.key==='Enter'&&e.target.matches('input'))e.target.blur();
   if(e.target.closest('input,select'))return;
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){pause();move(e.key==='ArrowLeft'?-1:1)}
   else if(e.key===' '&&!e.target.closest('button'))el('play').click();
   else return;
   e.preventDefault();
  });
  const observer=new ResizeObserver(()=>{results.forEach((_,i)=>drawMap(i));drawScene()});
  listen(dialog,'close',()=>{
   pause();version++;observer.disconnect();stop.abort();strip.replaceChildren();
   dialog.querySelector('tbody').replaceChildren();scene.width=1;
  });
  togglePair(location.hash==='#dock35');pause();
  press('bottom',false);press('only',false);press('turn',false);dialog.showModal();observer.observe(scene);observer.observe(strip);
  run();
  if(['#four','#four45','#fourpm'].includes(location.hash))openFour(location.hash);
 }
 return mount;
})();
