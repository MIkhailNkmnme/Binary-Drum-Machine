// All coordinates are cell centres. Each square has indices 0..2r on
// both axes; (r,r) stays in place. The north sector of ring d owns
// [-d,d) × {-d}. Three exact quarter turns partition the rest of that ring.
function createSpiralAssembly(dialog,button,refresh){
 'use strict';
 const board=dialog.querySelector('#sp-assembly'),canvas=board.querySelector('canvas');
 const ctx=canvas.getContext('2d'),tools=board.querySelector('.sa-tools');
 const readout=board.querySelector('[data-piece]'),check=board.querySelector('[data-check]');
 const names=['A','B','A+B','XOR'],tints=['#62d4ff','#ff8fb6','#ffdb75','#cbb1ff'];
 const dirs=['↑','→','↓','←'],cos=[1,0,-1,0],sin=[0,1,0,-1];
 const sequence=()=>Array.from({length:16},(_,i)=>i);
 const identity='0123456789abcdef',encode=()=>order.map(n=>n.toString(16)).join('');
 const label=id=>names[id>>2]+' '+dirs[id%4];
 const actions=[...tools.querySelectorAll('[data-act]')];
 let side=0,r=0,n=0,half=0,total=0,pieces,raw,colors,packed,inverse,centers;
 let order=sequence(),chosen=0,layout='split',poses=[],drag=null,over=-1,anchor=null;
 let size=0,ox=0,oy=0,unit=1,levels=sequence(),ready=false;
 const hint=tools.querySelector('[data-hint]'),defaultHint=hint.textContent;
 let magnet=true,snapped=false,pan=null,baseUnit=0,padX=0,padY=0;
 const magnetButton=tools.querySelector('[data-act=magnet]');
 const active=()=>!board.hidden;
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const point=(x,y,q)=>[x*cos[q]-y*sin[q],x*sin[q]+y*cos[q]];
 const pieceName=id=>label(id)+' · '+((poses[id].q-id+16)%4*90)+'°';
 // Offsets travel with the pieces. Poses always hold their actual cell
 // coordinates so the pointer, rotation and magnet use the displayed lattice.
 const depths=Array(16).fill(0);
 let scope=4;
 const scopes=[...tools.querySelectorAll('[data-scope]')];
 const controls=[...tools.querySelectorAll('[data-pull]')];
 const depth=tools.querySelector('[data-rows]');
 function selection(){
  const base=order.indexOf(chosen)&~3;
  return scope===1?[chosen]:scope===4?order.slice(base,base+4):order;
 }
 function updatePull(){
  const values=selection().map(id=>depths[id]);
  const lo=Math.min(...values),hi=Math.max(...values);
  const text=lo===hi?String(lo):lo+'–'+hi;
  if(depth.textContent!==text)depth.textContent=text;
  depth.title='Втянуто рядов · '+text+' из '+r;
  for(const b of scopes)b.setAttribute('aria-pressed',String(+b.dataset.scope===scope));
  for(const b of controls)b.disabled=+b.dataset.pull>0?hi>=r:+b.dataset.pull<0?!lo:!hi;
 }
 function pull(delta){
  if(!ready||!r||drag||pan)return;
  const ids=selection();
  // Apply only whole steps to the entire group, even at the limit.
  if(ids.some(id=>depths[id]+delta<0||depths[id]+delta>r))return;
  for(const id of ids){
   const d=delta||-depths[id],p=poses[id];
   depths[id]+=d;p.x-=sin[p.q]*d;p.y+=cos[p.q]*d;
   if(id===chosen&&anchor){anchor.x-=sin[p.q]*d;anchor.y+=cos[p.q]*d}
  }
  over=-1;snapped=false;draw();store();
 }
 for(const b of scopes)b.onclick=()=>{scope=+b.dataset.scope;draw();store()};
 for(const b of controls)b.onclick=()=>pull(+b.dataset.pull);
 function allocate(width){
  depths.fill(0);
  ready=false;side=width;r=(side-1)/2;n=side*side;half=r*(r+1);total=n*4;
  if(!Number.isInteger(r)||half*4+1!==n)throw Error('Нужен нечётный квадрат спирали');
  raw=new Uint8Array(total);colors=new Uint32Array(total);
  packed=new Uint8Array(total);inverse=new Int32Array(total).fill(-1);
  centers=names.map((_,f)=>f*n+r*side+r);
  // q is the original sector. Cache both directions, including the centre.
  pieces=sequence().map(id=>{
   const q=id%4,f=id>>2,offset=id*half;
   const layer=document.createElement('canvas');
   layer.width=Math.max(1,2*r);layer.height=Math.max(1,r);
   const context=layer.getContext('2d'),image=context.createImageData(layer.width,layer.height);
   const pixels=new Uint32Array(image.data.buffer);
   const from=new Int32Array(half),to=new Int32Array(half);
   let k=0;
   for(let d=1;d<=r;d++)for(let x=-d;x<d;x++){
    const [u,v]=point(x,-d,q);
    const p=f*n+(r+v)*side+r+u;
    if(inverse[p]!==-1||p<f*n||p>=(f+1)*n)throw Error('Повтор позиции '+p);
    from[k]=p;to[k]=(r-d)*2*r+r+x;inverse[p]=offset+k++;
   }
   if(k!==half)throw Error('Ошибка длины сектора');
   return {id,layer,context,image,pixels,from,to,offset};
  });
  centers.forEach((p,f)=>{
   if(inverse[p]!==-1)throw Error('Повтор центра');
   inverse[p]=16*half+f;
  });
  // Independently locate every source cell by its ring and bounding edge.
  // The preceding rings have d*(d-1) cells in this triangle.
  for(let p=0;p<total;p++){
   const f=Math.floor(p/n),x=p%side-r,y=Math.floor((p%n)/side)-r;
   const d=Math.max(Math.abs(x),Math.abs(y));
   const q=y===-d&&x<d?0:x===d&&y<d?1:y===d&&x>-d?2:3;
   const column=q===0?x:q===1?y:q===2?-x:-y;
   const k=d?(4*f+q)*half+d*d+column:16*half+f;
   if(inverse[p]!==k)throw Error('Ошибка обратной укладки '+p);
  }
  if(layout==='free')layout='split';
  arrange();
 }
 // Values are separate from colour. Each channel is empty, zero or one.
 // A+B stores BOTH channels, including cells with just one occupied layer.
 const bitCount=Array.from({length:16},(_,v)=>Number(!!(v&3))+Number(!!(v>>2)));
 function frame(width,bits,indexA,indexB,changes,flip,rgba,dA,dB,dX,emptyAB,rowPaint){
  if(side!==width)allocate(width);
  const inv=flip?3:0,{slot}=SpiralPalette;
  for(let p=0;p<n;p++){
   const i=indexA(p),j=indexB(p),a=i<0?0:bits[i]==='1'?2:1,b=j<0?0:bits[j]==='1'?2:1;
   const mask=changes?changes[p]:0;
   raw[p]=a;raw[n+p]=b;raw[2*n+p]=4*a+b;raw[3*n+p]=a&&b?(a===b?1:2):0;
   if(rowPaint){
    const left=colors[p]=a?rgba[rowPaint.tone(i,bits[i],flip)]:0;
    const right=colors[n+p]=b?rgba[rowPaint.tone(j,bits[j],flip)]:0;
    colors[2*n+p]=emptyAB?(a&&b&&a!==b?left:0):a&&b?rowPaint.blend(left,right):left||right;
    colors[3*n+p]=a&&b?rgba[rowPaint.xor(i,j,bits[i],bits[j],flip)]:0;
    continue;
   }
   const ca=(a===2)!==flip?2:0,cb=(b===2)!==flip?1:0;
   colors[p]=a?rgba[changes?dA[mask]^inv:ca?slot.a1:slot.a0]:0;
   colors[n+p]=b?rgba[changes?dB[mask]^inv:cb?slot.b1:slot.b0]:0;
   colors[2*n+p]=(emptyAB?a&&b&&a!==b:a||b)?rgba[changes?mask^inv:!a?slot.b1:!b?slot.a1:ca+cb]:0;
   colors[3*n+p]=a&&b?rgba[changes?dX[mask]^inv:(a!==b)!==flip?slot.xor1:slot.xor0]:0;
  }
  for(const t of pieces){
   for(let k=0;k<half;k++){
    const p=t.from[k];
    packed[t.offset+k]=raw[p];t.pixels[t.to[k]]=colors[p];
   }
   t.context.putImageData(t.image,0,0);
  }
  centers.forEach((p,f)=>packed[16*half+f]=raw[p]);
  let before=0,after=0,errors=0;
  for(let p=0;p<total;p++){
   before+=bitCount[raw[p]];after+=bitCount[packed[p]];
   if(raw[p]!==packed[inverse[p]])errors++;
  }
  if(before!==after||errors)throw Error('Расхождения при сборке '+errors);
  check.textContent=before.toLocaleString('ru-RU')+' бит · при разборке потерь 0';
  ready=true;draw();
 }
 function arrange(){
  const gap=layout==='joined'?0:Math.max(2,Math.ceil(side/10));
  const stride=side+gap*2+Math.max(2,Math.ceil(side/35));
  size=2*stride;
  poses=[];
  order.forEach((id,slot)=>{
   const f=slot>>2,q=slot%4;
   const x=(f%2)*stride+r+gap,y=(f>>1)*stride+r+gap;
   poses[id]={x:x+sin[q]*(gap-depths[id]),y:y-cos[q]*(gap-depths[id]),q};
  });
  levels=sequence();anchor=null;baseUnit=0;snapped=false;
 }
 function rect(){
  const b=canvas.getBoundingClientRect(),ratio=window.devicePixelRatio||1;
  const w=Math.max(1,Math.round(b.width*ratio)),h=Math.max(1,Math.round(b.height*ratio));
  if(baseUnit&&canvas.width===w&&canvas.height===h)return;
  if(canvas.width!==w)canvas.width=w;
  if(canvas.height!==h)canvas.height=h;
  // Free pieces can occupy the margins. On a narrower screen keep their
  // saved lattice coordinates and fit the entire extent without shifting zero.
  let spanX=size,spanY=size;
  if(layout==='free')for(const p of poses){
   for(const [x,y] of vertices(p.q)){
    spanX=Math.max(spanX,Math.abs(2*(p.x+x)+1-size)+1);
    spanY=Math.max(spanY,Math.abs(2*(p.y+y)+1-size)+1);
   }
  }
  const fit=Math.min(w/spanX,h/spanY);
  unit=fit>=1?Math.floor(fit):fit;
  ox=(w-size*unit)/2;oy=(h-size*unit)/2;
  // The camera never changes the limits of the underlying board.
  baseUnit=unit;
  padX=Math.max(0,Math.floor(ox/unit));padY=Math.max(0,Math.floor(oy/unit));
 }
 function outline(id,color){
  const {x,y,q}=poses[id];
  ctx.save();ctx.translate(ox+(x+.5)*unit,oy+(y+.5)*unit);
  ctx.transform(cos[q],sin[q],-sin[q],cos[q],0,0);
  ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo((-r-.5)*unit,(-r-.5)*unit);
  ctx.lineTo((r-.5)*unit,(-r-.5)*unit);ctx.closePath();
  ctx.strokeStyle=color;ctx.lineWidth=2*devicePixelRatio;ctx.stroke();ctx.restore();
 }
 function draw(){
  if(!active()||!ready)return;
  if(new Set(order).size!==16||new Set(levels).size!==16)throw Error('Повтор детали');
  const guidance=layout==='free'?'Стрелки · 1 клетка · Колесо · масштаб · ПКМ · поворот':defaultHint;
  if(hint.textContent!==guidance)hint.textContent=guidance;
  rect();ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.imageSmoothingEnabled=false;
  const stride=size/2,gap=layout==='joined'?0:Math.max(2,Math.ceil(side/10));
  for(let f=0;f<4;f++){
   const x=ox+((f%2)*stride+r+gap)*unit,y=oy+((f>>1)*stride+r+gap)*unit;
   const color=colors[centers[f]];
   if(color){
    ctx.fillStyle='rgb('+(color&255)+','+((color>>8)&255)+','+((color>>16)&255)+')';
    ctx.fillRect(x,y,unit,unit);
   }
   if(layout!=='joined'&&gap*unit>12*devicePixelRatio){
    ctx.textAlign='center';ctx.fillStyle=tints[f];ctx.font='bold '+11*devicePixelRatio+'px system-ui';
    ctx.fillText(names[f],x+.5*unit,y-4*devicePixelRatio);
   }
  }
  for(const id of levels){
   const {x,y,q}=poses[id];
   ctx.save();ctx.translate(ox+(x+.5)*unit,oy+(y+.5)*unit);
   ctx.transform(cos[q],sin[q],-sin[q],cos[q],0,0);
   if(r)ctx.drawImage(pieces[id].layer,(-r-.5)*unit,(-r-.5)*unit,2*r*unit,r*unit);
   ctx.restore();
  }
  if(r&&(layout!=='joined'||scope===1))outline(chosen,tints[chosen>>2]);
  if(over>=0&&over!==chosen)outline(over,'#fff');
  const p=poses[chosen];
  readout.textContent=r?pieceName(chosen)+(layout==='free'?' · '+p.x+', '+p.y+(snapped?' ✓':''):''):'Только центры';
  readout.style.color=tints[chosen>>2];
  updatePull();
  magnetButton.setAttribute('aria-pressed',String(layout==='free'&&magnet));
  for(const b of actions)if(['split','joined','free'].includes(b.dataset.act))b.setAttribute('aria-pressed',String(b.dataset.act===layout));
 }

 function store(){
  const url=new URL(location.href),params=url.searchParams;
  for(const key of ['assembly','pieces','poses','layers','pull','scope','piece'])params.delete(key);
  if(active()){
   params.set('assembly',layout);
   if(depths.some(Boolean))params.set('pull',depths.join('.'));
   if(scope!==4)params.set('scope',scope);
   if(chosen!==order[0])params.set('piece',chosen);
   if(encode()!==identity)params.set('pieces',encode());
   if(layout==='free')params.set('poses',poses.map(p=>[p.x,p.y,p.q].join('.')).join('_'));
   if(layout==='free'||depths.some(Boolean))params.set('layers',levels.map(n=>n.toString(16)).join(''));
  }
  history.replaceState(history.state,'',url);
 }
 function set(on){
  board.hidden=!on;dialog.classList.toggle('sp-assembling',on);
  button.setAttribute('aria-pressed',String(on));
  drag=null;over=-1;pan=null;snapped=false;
  if(on)canvas.focus({preventScroll:true});
  refresh();
 }
 function toggle(){
  set(!active());store();
 }
 function load(params,width){
  const mode=params.get('assembly');
  if(!['split','joined','free','mix'].includes(mode)){if(active())set(false);return}
  const code=params.get('pieces')||identity;
  order=/^[a-f0-9]{16}$/.test(code)&&new Set(code).size===16?[...code].map(x=>parseInt(x,16)):sequence();
  layout=mode==='joined'?'joined':'split';
  if(width!==side)allocate(width);
  depths.fill(0);
  const saved=(params.get('pull')||'').split('.');
  if(saved.length===16&&saved.every(x=>/^\d{1,3}$/.test(x)&&+x<=r))saved.forEach((v,i)=>depths[i]=+v);
  scope=[1,4,16].includes(+params.get('scope'))?+params.get('scope'):4;
  arrange();
  if(mode==='mix')mosaic();
  const piece=params.get('piece');
  chosen=/^(?:[0-9]|1[0-5])$/.test(piece)?+piece:order[0];
  if(mode==='free'){
   layout='free';
   const points=(params.get('poses')||'').split('_');
   if(points.length===16&&points.every(p=>/^-?\d{1,5}\.-?\d{1,5}\.[0-3]$/.test(p))){
    layout='free';
    points.forEach((p,id)=>{
     const [x,y,q]=p.split('.').map(Number);
     poses[id]={x,y,q};
    });
   }
  }
  const stack=params.get('layers')||identity;
  if(/^[a-f0-9]{16}$/.test(stack)&&new Set(stack).size===16)levels=[...stack].map(x=>parseInt(x,16));
  set(true);
 }
 function mosaic(){
  order=sequence().map(slot=>{
   const q=slot%4,f=((slot>>2)+q)%4;
   return 4*f+(q+f)%4;
  });
  layout='joined';arrange();
 }
 function swap(id,target){
  const a=order.indexOf(id),b=order.indexOf(target);
  [order[a],order[b]]=[target,id];arrange();
 }
 function vertices(q){
  return [[-r,-r],[r-1,-r],[-1,-1],[0,-1]].map(([x,y])=>point(x,y,q));
 }
 function contain(p){
  const corners=vertices(p.q);
  for(const [key,i] of [['x',0],['y',1]]){
   const coords=corners.map(v=>v[i]);
   if(!r){p[key]=clamp(p[key],0,size-1);continue}
   const pad=i?padY:padX;
   p[key]=clamp(p[key],-pad-Math.min(...coords),size+pad-1-Math.max(...coords));
  }
 }
 // All four complementary sectors share one exact lattice origin.
 // Across a base the half-open edge [-r,r) needs a one-cell offset.
 function dock(p){
  if(!magnet)return false;
  let best=null,distance=(12*devicePixelRatio/unit)**2;
  function consider(x,y){
   const d=(p.x-x)**2+(p.y-y)**2;
   if(d>distance||poses.some(t=>t!==p&&t.x===x&&t.y===y&&t.q===p.q))return;
   const dest={x,y,q:p.q};contain(dest);
   if(dest.x!==x||dest.y!==y)return;
   best=dest;distance=d;
  }
  const gap=Math.max(2,Math.ceil(side/10)),stride=size/2;
  for(let f=0;f<4;f++)consider((f%2)*stride+r+gap,(f>>1)*stride+r+gap);
  for(const t of poses){
   if(t===p||t.q===p.q)continue;
   consider(t.x,t.y);
   if((t.q+2)%4===p.q){
    const [x,y]=point(-1,-side,t.q);
    consider(t.x+x,t.y+y);
   }
  }
  if(best)Object.assign(p,best);
  return !!best;
 }
 function turn(delta){
  if(layout==='free'){
   const p=poses[chosen],a=anchor||p;
   const [dx,dy]=point(p.x-a.x,p.y-a.y,(delta+4)%4);
   const x=a.x+dx,y=a.y+dy;
   p.x=x;p.y=y;p.q=(p.q+delta+4)%4;
   contain(p);if(anchor)anchor={x:a.x+p.x-x,y:a.y+p.y-y};
  }else{
   const s=order.indexOf(chosen);
   swap(chosen,order[(s&~3)+((s+delta+4)%4)]);
  }
 }
 function command(action){
  if(action==='exit'){toggle();return}
  snapped=false;
  if(action==='magnet'){
   magnet=layout!=='free'||!magnet;magnetButton.setAttribute('aria-pressed',String(magnet));
   if(layout!=='free'&&magnet){layout='free';arrange()}
  }
  if(action==='fit')baseUnit=0;
  if(action==='reset'){depths.fill(0);order=sequence();chosen=0;layout='joined';arrange()}
  if(action==='mix')mosaic();
  if(action==='left'||action==='right')turn(action==='left'?-1:1);
  if(action==='spin'){
   const prev=order.slice();
   order=prev.map((_,i)=>prev[(i&~3)+((i+3)%4)]);
   if(layout==='free')layout='split';
   arrange();
  }
  if(['split','joined','free'].includes(action)&&layout!==action){
   layout=action;arrange();
  }
  over=-1;drag=null;pan=null;draw();store();
  canvas.focus({preventScroll:true});
 }
 for(const b of actions)b.onclick=()=>command(b.dataset.act);
 function cursor(e){
  const b=canvas.getBoundingClientRect();
  return {x:(e.clientX-b.left)*canvas.width/b.width,y:(e.clientY-b.top)*canvas.height/b.height};
 }
 function coords(e){
  const p=cursor(e);
  return {x:Math.floor((p.x-ox)/unit),y:Math.floor((p.y-oy)/unit)};
 }
 canvas.addEventListener('wheel',e=>{
  e.preventDefault();e.stopPropagation();
  if(!ready||drag||pan||!e.deltaY||!baseUnit)return;
  const p=cursor(e),max=Math.max(128*devicePixelRatio,baseUnit);
  const next=e.deltaY<0?Math.min(max,unit<1?Math.min(1,unit*1.25):Math.ceil(unit*1.25)):
   Math.max(baseUnit,unit<=1?unit/1.25:Math.floor(unit/1.25));
  // Keep the board coordinate under the cursor, including its fractional part.
  ox=p.x-(p.x-ox)*next/unit;oy=p.y-(p.y-oy)*next/unit;
  unit=next;over=hit(coords(e));draw();
 },{passive:false});
 canvas.onkeydown=e=>{
  if(!e.ctrlKey&&!e.altKey&&!e.metaKey&&['+','=','-','_'].includes(e.key)){
   e.preventDefault();e.stopPropagation();pull(e.key==='+'||e.key==='='?1:-1);return;
  }
  if(layout!=='free'||!r||drag||pan||e.ctrlKey||e.altKey||e.metaKey)return;
  const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(!delta)return;
  e.preventDefault();e.stopPropagation();
  const p=poses[chosen],{x,y}=p;
  p.x+=delta[0];p.y+=delta[1];contain(p);
  if(anchor){anchor.x+=p.x-x;anchor.y+=p.y-y}
  snapped=false;over=-1;draw();store();
 };
 function hit(pos){
  for(let k=15;k>=0;k--){
   const id=levels[k],p=poses[id];
   const [x,y]=point(pos.x-p.x,pos.y-p.y,(4-p.q)%4);
   if(y>=-r&&y<0&&x>=y&&x< -y)return id;
  }
  return -1;
 }
 canvas.onpointerdown=e=>{
  if(e.button>1||drag||pan||!ready)return;
  const pos=coords(e),id=hit(pos);
  canvas.focus({preventScroll:true});
  if(e.button===1||id<0){
   e.preventDefault();pan={id:e.pointerId,...cursor(e),ox,oy};
   canvas.setPointerCapture(e.pointerId);return;
  }
  chosen=id;anchor=pos;over=-1;snapped=false;
  levels=levels.filter(i=>i!==id);levels.push(id);
  drag={id:e.pointerId,x:pos.x,y:pos.y,start:{...poses[id]}};
  canvas.setPointerCapture(e.pointerId);draw();
 };
 canvas.onpointermove=e=>{
  if(!ready)return;
  if(pan&&pan.id===e.pointerId){
   const p=cursor(e);ox=pan.ox+p.x-pan.x;oy=pan.oy+p.y-pan.y;
   over=-1;draw();return;
  }
  const pos=coords(e);
  if(drag&&drag.id===e.pointerId&&layout==='free'){
   const p=poses[chosen],{start,x,y}=drag;
   p.x=start.x+pos.x-x;p.y=start.y+pos.y-y;contain(p);
   snapped=(pos.x!==x||pos.y!==y)&&dock(p);
   anchor={x:x+p.x-start.x,y:y+p.y-start.y};draw();return;
  }
  const id=hit(pos);
  if(id!==over){over=id;draw()}
 };
 canvas.onpointerup=e=>{
  if(pan?.id===e.pointerId){pan=null;return}
  if(drag?.id!==e.pointerId)return;
  const target=hit(coords(e));
  if(layout!=='free'&&target>=0&&target!==chosen)swap(chosen,target);
  drag=null;over=-1;draw();store();
 };
 canvas.onlostpointercapture=()=>{pan=null;if(drag){drag=null;store()}};
 canvas.onpointerleave=()=>{over=-1;draw()};
 canvas.oncontextmenu=e=>{
  e.preventDefault();
  const pos=coords(e),id=hit(pos);if(id<0)return;
  chosen=id;anchor=pos;levels=levels.filter(i=>i!==id);levels.push(id);command('right');
 };
 button.onclick=toggle;
 new ResizeObserver(draw).observe(canvas);
 return {active,load,frame,toggle,tools,close(){if(active())set(false)}};
}
