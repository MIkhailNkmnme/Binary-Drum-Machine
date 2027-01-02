// Sectors in clockwise order, starting at the top. Each ring contributes
// 2d cells per side. Turn each sector so that the outer edge is at the bottom.
const SpiralTriangles=(()=>{
 'use strict';
 const Edge=typeof module!=='undefined'?require('./spiral-edges.js'):SpiralEdges;
 function positions(side){
  const r=(side-1)/2;
  if(!Number.isInteger(r)||r<0)throw RangeError('Нужен нечётный квадрат спирали');
  const parts=Array.from({length:4},()=>new Int32Array(r*(r+1)));
  let i=0;
  for(let d=1;d<=r;d++)for(let x=d-1;x>=-d;x--){
   parts[0][i]=(r-d)*side+r+x;
   parts[1][i]=(r+x)*side+r+d;
   parts[2][i]=(r+d)*side+r-x;
   parts[3][i]=(r-x)*side+r-d;
   i++;
  }
  return parts;
 }
 // Orders use one-based row/column numbers: 1 = odd first, 2 = even first.
 // The unpaired element of an odd length always belongs to the odd block.
 function firstBlock(size,order){
  return order===2?Math.floor(size/2):Math.ceil(size/2);
 }
 function groupedIndex(x,size,order=1){
  const first=order===2?1:0;
  return Math.floor(x/2)+(x%2===first?0:firstBlock(size,order));
 }
 function originalIndex(x,size,order=1){
  const split=firstBlock(size,order),first=order===2?1:0;
  return x<split?2*x+first:2*(x-split)+1-first;
 }
 // Count visits, not frame numbers. A stride of two must alternate too.
 function orderAt(order,visit){
  return order&&visit%2?3-order:order;
 }
 // Exchange same coordinates in each pair before grouping. An intersection
 // belongs to the union, so it travels to the neighbour exactly once.
 function exchangeCell(x,y,cols,rows){
  return cols===1+x%2||rows===1+y%2;
 }
 function exchangePanel(panes,refresh){
  const panel=document.createElement('div');
  panel.id='sp-exchange';panel.hidden=true;panel.setAttribute('role','group');
  panel.setAttribute('aria-label','Обмен между соседними кадрами');
  panel.innerHTML='<b title="Кадры попарно слева направо. На пересечении обмен один раз.">Обмен　1⇄2　3⇄4</b>';
  const options={swapCols:0,swapRows:0},buttons=[];
  function sync(write){
   for(const {button,key,n} of buttons)button.setAttribute('aria-pressed',String(options[key]===n));
   reset.disabled=!options.swapCols&&!options.swapRows;
   if(!write)return;
   const url=new URL(location.href);
   for(const [key,n] of Object.entries(options)){
    if(n)url.searchParams.set(key,String(n));else url.searchParams.delete(key);
   }
   history.replaceState(history.state,'',url);refresh();
  }
  for(const [key,label] of [['swapCols','Столбцы'],['swapRows','Строки']]){
   const group=document.createElement('div');
   group.setAttribute('role','group');group.setAttribute('aria-label',label);group.textContent=label;
   for(const n of [1,2]){
    const button=document.createElement('button');
    button.type='button';button.dataset.exchange=key;button.value=String(n);
    button.textContent=n===1?'Нечёт':'Чёт';
    button.title=label+' '+(n===1?'1, 3, 5…':'2, 4, 6…')+' · Обмен с теми же номерами соседнего кадра до группировки. Повторное нажатие отключает обмен.';
    button.onclick=()=>{options[key]=options[key]===n?0:n;sync(true)};
    buttons.push({button,key,n});group.append(button);
   }
   panel.append(group);
  }
  const reset=document.createElement('button');
  reset.type='button';reset.textContent='Без обмена';reset.title='Вернуть все строки и столбцы в исходные кадры';
  reset.onclick=()=>{options.swapCols=options.swapRows=0;sync(true)};
  panel.append(reset);panes.append(panel);
  return {panel,options,load(params){
   for(const key of Object.keys(options)){
    const v=params.get(key);
    options[key]=v==='1'||v==='2'?Number(v):0;
   }
   sync(false);
  }};
 }
 // Input values are already coloured by the same pass as the square.
 // A+B may use two samples horizontally, +Δ a 2×2 tile per cell.
 function copy(from,to,map,side,sx,sy,swap,alignment="",parity=false,rowParity=false,level=0,extra,early=false){
  const r=(side-1)/2,w=(2*r+(extra??Edge.extension(level,r,early)))*sx;
  to.fill(0);
  let i=0;
  for(let d=1;d<=r;d++){
   const left=r-d-stripShift(r,d-1,alignment);
   for(let j=0;j<2*d;j++){
    const p=map[i++],x=left+j;
    const y=d-1-columnLift(r,x,0,alignment);
    const row=rowParity?groupedIndex(y,r,rowParity):y;
    const col=(parity?groupedIndex(x,2*r,parity):x)+(level?Edge.offset(level,row,r,early):0);
    const dest=row*sy*w+col*sx;
    if(sx===1){
     const value=from[p];
     to[dest]=swap?swap.get(value)??value:value;
    }else{
     let src=(p+(sy-1)*Math.floor(p/side)*side)*sx;
     for(let y=0;y<sy;y++,src+=side*sx){
      const a=from[src],b=from[src+1];
      to[dest+y*w]=swap?swap.get(a)??a:a;
      to[dest+y*w+1]=swap?swap.get(b)??b:b;
     }
    }
   }
  }
 }
 function address(part,r,x,y){
  return y<0||y>=r||x<r-y-1||x>=r+y+1?-1:part[(y+1)**2+x-r];
 }
 // At height y, an upright has 2(y+1) cells and an inverted one
 // has 2(r-y). Their centres are exactly r+1 cell widths apart.
 function nestAddress(part,r,x,y,turn){
  return address(part,r,turn?2*r-1-x:x,r-1-y);
 }
 function nestField(id,source){
  if(source==='swap')return id===1?2:id===2?1:id;
  return Number(source)||id;
 }
 // Preserve absent samples on the incomplete outer ring.
 function opposite(bit){
  return bit==='0'?'1':bit==='1'?'0':bit;
 }
 function insertControls(panes,refresh){
  const panel=document.createElement('div'),values={},groups=[];
  panel.id='sp-inserts';panel.hidden=true;
  panel.setAttribute('role','group');panel.setAttribute('aria-label','Вставки ▽ между треугольниками');
  panes.append(panel);
  function group(name,key,choices){
   const box=document.createElement('div'),label=document.createElement('b');
   box.setAttribute('role','group');box.setAttribute('aria-label',name);
   label.textContent=name;box.append(label);panel.append(box);
   const buttons=choices.map(([value,text,hint])=>{
    const b=document.createElement('button');b.type='button';b.textContent=text;b.title=hint;
    b.dataset.insert=key;b.value=value;box.append(b);
    b.onclick=()=>{
     const url=new URL(location.href);
     if(value===choices[0][0])url.searchParams.delete(key);else url.searchParams.set(key,value);
     history.replaceState(history.state,'',url);select(value);refresh();
    };
    return b;
   });
   function select(value){
    values[key]=buttons.some(b=>b.value===value)?value:choices[0][0];
    for(const b of buttons)b.setAttribute('aria-pressed',String(b.value===values[key]));
   }
   groups.push(params=>select(params?.get(key)));
  }
  group('▽ Поле','nestField',[
   ['0','Своё','Взять поле текущей строки'],['1','A','Вставить сектор A'],['2','B','Вставить сектор B'],
   ['3','A+B','Вставить сектор A+B'],['4','XOR','Вставить сектор XOR'],
   ['swap','A⇄B','Между A вставить B, между B вставить A. В остальных строках оставить своё поле']
  ]);
  group('Сектор','nestSector',[
   ['0','Тот же','Тот же сектор спирали'],['1','↻ 90°','Сосед по часовой стрелке'],
   ['2','180°','Противоположный сектор'],['3','↺ 90°','Сосед против часовой стрелки']
  ]);
  group('Кадр','nestFrame',[['0','Слева','Кадр слева от вставки'],['1','Справа','Кадр справа от вставки']]);
  group('Вид','nestTurn',[['0','↕','Отразить сверху вниз'],['1','⟳ 180°','Повернуть на пол-оборота']]);
  const negate=document.createElement('button');
  negate.type='button';negate.dataset.insert='nestInvert';negate.textContent='▽ 0↔1';
  negate.title='Поменять 0 и 1 только в перевёрнутых треугольниках. Повторное нажатие вернёт исходные биты.';
  panel.append(negate);
  function setNegate(on){
   values.nestInvert=on;
   negate.setAttribute('aria-pressed',String(on));
  }
  negate.onclick=()=>{
   setNegate(!values.nestInvert);
   const url=new URL(location.href);
   if(values.nestInvert)url.searchParams.set('nestInvert','1');else url.searchParams.delete('nestInvert');
   history.replaceState(history.state,'',url);refresh();
  };
  groups.push(params=>setNegate(params?.get('nestInvert')==='1'));
  return {panel,values,load(params){for(const select of groups)select(params)}};
 }
 // Alignment changes only the displayed column, never the source cell or time.
 function stripShift(r,y,alignment){
  const edge=r-1-y;
  return alignment==='right'?-edge:alignment==='left'?edge:0;
 }
 // The first occupied row is the number of blank cells above a column.
 // Top alignment removes the full leading gap. Diamond removes half.
 function columnLift(r,x,extra=0,alignment='diamond'){
  if(alignment!=='up'&&alignment!=='diamond')return 0;
  const gap=Math.max(0,r-1-x,x-r-extra);
  return alignment==='up'?gap:Math.floor(gap/2);
 }
 // Row y starts at r-1-y. Each transition inserts one cell there,
 // shifting everything already present one place right. Age 0 is newest.
 function stripAge(r,x,y,last){
  return Math.min(last,x-(r-1-y));
 }
 // Frame numbers, not screenshots. Preserve the actual order of visits,
 // including reverse steps, jumps and the wrap from the last frame to zero.
 function trail(){
  const frames=[],visits=[];
  let key,initial=0,spacing=1;
  // The consecutive prefix needs no allocation, even at frame one million.
  const steps={
   get length(){return initial+visits.length},
   at(age){
    const i=visits.length-1-age;
    return i>=0?visits[i]:visits[0]+i*spacing;
   }
  };
  function clear(){frames.length=visits.length=initial=0;key=null}
  function record(scene,step,count,stride){
   if(scene!==key){
    clear();key=scene;
    spacing=stride;initial=Math.floor(step/spacing);visits.push(step);
    // An initial seek has no past before frame 0. Only a real player
    // transition may append the last frame of a preceding cycle.
    for(let i=0;i<Math.min(16,count,initial+1);i++)frames.push(step-i*stride);
   }else if(frames[0]!==step){
    visits.push(step);
    frames.unshift(step);
    if(frames.length>256)frames.pop();
   }
  }
  return {frames,steps,clear,record};
 }
 function tracks(fields,axes){
  const rows=[];
  for(const axis of axes)fields.forEach((f,id)=>{
   if(!id||!f||id===1&&axis!==axes[0])return;
   for(let q=0;q<4;q++)rows.push({id,q,axis});
  });
  return rows;
 }
 // The full view has one camera for all rows. Coordinates and pitch are in
 // backing pixels so an integer pitch stays sharp at fractional desktop DPR.
 function camera(panes,refresh,timeline=false){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  canvas.className='sp-triangle-sheet'+(timeline?' sp-history-sheet':'');
  canvas.setAttribute('aria-label','Только треугольники. Колесо меняет масштаб, перетаскивание сдвигает поле.');
  if(timeline){
   canvas.setAttribute('aria-label','История треугольников. Прошлые кадры справа, оси B ниже. Колесо прокручивает строки, Ctrl и колесо меняют масштаб.');
   canvas.title='Тяните поле для просмотра · Колесо — строки · Shift — кадры · Ctrl — масштаб';
  }
  canvas.hidden=true;panes.append(canvas);
  const observer=new ResizeObserver(()=>{if(!canvas.hidden)refresh()});
  observer.observe(canvas);
  const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
  let pitch=0,cx=.5,cy=.5,box=null;
  let scrollX=0,scrollY=0,autoEdge=true,edgeInset=null,edgePadding=0,pin=null;
  const zoomKey=timeline?'historyZoom':'triZoom',panKey=timeline?'historyPan':'triPan';
  function load(params){
   const value=Number(params?.get(zoomKey));
   pitch=value>0&&value<=96?value:0;
   const xy=params?.get(panKey)?.split(',').map(Number);
   if(timeline){
    edgeInset=null;edgePadding=0;
    autoEdge=!xy||params.get(panKey)?.startsWith('auto,');
    if(xy&&autoEdge)xy[0]=0;
    if(xy?.length===2&&Number.isFinite(xy[0])&&xy[0]<0){
     edgePadding=-xy[0];xy[0]=0;
    }
    [scrollX,scrollY]=xy?.length===2&&xy.every(n=>n>=0&&Number.isFinite(n))?xy:[0,0];
    return;
   }
   [cx,cy]=pitch&&xy?.length===2&&xy.every(n=>n>=0&&n<=1)?xy:[.5,.5];
  }
  function remember(){
   const url=new URL(location.href);
   if(pitch)url.searchParams.set(zoomKey,String(+pitch.toFixed(6)));
   else url.searchParams.delete(zoomKey);
   const pinned=timeline&&box?.joined&&box.span>2*box.r;
   const pan=timeline?[scrollX-edgePadding,scrollY]:[cx,cy];
   if(timeline?pan[0]||scrollY||(!autoEdge&&pinned):pitch){
    const parts=pan.map(n=>+n.toFixed(6));
    if(pinned&&autoEdge)parts[0]='auto';
    url.searchParams.set(panKey,parts.join(','));
   }
   else url.searchParams.delete(panKey);
   if(url.href!==location.href)history.replaceState(history.state,'',url);
  }
  function layout(r,n,cols,joined=false,nested=false,fromRight=false,span=2*r,pivot=r-1,padding=0){
   const rect=canvas.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
   const W=Math.max(1,Math.round(rect.width*dpr)),H=Math.max(1,Math.round(rect.height*dpr));
   if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
   ctx.clearRect(0,0,W,H);
   if(!r||!n){
    box=null;ctx.fillStyle='#b1ccdc';ctx.font='14px system-ui';ctx.textAlign='center';
    ctx.fillText('Для треугольников нужна спираль от 3 × 3',W/2,H/2,W-4);
    return null;
   }
   ctx.textAlign='center';ctx.textBaseline='middle';
   const lock=pin;pin=null;
   const shift=lock?padding-lock.padding+lock.frame*(span-lock.span):0;
   if(timeline){
    const head=Math.round(27*dpr);
    const gap=Math.max(2,Math.round(6*dpr)),vh=H-head;
    const wideTools=panes.classList.contains('sp-serp-edge')&&W>=540*dpr&&pitch*r>=218*dpr;
    const gutter=Math.min(Math.floor(W/3),Math.round((wideTools?180:84)*dpr)),vw=W-gutter;
    const fit=Math.max(1,Math.floor(Math.min(Math.max(16*dpr,vh/Math.min(n,16)-gap),Math.max(24*dpr,vw/5))))/r;
    const u=pitch||fit,dx=joined?u:nested?2*(r+1)*u:span*u+gap,dy=r*u+gap;
    if(!fromRight||span===2*r||autoEdge)edgePadding=0;
    // Reserve blank space on the right when the largest row shrinks.
    // A negative horizontal pan in a link restores this space on reload.
    const extension=(span-2*r)*u;
    if(autoEdge)scrollX=joined&&extension?Math.max(0,extension+pivot*u-vw*.60):0;
    if(lock){
     // Keep the first endpoint at the same screen x, including when the
     // new line adds columns to the left or switches the camera origin.
     const origin=lock.x-shift*u;
     if(fromRight)edgeInset=origin-W+gap/2+(cols-1+2*r)*u;
     else{scrollX=gutter+gap/2-origin;autoEdge=false}
    }
    const anchored=edgeInset!==null&&fromRight&&(extension>0||lock);
    if(anchored){
     const offset=extension+edgeInset;
     edgePadding=Math.max(0,-offset);
     scrollX=Math.max(0,offset);
     autoEdge=false;
    }
    edgeInset=null;
    edgePadding=Math.min(edgePadding,vw);
    const w=(cols-1)*dx+span*u+gap+edgePadding,h=n*dy;
    scrollX=clamp(scrollX,0,Math.max(0,w-vw));scrollY=clamp(scrollY,0,Math.max(0,h-vh));
    // Measure horizontal travel from the aligned edge, even as the strip grows.
    const offsetX=fromRight?w-vw-scrollX:scrollX;
    const x=gutter+Math.round(gap/2-offsetX),y=head+Math.round(gap/2-scrollY);
    box={W,H,w,h,x,y,u,fit,gap,dpr,r,span,n,cols,joined,nested,gutter,head,dx,dy,scrollX,scrollY,offsetX,fromRight};
    if(anchored||lock)remember();
    canvas.classList.toggle('can-pan',w>vw||h>vh);
    ctx.imageSmoothingEnabled=u<1;
    return box;
   }
   const gap=Math.max(1,Math.floor(Math.min(12*dpr,W/64,H/n/12)));
   const line=Math.floor(Math.min(22*dpr,H/n/4));
   const fit=Math.max(.001,Math.min((W-5*gap)/(4*span),(H-(n+1)*gap-n*line)/(n*r)));
   const u=pitch||fit,w=4*span*u+3*gap,h=n*(r*u+line)+(n-1)*gap;
   const origin=(span,len,c)=>Math.round(len<=span?(span-len)/2:clamp(span/2-len*c,span-len,0));
   if(lock)cx=(W/2-lock.x+shift*u)/w;
   const x=origin(W,w,cx),y=origin(H,h,cy);
   ctx.textAlign='center';ctx.textBaseline='middle';
   ctx.imageSmoothingEnabled=u<1;
   box={W,H,w,h,x,y,u,fit,gap,line,dpr,r,span,n};
   if(lock)remember();
   canvas.classList.toggle('can-pan',w>W||h>H);
   return box;
  }
  function reset(integer=false){
   pitch=integer&&box?clamp(Math.floor(box.fit),1,96):0;
   cx=cy=.5;autoEdge=true;edgePadding=scrollX=scrollY=0;remember();refresh();
  }
  const contacts=new Map();
  const point=e=>{
   const rect=canvas.getBoundingClientRect();
   return [(e.clientX-rect.left)*canvas.width/rect.width,(e.clientY-rect.top)*canvas.height/rect.height];
  };
  function move(start,u,from,to){
   const {W,H,x,y,r,span,n,gap,line}=start;
   if(timeline){
    const {gutter,head,dx,dy}=start;
    const shift=(a,b,zero,offset,oldSize,newSize)=>Math.max(0,(a-zero+offset)*newSize/oldSize+zero-b);
    autoEdge=false;
    scrollX=start.fromRight?shift(W-from[0],W-to[0],0,start.scrollX,dx,u):
     shift(from[0],to[0],gutter,start.scrollX,dx,start.joined?u:start.nested?2*(r+1)*u:span*u+gap);
    scrollY=shift(from[1],to[1],head,start.scrollY,dy,r*u+gap);
    if(u!==start.u)pitch=u;
    refresh();return;
   }
   const w=4*span*u+3*gap,h=n*(r*u+line)+(n-1)*gap;
   cx=w<=W ? .5 : clamp((from[0]-x)/start.w+(W/2-to[0])/w,W/(2*w),1-W/(2*w));
   cy=h<=H ? .5 : clamp((from[1]-y)/start.h+(H/2-to[1])/h,H/(2*h),1-H/(2*h));
   pitch=u;refresh();
  }
  function zoom(delta,anchor){
   if(!box||!delta)return;
   const {u,fit,W,H}=box;
   let next=delta>0?(u<1?Math.min(1,u*1.5):Math.floor(u)+1):(u<=1?u/1.5:Math.ceil(u)-1);
   if(delta<0&&next<=fit&&u>fit)return reset();
   next=clamp(next,Math.min(fit,.125),96);
   if(next===u)return;
   const p=anchor||(timeline?[box.fromRight?W:box.gutter,box.head]:[W/2,H/2]),from=p.slice();
   if(!timeline&&!anchor&&next>u){
    if(box.w<=W)from[0]=box.x+1.5*box.span*u+box.gap;
    if(box.h<=H)from[1]=box.y+Math.floor((box.n-1)/2)*(u*box.r+box.gap+box.line)+.6*box.r*u;
   }
   move(box,next,from,p);remember();
  }
  let wheel=0,last=0;
  canvas.addEventListener('wheel',e=>{
   e.preventDefault();
   const d=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.height:1);
   if(timeline&&box&&!e.ctrlKey&&!e.metaKey){
    scrollY+=e.shiftKey?0:d*box.dpr;
    if(e.deltaX||e.shiftKey)autoEdge=false;
    scrollX+=(e.deltaX+(e.shiftKey?d:0))*box.dpr*(box.fromRight?-1:1);
    refresh();remember();return;
   }
   if(Math.sign(d)!==Math.sign(wheel)||e.timeStamp-last>250)wheel=0;
   last=e.timeStamp;wheel+=d;
   if(Math.abs(wheel)>=24||e.ctrlKey){zoom(-wheel,point(e));wheel=0}
  },{passive:false});
  function gesture(){
   const [a,b]=contacts.values();
   if(!a||!box)return null;
   return {box,p:b?[(a[0]+b[0])/2,(a[1]+b[1])/2]:a,
    span:b?Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1])):1};
  }
  let drag=null;
  canvas.onpointerdown=e=>{
   if(e.button||contacts.size>=2||!box)return;
   contacts.set(e.pointerId,point(e));canvas.setPointerCapture(e.pointerId);drag=gesture();
  };
  canvas.onpointermove=e=>{
   if(!drag||!contacts.has(e.pointerId))return;
   contacts.set(e.pointerId,point(e));
   const now=gesture();
   if(!now||contacts.size===1&&!canvas.classList.contains('can-pan'))return;
   const u=clamp(drag.box.u*now.span/drag.span,Math.min(drag.box.fit,.125),96);
   move(drag.box,u,drag.p,now.p);
  };
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
   if(contacts.delete(e.pointerId)){drag=gesture();remember()}
  };
  function centerHit(first,last){
   if(!timeline||!box)return;
   const {W,H,gutter,head,gap,r}=box,vw=W-gutter,vh=H-head;
   const w=last.x-first.x+1,h=last.y-first.y+1,rows=last.row-first.row;
   pitch=clamp(Math.floor(Math.min((vw-(last.age-first.age)*gap)/(w+3),(vh-rows*gap)/(h+3))),.25,32);
   if(pitch===.25)pitch=Math.max(.001,Math.min(.99,vw/(w+3),(vh-rows*gap)/(h+3)));
   autoEdge=false;
   scrollX=Math.max(0,((first.x+last.x+1)*pitch+(1+first.age+last.age)*gap-vw)/2);
   scrollY=Math.max(0,((first.y+last.y+1)*pitch+(first.row+last.row+1)*gap-vh)/2);
  }
  // Increasing the slope of one strip should not drag its neighbours left.
  function keepEdge(){
   if(box?.joined&&box.fromRight)edgeInset=box.scrollX-edgePadding-(box.span-2*box.r)*box.u;
  }
  function pinLine(frame,padding){
   if(!box)return;
   pin={frame,padding,x:box.x,span:box.span};
   if(!pitch)pitch=box.u;
  }
  return {canvas,ctx,layout,load,zoom,reset,centerHit,remember,keepEdge,pinLine,rewind(top=false){autoEdge=true;edgePadding=scrollX=0;if(top)scrollY=0;remember()},get pitch(){return pitch},get box(){return box}};
 }
 const alignNames=['','left','right','up','diamond'];
 const orders={parity:['firstX',1],even:['firstX',2],'row-parity':['firstY',1],'row-even':['firstY',2]};
 // Common commands change the requested axis on every row. Unrelated
 // local settings survive, including the other axis and its starting order.
 function transform(state,action,common){
  const next={...state};
  if(alignNames.includes(action)){
   next.alignment=common?common.alignment:state.alignment===action?'':action;
  }else if(orders[action]){
   const [axis,n]=orders[action];
   next[axis]=common?common[axis]:state[axis]===n?0:n;
  }else if(action==='swap'){
   if(!next.firstX&&!next.firstY)next.firstX=next.firstY=2;
   else{
    if(next.firstX)next.firstX=3-next.firstX;
    if(next.firstY)next.firstY=3-next.firstY;
   }
  }else if(action==='alternate'){
   next.alternate=common?common.alternate:!state.alternate;
   if(next.alternate&&!next.firstX&&!next.firstY)next.firstX=next.firstY=1;
  }
  if(!next.firstX&&!next.firstY)next.alternate=false;
  return next;
 }
 function encodeTransform(state){
  return [alignNames.indexOf(state.alignment),state.firstX,state.firstY,+state.alternate].join('');
 }
 function decodeTransform(s){
  if(!/^[0-4][012][012][01]$/.test(s))return null;
  return {alignment:alignNames[+s[0]],firstX:+s[1],firstY:+s[2],alternate:s[3]==='1'&&!!(+s[1]||+s[2])};
 }
 function mount(panes,button,onlyButton,historyButton,joinButton,nestButton,restart,refresh,pause){
  const single=camera(panes,refresh),historySheet=camera(panes,refresh,true);
  const log=trail();
  const startButton=document.createElement('button');
  startButton.id='sp-history-start';startButton.type='button';
  startButton.textContent='↺ С начала';
  startButton.title='Остановить, очистить историю и вернуться к кадру 0';
  startButton.onclick=restart;
  startButton.hidden=true;panes.append(startButton);
  function clearHistory(){
   log.clear();clearCache();
   historySheet.rewind(true);
  }
  const inserts=insertControls(panes,refresh);
  const exchange=exchangePanel(panes,()=>{clearCache();refresh()});
  const filters=panes.closest('#spiral').querySelector('#sp-pair-filters');
  const filterHome=document.createComment('pair filters');
  filters.before(filterHome);
  let sheet=single,timeline=false,joined=false,nested=false,alignment='';
  let firstX=0,firstY=0,alternate=false;
  const frameOrder=(order,age=0,alt=alternate)=>orderAt(order,alt?Math.max(0,log.steps.length-1-age):0);
  let parity=0,rowParity=0;
  const local=new Map();
  const defaults=()=>({alignment,firstX,firstY,alternate});
  const options=k=>local.get(k)||defaults();
  function writeRows(url){
   if(local.size)url.searchParams.set('triTransforms',[...local].map(([k,v])=>k+':'+encodeTransform(v)).join(','));
   else url.searchParams.delete('triTransforms');
  }
  function setRow(k,action){
   const result=transform(options(k),action);
   if(action==='reset'||encodeTransform(result)===encodeTransform(defaults()))local.delete(k);
   else local.set(k,result);
   const url=new URL(location.href);writeRows(url);history.replaceState(history.state,'',url);
  }
  function loadRows(params){
   local.clear();
   for(const item of (params.get('triTransforms')||'').split(',',128)){
    const [k,code]=item.split(':'),v=decodeTransform(code);
    if(v&&/^(?:1|[2-7]-(?:diag|anti|h|v))-[0-3]$/.test(k))local.set(k,v);
   }
  }
  function shared(action){
   const next=transform(defaults(),action);
   if(joined&&next.alignment!==alignment&&(alignment==='right'||next.alignment==='right'))historySheet.rewind();
   for(const [key,v] of local){
    const result=transform(v,action,next);
    if(encodeTransform(result)===encodeTransform(next))local.delete(key);
    else local.set(key,result);
   }
   ({alignment,firstX,firstY,alternate}=next);
   syncAlignment();
   const url=new URL(location.href);writeRows(url);
   for(const {name,param} of controls){
    if(name===alignment)url.searchParams.set(param,'1');else url.searchParams.delete(param);
   }
   if(alternate)url.searchParams.set('triAlternate','1');else url.searchParams.delete('triAlternate');
   for(const [key,order] of [['triParity',firstX],['triRowParity',firstY]]){
    if(order)url.searchParams.set(key,String(order));else url.searchParams.delete(key);
   }
   history.replaceState(history.state,'',url);
   clearCache();refresh();
  }
  const bind=name=>{
   const node=joinButton.parentElement.querySelector('#sp-triangle-'+name);
   node.onclick=()=>shared(name);
   return node;
  };
  const parityControls=Object.entries(orders).map(([name,[axis,order]])=>({node:bind(name),rows:axis==='firstY',order}));
  const swapButton=bind('swap'),alternateButton=bind('alternate');
  const controls=Object.entries({left:'joinLeft',right:'joinRight',up:'joinUp',diamond:'triDiamond'}).map(([name,param])=>({name,param,node:bind(name)}));
  const names=['','A','B','A+B','XOR','+⊕','+Δ','XOR ×2'];
  const showTape=SpiralTapeField.mount();
  let openTape=null,pendingTape=null;
  const edges=Edge.mount(panes,joinButton.parentElement.querySelector('#sp-triangle-edge'),names,historySheet,single,pause,{options,setRow,isLocal:k=>local.has(k),field:k=>openTape?.(k)},()=>{
   clearCache();syncAlignment();refresh();
  });
  const overlay=SpiralOverlay.mount(panes,names,refresh);
  const overlayButton=joinButton.parentElement.querySelector('#sp-triangle-overlay');
  let only=false,editing=false,previous='only';
  const labels=['Верхний','Правый','Нижний','Левый'];
  let side=0,parts,hover=null;
  function set(mode,params){
   hover=null;
   if(!params&&joined!==(mode==='joined'))historySheet.rewind();
   editing=mode==='overlay';
   overlay.show(editing);overlayButton.setAttribute('aria-pressed',String(editing));
   if(params){overlay.load(params);edges.load(params);loadRows(params);pendingTape=params.get('tapeField')}
   nested=mode==='nested';joined=mode==='joined';timeline=nested||joined||mode==='history';only=editing||timeline||mode==='only';
   nestButton.setAttribute('aria-pressed',String(nested));
   panes.classList.toggle('sp-nested',nested);
   inserts.panel.hidden=!nested;
   exchange.panel.hidden=mode!=='history';
   panes.classList.toggle('sp-paired',mode==='history');
   panes.classList.toggle('sp-joined',joined);
   if(params)exchange.load(params);
   if(params)inserts.load(params);
   joinButton.setAttribute('aria-pressed',String(joined));
   if(params){
    const order=key=>['1','2'].includes(params.get(key))?Number(params.get(key)):0;
    firstX=order('triParity');firstY=order('triRowParity');
    alternate=params.get('triAlternate')==='1';
    if(alternate&&!firstX&&!firstY)firstX=firstY=1;
   }
   if(params)alignment=controls.find(c=>params.get(c.param)==='1')?.name||'';
   sheet=editing?overlay:timeline?historySheet:single;
   historyButton.setAttribute('aria-pressed',String(timeline));
   const on=only||mode==='1';
   button.setAttribute('aria-pressed',String(on));
   onlyButton.setAttribute('aria-pressed',String(only));
   panes.classList.toggle('sp-triangles',on);
   syncAlignment();
   panes.classList.toggle('sp-triangles-only',only);
   single.canvas.hidden=!only||timeline||editing;
   startButton.hidden=historySheet.canvas.hidden=!timeline;
   if(params){single.load(params);historySheet.load(params);log.clear()}
   if(!timeline||params)clearCache();
  }
  function switchTo(mode){
   set(mode);
   const url=new URL(location.href);
   if(mode)url.searchParams.set('triangles',mode);else url.searchParams.delete('triangles');
   history.replaceState(history.state,'',url);
   refresh(!!mode);
  }
  overlayButton.onclick=()=>{
   if(!editing)previous=new URL(location.href).searchParams.get('triangles')||'';
   switchTo(editing?previous:'overlay');
  };
  button.onclick=()=>switchTo(panes.classList.contains('sp-triangles')?'':'1');
  onlyButton.onclick=()=>switchTo(only&&!timeline?'1':'only');
  historyButton.onclick=()=>switchTo(timeline&&!joined&&!nested?'only':'history');
  nestButton.onclick=()=>switchTo(nested?'history':'nested');
  joinButton.onclick=()=>switchTo(joined?'history':'joined');
  function syncAlignment(){
   const hidden=nested||!panes.classList.contains('sp-triangles');
   edges.show(hidden);
   const dock=!exchange.panel.hidden?exchange.panel:joined&&!edges.panel.hidden?edges.panel:null;
   if(dock){if(filters.parentNode!==dock)dock.append(filters)}
   else if(filters.parentNode!==filterHome.parentNode)filterHome.after(filters);
   alternateButton.hidden=swapButton.hidden=hidden;
   alternateButton.setAttribute('aria-pressed',String(alternate));
   for(const {node,rows,order} of parityControls){
    node.hidden=hidden;
    node.setAttribute('aria-pressed',String((rows?firstY:firstX)===order));
   }
   for(const {node,name} of controls){
    node.hidden=hidden;
    node.setAttribute('aria-pressed',String(alignment===name));
   }
  }
  function create(field){
   const row=document.createElement('div');
   row.className='sp-triangle-row';
   row.setAttribute('role','group');
   const tiles=labels.map((label,q)=>{
    const box=document.createElement('div'),canvas=document.createElement('canvas');
    box.dataset.direction='↑→↓←'[q];
    canvas.setAttribute('aria-label',label+' треугольник');
    box.title=label+' сектор · вершина обращена вверх';
    box.onmouseenter=()=>{if(!only){hover={field,q};refresh()}};
    box.onmouseleave=()=>{hover=null;refresh()};
    box.append(canvas);row.append(box);
    return {canvas,ctx:canvas.getContext('2d')};
   });
   field.section.append(row);
   return {row,tiles,overview:{dense:true}};
  }
  function drawSheet(fields,box,paint){
   const {ctx,canvas}=sheet;
   const {W,H,x,y,r,span,u,gap,line,dpr}=box;
   let row=0;
   fields.forEach((field,id)=>{
    if(!field||!id)return;
    const top=y+row++*(r*u+gap+line);
    if(top>=H||top+r*u+line<=0)return;
    for(let q=0;q<4;q++){
     const left=x+q*(span*u+gap);
     if(left>=W||left+span*u<=0)continue;
     if(u<6){
      ctx.imageSmoothingEnabled=u<(field.delta?2:1);
      ctx.drawImage(field.triangles.tiles[q].canvas,left,top,span*u,r*u);
     }else{
      // The enlarged view uses the regular cell renderer. Look up the
      // original square index so arrows, comparator and digits stay exact.
      const dest=[];
      const target=dest[id]={canvas,ctx,W,H,x:left,y:top,u,flow:field.flow,
       part:parts[q],level:edges.level(id,q),early:edges.early(id,q),alignment,parity,rowParity,sectors:field.sectors&(1<<q),swap:field.swap};
      ctx.font='bold '+Math.min(32,Math.max(6,Math.floor(u*(id<3 ? .52 : .38))))+'px monospace';
      paint(dest,Math.max(0,Math.floor(-left/u)),Math.max(0,Math.floor(-top/u)),
       Math.min(span,Math.ceil((W-left)/u)),Math.min(r,Math.ceil((H-top)/u)),target);
     }
     if(line>=8*dpr){
      ctx.font='600 '+Math.floor(Math.min(13*dpr,line*.7))+'px system-ui';
      ctx.fillStyle=field.tint;
      ctx.fillText(names[id]+'  '+'↑→↓←'[q],left+span*u/2,top+r*u+line/2,span*u);
     }
    }
   });
  }
  // Only rasterise visible tiles. Their positions change on every tick but
  // their content is reusable until a display setting or the source changes.
  const cache=new Map(),previews=new Map(),scratch=document.createElement("canvas");
  let bytes=0,previewBytes=0,style,colors,source;
  function clearCache(){cache.clear();previews.clear();bytes=previewBytes=0}
  function cacheImage(key,image){
   cache.set(key,image);bytes+=image.width*image.height*4;
   while(cache.size>512||bytes>64*1024*1024){
    const first=cache.keys().next().value,old=cache.get(first);
    bytes-=old.width*old.height*4;cache.delete(first);
   }
  }
  function thumbnail(target,id,q,r,paint){
   const factor=id===6?2:1,height=nested||target.u>=1?r*factor:Math.ceil(r*target.u);
   const span=target.cols??2*r;
   const key=[id,q,target.axis.id,target.at,height,span,target.level,target.early,target.alignment,target.parity,target.rowParity,target.peer,target.swapCols,target.swapRows,target.negate,target.invert?(target.turn?2:1):0].join('/');
   let image=cache.get(key);
   if(image){cache.delete(key);cache.set(key,image);return image}
   const full=height===r*factor?document.createElement('canvas'):scratch;
   if(full.width!==span*factor||full.height!==r*factor){
    full.width=span*factor;full.height=r*factor;
   }
   const context=full.getContext('2d'),data=context.createImageData(full.width,full.height);
   const pixels=new Uint32Array(data.data.buffer),dest=[];
   dest[id]=Object.assign(target,{dense:true,pixels,dual:factor===2,pixelWidth:full.width});
   paint(dest,0,0,span,r,target);
   if(target.sectors)for(let i=0;i<pixels.length;i++)pixels[i]=target.pixelSwap.get(pixels[i])??pixels[i];
   context.putImageData(data,0,0);
   if(full===scratch){
    image=document.createElement('canvas');image.width=span===2*r?2*height:Math.ceil(span*target.u);image.height=height;
    const ctx=image.getContext('2d');
    ctx.imageSmoothingQuality='high';ctx.drawImage(full,0,0,image.width,height);
   }else image=full;
   cacheImage(key,image);
   return image;
  }
  function drawStrip(field,id,q,axis,py,box,paint,settings){
   const {alignment,alternate,firstX,firstY}=settings;
   const parity=frameOrder(firstX,0,alternate),rowParity=frameOrder(firstY,0,alternate);
   const {canvas,ctx}=box.surface||sheet,{W,H,x,u,r,gutter,head}=box;
   const width=box.span+log.steps.length-1;
   const first=box.first??Math.max(0,Math.floor((gutter-x)/u)),last=box.last??Math.min(width,Math.ceil((W-x)/u));
   const cols=last-first;
   if(cols<=0)return;
   const target={canvas,ctx,W,H,x:x+first*u,y:py,u,flow:field.flow,part:parts[q],axis,
    sectors:field.sectors&(1<<q),swap:field.swap,steps:log.steps,first,cols,alignment,parity,rowParity,level:box.tape?.override??box.tape?.level??edges.level(id,q,axis),early:box.tape?.early??edges.early(id,q,axis)};
   const dest=[];dest[id]=target;
   if(box.codes){
    target.codes={...box.codes,start:target.x};
    paint(dest,0,0,cols,r,target);
    return;
   }
   if(u>=6&&!box.surface){
    ctx.font='bold '+Math.min(32,Math.max(6,Math.floor(u*(id<3 ? .52 : .38))))+'px monospace';
    paint(dest,0,Math.max(0,Math.floor((head-py)/u)),cols,Math.min(r,Math.ceil((H-py)/u)),target);
    return;
   }
   // Draw just the visible interval, even after a long playback.
   const factor=field.delta?2:1,w=cols*factor,h=r*factor;
   const key=[box.surface?'field':'strip',id,axis.id,q,target.level,target.early,alignment].join('/'),context=scratch.getContext('2d');
   let entry=cache.get(key);
   if(entry&&entry.width<w){
    cache.delete(key);bytes-=entry.width*h*4;entry=null;
   }
   if(!entry){
    const width=Math.ceil(w/128)*128;
    entry={width,height:h,data:context.createImageData(width,h)};
    cacheImage(key,entry);
   }
   const pixels=new Uint32Array(entry.data.data.buffer),stride=entry.width;
   const added=log.steps.length-entry.length;
   const reuse=!target.level&&!alternate&&!parity&&alignment!=='diamond'&&alignment!=='up'&&entry.first===0&&first===0&&added>=0&&added<cols&&entry.cols+added>=cols;
   if(!reuse||added){
    // Keep every old bit. Insert only the new cells at the left edge.
    if(reuse&&!target.sectors){
     const n=added*factor;
     for(let i=0;i<h*stride;i+=stride){
      pixels.copyWithin(i+n,i,i+w-n);
      pixels.fill(0,i,i+n);
     }
     target.added=added;
    }else pixels.fill(0);
    Object.assign(target,{dense:true,pixels,dual:factor===2,pixelWidth:stride,cols:stride/factor});
    paint(dest,0,0,cols,r,target);
    if(target.sectors)for(let i=0;i<pixels.length;i++)pixels[i]=field.triangleSwap.get(pixels[i])??pixels[i];
    entry.first=first;entry.length=log.steps.length;entry.cols=cols;
   }
   if(scratch.width!==w||scratch.height!==h){scratch.width=w;scratch.height=h}
   context.putImageData(entry.data,0,0);
   ctx.imageSmoothingEnabled=u<factor;
   ctx.imageSmoothingQuality='high';
   ctx.drawImage(scratch,target.x,py,cols*u,r*u);
  }
  function stripHeader(ctx,box,parity){
   const {u,head,W,gutter,dpr}=box,{steps}=log;
   const x=box.x+edges.headerOffset(box.r)*u;
   const last=steps.length-1,label=Math.ceil(62*dpr),skip=Math.max(1,Math.ceil(label/u));
   // Number the displayed columns at the foot, including when a block
   // starts outside the viewport. Never walk the entire history.
   const width=2*box.r+last,split=firstBlock(width,parity);
   function ticks(start,end){
    const first=start+Math.max(0,Math.floor(((gutter-x)/u-start)/skip)*skip);
    for(let col=first;col<end&&x+col*u<W;col+=skip){
     const j=parity?originalIndex(col,width,parity):col;
     if(j>last)break;
     const left=x+col*u;
     const span=parity&&start===0?Math.min(label-3,(end-col)*u-1):label-3;
     if(!j){ctx.fillStyle='#ffce88';ctx.fillRect(left,0,span,head)}
     else{ctx.fillStyle='#628499';ctx.fillRect(left,head-6*dpr,1,6*dpr)}
     ctx.fillStyle=j?'#c2d7e6':'#081721';
     if(span>5*dpr)ctx.fillText(String(steps.at(j)),left+span/2,head/2,span-4*dpr);
    }
   }
   if(parity){
    const mid=x+split*u;
    ticks(0,split);
    ticks(split,width);
    ctx.fillStyle='#91e5ff';ctx.fillRect(mid-1,0,1,head);
   }else ticks(0,width);
  }
  // A block is one upright with the two adjacent half-inserts. Compose
  // the original cells first so downsampling cannot split a diagonal.
  const band=document.createElement('canvas');
  function drawNested(row,py,box,paint,scene,start,end){
   const {W,H,x,u,r,gutter,head,dx}=box,{frames}=log;
   const {nestField:source,nestSector,nestFrame,nestTurn,nestInvert}=inserts.values;
   const {id,q}=row,other=nestField(id,source),sector=(q+Number(nestSector))%4;
   const axis=id===1?scene.axes.find(a=>a.id===scene.selected):row.axis;
   const {canvas,ctx}=sheet,right=Number(nestFrame);
   function tile(invert,at,left){
    const index=invert?other:id,direction=invert?sector:q,field=scene.fields[index];
    const target={canvas,ctx,W,H,x:left,y:py,u,flow:field.flow,part:parts[direction],axis,at,
     invert,negate:invert&&nestInvert,turn:nestTurn==='1',sectors:field.sectors&(1<<direction),swap:field.swap,pixelSwap:field.triangleSwap};
    if(u<6)return thumbnail(target,index,direction,r,paint);
    const dest=[];dest[index]=target;
    ctx.font='bold '+Math.min(32,Math.max(6,Math.floor(u*(index<3 ? .52 : .38))))+'px monospace';
    paint(dest,Math.max(0,Math.floor((gutter-left)/u)),Math.max(0,Math.floor((head-py)/u)),
     Math.min(2*r,Math.ceil((W-left)/u)),Math.min(r,Math.ceil((H-py)/u)),target);
   }
   if(u>=6){
    const first=Math.max(0,2*start-1),limit=Math.min(2*end,2*frames.length-1);
    for(let t=first;t<limit;t++){
     const left=x+t*dx/2,invert=!!(t%2);
     if(left<W&&left+2*r*u>gutter)tile(invert,frames[Math.floor(t/2)+(invert?right:0)],left);
    }
    return;
   }
   const factor=scene.fields[id].delta?2:1,w=2*(r+1)*factor,h=r*factor;
   const dw=Math.min(w,Math.ceil(dx)),dh=Math.min(h,Math.ceil(r*u));
   if(band.width!==w||band.height!==h){band.width=w;band.height=h}
   const g=band.getContext('2d');g.imageSmoothingEnabled=false;
   ctx.imageSmoothingEnabled=false;
   for(let j=start;j<end;j++){
    const before=j?frames[j-1+right]:null,after=j+1<frames.length?frames[j+right]:null;
    const key=[id,q,axis.id,other,sector,nestTurn,nestInvert,before,frames[j],after,dw,dh].join('/');
    let image=previews.get(key);
    if(image)previews.delete(key);
    else{
     g.clearRect(0,0,w,h);
     if(before!==null)g.drawImage(tile(true,before),-r*factor,0,2*h,h);
     g.drawImage(tile(false,frames[j]),factor,0,2*h,h);
     if(after!==null)g.drawImage(tile(true,after),(r+2)*factor,0,2*h,h);
     image=document.createElement('canvas');image.width=dw;image.height=dh;
     const c=image.getContext('2d');c.imageSmoothingQuality='high';
     c.drawImage(band,0,0,dw,dh);previewBytes+=dw*dh*4;
    }
    previews.set(key,image);
    while(previews.size>2048||previewBytes>24*1024*1024){
     const first=previews.keys().next().value,old=previews.get(first);
     previewBytes-=old.width*old.height*4;previews.delete(first);
    }
    const left=Math.round(x+j*dx-u),next=Math.round(x+(j+1)*dx-u);
    ctx.drawImage(image,left,py,next-left,r*u);
   }
  }
  let visibleRows=[],pendingHit=null;
  function locate(hit,cells,axis){
   if(!timeline||joined)switchTo('history');
   pendingHit={hit,cells,axis};refresh();
  }
  function project(hit,cells,axis,visit){
   if(!hit.field||side<3||(!timeline&&hit.tri?.axis&&hit.tri.axis!==axis))return;
   const axisId=hit.tri?.axis||axis,r=(side-1)/2;
   const indices=[0,1,2,3].map(q=>visibleRows.findIndex(row=>row.id===hit.field&&
    (timeline?row.q===q&&(row.id===1||row.axis.id===axisId):true)));
   for(const [x,y] of cells){
    const p=SpiralTriangleQuery.local(side,y*side+x);
    if(!p)continue;
    const row=indices[p.q];if(row<0)continue;
    if(joined&&log.steps.length>1&&p.x!==r-1-p.y)continue;
    if(!nested){
     const config=timeline?visibleRows[row].settings:defaults();
     const {alignment,firstX,firstY,alternate}=config;
     p.x-=stripShift(r,p.y,alignment);
     const extra=joined?log.steps.length-1:0;
     p.y-=columnLift(r,p.x,extra,alignment);
     const {swapCols,swapRows}=exchange.options;
     p.age=timeline&&!joined&&log.frames.length>1&&exchangeCell(p.x,p.y,swapCols,swapRows)?1:0;
     const px=frameOrder(firstX,p.age,alternate),py=frameOrder(firstY,p.age,alternate);
     if(px)p.x=groupedIndex(p.x,2*r+extra,px);
     if(py)p.y=groupedIndex(p.y,r,py);
     const axis=visibleRows[row].axis;
     p.x+=Edge.offset(edges.level(hit.field,p.q,axis),p.y,r,edges.early(hit.field,p.q,axis));
    }
    visit(p,row);
   }
  }
  function mark(hit,cells,selected,axis){
   const box=sheet.box;if(editing||!only||!box||!hit.field)return;
   const {x,y,r,u,gap,line,head,gutter,W,H}=box,ctx=sheet.ctx;
   ctx.save();
   if(timeline){ctx.beginPath();ctx.rect(gutter,head,W-gutter,H-head);ctx.clip()}
   ctx.strokeStyle=selected?'#fff27b':'#74ff93';ctx.fillStyle=selected?'#ffdc5160':'#68ff8840';
   ctx.lineWidth=Math.max(1,Math.min(3,u/5));
   project(hit,cells,axis,(p,row)=>{
    const l=x+(timeline?(p.age||0):p.q)*(box.span*u+gap)+p.x*u;
    const t=y+row*(r*u+gap+(line||0))+p.y*u;
    if(l+u<0||l>=W||t+u<0||t>=H)return;
    const w=Math.max(selected?4:2,u);
    if(u<5)ctx.fillStyle=ctx.strokeStyle;
    ctx.fillRect(l,t,w,w);
    if(u>=5){const pad=ctx.lineWidth/2;ctx.strokeRect(l+pad,t+pad,u-2*pad,u-2*pad)}
   });
   ctx.restore();
  }
  function drawHistory(fields,r,paint,scene){
   if(style!==scene.style||colors!==scene.colors||source!==scene.source){
    clearCache();style=scene.style;colors=scene.colors;source=scene.source;
   }
   const {frames}=log,rows=tracks(fields,scene.axes);
   const {swapCols,swapRows}=exchange.options;
   const paired=!joined&&!nested&&!!(swapCols||swapRows);
   visibleRows=rows;
   const span=2*r+edges.prepare(rows,r);
   for(const row of rows)row.settings=options(Edge.key(row.id,row.q,row.axis));
   const header=rows.find((row,i)=>edges.selected(i))?.settings||defaults();
   const headerParity=frameOrder(header.firstX,0,header.alternate);
   const pivot=(r-1+stripShift(r,0,alignment))/(parity?2:1);
   const layout=()=>sheet.layout(r,rows.length,joined?log.steps.length:frames.length,joined,nested,
    joined&&(alignment==='right'||edges.extra>0),span,pivot,edges.padding);
   let box=layout();
   if(box&&pendingHit){
    const {hit,cells,axis}=pendingHit;pendingHit=null;
    const first={x:Infinity,y:Infinity,row:Infinity},last={x:-1,y:-1,row:-1};
    project(hit,cells,axis,(p,row)=>{
     const age=p.age||0,column=p.x+age*span;
     if(column<first.x){first.x=column;first.age=age}
     if(column>last.x){last.x=column;last.age=age}
     first.y=Math.min(first.y,row*r+p.y);last.y=Math.max(last.y,row*r+p.y);
     first.row=Math.min(first.row,row);last.row=Math.max(last.row,row);
    });
    if(last.row>=0){sheet.centerHit(first,last);box=layout();sheet.remember()}
   }
   if(!box)return;
   const {ctx,canvas}=sheet,{W,H,x,y,u,dpr,dx,dy,gutter,head,gap}=box;
   function historyTile(row,j,surface,left,py,unit){
    const {id,q,axis,settings:{alignment,firstX,firstY,alternate}}=row,field=scene.fields[id];
    return {canvas:surface.canvas,ctx:surface.ctx,W:surface.canvas.width,H:surface.canvas.height,x:left,y:py,u:unit,
     flow:field.flow,part:parts[q],axis,at:frames[j],alignment,cols:span,level:edges.level(id,q,axis),early:edges.early(id,q,axis),
     parity:frameOrder(firstX,j,alternate),rowParity:frameOrder(firstY,j,alternate),
     peer:paired?frames[j^1]:undefined,swapCols,swapRows,
     sectors:field.sectors&(1<<q),swap:field.swap,pixelSwap:field.triangleSwap};
   }
   openTape=(k,top,bottom)=>{
    const row=rows.find(t=>Edge.key(t.id,t.q,t.axis)===k);
    if(!row||nested)return;
    pause();
    const {id,q,axis}=row,field=fields[id];
    const companionAxis=id===1?scene.axes.find(a=>a.id===scene.selected)||axis:axis;
    const name=[names[id],id===1?'':axis.sign,'↑→↓←'[q]].filter(Boolean).join(' ');
    showTape({key:k,top,bottom,name,id,colors:scene.colors,axis:companionAxis.sign,height:r,factor:field.delta?2:1,zoom:u,
     initial:row.settings.alignment,alignment:row.settings.alignment,
     level:edges.level(id,q,axis),early:edges.early(id,q,axis),limit:joined?Math.max(16383,span+log.steps.length):16383,
     configure(){
      const tileSpan=this.tileSpan=this.override==null?span:2*r+Edge.extension(this.override,r,this.early);
      this.width=joined?tileSpan+log.steps.length-1:frames.length*tileSpan;
     },
     paint(view){
     const w=this.width,tileSpan=this.tileSpan,id=this.id,axis=id===row.id?row.axis:companionAxis,field=scene.fields[id];
     const {surface,x,y,W,u}=view;
     const first=Math.max(0,Math.floor(-x/u)),last=Math.min(w,Math.ceil((W-x)/u));
     if(joined){
      // Limit the temporary bitmap even when a long history is fitted to the screen.
      const chunk=Math.max(1,Math.min(4096,Math.floor(4194304/(r*(field.delta?4:1)))));
      for(let col=first;col<last;col+=chunk){
       drawStrip(field,id,q,axis,y,{...view,tape:this,r,span:tileSpan,first:col,last:Math.min(last,col+chunk)},paint,{...row.settings,alignment:this.alignment});
      }
     }else{
      for(let j=Math.floor(first/tileSpan);j<Math.ceil(last/tileSpan);j++){
       const left=x+j*tileSpan*u;
       const tile=historyTile({...row,id,axis},j,surface,left,y,u);
       Object.assign(tile,{cols:tileSpan,level:this.override??this.level,early:this.early,alignment:this.alignment});
       if(view.codes){
        tile.codes={...view.codes,start:left};
        const dest=[];dest[id]=tile;
        paint(dest,Math.max(0,-left),0,Math.min(tileSpan,W-left),r,tile);
        continue;
       }
       surface.ctx.imageSmoothingEnabled=u<(field.delta?2:1);
       surface.ctx.drawImage(thumbnail(tile,id,q,r,paint),left,y,tileSpan*u,r*u);
      }
     }
    }});
   };
   if(pendingTape){
    const args=pendingTape.split('.');pendingTape=null;
    openTape(...args);
   }
   const origin=nested&&u<6?x-u:x;
   const start=Math.max(0,Math.floor((gutter-origin)/dx)),end=Math.min(frames.length,Math.ceil((W-origin)/dx));
   const top=Math.max(0,Math.floor((head-y)/dy)),bottom=Math.min(rows.length,Math.ceil((H-y)/dy));
   const size=Math.max(1,Math.floor(12*dpr)),font='600 '+size+'px system-ui';
   ctx.save();ctx.beginPath();ctx.rect(gutter,head,W-gutter,H-head);ctx.clip();
   for(let i=top;i<bottom;i++){
    const {id,q,axis}=rows[i],field=fields[id],py=y+i*dy;
    if(!q){ctx.fillStyle='#385365';ctx.fillRect(gutter,py-gap/2,W,1)}
    if(joined){drawStrip(field,id,q,axis,py,box,paint,rows[i].settings);continue}
    if(nested){drawNested(rows[i],py,box,paint,scene,start,end);continue}
    for(let j=start;j<end;j++){
     const left=x+j*dx;
     const target=historyTile(rows[i],j,sheet,left,py,u);
     if(u<6){
      ctx.imageSmoothingEnabled=u<(field.delta?2:1);
      ctx.drawImage(thumbnail(target,id,q,r,paint),left,py,span*u,r*u);
     }else{
      const dest=[];dest[id]=target;
      ctx.font='bold '+Math.min(32,Math.max(6,Math.floor(u*(id<3 ? .52 : .38))))+'px monospace';
      paint(dest,Math.max(0,Math.floor((gutter-left)/u)),Math.max(0,Math.floor((head-py)/u)),
       Math.min(span,Math.ceil((W-left)/u)),Math.min(r,Math.ceil((H-py)/u)),target);
     }
    }
   }
   ctx.restore();ctx.font=font;
   edges.placeRows(box,top,bottom);
   ctx.fillStyle='#132736';ctx.fillRect(0,0,W,head);ctx.fillRect(0,0,gutter,H);
   ctx.save();ctx.beginPath();ctx.rect(0,head,gutter,H-head);ctx.clip();
   for(let i=top;i<bottom;i++){
    const {id,q,axis}=rows[i],py=y+i*dy;
    const a=Math.max(head,py),b=Math.min(H,py+dy-gap);
    const mid=(a+b)/2-dpr*edges.labelShift((b-a)/dpr,gutter/dpr);
    if(edges.selected(i)){ctx.fillStyle='#384334';ctx.fillRect(0,py,gutter,dy-gap)}
    if(!q){ctx.fillStyle='#476477';ctx.fillRect(0,py-gap/2,gutter,1)}
    if(id!==1&&axis.id===scene.selected){ctx.fillStyle='#91e5ff';ctx.fillRect(0,py,2*dpr,dy-gap)}
    if(dy<10*dpr)continue;
    ctx.fillStyle=fields[id].tint;
    ctx.fillText(names[id],gutter*.21,mid,gutter*.39);
    if(id!==1){
     ctx.fillStyle=axis.id===scene.selected?'#91e5ff':'#aec7d7';
     ctx.fillText(axis.sign,gutter*.55,mid,gutter*.26);
    }
    ctx.fillStyle='#f7faff';ctx.fillText('↑→↓←'[q],gutter*.83,mid,gutter*.24);
   }
   ctx.restore();ctx.save();ctx.beginPath();ctx.rect(gutter,0,W-gutter,head);ctx.clip();
   if(joined)stripHeader(ctx,box,headerParity);
   else for(let j=start;j<end;j++){
    const left=x+j*dx;
    const span=nested?2*r*u:dx-gap;
    if(!j){ctx.fillStyle='#ffce88';ctx.fillRect(left,0,span,head)}
    ctx.fillStyle=j?'#c2d7e6':'#081721';
    const a=Math.max(gutter,left),b=Math.min(W,left+span);
    if(paired&&frames[j^1]!==undefined){
     ctx.fillStyle=j%2===0?'#9cebd2':'#76c6f5';
     ctx.fillRect(left,head-2*dpr,span,2*dpr);
     ctx.fillStyle=j?'#c2d7e6':'#081721';
     if(b-a>220*dpr)ctx.fillText(j%2?'←':'→',j%2?a+12*dpr:b-12*dpr,head/2);
    }
    const {firstX,firstY,alternate}=header;
    const showOrders=alternate&&!nested&&b-a>=180*dpr;
    if(showOrders){
     const label=order=>frameOrder(order,j,alternate)===2?'Чёт':'Нечёт';
     if(firstX)ctx.fillText('↔ '+label(firstX),(a+b)/2-62*dpr,head/2,52*dpr);
     if(firstY)ctx.fillText('↕ '+label(firstY),(a+b)/2+62*dpr,head/2,52*dpr);
    }
    if(b>a+4*dpr)ctx.fillText(String(frames[j]),(a+b)/2,head/2,showOrders?64*dpr:b-a);
   }
   ctx.restore();
   ctx.fillStyle='#6d9cb6';
   if(box.h>H-head)ctx.fillRect(W-3*dpr,head+box.scrollY*(H-head)/box.h,3*dpr,(H-head)**2/box.h);
   if(box.w>W-gutter)ctx.fillRect(gutter+box.offsetX*(W-gutter)/box.w,H-3*dpr,(W-gutter)**2/box.w,3*dpr);
  }
  function draw(fields,width,paint,scene){
   if(!panes.classList.contains('sp-triangles'))return;
   parity=frameOrder(firstX);rowParity=frameOrder(firstY);
   if(side!==width){side=width;parts=positions(side)}
   const r=(side-1)/2;
   if(timeline){drawHistory(fields,r,paint,scene);return}
   visibleRows=fields.map((f,id)=>id&&f?{id}:null).filter(Boolean);
   const span=2*r+edges.prepare(visibleRows.flatMap(({id})=>[0,1,2,3].map(q=>({id,q}))),r);
   const box=only&&!editing&&sheet.layout(r,visibleRows.length,1,false,false,false,span,r-1,edges.padding);
   if(editing&&!r){overlay.draw(fields,r);return}
   if(only&&!editing&&!box)return;
   if(box&&box.u>=6){drawSheet(fields,box,paint);return}
   const previews=fields.map((f,i)=>{
    if(!i||!f)return null;
    const {row,overview}=f.triangles??=create(f);
    row.hidden=!r;
    if(!r||(!only&&f.dense))return null;
    // Zoomed canvases contain just a viewport. Reuse the overview renderer
    // for the complete square so that panning never cuts off a triangle.
    const length=side*side*(f.delta?4:1);
    if(overview.pixels?.length!==length)overview.pixels=new Uint32Array(length);
    else overview.pixels.fill(0);
    overview.dual=!!f.delta;
    return overview;
   });
   if(!r)return;
   if(previews.some(Boolean))paint(previews,0,0,side,side);
   fields.forEach((f,i)=>{
    if(!i||!f)return;
    const {row,tiles}=f.triangles,source=previews[i]||f;
    const sx=source.dual?2:1,sy=f.delta?2:1;
    const w=span*sx,h=r*sy;
    row.style.setProperty('--tri-aspect',String(span/r));
    if(row.getAttribute('aria-label')!==f.title)row.setAttribute('aria-label',f.title);
    tiles.forEach((tile,q)=>{
     const {canvas,ctx}=tile;
     const k=Edge.key(i,q);
     if(canvas.dataset.edgeKey!==k)canvas.dataset.edgeKey=k;
     if(!tile.image||canvas.width!==w||canvas.height!==h){
      canvas.width=w;canvas.height=h;
      tile.image=ctx.createImageData(w,h);
      tile.pixels=new Uint32Array(tile.image.data.buffer);
     }
     copy(source.pixels,tile.pixels,parts[q],side,sx,sy,(f.sectors&(1<<q))?f.triangleSwap:null,alignment,parity,rowParity,edges.level(i,q),edges.extra,edges.early(i,q));
     ctx.putImageData(tile.image,0,0);
    });
   });
   if(editing)overlay.draw(fields,r,span);
   else if(only)drawSheet(fields,box,paint);
  }
  // The source square can be zoomed and panned. Shade the other three
  // sectors by whole cells so that diagonal points match the strip exactly.
  function highlight(){
   if(!hover||side<3)return;
   const {field:f,q}=hover;
   if(f.section.hidden||f.noBase||f.branches)return;
   const {ctx,u}=f,r=(side-1)/2;
   ctx.save();
   ctx.translate(f.x+r*u,f.y+r*u);
   ctx.fillStyle='rgba(5,12,21,.62)';
   for(let d=1;d<=r;d++){
    if(q!==0)ctx.fillRect(-d*u,-d*u,2*d*u,u);
    if(q!==1)ctx.fillRect(d*u,-d*u,u,2*d*u);
    if(q!==2)ctx.fillRect((1-d)*u,d*u,2*d*u,u);
    if(q!==3)ctx.fillRect(-d*u,(1-d)*u,u,2*d*u);
   }
   ctx.restore();
  }
  return {draw,set,highlight,log,clearHistory,mark,locate,get alternateParity(){return alternate},get editing(){return editing},get sheet(){return sheet},get nested(){return nested},get joined(){return joined},get timeline(){return timeline},get only(){return only},showSquares:()=>switchTo('1')};
 }
 return {transform,encodeTransform,decodeTransform,positions,groupedIndex,originalIndex,orderAt,exchangeCell,address,nestAddress,nestField,opposite,stripShift,columnLift,stripAge,tracks,trail,copy,mount};
})();
if(typeof module!=='undefined')module.exports=SpiralTriangles;
