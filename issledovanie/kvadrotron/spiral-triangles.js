// Sectors in clockwise order, starting at the top. Each ring contributes
// 2d cells per side. Turn each sector so that the outer edge is at the bottom.
const SpiralTriangles=(()=>{
 'use strict';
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
 // Input values are already coloured by the same pass as the square.
 // A+B may use two samples horizontally, +Δ a 2×2 tile per cell.
 function copy(from,to,map,side,sx,sy,swap){
  const r=(side-1)/2,w=2*r*sx;
  let i=0;
  for(let d=1;d<=r;d++){
   let dest=(d-1)*sy*w+(r-d)*sx;
   for(let j=0;j<2*d;j++){
    const p=map[i++];
    if(sx===1){
     const value=from[p];
     to[dest++]=swap?swap.get(value)??value:value;
    }else{
     let src=(p+(sy-1)*Math.floor(p/side)*side)*sx;
     for(let y=0;y<sy;y++,src+=side*sx){
      const a=from[src],b=from[src+1];
      to[dest+y*w]=swap?swap.get(a)??a:a;
      to[dest+y*w+1]=swap?swap.get(b)??b:b;
     }
     dest+=sx;
    }
   }
  }
 }
 function address(part,r,x,y){
  return y<0||y>=r||x<r-y-1||x>=r+y+1?-1:part[(y+1)**2+x-r];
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
    const seen=new Set();
    for(let i=0;i<16;i++){
     const at=((step-i*stride)%count+count)%count;
     if(seen.has(at))break;
     seen.add(at);frames.push(at);
    }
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
  let scrollX=0,scrollY=0;
  const zoomKey=timeline?'historyZoom':'triZoom',panKey=timeline?'historyPan':'triPan';
  function load(params){
   const value=Number(params?.get(zoomKey));
   pitch=value>0&&value<=96?value:0;
   const xy=params?.get(panKey)?.split(',').map(Number);
   if(timeline){
    [scrollX,scrollY]=xy?.length===2&&xy.every(n=>n>=0&&Number.isFinite(n))?xy:[0,0];
    return;
   }
   [cx,cy]=pitch&&xy?.length===2&&xy.every(n=>n>=0&&n<=1)?xy:[.5,.5];
  }
  function remember(){
   const url=new URL(location.href);
   if(pitch)url.searchParams.set(zoomKey,String(+pitch.toFixed(6)));
   else url.searchParams.delete(zoomKey);
   const pan=timeline?[scrollX,scrollY]:[cx,cy];
   if(timeline?scrollX||scrollY:pitch)url.searchParams.set(panKey,pan.map(n=>+n.toFixed(6)).join(','));
   else url.searchParams.delete(panKey);
   if(url.href!==location.href)history.replaceState(history.state,'',url);
  }
  function layout(r,n,cols,joined=false){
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
   if(timeline){
    const gutter=Math.min(Math.floor(W/3),Math.round(84*dpr)),head=Math.round(27*dpr);
    const gap=Math.max(2,Math.round(6*dpr)),vw=W-gutter,vh=H-head;
    const fit=Math.max(1,Math.floor(Math.min(Math.max(16*dpr,vh/Math.min(n,16)-gap),Math.max(24*dpr,vw/5))))/r;
    const u=pitch||fit,dx=joined?u:2*r*u+gap,dy=r*u+gap;
    const w=joined?(2*r+cols-1)*u+gap:cols*dx,h=n*dy;
    scrollX=clamp(scrollX,0,Math.max(0,w-vw));scrollY=clamp(scrollY,0,Math.max(0,h-vh));
    const x=gutter+Math.round(gap/2-scrollX),y=head+Math.round(gap/2-scrollY);
    box={W,H,w,h,x,y,u,fit,gap,dpr,r,n,cols,joined,gutter,head,dx,dy,scrollX,scrollY};
    canvas.classList.toggle('can-pan',w>vw||h>vh);
    ctx.imageSmoothingEnabled=u<1;
    return box;
   }
   const gap=Math.max(1,Math.floor(Math.min(12*dpr,W/64,H/n/12)));
   const line=Math.floor(Math.min(22*dpr,H/n/4));
   const fit=Math.max(.001,Math.min((W-5*gap)/(8*r),(H-(n+1)*gap-n*line)/(n*r)));
   const u=pitch||fit,w=8*r*u+3*gap,h=n*(r*u+line)+(n-1)*gap;
   const origin=(span,len,c)=>Math.round(len<=span?(span-len)/2:clamp(span/2-len*c,span-len,0));
   const x=origin(W,w,cx),y=origin(H,h,cy);
   ctx.textAlign='center';ctx.textBaseline='middle';
   ctx.imageSmoothingEnabled=u<1;
   box={W,H,w,h,x,y,u,fit,gap,line,dpr,r,n};
   canvas.classList.toggle('can-pan',w>W||h>H);
   return box;
  }
  function reset(integer=false){
   pitch=integer&&box?clamp(Math.floor(box.fit),1,96):0;
   cx=cy=.5;scrollX=scrollY=0;remember();refresh();
  }
  const contacts=new Map();
  const point=e=>{
   const rect=canvas.getBoundingClientRect();
   return [(e.clientX-rect.left)*canvas.width/rect.width,(e.clientY-rect.top)*canvas.height/rect.height];
  };
  function move(start,u,from,to){
   const {W,H,x,y,r,n,gap,line}=start;
   if(timeline){
    const {gutter,head,dx,dy}=start;
    const shift=(a,b,zero,offset,oldSize,newSize)=>Math.max(0,(a-zero+offset)*newSize/oldSize+zero-b);
    scrollX=shift(from[0],to[0],gutter,start.scrollX,dx,start.joined?u:2*r*u+gap);
    scrollY=shift(from[1],to[1],head,start.scrollY,dy,r*u+gap);
    if(u!==start.u)pitch=u;
    refresh();return;
   }
   const w=8*r*u+3*gap,h=n*(r*u+line)+(n-1)*gap;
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
   const p=anchor||(timeline?[box.gutter,box.head]:[W/2,H/2]),from=p.slice();
   if(!timeline&&!anchor&&next>u){
    if(box.w<=W)from[0]=box.x+3*box.r*u+box.gap;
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
    scrollX+=(e.deltaX+(e.shiftKey?d:0))*box.dpr;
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
  return {canvas,ctx,layout,load,zoom,reset,rewind(){scrollX=0;remember()},get pitch(){return pitch},get box(){return box}};
 }
 function mount(panes,button,onlyButton,historyButton,joinButton,refresh){
  const single=camera(panes,refresh),historySheet=camera(panes,refresh,true);
  const log=trail();
  let sheet=single,timeline=false,joined=false;
  const names=['','A','B','A+B','XOR','+⊕','+Δ','XOR ×2'];
  let only=false;
  const labels=['Верхний','Правый','Нижний','Левый'];
  let side=0,parts,hover=null;
  function set(mode,params){
   hover=null;
   if(!params&&joined!==(mode==='joined'))historySheet.rewind();
   joined=mode==='joined';timeline=joined||mode==='history';only=timeline||mode==='only';
   joinButton.setAttribute('aria-pressed',String(joined));
   sheet=timeline?historySheet:single;
   historyButton.setAttribute('aria-pressed',String(timeline));
   const on=only||mode==='1';
   button.setAttribute('aria-pressed',String(on));
   onlyButton.setAttribute('aria-pressed',String(only));
   panes.classList.toggle('sp-triangles',on);
   panes.classList.toggle('sp-triangles-only',only);
   single.canvas.hidden=!only||timeline;
   historySheet.canvas.hidden=!timeline;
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
  button.onclick=()=>switchTo(panes.classList.contains('sp-triangles')?'':'1');
  onlyButton.onclick=()=>switchTo(only&&!timeline?'1':'only');
  historyButton.onclick=()=>switchTo(timeline&&!joined?'only':'history');
  joinButton.onclick=()=>switchTo(joined?'history':'joined');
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
   const {W,H,x,y,r,u,gap,line,dpr}=box;
   let row=0;
   fields.forEach((field,id)=>{
    if(!field||!id)return;
    const top=y+row++*(r*u+gap+line);
    if(top>=H||top+r*u+line<=0)return;
    for(let q=0;q<4;q++){
     const left=x+q*(2*r*u+gap);
     if(left>=W||left+2*r*u<=0)continue;
     if(u<6){
      ctx.imageSmoothingEnabled=u<(field.delta?2:1);
      ctx.drawImage(field.triangles.tiles[q].canvas,left,top,2*r*u,r*u);
     }else{
      // The enlarged view uses the regular cell renderer. Look up the
      // original square index so arrows, comparator and digits stay exact.
      const dest=[];
      const target=dest[id]={canvas,ctx,W,H,x:left,y:top,u,flow:field.flow,
       part:parts[q],sectors:field.sectors&(1<<q),swap:field.swap};
      ctx.font='bold '+Math.min(32,Math.max(6,Math.floor(u*(id<3 ? .52 : .38))))+'px monospace';
      paint(dest,Math.max(0,Math.floor(-left/u)),Math.max(0,Math.floor(-top/u)),
       Math.min(2*r,Math.ceil((W-left)/u)),Math.min(r,Math.ceil((H-top)/u)),target);
     }
     if(line>=8*dpr){
      ctx.font='600 '+Math.floor(Math.min(13*dpr,line*.7))+'px system-ui';
      ctx.fillStyle=field.tint;
      ctx.fillText(names[id]+'  '+'↑→↓←'[q],left+r*u,top+r*u+line/2,2*r*u);
     }
    }
   });
  }
  // Only rasterise visible tiles. Their positions change on every tick but
  // their content is reusable until a display setting or the source changes.
  const cache=new Map(),scratch=document.createElement("canvas");
  let bytes=0,style,colors,source;
  function clearCache(){cache.clear();bytes=0}
  function cacheImage(key,image){
   cache.set(key,image);bytes+=image.width*image.height*4;
   while(cache.size>512||bytes>64*1024*1024){
    const first=cache.keys().next().value,old=cache.get(first);
    bytes-=old.width*old.height*4;cache.delete(first);
   }
  }
  function thumbnail(target,id,q,r,paint){
   const factor=id===6?2:1,height=target.u>=1?r*factor:Math.ceil(r*target.u);
   const key=[id,q,target.axis.id,target.at,height].join('/');
   let image=cache.get(key);
   if(image){cache.delete(key);cache.set(key,image);return image}
   const full=height===r*factor?document.createElement('canvas'):scratch;
   if(full.width!==2*r*factor||full.height!==r*factor){
    full.width=2*r*factor;full.height=r*factor;
   }
   const context=full.getContext('2d'),data=context.createImageData(full.width,full.height);
   const pixels=new Uint32Array(data.data.buffer),dest=[];
   dest[id]=Object.assign(target,{dense:true,pixels,dual:factor===2,pixelWidth:full.width});
   paint(dest,0,0,2*r,r,target);
   if(target.sectors)for(let i=0;i<pixels.length;i++)pixels[i]=target.pixelSwap.get(pixels[i])??pixels[i];
   context.putImageData(data,0,0);
   if(full===scratch){
    image=document.createElement('canvas');image.width=2*height;image.height=height;
    const ctx=image.getContext('2d');
    ctx.imageSmoothingQuality='high';ctx.drawImage(full,0,0,image.width,height);
   }else image=full;
   cacheImage(key,image);
   return image;
  }
  function drawStrip(field,id,q,axis,py,box,paint){
   const {canvas,ctx}=sheet,{W,H,x,u,r,gutter,head}=box;
   const width=2*r+log.steps.length-1;
   const first=Math.max(0,Math.floor((gutter-x)/u)),last=Math.min(width,Math.ceil((W-x)/u));
   const cols=last-first;
   if(cols<=0)return;
   const target={canvas,ctx,W,H,x:x+first*u,y:py,u,flow:field.flow,part:parts[q],axis,
    sectors:field.sectors&(1<<q),swap:field.swap,steps:log.steps,first,cols};
   const dest=[];dest[id]=target;
   if(u>=6){
    ctx.font='bold '+Math.min(32,Math.max(6,Math.floor(u*(id<3 ? .52 : .38))))+'px monospace';
    paint(dest,0,Math.max(0,Math.floor((head-py)/u)),cols,Math.min(r,Math.ceil((H-py)/u)),target);
    return;
   }
   // Draw just the visible interval, even after a long playback.
   const factor=field.delta?2:1,w=cols*factor,h=r*factor;
   const key=['strip',id,axis.id,q].join('/'),context=scratch.getContext('2d');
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
   const reuse=entry.first===0&&first===0&&added>=0&&added<cols&&entry.cols+added>=cols;
   if(!reuse||added){
    // Keep every old bit. Insert only the new diagonal at the left edge.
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
  function stripHeader(ctx,box){
   const {x,u,head,W,gutter,dpr}=box,{steps}=log;
   const last=steps.length-1,label=Math.ceil(62*dpr),skip=Math.max(1,Math.ceil(label/u));
   // Tick marks align with the foot of each sloping edge.
   for(let j=Math.max(0,Math.floor((gutter-x)/u/skip)*skip);j<=last&&x+j*u<W;j+=skip){
    const left=x+j*u;
    if(!j){ctx.fillStyle='#ffce88';ctx.fillRect(left,0,label-3,head)}
    else{ctx.fillStyle='#628499';ctx.fillRect(left,head-6*dpr,1,6*dpr)}
    ctx.fillStyle=j?'#c2d7e6':'#081721';
    ctx.fillText(String(steps.at(j)),left+(label-3)/2,head/2,label-8);
   }
  }
  function drawHistory(fields,r,paint,scene){
   if(style!==scene.style||colors!==scene.colors||source!==scene.source){
    clearCache();style=scene.style;colors=scene.colors;source=scene.source;
   }
   const {frames}=log,rows=tracks(fields,scene.axes);
   const box=sheet.layout(r,rows.length,joined?log.steps.length:frames.length,joined);
   if(!box)return;
   const {ctx,canvas}=sheet,{W,H,x,y,u,dpr,dx,dy,gutter,head,gap}=box;
   const start=Math.max(0,Math.floor((gutter-x)/dx)),end=Math.min(frames.length,Math.ceil((W-x)/dx));
   const top=Math.max(0,Math.floor((head-y)/dy)),bottom=Math.min(rows.length,Math.ceil((H-y)/dy));
   const size=Math.max(1,Math.floor(12*dpr)),font='600 '+size+'px system-ui';
   ctx.save();ctx.beginPath();ctx.rect(gutter,head,W-gutter,H-head);ctx.clip();
   for(let i=top;i<bottom;i++){
    const {id,q,axis}=rows[i],field=fields[id],py=y+i*dy;
    if(!q){ctx.fillStyle='#385365';ctx.fillRect(gutter,py-gap/2,W,1)}
    if(joined){drawStrip(field,id,q,axis,py,box,paint);continue}
    for(let j=start;j<end;j++){
     const left=x+j*dx;
     const target={canvas,ctx,W,H,x:left,y:py,u,flow:field.flow,part:parts[q],axis,at:frames[j],
      sectors:field.sectors&(1<<q),swap:field.swap,pixelSwap:field.triangleSwap};
     if(u<6){
      ctx.imageSmoothingEnabled=u<(field.delta?2:1);
      ctx.drawImage(thumbnail(target,id,q,r,paint),left,py,2*r*u,r*u);
     }else{
      const dest=[];dest[id]=target;
      ctx.font='bold '+Math.min(32,Math.max(6,Math.floor(u*(id<3 ? .52 : .38))))+'px monospace';
      paint(dest,Math.max(0,Math.floor((gutter-left)/u)),Math.max(0,Math.floor((head-py)/u)),
       Math.min(2*r,Math.ceil((W-left)/u)),Math.min(r,Math.ceil((H-py)/u)),target);
     }
    }
   }
   ctx.restore();ctx.font=font;
   ctx.fillStyle='#132736';ctx.fillRect(0,0,W,head);ctx.fillRect(0,0,gutter,H);
   ctx.save();ctx.beginPath();ctx.rect(0,head,gutter,H-head);ctx.clip();
   for(let i=top;i<bottom;i++){
    const {id,q,axis}=rows[i],py=y+i*dy;
    const mid=(Math.max(head,py)+Math.min(H,py+dy-gap))/2;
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
   if(joined)stripHeader(ctx,box);
   else for(let j=start;j<end;j++){
    const left=x+j*dx;
    if(!j){ctx.fillStyle='#ffce88';ctx.fillRect(left,0,dx-gap,head)}
    ctx.fillStyle=j?'#c2d7e6':'#081721';
    const a=Math.max(gutter,left),b=Math.min(W,left+dx-gap);
    if(b>a+4*dpr)ctx.fillText(String(frames[j]),(a+b)/2,head/2,b-a);
   }
   ctx.restore();ctx.fillStyle='#91e5ff';ctx.fillText('Кадр →',gutter/2,head/2,gutter-4);
   ctx.fillStyle='#6d9cb6';
   if(box.h>H-head)ctx.fillRect(W-3*dpr,head+box.scrollY*(H-head)/box.h,3*dpr,(H-head)**2/box.h);
   if(box.w>W-gutter)ctx.fillRect(gutter+box.scrollX*(W-gutter)/box.w,H-3*dpr,(W-gutter)**2/box.w,3*dpr);
  }
  function draw(fields,width,paint,scene){
   if(!panes.classList.contains('sp-triangles'))return;
   if(side!==width){side=width;parts=positions(side)}
   const r=(side-1)/2;
   if(timeline){drawHistory(fields,r,paint,scene);return}
   const box=only&&sheet.layout(r,fields.slice(1).filter(Boolean).length);
   if(only&&!box)return;
   if(only&&box.u>=6){drawSheet(fields,box,paint);return}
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
    const w=2*r*sx,h=r*sy;
    if(row.getAttribute('aria-label')!==f.title)row.setAttribute('aria-label',f.title);
    tiles.forEach((tile,q)=>{
     const {canvas,ctx}=tile;
     if(!tile.image||canvas.width!==w||canvas.height!==h){
      canvas.width=w;canvas.height=h;
      tile.image=ctx.createImageData(w,h);
      tile.pixels=new Uint32Array(tile.image.data.buffer);
     }
     copy(source.pixels,tile.pixels,parts[q],side,sx,sy,(f.sectors&(1<<q))?f.triangleSwap:null);
     ctx.putImageData(tile.image,0,0);
    });
   });
   if(only)drawSheet(fields,box,paint);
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
  return {draw,set,highlight,log,get sheet(){return sheet},get joined(){return joined},get timeline(){return timeline},get only(){return only},showSquares:()=>switchTo('1')};
 }
 return {positions,address,stripAge,tracks,trail,copy,mount};
})();
if(typeof module!=='undefined')module.exports=SpiralTriangles;
