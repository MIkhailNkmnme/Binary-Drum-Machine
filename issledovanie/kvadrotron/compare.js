// Сравнение трёх исходных крестов в одной системе координат Кватроскопа.
kvCatalog.mountComparison=function(dialog,engine){
 'use strict';
 const get=name=>document.getElementById('cmp-'+name);
 const variants=['I','II','103'],names=['Крест I','Крест II','0.103'];
 const groups=[[0,1,2],[0,1],[1,2],[0,2]];
 const labels=['Все три','I ↔ II','II ↔ 0.103','I ↔ 0.103'];
 const colors={same:'#54dbbc',pair:'#ffc265',unique:'#ff786c',different:'#cc96ff',aside:'#597286'};
 const field='#0b131d',num=n=>n.toLocaleString('ru-RU');
 const press=(b,on)=>b.setAttribute('aria-pressed',String(on));
 function button(parent,text,title,fn){
  const b=document.createElement('button');
  b.type='button';b.textContent=text;b.title=title;b.onclick=fn;parent.append(b);return b;
 }
 const outline='<svg hidden aria-hidden="true"><path stroke="#06121a" stroke-width="4"/><path stroke="#fff" stroke-width="2"/></svg>';
 const planes={
  XZ:[[1,0,0],[0,0,-1],[0,1,0]],
  XY:[[1,0,0],[0,1,0],[0,0,1]],
  YZ:[[0,0,1],[0,1,0],[-1,0,0]]
 };
 const panes=names.map((name,i)=>{
  const el=document.createElement('section');
  el.innerHTML='<div class="cmp-title"><b></b><span></span></div>'+
   '<div class="cmp-area cmp-plan"><canvas></canvas>'+outline+'<em hidden></em></div>'+
   '<div class="cmp-area cmp-space" data-label="3D"><canvas tabindex="0"></canvas>'+outline+'<em hidden></em></div><div class="cmp-detail"></div>';
  const find=s=>el.querySelector(s),canvas=find('.cmp-space canvas'),plan=find('.cmp-plan canvas');
  find('b').textContent=name;
  canvas.setAttribute('aria-label',name+' · Вращение всех трёх видов');
  get('panes').append(el);
  const method=document.createElement('article');get('methods').append(method);
  return {el,i,canvas,svg:find('.cmp-space svg'),plan,planSvg:find('.cmp-plan svg'),method,
   count:find('span'),detail:find('.cmp-detail'),empty:el.querySelectorAll('em'),ctx:canvas.getContext('2d'),items:[]};
 });
 let options,step=-1,level=0,limit=8,pair=0,zeros=true,only=false,plain=false;
 let yaw=-.61,pitch=.54,zoom=1,panX=0,panY=0,spin=false,animation=0,lastTime=0;
 let models=[],drag=null,hover=null,center=[0,0,0],diameter=1,camera=null;
 let plane='pyramid',span=[1,1,1],planCamera=null,planDirty=true,planZoom=1,planX=0,planY=0;
 const pairButtons=labels.map((label,i)=>button(get('pairs'),label,'Число несовпавших позиций · '+label,()=>{pair=i;classify()}));
 const same=(a,b)=>a&&b&&a.bit===b.bit&&a.phase===b.phase&&a.compareEdge===b.compareEdge;
 const key=d=>[d.size,d.x,d.y,d.z].join('/');
 // Позиция определяется уровнем и точным центром. Ребро, фаза и бит
 // проверяются отдельно. Ноль и отсутствие кубика различаются.
 function kind(cells,group){
  let first,n=0;
  for(const i of group){
   const d=cells[i];if(!d)continue;
   if(first&&!same(first,d))return 'different';
   first=d;n++;
  }
  return n===0?'aside':n===group.length?'same':n===1?'unique':'pair';
 }
 function describe(p,geometry,all){
  const start=step<0,quarters=options.faceBits||!start;
  const methods=[
   'Готовые биты таблицы образуют две стенки. Их общая ось смещена на ¼ рамки по −X и +Z. При смене кадра ось стоит на месте. Общий бит берётся один раз.',
   start?'Центры берутся из рамок. Все уровни пересекаются на оси Y. На уровне 1 куб занимает целую клетку.':
    'На уровне 1 ребро уменьшилось с 1 до ½. На старших уровнях сдвигаются обе стенки. Две единицы в одной позиции гасятся (XOR).',
   start?(quarters?'Уровень 1 разбит на четверти. ':'На уровне 1 центр целой клетки сохранён, ребро равно ½. ')+
    'Уровень 4 уже сдвинут по X на −1 и по Z на +1. Совпавшие на нём единицы гасятся (XOR).':
    'С пуском кадров положение стенок и рёбра рассчитываются так же, как у II. На уровне 4 сдвиг действовал уже на старте.'
  ];
  const fmt=v=>num(v||0).replace('-','−');
  const rows=geometry.map(row=>{
   const {size,phase}=row;
   const peers=all.filter(r=>r.size===size&&(!phase||!r.phase||r.phase===phase));
   const values=['edge','x','z','up'].map(k=>{
    const diff=peers.some(r=>r[k]!==row[k]);
    return '<td'+(diff?' class="cmp-diff"':'')+'>'+fmt(row[k])+'</td>';
   });
   return '<tr><td>'+size+'×'+size+(phase?' · ш'+phase:'')+'</td>'+values.join('')+'</tr>';
  });
  p.method.innerHTML='<b>'+names[p.i]+'</b> · '+(start?'Старт':'Кадр '+(step+1))+
   '<table><thead><tr><th>Рамка</th><th>Ребро</th><th>X</th><th>Z</th><th>↑ от низа</th></tr></thead><tbody>'+
   rows.join('')+'</tbody></table>'+methods[p.i];
 }
 function load(){
  hover=null;
  const snapshots=variants.map(v=>engine.read(v,step,level,limit));
  models=snapshots.map(s=>s.cells);
  const all=snapshots.flatMap(s=>s.geometry);
  for(const p of panes)describe(p,snapshots[p.i].geometry,all);
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(const cells of models)for(const d of cells){
   const r=d.compareEdge/2;
   for(const [i,v] of [d.x,d.y,d.z].entries()){
    lo[i]=Math.min(lo[i],v-r);hi[i]=Math.max(hi[i],v+r);
   }
  }
  center=lo.map((v,i)=>isFinite(v)?(v+hi[i])/2:0);
  span=lo.map((v,i)=>isFinite(v)?hi[i]-v:1);
  diameter=1;
  for(const cells of models)for(const d of cells){
   const r=d.compareEdge/2;
   diameter=Math.max(diameter,2*Math.hypot(Math.abs(d.x-center[0])+r,Math.abs(d.y-center[1])+r,Math.abs(d.z-center[2])+r));
  }
  press(get('start'),step<0);press(get('frame'),step>=0);
  get('frame').textContent=step<0?'Кадр 1 →':'Кадр '+(step+1);
  for(const b of get('levels').querySelectorAll('button'))press(b,Number(b.value)===level);
  classify();
 }
 function classify(){
  hover=null;planDirty=true;
  const positions=new Map(),diffs=[0,0,0,0],group=groups[pair];
  models.forEach((cells,i)=>{
   for(const d of cells){
    if(!zeros&&!d.bit)continue;
    const k=key(d);
    let row=positions.get(k);
    if(!row){row=[null,null,null];positions.set(k,row)}
    row[i]=d;
   }
  });
  const counts=panes.map(()=>({one:0,zero:0,diff:0}));
  for(const p of panes)p.items=[];
  const palette=new Map();
  for(const cells of positions.values()){
   const status=groups.map((g,i)=>{
    const result=kind(cells,g);
    if(result!=='same'&&result!=='aside')diffs[i]++;
    return result;
   })[pair];
   cells.forEach((d,i)=>{
    if(!d)return;
    const active=group.includes(i),match=status==='same';
    const stats=counts[i];
    if(d.bit)stats.one++;else stats.zero++;
    if(active&&!match)stats.diff++;
    if(only&&(match||status==='aside'))return;
    const shade=d.size+'/'+d.phase;
    if(!palette.has(shade))palette.set(shade,engine.color(d.size,d.phase));
    d.tint=!active?colors.aside:plain?palette.get(shade):colors[status];
    panes[i].items.push({d,size:d.size,cells});
   });
  }
  for(const p of panes){
   const {one,zero,diff}=counts[p.i],active=group.includes(p.i);
   p.el.toggleAttribute('data-muted',!active);
   p.count.textContent=num(one+zero)+' куб.';
   p.summary='Единиц '+num(one)+(zeros?' · Нулей '+num(zero):'')+(active?' · Отличий '+num(diff):' · Вне пары');
   for(const empty of p.empty){
    empty.hidden=!!p.items.length;
    empty.textContent=only&&active&&!diffs[pair]?'Совпадают':!active?'Вне пары':one+zero?'Нет отличий в этом окне':'Нет кубиков';
   }
  }
  pairButtons.forEach((b,i)=>{
   press(b,i===pair);b.textContent=labels[i]+' · '+num(diffs[i]);
   b.title=labels[i]+' · Не совпало позиций '+num(diffs[i]);
  });
  press(get('only'),only);press(get('zero'),zeros);press(get('plain'),plain);
  const legend=get('legend');legend.replaceChildren();
  if(plain)legend.textContent='Цвета уровней';
  else for(const [color,title] of [['same','Совпали'],['pair','В двух'],['unique','В одном'],['different','Бит, фаза или ребро']]){
   if(color==='pair'&&pair||color==='same'&&only)continue;
   const span=document.createElement('span');span.style.setProperty('--swatch',colors[color]);span.textContent=title;legend.append(span);
  }
  invalidate();
 }
 function levels(){
  const bar=get('levels');bar.replaceChildren();
  if(options.rowLimit>8){
   const select=document.createElement('select');select.setAttribute('aria-label','Верхние ряды для сравнения');
   for(const value of [8,16,32,64,128,256,options.rowLimit].filter((v,i,a)=>v<=options.rowLimit&&a.indexOf(v)===i))
    select.add(new Option('1–'+value,String(value)));
   select.value=String(limit);select.onchange=()=>{limit=Number(select.value);level=0;levels();load()};
   bar.append(select);
  }
  for(const s of [0,...options.levels.filter(s=>s<=limit)]){
   const b=button(bar,s?String(s):'Все уровни',s?'Оставить только '+s+'×'+s:'Все включённые уровни',()=>{level=level===s?0:s;load()});
   b.value=String(s);
  }
 }
 function frameBy(n){
  step=step<0?(n>0?0:7):(step+8+n)%8;load();
 }
 get('start').onclick=()=>{step=-1;load()};
 get('prev').onclick=()=>frameBy(-1);
 get('next').onclick=get('frame').onclick=()=>frameBy(1);
 get('only').onclick=()=>{only=!only;classify()};
 get('zero').onclick=()=>{zeros=!zeros;classify()};
 get('plain').onclick=()=>{plain=!plain;classify()};
 // Вращение, масштаб и центр общие. При скрытии совпадений кадр не меняется.
 function basis(){
  const trig=a=>Number.isInteger(a/(Math.PI/2))?[Math.round(Math.cos(a)),Math.round(Math.sin(a))]:[Math.cos(a),Math.sin(a)];
  const [c,s]=trig(yaw),[u,v]=trig(pitch);
  return [[c,s*v,s*u],[0,u,-v],[-s,c*v,c*u]];
 }
 const project=(a,x,y,z,k)=>x*a[0][k]+y*a[1][k]+z*a[2][k];
 function facePaths(a){
  const paths=[];
  for(let i=0;i<3;i++){
   if(!a[i][2])continue;
   const sign=Math.sign(a[i][2]),p=new Path2D();
   for(const [j,k] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
    const pos=t=>(sign*a[i][t]+j*a[(i+1)%3][t]+k*a[(i+2)%3][t])/2;
    p.lineTo(pos(0),pos(1));
   }
   p.closePath();paths.push([p,[.24,sign<0?0:.45,.12][i]]);
  }
  return paths;
 }
 // В развёртке обе стенки дают одну цифру в одной и той же клетке.
 // Сохраняем связь с исходным кубом для обводки, не меняя счётчики 3D.
 function drawPyramids(w,h,ratio){
  const scale=.94*planZoom*Math.min(w/(2*limit),h/(limit+1));
  const ox=w/2+planX,oy=h/2+planY+scale*(options.rowLimit-limit)/2;
  planCamera={pyramid:true,ox,oy,scale};
  const sizes=options.levels.filter(n=>n<=limit&&(!level||level===n));
  for(const p of panes){
   const c=p.plan,ctx=c.getContext('2d');
   c.parentElement.dataset.label='2D · Пирамида';
   c.setAttribute('aria-label',names[p.i]+' · Пирамида по уровням');
   c.width=Math.round(w*ratio);c.height=Math.round(h*ratio);
   ctx.setTransform(ratio,0,0,ratio,0,0);
   ctx.textAlign='center';ctx.textBaseline='middle';
   if(!p.items.length)continue;
   for(const size of sizes){
    const side=scale*size;
    if(side<4)continue;
    const paths=[null,new Path2D(),new Path2D()];
    engine.pyramidFrames(variants[p.i],size,limit,(x,y,phase)=>{
     const left=ox+x*scale,top=oy+y*scale;
     if(left<=w&&left+side>=0&&top<=h&&top+side>=0)paths[phase].rect(left,top,side,side);
    });
    ctx.globalAlpha=size===sizes[sizes.length-1] ? .92 : .38;
    ctx.lineWidth=Math.min(2,side*.07);
    for(const phase of [1,2]){
     ctx.strokeStyle=engine.palette(size,phase).frame;
     ctx.setLineDash(phase===1?[]:[Math.min(4,side*.23),Math.min(3,side*.14)]);
     ctx.stroke(paths[phase]);
    }
   }
   ctx.setLineDash([]);ctx.globalAlpha=p.el.hasAttribute('data-muted') ? .45 : 1;
   const byLevel=new Map();
   for(const {d} of p.items){
    const x=ox+d.tableX*scale,y=oy+d.y*scale,t=d.compareEdge*scale;
    if(x+t<0||x-t>w||y+t<0||y-t>h)continue;
    if(!byLevel.has(d.size))byLevel.set(d.size,new Map());
    byLevel.get(d.size).set(d.tableX+'/'+d.y,d);
   }
   for(const size of sizes.slice().reverse()){
    const dots=byLevel.get(size);if(!dots)continue;
    const t=dots.values().next().value.compareEdge*scale;
    const font=Math.min(120,Math.max(7,t*(sizes.length>1 ? .46 : .62)));
    ctx.font=engine.font(font);
    for(const d of dots.values()){
     const x=ox+d.tableX*scale,y=oy+d.y*scale;
     const palette=engine.palette(size,d.phase);
     ctx.fillStyle=d.bit?palette.one:palette.zero;
     if(t>=5)ctx.fillText(String(d.bit),x,y);
     else if(d.bit)ctx.fillRect(x-1,y-1,2,2);
     else{ctx.lineWidth=.7;ctx.strokeStyle=ctx.fillStyle;ctx.strokeRect(x-1,y-1,2,2)}
    }
   }
  }
  planDirty=false;
 }
 // Сортируем по ближней грани. При равной глубине, как в pick,
 // на переднем плане меньшая рамка. Поворот 3D на этот вид не влияет.
 function drawPlans(ratio){
  const w=Math.min(...panes.map(p=>p.plan.clientWidth)),h=Math.min(...panes.map(p=>p.plan.clientHeight));
  if(!w||!h)return;
  if(plane==='pyramid')return drawPyramids(w,h,ratio);
  const a=planes[plane];
  const scale=.91*planZoom*Math.min(w/Math.abs(project(a,...span,0)),h/Math.abs(project(a,...span,1)));
  const ox=w/2+planX-scale*project(a,...center,0),oy=h/2+planY-scale*project(a,...center,1);
  planCamera={a,ox,oy,scale};
  const depth=d=>project(a,d.x,d.y,d.z,2)+d.compareEdge/2;
  for(const p of panes){
   const c=p.plan,ctx=c.getContext('2d');
   c.parentElement.dataset.label='2D · '+({XZ:'X →  Z ↓',XY:'X →  Y ↓',YZ:'Z ←  Y ↓'})[plane];
   c.setAttribute('aria-label',names[p.i]+' · Проекция '+plane);
   c.width=Math.round(w*ratio);c.height=Math.round(h*ratio);
   ctx.setTransform(ratio,0,0,ratio,0,0);
   ctx.textAlign='center';ctx.textBaseline='middle';
   const sorted=p.items.slice().sort((u,v)=>depth(u.d)-depth(v.d)||v.size-u.size);
   for(const {d} of sorted){
    const x=ox+scale*project(a,d.x,d.y,d.z,0),y=oy+scale*project(a,d.x,d.y,d.z,1);
    const edge=d.compareEdge*scale,r=edge/2;
    if(x+r<0||x-r>w||y+r<0||y-r>h)continue;
    ctx.fillStyle=d.bit?d.tint:field;
    ctx.fillRect(x-r,y-r,edge,edge);
    ctx.lineWidth=Math.min(.9,edge*.15);
    ctx.strokeStyle=d.bit?field:d.tint;
    ctx.strokeRect(x-r,y-r,edge,edge);
    if(edge>=13){
     ctx.font='bold '+Math.min(20,Math.floor(.6*edge))+'px monospace';
     ctx.fillStyle=d.bit?field:d.tint;ctx.fillText(String(d.bit),x,y);
    }
   }
  }
  planDirty=false;
 }
 function refreshPlans(){planDirty=true;hover=null;invalidate()}
 function resetPlans(){planZoom=1;planX=planY=0;refreshPlans()}
 const planeButtons=get('plane').querySelectorAll('button');
 for(const b of planeButtons)b.onclick=()=>{
  plane=b.dataset.plane;
  for(const button of planeButtons)press(button,button===b);
  resetPlans();
 };
 function draw(time){
  animation=0;
  if(!dialog.open)return;
  if(spin&&lastTime)yaw+=Math.min(70,time-lastTime)*.00055;
  lastTime=time;
  const w=Math.min(...panes.map(p=>p.canvas.clientWidth)),h=Math.min(...panes.map(p=>p.canvas.clientHeight));
  if(!w||!h)return;
  const a=basis(),ratio=Math.min(devicePixelRatio||1,1.75),scale=.94*Math.min(w,h)*zoom/diameter;
  if(planDirty)drawPlans(ratio);
  const ox=w/2+panX-scale*project(a,...center,0),oy=h/2+panY-scale*project(a,...center,1);
  const paths=facePaths(a);camera={a,ox,oy,scale,paths};
  // Та же глубина и запасная программная отрисовка, что в основном 3D.
  function face(ctx,edge,phase,bit,size,tint){
   ctx.lineWidth=Math.min(.18,.95/edge);
   for(const [path,shade] of paths){
    ctx.fillStyle=bit?tint:field;ctx.fill(path);
    ctx.fillStyle=field;ctx.globalAlpha=shade;ctx.fill(path);
    ctx.strokeStyle=bit?field:tint;ctx.globalAlpha=bit?.52:.72;ctx.stroke(path);ctx.globalAlpha=1;
   }
  }
  for(const {ctx,canvas,items} of panes){
   const width=Math.round(w*ratio),height=Math.round(h*ratio);
   if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
   ctx.setTransform(ratio,0,0,ratio,0,0);ctx.fillStyle=field;ctx.fillRect(0,0,w+1,h+1);
   const visible=[],caches=new Map();
   for(const item of items){
    const {d}=item;
    const x=ox+scale*project(a,d.x,d.y,d.z,0),y=oy+scale*project(a,d.x,d.y,d.z,1);
    const edge=d.compareEdge*scale;
    if(x+edge<0||x-edge>w||y+edge<0||y-edge>h)continue;
    const cacheKey=d.size*2+d.bit;
    if(!caches.has(cacheKey))caches.set(cacheKey,[]);
    item.x=x;item.y=y;item.edge=edge;item.sprites=caches.get(cacheKey);visible.push(item);
   }
   engine.render(ctx,visible,a,ox,oy,scale,ratio,field,face);
  }
  const percent=Math.round(zoom*100)+'%';
  if(get('reset').textContent!==percent)get('reset').textContent=percent;
  mark();
  if(spin)invalidate();
 }
 function invalidate(){if(dialog.open&&!animation)animation=requestAnimationFrame(draw)}
 function pick(p,e,view=camera){
  if(!view||!camera)return null;
  const {a,ox,oy,scale}=view,r=e.currentTarget.getBoundingClientRect();
  const x=(e.clientX-r.left-ox)/scale,y=(e.clientY-r.top-oy)/scale;
  if(view.pyramid){
   let closest=null,distance=Infinity;
   for(const item of p.items){
    const {d}=item,dx=x-d.tableX,dy=y-d.y;
    if(Math.max(Math.abs(dx),Math.abs(dy))>d.compareEdge/2)continue;
    const score=dx*dx+dy*dy;
    if(score<distance||score===distance&&d.size<closest.d.size){closest=item;distance=score}
   }
   return closest;
  }
  const origin=a.map(v=>x*v[0]+y*v[1]);
  let best=null,z=-Infinity;
  cubes:for(const item of p.items){
   const {d}=item,half=d.compareEdge/2;
   let lo=-Infinity,hi=Infinity;
   for(let i=0;i<3;i++){
    const v=a[i][2],t=(i===0?d.x:i===1?d.y:d.z)-origin[i];
    if(!v){if(Math.abs(t)>half)continue cubes;continue}
    const delta=half/Math.abs(v);
    lo=Math.max(lo,t/v-delta);hi=Math.min(hi,t/v+delta);
    if(lo>hi||hi<z)continue cubes;
   }
   if(!best||hi>z||hi===z&&d.size<best.d.size){z=hi;best=item}
  }
  return best;
 }
 function trace(svg,lines,match){
  for(const path of svg.children){
   path.setAttribute('d',lines);path.setAttribute('stroke-dasharray',match?'none':'4 4');
  }
 }
 function mark(){
  for(const p of panes){
   p.svg.toggleAttribute('hidden',!hover);
   p.planSvg.toggleAttribute('hidden',!hover||!planCamera);
   if(!hover){if(p.detail.textContent!==p.summary)p.detail.textContent=p.summary;continue}
   const {d,cells}=hover,match=cells[p.i],{a,ox,oy,scale}=camera;
   const x=ox+scale*project(a,d.x,d.y,d.z,0),y=oy+scale*project(a,d.x,d.y,d.z,1);
   const edge=(match||d).compareEdge*scale;
   const lines=[];
   for(let i=0;i<3;i++)for(const j of [-1,1])for(const k of [-1,1]){
    const b=a[(i+1)%3],c=a[(i+2)%3];
    if(j*b[2]<0&&k*c[2]<0)continue;
    lines.push([-1,1].map((sign,index)=>{
     const offset=t=>edge*(sign*a[i][t]+j*b[t]+k*c[t])/2;
     return (index?'L':'M')+(x+offset(0))+','+(y+offset(1));
    }).join(''));
   }
   trace(p.svg,lines.join(''),match);
   if(planCamera){
    const {a,ox,oy,scale}=planCamera;
    const x=ox+scale*(planCamera.pyramid?(match||d).tableX:project(a,d.x,d.y,d.z,0));
    const y=oy+scale*(planCamera.pyramid?d.y:project(a,d.x,d.y,d.z,1));
    const r=(match||d).compareEdge*scale/2;
    trace(p.planSvg,'M'+(x-r)+','+(y-r)+'H'+(x+r)+'V'+(y+r)+'H'+(x-r)+'Z',match);
   }
   p.detail.textContent=match?'Бит '+match.bit+' · Шахматка '+match.phase+' · Ребро '+match.compareEdge:'Здесь нет кубика';
  }
  const d=hover?.d;
  const note=d?'Уровень '+d.size+'×'+d.size+'    X '+d.x+'    Y '+d.y+'    Z '+d.z+'    ·    Пунктир — пустое место':
   (plane==='pyramid'?'В пирамиде цвет обозначает уровень · ':'')+
   'Тяните 2D для сдвига, 3D для вращения · Колесо — масштаб · Двойной щелчок — сброс · Наведите для сравнения';
  if(get('readout').textContent!==note)get('readout').textContent=note;
 }
 function rotate(on){spin=on;lastTime=0;press(get('spin'),on);if(on){hover=null;invalidate()}}
 function reset(){rotate(false);yaw=-.61;pitch=.54;zoom=1;panX=panY=0;hover=null;invalidate()}
 function magnify(f){zoom=Math.min(12,Math.max(.25,zoom*f));hover=null;invalidate()}
 get('spin').onclick=()=>rotate(!spin);
 get('reset').onclick=reset;get('minus').onclick=()=>magnify(1/1.2);get('plus').onclick=()=>magnify(1.2);
 for(const b of dialog.querySelectorAll('[data-view]'))b.onclick=()=>{
  reset();yaw=b.dataset.view==='side'?Math.PI/2:0;pitch=b.dataset.view==='top'?Math.PI/2:0;
 };
 for(const p of panes){
  const c=p.canvas;
  p.plan.onpointerdown=e=>{
   if(drag||e.button!==0)return;
   hover=pick(p,e,planCamera);mark();
   drag={id:e.pointerId,plan:true,x:e.clientX,y:e.clientY,planX,planY};
   p.plan.setPointerCapture(e.pointerId);
  };
  p.plan.onpointermove=e=>{
   if(!drag){hover=pick(p,e,planCamera);mark();return}
   if(!drag.plan||drag.id!==e.pointerId)return;
   planX=drag.planX+e.clientX-drag.x;planY=drag.planY+e.clientY-drag.y;
   refreshPlans();
  };
  p.plan.onlostpointercapture=()=>{drag=null};
  p.plan.onpointerleave=()=>{hover=null;mark()};
  p.plan.ondblclick=resetPlans;
  p.plan.addEventListener('wheel',e=>{
   e.preventDefault();
   const next=Math.max(.5,Math.min(32,planZoom*(e.deltaY>0?1/1.12:1.12)));
   const f=next/planZoom,r=p.plan.getBoundingClientRect();
   planX=f*planX+(1-f)*(e.clientX-r.left-r.width/2);
   planY=f*planY+(1-f)*(e.clientY-r.top-r.height/2);
   planZoom=next;refreshPlans();
  },{passive:false});
  c.onpointerdown=e=>{
   if(drag||e.button!==0)return;
   rotate(false);hover=null;mark();
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch,panX,panY,move:e.shiftKey};
   c.setPointerCapture(e.pointerId);
  };
  c.onpointermove=e=>{
   if(!drag){
    if(!spin){hover=pick(p,e);mark()}
    return;
   }
   if(e.pointerId!==drag.id)return;
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   if(drag.move){panX=drag.panX+dx;panY=drag.panY+dy}
   else{yaw=drag.yaw+dx*.009;pitch=drag.pitch-dy*.009}
   invalidate();
  };
  c.onlostpointercapture=()=>{drag=null};
  c.onpointerleave=()=>{if(!drag){hover=null;mark()}};
  c.ondblclick=reset;
  c.addEventListener('wheel',e=>{e.preventDefault();magnify(e.deltaY>0?1/1.12:1.12)},{passive:false});
  c.onkeydown=e=>{
   const delta={ArrowLeft:[-.14,0],ArrowRight:[.14,0],ArrowUp:[0,.14],ArrowDown:[0,-.14]}[e.key];
   if(!delta)return;
   e.preventDefault();rotate(false);hover=null;yaw+=delta[0];pitch+=delta[1];invalidate();
  };
 }
 function show(){
  if(dialog.open)return;
  options=engine.open();step=options.frame;level=0;limit=options.rowLimit>64?32:options.rowLimit;
  get('rule').textContent='Рядов '+options.rowLimit+' · '+options.rule+(options.filtered?' · Выбор рядов':'');
  resetPlans();dialog.showModal();reset();levels();load();
 }
 get('open').onclick=show;
 get('close').onclick=()=>dialog.close();
 dialog.onclose=()=>{
  rotate(false);drag=hover=camera=planCamera=null;models=[];
  for(const p of panes)p.items=[];
  engine.close();
 };
 dialog.addEventListener('keydown',e=>e.stopPropagation());
 const resize=new ResizeObserver(refreshPlans);
 for(const p of panes){resize.observe(p.plan);resize.observe(p.canvas)}
 if(kvCatalog.comparisonStart)requestAnimationFrame(show);
};
