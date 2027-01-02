// History ribbons with adjacent copies on the same cell grid.
const SpiralTapeField=(()=>{
 'use strict';
 // Button values name the parity removed. Source numbering begins at 1.
 function selectAxis(size,remove){
  const step=remove?2:1,first=remove==='odd'?1:0;
  return {step,first,count:Math.ceil((size-first)/step)};
 }
 function compact(source,w,h,f,cols,rows){
  const stride=cols.count*f,pixels=new source.constructor(stride*rows.count*f);
  let first=rows.count,last=-1;
  for(let y=0;y<rows.count;y++)for(let sub=0;sub<f;sub++){
   let at=((rows.first+rows.step*y)*f+sub)*w*f+cols.first*f;
   let dest=(y*f+sub)*stride;
   for(let x=0;x<cols.count;x++,at+=cols.step*f){
    for(let j=0;j<f;j++){
     const v=source[at+j];pixels[dest++]=v;
     if(v){first=Math.min(first,y);last=Math.max(last,y)}
    }
   }
  }
  return {pixels,first,last};
 }
 function crop(height,above,below){
  const top=Math.min(height-1,Math.max(0,above));
  const bottom=Math.min(height-top-1,Math.max(0,below));
  return {top,bottom,height:height-top-bottom};
 }
 // Compare only matching channels. An absent cell is not a painted zero.
 function difference(a,b){
  const valid=(a&b)>>>2;
  return valid?((a^b)&valid):-1;
 }
 function raster(data,removeX,removeY){
  const f=data.factor||1,rows=selectAxis(data.height,removeY);
  const width=selectAxis(data.width,removeX).count;
  // Even chunk sizes preserve the parity of the full tape while scrolling.
  const block=2*Math.max(1,Math.min(1024,Math.floor(1048576/(data.height*f*f))));
  const stride=block/(removeX?2:1),total=Math.ceil(data.width/block);
  const raw=document.createElement('canvas'),context=raw.getContext('2d',{willReadFrequently:true});
  const tiles=new Map(),keep=Math.max(2,Math.floor(12582912/(block*data.height*f*f)));
  let first=rows.count,last=-1;
  function tile(i){
   if(tiles.has(i))return tiles.get(i);
   const from=i*block,n=Math.min(block,data.width-from),cols=selectAxis(n,removeX);
   if(data.xor){
    const codes={width:n,values:new Uint8Array(n*data.height)};
    data.paint({surface:{canvas:raw,ctx:context},W:n,H:data.height,x:-from,y:0,u:1,codes});
    const part=compact(codes.values,n,data.height,1,cols,rows);
    first=Math.min(first,part.first);last=Math.max(last,part.last);
    if(tiles.size>=keep*4)tiles.delete(tiles.keys().next().value);
    const bits={width:cols.count,values:part.pixels};
    tiles.set(i,bits);return bits;
   }
   raw.width=n*f;raw.height=data.height*f;
   data.paint({surface:{canvas:raw,ctx:context},W:raw.width,H:raw.height,x:-from*f,y:0,u:f});
   const src=context.getImageData(0,0,raw.width,raw.height);
   const part=compact(new Uint32Array(src.data.buffer),n,data.height,f,cols,rows);
   first=Math.min(first,part.first);last=Math.max(last,part.last);
   const c=document.createElement('canvas');c.width=cols.count*f;c.height=rows.count*f;
   c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(part.pixels.buffer),c.width,c.height),0,0);
   if(tiles.size>=keep)tiles.delete(tiles.keys().next().value);
   tiles.set(i,c);return c;
  }
  // Trim transparent outer rows only. Painted zero bits count as occupied.
  for(let i=0;i<total&&i*stride<width&&(first>0||last<rows.count-1);i++)tile(i);
  if(last<first){first=0;last=rows.count-1}
  const fullHeight=last-first+1;
  let height=fullHeight,skip=first;
  // Composite before resampling. Work in contiguous runs so the shifted
  // lookup can wrap around both the tile boundary and the end of the tape.
  const {a0,a1,b0,b1,xor0,xor1}=SpiralPalette.slot;
  const palette=[null,[a0,a0,a1,a1],[b0,b1,b0,b1],[0,1,2,3],[xor0,xor1,xor0,xor1]][data.id]?.map(i=>data.colors[i]);
  // Full tiles and the final narrow tile reuse their own scratch buffers.
  const buffers=new Map();
  function composite(g,ref,from,shift,left,y,pw,ph){
   const w=ref.width;
   let buffer=buffers.get(w);
   if(!buffer||buffer.frame.height!==height){
    const canvas=document.createElement('canvas');canvas.width=w;canvas.height=height;
    const ctx=canvas.getContext('2d'),frame=ctx.createImageData(w,height);
    buffer={canvas,ctx,frame,output:new Uint32Array(frame.data.buffer)};
    buffers.set(w,buffer);
   }
   const {canvas,ctx,frame,output}=buffer;
   for(let x=0;x<w;){
    const col=(from+x+width-shift)%width,other=tile(Math.floor(col/stride));
    const start=col%stride,len=Math.min(w-x,other.width-start);
    for(let row=0;row<height;row++){
     let p=(row+skip)*w+x,q=(row+skip)*other.width+start,k=row*w+x;
     for(let j=0;j<len;j++){
      const value=difference(ref.values[p++],other.values[q++]);
      output[k++]=value<0?0:palette[value];
     }
    }
    x+=len;
   }
   ctx.putImageData(frame,0,0);
   g.drawImage(canvas,left,y,pw,ph);
  }
  function paint({surface,x,y,W,u,displayHeight,shift}){
   const a=Math.max(0,Math.floor(-x/(stride*u))),b=Math.min(Math.ceil(width/stride),Math.ceil((W-x)/(stride*u)));
   const g=surface.ctx;g.imageSmoothingEnabled=u<f;
   for(let i=a;i<b;i++){
    const c=tile(i),left=Math.round(x+i*stride*u),right=Math.round(x+(i*stride+c.width/f)*u);
    if(right<=left)continue;
    if(data.xor)composite(g,c,i*stride,shift,left,y,right-left,displayHeight);
    else g.drawImage(c,0,skip*f,c.width,height*f,left,y,right-left,displayHeight);
   }
  }
  return {width,get height(){return height},paint,trim(top,bottom){
   const next=crop(fullHeight,top,bottom);
   height=next.height;skip=first+next.top;
   return next;
  }};
 }
 function mount(){
  const dialog=document.createElement('dialog');
  dialog.id='sp-tape-field';dialog.setAttribute('aria-label','Поле лент');
  dialog.innerHTML=`<div class="tape-stage"><div class="tape-bar">
   <button data-close>← К рядам</button><strong></strong>
   <div data-stack>Ниже <button data-layer="1">A</button><button data-layer="2">B</button><button data-layer="4">XOR</button><button data-layer="3">A+B</button></div>
   <div class="tape-motion"></div>
   <div>Сверху <button data-side="top" data-copy="mirror">↕ Зеркало</button><button data-side="top" data-copy="turn">↻ 180°</button></div>
   <div>Снизу <button data-side="bottom" data-copy="mirror">↕ Зеркало</button><button data-side="bottom" data-copy="turn">↻ 180°</button></div>
   <div>Серп <button data-step="-1" aria-label="Уменьшить наклон">−</button><input type="text" inputmode="decimal" data-slope aria-label="Наклон Серп" title="Сдвиг за строку, например −1,5"><button data-step="1" aria-label="Увеличить наклон">+</button>
    <button data-flat>0</button><button data-early>Шаг раньше</button></div>
   <div><button data-align="left">Влево</button><button data-align="right">Вправо</button><button data-align="up">Вверх</button><button data-align="diamond">Ромб</button></div>
   <div>Убрать строки <button data-cut="rows" data-remove="even">Чёт</button><button data-cut="rows" data-remove="odd">Нечёт</button></div>
   <div>Столбцы <button data-cut="cols" data-remove="even">Чёт</button><button data-cut="cols" data-remove="odd">Нечёт</button></div>
   <div>Срез сверху <button data-trim="top" data-by="-1" aria-label="Вернуть строку сверху">−</button><output data-trim-count="top">0</output><button data-trim="top" data-by="1" aria-label="Срезать строку сверху">+</button></div>
   <div>Снизу <button data-trim="bottom" data-by="-1" aria-label="Вернуть строку снизу">−</button><output data-trim-count="bottom">0</output><button data-trim="bottom" data-by="1" aria-label="Срезать строку снизу">+</button><button data-uncrop>Без среза</button></div>
   <div><button data-reset>Без копий</button><button data-zoom="out" aria-label="Уменьшить">−</button>
   <b id="sp-tape-scale"></b><button data-zoom="one">1:1</button><button data-zoom="in" aria-label="Увеличить">+</button><button data-zoom="fit">Вписать</button></div>
   <output></output></div><canvas data-tape aria-label="Двойной щелчок запускает или останавливает ленту. Нажатие колёсика переключает Дзен. Тяните поле мышью, колесо меняет масштаб"></canvas></div>`;
  document.body.append(dialog);
  const canvas=dialog.querySelector('canvas'),ctx=canvas.getContext('2d'),surface={canvas,ctx};
  const buttons=dialog.querySelectorAll('[data-copy]'),info=dialog.querySelector('.tape-bar>output');
  const slope=dialog.querySelector('[data-slope]'),early=dialog.querySelector('[data-early]');
  const alignments=[...dialog.querySelectorAll('[data-align]')];
  const layers=new Set(),layerButtons=[...dialog.querySelectorAll('[data-layer]')];
  let stack=[];
  for(const b of layerButtons)b.onclick=()=>{
   const id=+b.dataset.layer;
   if(layers.has(id))layers.delete(id);else layers.add(id);
   rebuild();remember();draw();
  };
  const trims={top:0,bottom:0};
  const cuts={rows:'',cols:''};
  let grid,data,top='',bottom='',pitch=0,cx=0,cy=0,drag=null,box;
  const motion=TapeMotion.mount(dialog.querySelector('.tape-motion'),()=>grid.width,draw,refresh=>{if(refresh)rebuild();remember()});
  function remember(){
   const url=new URL(location.href);
   if(dialog.open)url.searchParams.set('tapeField',[data.key,top,bottom].join('.'));
   else url.searchParams.delete('tapeField');
   for(const key of ['rows','cols']){
    if(dialog.open&&cuts[key])url.searchParams.set('cut'+key,cuts[key]);else url.searchParams.delete('cut'+key);
   }
   for(const [key,v] of Object.entries({tapeSlope:data.override,tapeEarly:data.override!=null?+data.early:null,tapeAlign:data.alignment===data.initial?null:data.alignment||'none'})){
    if(dialog.open&&v!=null)url.searchParams.set(key,v);else url.searchParams.delete(key);
   }
   for(const side of ['top','bottom']){
    const key=side==='top'?'trimTop':'trimBottom';
    if(dialog.open&&trims[side])url.searchParams.set(key,trims[side]);else url.searchParams.delete(key);
   }
   if(dialog.open&&layers.size)url.searchParams.set('tapeLayers',[...layers].join(','));
   else url.searchParams.delete('tapeLayers');
   motion.write(url.searchParams,dialog.open);
   history.replaceState(history.state,'',url);
  }
  function draw(){
   if(!dialog.open||!data)return;
   const dpr=window.devicePixelRatio||1;
   const W=Math.max(1,Math.round(canvas.clientWidth*dpr)),H=Math.max(1,Math.round(canvas.clientHeight*dpr));
   if(canvas.width!==W)canvas.width=W;
   if(canvas.height!==H)canvas.height=H;
   const {width,height}=grid,count=1+Number(!!top)+Number(!!bottom);
   const total=stack.reduce((sum,t)=>sum+t.height,0);
   const fit=Math.min(W/width,H/(count*total)),u=pitch||fit;
   const left=Math.round(Math.max(Math.min(W-width*u,0),Math.min(0,W/2-cx*u)));
   const x=width*u<=W?Math.round((W-width*u)/2):left;
   const heights=stack.map(t=>Math.max(1,Math.round(t.height*u)));
   const full=count*heights.reduce((a,b)=>a+b,0);
   const upper=top?heights[0]:0,lower=full-upper;
   const y=Math.round(full<=H?(H+upper-lower)/2:
    Math.max(H-lower,Math.min(upper,H/2-cy*u)));
   box={x,y,W,H,u,fit,dpr};
   ctx.clearRect(0,0,W,H);
   function render(py,kind,displayHeight,paint){
    if(py>=H||py+displayHeight<=0)return;
    const reverse=kind==='turn',flip=!!kind;
    ctx.save();
    // Mirror about the outside of the first/last cell, without repeating
    // or skipping a column at the ends of an off-screen, rotated ribbon.
    const length=Math.max(1,Math.round(width*u)),shift=motion.xor?0:Math.round(motion.offset*u);
    ctx.beginPath();ctx.rect(x,py,length,displayHeight);ctx.clip();
    ctx.setTransform(reverse?-1:1,0,0,flip?-1:1,reverse?W:0,flip?H:0);
    const left=(reverse?W-x-length:x)+(reverse?-shift:shift);
    function segment(start){
     if(start<W&&start+length>0)paint({surface,W,H,u,displayHeight,shift:reverse?(width-motion.offset)%width:motion.offset,x:start,y:flip?H-py-displayHeight:py});
    }
    segment(left);
    if(shift)segment(left+(reverse?length:-length));
    ctx.restore();
   }
   let py=y-upper;
   for(let i=0;i<stack.length;i++){
    const h=heights[i],paint=stack[i].paint;
    if(top){render(py,top,h,paint);py+=h}
    render(py,'',h,paint);py+=h;
    if(bottom){render(py,bottom,h,paint);py+=h}
   }
   for(const b of buttons)b.setAttribute('aria-pressed',String((b.dataset.side==='top'?top:bottom)===b.dataset.copy));
   dialog.querySelector('#sp-tape-scale').textContent='Масштаб '+Number(u.toPrecision(4)).toLocaleString('ru-RU',{maximumSignificantDigits:4})+'×';
   info.textContent=width+' × '+height+(stack.length>1?' · '+stack.length+' ряда · ось B '+data.axis:count>1?' · '+count+' ленты':'');
  }
  function center(){
   if(box){cx=(box.W/2-box.x)/box.u;cy=(box.H/2-box.y)/box.u}
  }
  function zoom(mode,px=box.W/2,py=box.H/2){
   const {x,y,W,H,u,fit}=box;
   pitch=mode==='fit'?0:mode==='one'?1:Math.min(96,Math.max(Math.min(fit,1),u*(mode==='in'?2:.5)));
   if(pitch){cx=(px-x)/u+(W/2-px)/pitch;cy=(py-y)/u+(H/2-py)/pitch}
   draw();
  }
  const level=()=>data.override??(typeof data.level==='number'?data.level:data.level?.preset||0);
  function allowed(n){
   return SpiralEdges.validLevel(n)&&2*data.height+SpiralEdges.extension(n,data.height,true)<=data.limit;
  }
  function adjust(n){
   if(!allowed(n)){slope.setCustomValidity('Укажите 0, ±¼ или шаг, кратный ½, в пределах поля');slope.reportValidity();return}
   const old=grid;
   center();data.override=n;if(n%4===0)data.early=false;
   rebuild();cx*=grid.width/old.width;cy*=grid.height/old.height;
   remember();draw();
  }
  for(const b of dialog.querySelectorAll('[data-step]'))b.onclick=()=>adjust(SpiralEdges.neighbour(level(),+b.dataset.step));
  dialog.querySelector('[data-flat]').onclick=()=>adjust(0);
  early.onclick=()=>{data.early=!data.early;adjust(level())};
  for(const b of alignments)b.onclick=()=>{
   data.alignment=data.alignment===b.dataset.align?'':b.dataset.align;rebuild();remember();draw();
  };
  slope.oninput=()=>slope.setCustomValidity('');
  slope.onfocus=()=>slope.select();
  slope.onchange=()=>adjust(4*Number(slope.value.trim().replace(',','.').replace('−','-').replace('¼','.25').replace('½','.5')));
  slope.onkeydown=e=>{if(e.key==='Enter')slope.blur()};
  function trim(){
   const next=grid.trim(trims.top,trims.bottom);
   for(const g of stack.slice(1))g.trim(next.top,next.bottom);
   for(const side of ['top','bottom']){
    trims[side]=next[side];
    dialog.querySelector('[data-trim-count='+side+']').textContent=trims[side];
   }
   for(const b of dialog.querySelectorAll('[data-trim]'))b.disabled=+b.dataset.by<0?!trims[b.dataset.trim]:next.height===1;
   dialog.querySelector('[data-uncrop]').disabled=!trims.top&&!trims.bottom;
  }
  for(const b of dialog.querySelectorAll('[data-trim]'))b.onclick=()=>{
   const {trim:side,by}=b.dataset;
   trims[side]+=Number(by);
   if(side==='top')cy-=Number(by);
   trim();remember();draw();
  };
  dialog.querySelector('[data-uncrop]').onclick=()=>{
   cy+=trims.top;trims.top=trims.bottom=0;trim();remember();draw();
  };
  function rebuild(){
   data.configure();
   const n=level();
   slope.setCustomValidity('');
   slope.value=data.override==null&&data.level?.dx!=null?'Линия':SpiralEdges.label(n);
   early.disabled=n%4===0;early.setAttribute('aria-pressed',String(!early.disabled&&data.early));
   for(const b of dialog.querySelectorAll('[data-step]'))b.disabled=!allowed(SpiralEdges.neighbour(n,+b.dataset.step));
   for(const b of alignments)b.setAttribute('aria-pressed',String(data.alignment===b.dataset.align));
   for(const b of layerButtons){
    b.hidden=+b.dataset.layer===data.id;
    b.setAttribute('aria-pressed',String(layers.has(+b.dataset.layer)));
   }
   stack=[data.id,...layers].map(id=>raster({...data,id,xor:motion.xor,factor:id===data.id?data.factor:1},cuts.cols,cuts.rows));
   grid=stack[0];trim();
   for(const b of dialog.querySelectorAll('[data-cut]')){
    const {cut,remove}=b.dataset;
    b.disabled=remove==='odd'&&(cut==='rows'?data.height:data.width)<2;
    b.setAttribute('aria-pressed',String(cuts[cut]===remove));
   }
  }
  for(const b of dialog.querySelectorAll('[data-cut]'))b.onclick=()=>{
   const {cut,remove}=b.dataset;
   center();
   const old=grid;
   cuts[cut]=cuts[cut]===remove?'':remove;
   rebuild();cx*=grid.width/old.width;cy*=grid.height/old.height;
   remember();draw();
  };
  for(const b of buttons)b.onclick=()=>{
   const value=b.dataset.copy;center();
   if(b.dataset.side==='top')top=top===value?'':value;
   else bottom=bottom===value?'':value;
   remember();draw();
  };
  dialog.querySelector('[data-reset]').onclick=()=>{top=bottom='';cy=grid.height/2;remember();draw()};
  for(const b of dialog.querySelectorAll('[data-zoom]'))b.onclick=()=>zoom(b.dataset.zoom);
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  dialog.onclose=()=>{motion.exitZen();stack=[];motion.reset();remember();drag=data=box=grid=null;canvas.width=canvas.height=1};
  dialog.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();dialog.close()}};
  canvas.onpointerdown=e=>{
   if(e.button||drag)return;
   center();drag={id:e.pointerId,x:e.clientX,y:e.clientY,cx,cy};
   canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
   if(!drag||drag.id!==e.pointerId)return;
   cx=drag.cx-(e.clientX-drag.x)*box.dpr/box.u;
   cy=drag.cy-(e.clientY-drag.y)*box.dpr/box.u;
   draw();
  };
  canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=()=>{drag=null};
  canvas.addEventListener('wheel',e=>{
   e.preventDefault();zoom(e.deltaY<0?'in':'out',e.offsetX*box.dpr,e.offsetY*box.dpr);
  },{passive:false});
  new ResizeObserver(draw).observe(canvas);
  return item=>{
   data=item;cx=0;
   const params=new URL(location.href).searchParams;
   dialog.querySelector('[data-xor]').disabled=data.id>4;
   if(data.id>4)params.delete('tapeXor');
   motion.read(params);
   layers.clear();
   for(const id of (params.get('tapeLayers')||'').split(',').map(Number)){
    if([1,2,3,4].includes(id)&&id!==data.id)layers.add(id);
   }
   const amount=key=>/^\d+$/.test(params.get(key))?Number(params.get(key)):0;
   trims.top=amount('trimTop');trims.bottom=amount('trimBottom');
   if(params.has('tapeSlope')&&allowed(+params.get('tapeSlope'))){
    data.override=+params.get('tapeSlope');data.early=params.get('tapeEarly')==='1';
   }
   const requested=params.get('tapeAlign');
   if(requested==='none'||alignments.some(b=>b.dataset.align===requested))data.alignment=requested==='none'?'':requested;
   for(const key of ['rows','cols']){
    const value=params.get('cut'+key),size=key==='rows'?item.height:item.width;
    cuts[key]=value==='even'||value==='odd'&&size>1?value:'';
   }
   rebuild();cy=grid.height/2;
   const copy=value=>['mirror','turn'].includes(value)?value:'';
   top=copy(item.top);bottom=copy(item.bottom);
   dialog.querySelector('strong').textContent=item.name;
   dialog.showModal();
   const avail=Math.floor(canvas.clientHeight*(window.devicePixelRatio||1)/(3*item.height));
   const fitHeight=canvas.clientWidth*item.height/item.width;
   pitch=fitHeight>=24?0:Math.min(Math.max(1,item.zoom),Math.max(1,avail));
   remember();draw();
  };
 }
 return {mount,selectAxis,compact,crop,difference};
})();
if(typeof module!=='undefined')module.exports=SpiralTapeField;
