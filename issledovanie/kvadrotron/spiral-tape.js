// History ribbons with adjacent copies on the same cell grid.
const SpiralTapeField=(()=>{
 'use strict';
 // Anchor every step at one device pixel per cell, including auto-fit.
 const maxPitch=128;
 function snapPitch(limit){
  const step=2**Math.floor(Math.log2(Math.min(maxPitch,limit)));
  return step>limit?step/2:step;
 }
 function bandHeight(height,u){return Math.max(1,Math.round(height*u))}
 function fitPitch(W,H,width,stack,count){
  const total=stack.reduce((sum,t)=>sum+t.height,0);
  const u=snapPitch(Math.min(W/width,H/(count*total)));
  // Each copy occupies a whole number of pixels. Check the rounded stack too.
  return count*stack.reduce((sum,t)=>sum+bandHeight(t.height,u),0)>H?u/2:u;
 }
 function scaleText(u){
  if(u===.5)return '½×';
  if(u===.25)return '¼×';
  return u<1?'1/'+(1/u)+'×':u+'×';
 }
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
 // Map a visible column to a source in the same occupied interval.
 // Gaps inside a row keep their positions in the data, as do zero bits.
 function cyclicColumn(x,first,end,shift){
  const length=end-first;
  return first+((x-first-shift)%length+length)%length;
 }
 function raster(data,removeX,removeY){
  // Render an unsheared strip. A circular slope is applied on the same
  // bounded runs as playback, without changing the width of a tile.
  const level=data.wrap?(data.override??data.level??0):0;
  if(data.wrap){
   data={...data,override:0};
   data.configure();
  }
  const f=data.factor||1,rows=selectAxis(data.height,removeY);
  const shifts=level?Array.from({length:rows.count},(_,i)=>
   SpiralEdges.offset(level,rows.first+rows.step*i,data.height,data.early)-
   SpiralEdges.offset(level,0,data.height,data.early)):null;
  const width=selectAxis(data.width,removeX).count;
  // Even chunk sizes preserve the parity of the full tape while scrolling.
  const block=2*Math.max(1,Math.min(1024,Math.floor(1048576/(data.height*f*f))));
  const stride=block/(removeX?2:1),total=Math.ceil(width/stride);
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
   if(tiles.size>=keep)tiles.delete(tiles.keys().next().value);
   const pixels={width:cols.count,values:part.pixels};
   tiles.set(i,pixels);return pixels;
  }
  // Trim transparent outer rows only. Painted zero bits count as occupied.
  for(let i=0;i<total&&i*stride<width&&(first>0||last<rows.count-1);i++)tile(i);
  if(last<first){first=0;last=rows.count-1}
  const fullHeight=last-first+1;
  let height=fullHeight,skip=first;
  // Only scan the outer chunks until both edges of each row are known.
  // Pixel zero is transparent. A painted zero or a channel mask is nonzero.
  let bounds;
  function edges(){
   if(bounds)return bounds;
   const starts=new Float64Array(rows.count).fill(width),ends=new Float64Array(rows.count);
   for(const left of [true,false]){
    let missing=fullHeight;
    for(let n=0;n<total&&missing;n++){
     const i=left?n:total-1-n,t=tile(i),w=t.width;
     for(let y=first;y<=last;y++){
      if(left?starts[y]!==width:ends[y]!==0)continue;
      for(let j=0;j<w;j++){
       const x=left?j:w-1-j,p=(y*f*w+x)*f;
       if(!(t.values[p]||f===2&&(t.values[p+1]||t.values[p+2*w]||t.values[p+2*w+1])))continue;
       if(left)starts[y]=i*stride+x;else ends[y]=i*stride+x+1;
       missing--;break;
      }
     }
    }
   }
   bounds={starts,ends};
   return bounds;
  }
  const {a0,a1,b0,b1,xor0,xor1}=SpiralPalette.slot;
  const palette=[null,[a0,a0,a1,a1],[b0,b1,b0,b1],[0,1,2,3],[xor0,xor1,xor0,xor1]][data.id]?.map(i=>data.colors[i]);
  // Full tiles and the final narrow tile reuse their own scratch buffers.
  const buffers=new Map();
  function composite(g,ref,from,shift,left,y,pw,ph){
   const w=ref.width;
   let buffer=buffers.get(w);
   if(!buffer||buffer.frame.height!==height*f){
    const canvas=document.createElement('canvas');canvas.width=w*f;canvas.height=height*f;
    const ctx=canvas.getContext('2d'),frame=ctx.createImageData(w*f,height*f);
    buffer={canvas,ctx,frame,output:new Uint32Array(frame.data.buffer)};
    buffers.set(w,buffer);
   }
   const {canvas,ctx,frame,output}=buffer;
   if(!shift&&!data.xor&&!shifts){
    output.set(ref.values.subarray(skip*w*f*f,(skip+height)*w*f*f));
   }else{
    output.fill(0);
    const {starts,ends}=edges();
    for(let row=skip;row<skip+height;row++){
     const start=starts[row],end=ends[row],stop=Math.min(from+w,end);
     const shear=shifts?shifts[row]:0;
     // A run ends at a source tile boundary, row seam or viewport boundary.
     for(let x=Math.max(start,from);x<stop;){
      const col=cyclicColumn(x,start,end,shift+shear),src=tile(Math.floor(col/stride));
      const local=col%stride;
      let len=Math.min(stop-x,src.width-local,end-col);
      // In XOR the fixed reference carries the same circular shear.
      let fixed=ref,p=row*w+x-from;
      if(data.xor&&shear){
       const anchor=cyclicColumn(x,start,end,shear);
       fixed=tile(Math.floor(anchor/stride));
       p=row*fixed.width+anchor%stride;
       len=Math.min(len,fixed.width-anchor%stride,end-anchor);
      }
      for(let sub=0;sub<f;sub++){
       const q=((row*f+sub)*src.width+local)*f,k=(((row-skip)*f+sub)*w+x-from)*f;
       if(data.xor){
        for(let j=0;j<len;j++){
         const bit=difference(fixed.values[p+j],src.values[q+j]);
         output[k+j]=bit<0?0:palette[bit];
        }
       }else output.set(src.values.subarray(q,q+len*f),k);
      }
      x+=len;
     }
    }
   }
   ctx.putImageData(frame,0,0);
   g.drawImage(canvas,left,y,pw,ph);
  }
  function paint({surface,x,y,W,u,displayHeight,shift}){
   const a=Math.max(0,Math.floor(-x/(stride*u))),b=Math.min(Math.ceil(width/stride),Math.ceil((W-x)/(stride*u)));
   const g=surface.ctx;g.imageSmoothingEnabled=u<f;
   for(let i=a;i<b;i++){
    const c=tile(i),left=Math.round(x+i*stride*u),right=Math.round(x+(i*stride+c.width)*u);
    if(right<=left)continue;
    composite(g,c,i*stride,shift,left,y,right-left,displayHeight);
   }
  }
  return {width,f,stride,release(){
   if(tiles.size||buffers.size){tiles.clear();buffers.clear();raw.width=raw.height=1}
  },get height(){return height},paint,trim(top,bottom){
   const next=crop(fullHeight,top,bottom);
   height=next.height;skip=first+next.top;
   return next;
  }};
 }
 // Clone the main spiral's two-row transport, keeping its IDs in a
 // separate shadow tree. Both sets of controls drive the same tape clock.
 function mountPlayer(dialog,motion,span,all){
  const host=dialog.querySelector('[data-tape-player]'),root=host.attachShadow({mode:'open'});
  const template=document.querySelector('#sp-transport template').content;
  for(const link of template.querySelectorAll('link'))root.append(link.cloneNode(true));
  const row=template.querySelector('#sp-player').cloneNode(true);
  row.querySelector('#romb-strobe-group').remove();
  row.querySelector('#sp-zen-scale').remove();
  row.prepend(document.getElementById('kv-player-template').content.cloneNode(true));
  root.append(row);
  const byId=id=>root.getElementById(id),player=window.RhombTransport;
  const controls=player.mountControls({byId,draftTwo:false,modern:true});
  const play=byId('romb-play'),frame=row.querySelector('[data-step]'),slider=byId('romb-frame-slider');
  const speed=byId('romb-speed'),text=byId('romb-speed-value'),step=byId('romb-step-size');
  const minus=byId('romb-step-minus'),plus=byId('romb-step-plus'),grip=byId('sp-grip');
  const back=byId('romb-step-back'),next=byId('romb-step'),layers=byId('sp-phases');
  const toggle=dialog.querySelector('[data-player-toggle]');
  toggle.onclick=()=>{
   host.hidden=!host.hidden;
   toggle.setAttribute('aria-pressed',String(!host.hidden));
  };
  layers.title='Показать A, B, XOR и A+B или оставить первую ленту';
  layers.setAttribute('aria-label',layers.title);layers.onclick=all;
  frame.removeAttribute('min');frame.setAttribute('aria-label','Сдвиг ленты в клетках');
  slider.setAttribute('aria-label','Сдвиг ленты');
  step.maxLength=9;step.setAttribute('aria-label','Клеток за шаг');
  const stride=()=>Math.max(1,Math.floor(+step.value)||1);
  player.mountStepEditor(step,minus,plus,true,stride,()=>999999999);
  step.title='Клеток за шаг · колёсико или ↑ ↓';
  minus.title='Уменьшить шаг';plus.title='Увеличить шаг';
  for(const b of [minus,plus])b.setAttribute('aria-label',b.title);
  player.bindSpeed(speed,text,true,null,true);
  play.onclick=motion.toggle;
  byId('romb-reset').onclick=()=>motion.seek(0);
  back.onclick=()=>motion.seek(motion.displacement-motion.stride);
  next.onclick=()=>motion.seek(motion.displacement+motion.stride);
  slider.oninput=()=>motion.seek(+slider.value);
  frame.onchange=()=>{motion.seek(frame.valueAsNumber);frame.value=motion.displacement};
  step.onchange=()=>{step.value=stride();motion.timing(stride(),motion.delay)};
  speed.oninput=()=>motion.timing(motion.stride,+speed.value===117?1:player.delayAt(+speed.value));
  root.addEventListener('keydown',e=>{
   if(e.key==='Escape')return;
   e.stopPropagation();
   if(e.key==='Enter'&&e.target.matches('input'))e.target.blur();
  });
  const stage=host.parentElement;
  stage.addEventListener('keydown',e=>{
   if(e.ctrlKey||e.metaKey||e.altKey||e.target.closest('input,select,textarea'))return;
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();(e.key==='ArrowLeft'?back:next).click();
   }
  });
  let lastDelay;
  function update(){
   const at=motion.displacement,delay=motion.delay;
   const extent=Math.max(1,span()-1);
   const limit=extent*Math.max(1,Math.ceil(Math.abs(at)/extent));
   const [lo,hi]=motion.limits||[at<0?-limit:0,limit];
   const name=motion.playing?'Пауза':'Пуск';
   play.setAttribute('aria-pressed',String(motion.playing));
   play.setAttribute('aria-label',name);play.title=name;
   if(root.activeElement!==step)step.value=motion.stride;
   minus.disabled=motion.stride<=1;
   if(root.activeElement!==frame)frame.value=at;
   slider.min=lo;slider.max=hi;slider.value=at;
   byId('romb-frame-inline-value').textContent=at+' / '+hi;
   if(lastDelay!==delay){
    lastDelay=delay;
    let index=116;
    for(let i=0;i<116;i++)if(Math.abs(player.delayAt(i)-delay)<Math.abs(player.delayAt(index)-delay))index=i;
    if(delay>0&&index===116)index=115;
    if(delay===1)index=117;
    speed.value=index;
    speed.toggleAttribute('data-max',index===117);
    text.textContent=index===117?'Макс':delay?+delay.toPrecision(4)+' мс':'Экран';
    speed.setAttribute('aria-valuetext',text.textContent);
    speed.toggleAttribute('data-screen',!delay);
   }
   player.syncSliderOutline(controls.frameDecoration,slider.clientWidth,100*(at-lo)/(hi-lo));
   const value=+speed.value;
   const x=player.syncSliderOutline(controls.speedDecoration,speed.clientWidth,100*player.speedPosition(value));
   speed.style.setProperty('--speed-thumb-shift',(x-player.sliderThumbX(speed.clientWidth,100*value/117))+'px');
  }
  let drag;
  function place(x,y){
   host.style.left=Math.max(0,Math.min(stage.clientWidth-host.offsetWidth,x))+'px';
   host.style.top=Math.max(0,Math.min(stage.clientHeight-host.offsetHeight,y))+'px';
  }
  function home(){host.style.left=host.style.top=''}
  grip.onpointerdown=e=>{
   if(e.button)return;
   drag=[e.clientX-host.offsetLeft,e.clientY-host.offsetTop];
   grip.setPointerCapture(e.pointerId);
  };
  grip.onpointermove=e=>{if(drag)place(e.clientX-drag[0],e.clientY-drag[1])};
  grip.onlostpointercapture=grip.onpointercancel=grip.onpointerup=()=>{drag=null};
  grip.ondblclick=home;
  const observer=new ResizeObserver(()=>{
   if(!host.offsetWidth)return;
   if(host.style.left)place(host.offsetLeft,host.offsetTop);
   update();
  });
  for(const el of [host,slider,speed,stage])observer.observe(el);
  motion.connect(update);
  return {update,home};
 }
 function mount(){
  const dialog=document.createElement('dialog');
  dialog.id='sp-tape-field';dialog.setAttribute('aria-label','Поле лент');
  dialog.innerHTML=`<div class="tape-stage"><div class="tape-bar">
   <button data-close>← К рядам</button><strong></strong>
   <div data-stack>Ниже <button data-layer="1">A</button><button data-layer="2">B</button><button data-layer="4">XOR</button><button data-layer="3">A+B</button></div>
   <div><button data-append title="При изменении параметра оставить старый вариант и добавить новый снизу">Добавлять вниз</button>
    <button data-undo title="Вернуть предыдущий вариант">↶ Шаг назад</button>
    <button data-keep title="Убрать предыдущие варианты, сохранить последний">Только последний</button>
    <button data-reset-all title="Вернуть одну исходную ленту и остановить движение">Сброс всего</button></div>
   <div class="tape-motion"></div><button data-player-toggle aria-pressed="true">Плеер</button>
   <div>Сверху <button data-side="top" data-copy="mirror">↕ Зеркало</button><button data-side="top" data-copy="turn">↻ 180°</button></div>
   <div>Снизу <button data-side="bottom" data-copy="mirror">↕ Зеркало</button><button data-side="bottom" data-copy="turn">↻ 180°</button></div>
   <button data-join aria-pressed="false" title="Прижать копии к оригиналу по каждому столбцу. Без копий добавится верхнее зеркало">Совместить</button>
   <div>Серп <button data-step="-1" aria-label="Уменьшить наклон">−</button><input type="text" inputmode="decimal" data-slope aria-label="Наклон Серп" title="Сдвиг за строку, например −1,5"><button data-step="1" aria-label="Увеличить наклон">+</button>
    <button data-flat>0</button><button data-wrap aria-pressed="false" title="Серп по кругу · биты возвращаются с противоположного края ряда">По кругу</button><button data-early>Шаг раньше</button></div>
   <div><button data-align="left">Влево</button><button data-align="right">Вправо</button><button data-align="up">Вверх</button><button data-align="diamond">Ромб</button></div>
   <div>Убрать строки <button data-cut="rows" data-remove="even">Чёт</button><button data-cut="rows" data-remove="odd">Нечёт</button></div>
   <div>Столбцы <button data-cut="cols" data-remove="even">Чёт</button><button data-cut="cols" data-remove="odd">Нечёт</button></div>
   <div>Срез сверху <button data-trim="top" data-by="-1" aria-label="Вернуть строку сверху">−</button><output data-trim-count="top">0</output><button data-trim="top" data-by="1" aria-label="Срезать строку сверху">+</button></div>
   <div>Снизу <button data-trim="bottom" data-by="-1" aria-label="Вернуть строку снизу">−</button><output data-trim-count="bottom">0</output><button data-trim="bottom" data-by="1" aria-label="Срезать строку снизу">+</button><button data-uncrop>Без среза</button></div>
   <div><button data-reset>Без копий</button><button data-zoom="out" aria-label="Уменьшить">−</button>
   <b id="sp-tape-scale"></b><button data-zoom="one">1:1</button><button data-zoom="in" aria-label="Увеличить">+</button><button data-zoom="fit">Вписать</button></div>
   <output></output></div><canvas data-tape aria-label="Двойной щелчок запускает или останавливает ленту. Нажатие колёсика переключает Дзен. Тяните поле мышью, колесо меняет масштаб"></canvas><aside data-tape-player data-floating aria-label="Плеер лент"></aside></div>`;
  document.body.append(dialog);
  const canvas=dialog.querySelector('canvas'),ctx=canvas.getContext('2d'),surface={canvas,ctx};
  const join=dialog.querySelector('[data-join]'),wrap=dialog.querySelector('[data-wrap]');
  const joinedCanvas=document.createElement('canvas'),joinedCtx=joinedCanvas.getContext('2d',{willReadFrequently:true});
  const buttons=dialog.querySelectorAll('[data-copy]'),info=dialog.querySelector('.tape-bar>output');
  const scale=dialog.querySelector('#sp-tape-scale');
  const zoomOut=dialog.querySelector('[data-zoom=out]'),zoomIn=dialog.querySelector('[data-zoom=in]');
  const slope=dialog.querySelector('[data-slope]'),early=dialog.querySelector('[data-early]');
  const alignments=[...dialog.querySelectorAll('[data-align]')];
  const layers=new Set(),layerButtons=[...dialog.querySelectorAll('[data-layer]')];
  const append=dialog.querySelector('[data-append]'),undo=dialog.querySelector('[data-undo]'),keep=dialog.querySelector('[data-keep]');
  const previous=[];
  let stack=[],joined=false,adding=false,caption='Исходный вид',follow=false;
  function capture(){
   return {data:{...data},layers:[...layers],cuts:{...cuts},trims:{...trims},stack,top,bottom,joined,caption};
  }
  function beforeChange(label){
   if(adding){
    previous.push(capture());
    follow=true;
   }
   caption=label;
  }
  append.onclick=()=>{
   adding=!adding;
   append.setAttribute('aria-pressed',String(adding));
   remember();
  };
  undo.onclick=()=>{
   const last=previous.pop();
   if(!last)return;
   data=last.data;joined=last.joined;top=last.top;bottom=last.bottom;caption=last.caption;
   layers.clear();for(const id of last.layers)layers.add(id);
   Object.assign(cuts,last.cuts);Object.assign(trims,last.trims);
   follow=true;rebuild();remember();draw();
  };
  keep.onclick=()=>{
   previous.length=0;cy=grid.height/2;remember();draw();
  };
  for(const b of layerButtons)b.onclick=()=>{
   const id=+b.dataset.layer;
   if(layers.has(id))layers.delete(id);else layers.add(id);
   rebuild();remember();draw();
  };
  const trims={top:0,bottom:0};
  const cuts={rows:'',cols:''};
  let grid,data,top='',bottom='',pitch=0,cx=0,cy=0,drag=null,box;
  const motion=TapeMotion.mount(dialog.querySelector('.tape-motion'),()=>0,draw,refresh=>{
   if(refresh){
    for(const variant of previous)variant.stack=makeStack(variant);
    rebuild();
   }
   remember();
  });
  const player=mountPlayer(dialog,motion,()=>grid?.width||1,()=>{
   const rest=[1,2,4,3].filter(id=>id!==data.id),show=rest.some(id=>!layers.has(id));
   layers.clear();if(show)for(const id of rest)layers.add(id);
   rebuild();remember();draw();
  });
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
   if(dialog.open&&adding)url.searchParams.set('tapeAppend','1');else url.searchParams.delete('tapeAppend');
   if(dialog.open&&joined)url.searchParams.set('tapeJoin','1');else url.searchParams.delete('tapeJoin');
   if(dialog.open&&data.wrap)url.searchParams.set('tapeWrap','1');else url.searchParams.delete('tapeWrap');
   motion.write(url.searchParams,dialog.open);
   history.replaceState(history.state,'',url);
  }
  function draw(){
   if(!dialog.open||!data)return;
   const dpr=window.devicePixelRatio||1;
   const W=Math.max(1,Math.round(canvas.clientWidth*dpr)),H=Math.max(1,Math.round(canvas.clientHeight*dpr));
   if(canvas.width!==W)canvas.width=W;
   if(canvas.height!==H)canvas.height=H;
   const groups=[...previous,{stack,top,bottom,joined,caption}];
   const compare=previous.length>0;
   const titleH=compare&&!dialog.querySelector('.tape-clean')?Math.round(18*dpr):0;
   const tracks=[];
   let width=0;
   for(const group of groups){
    width=Math.max(width,group.stack[0].width);
    for(const t of group.stack){
     if(group.top)tracks.push(t);
     tracks.push(t);
     if(group.bottom)tracks.push(t);
    }
   }
   const space=Math.max(tracks.length,H-groups.length*titleH);
   const fit=fitPitch(W,space,width,tracks,1),u=pitch||fit;
   const left=Math.round(Math.max(Math.min(W-width*u,0),Math.min(0,W/2-cx*u)));
   const x=width*u<=W?Math.round((W-width*u)/2):left;
   const full=tracks.reduce((s,t)=>s+bandHeight(t.height,u),groups.length*titleH);
   const upper=groups[0].top?bandHeight(tracks[0].height,u):0,lower=full-upper;
   if(follow){cy=(lower-H/2)/u;follow=false}
   const y=Math.round(full<=H?(H+upper-lower)/2:
    Math.max(H-lower,Math.min(upper,H/2-cy*u)));
   box={x,y,W,H,u,fit,dpr};
   ctx.clearRect(0,0,W,H);
   function render(py,kind,displayHeight,track){
    if(py>=H||py+displayHeight<=0)return;
    const {width,paint}=track;
    const reverse=kind==='turn',flip=!!kind;
    ctx.save();
    // Mirror about the outside of the first/last cell, without repeating
    // or skipping a column at the ends of an off-screen, rotated ribbon.
    const length=Math.max(1,Math.round(width*u)),shift=motion.displacement;
    ctx.beginPath();ctx.rect(x,py,length,displayHeight);ctx.clip();
    ctx.setTransform(reverse?-1:1,0,0,flip?-1:1,reverse?W:0,flip?H:0);
    paint({surface,W,H,u,displayHeight,shift:reverse?-shift:shift,
     x:reverse?W-x-length:x,y:flip?H-py-displayHeight:py});
    ctx.restore();
   }
   // Join before scaling, one visible chunk at a time. A cropped viewport
   // must not change where the first occupied cell of a column is found.
   function renderJoined(py,group,displayHeight,track){
    const {width,height,f,stride,paint}=track;
    const bands=[group.top,'original',group.bottom].filter(Boolean);
    const bh=height*f,rows=bh*bands.length;
    const first=Math.max(0,Math.floor(-x/(u*stride)));
    const limit=Math.min(Math.ceil(width/stride),Math.ceil((W-x)/(u*stride)));
    const leftEdge=i=>Math.round(x+i*u);
    const maxWidth=Math.min(width,stride)*f;
    if(joinedCanvas.width!==maxWidth)joinedCanvas.width=maxWidth;
    if(joinedCanvas.height!==rows)joinedCanvas.height=rows;
    for(let i=first;i<limit;i++){
     const from=i*stride,n=Math.min(stride,width-from),pw=n*f;
     const left=leftEdge(from),right=leftEdge(from+n);
     if(right<=left)continue;
     joinedCtx.clearRect(0,0,pw,rows);
     for(const [j,band] of bands.entries()){
      const reverse=band==='turn',flip=band!=='original';
      joinedCtx.save();
      joinedCtx.setTransform(reverse?-1:1,0,0,flip?-1:1,reverse?pw:0,(j+Number(flip))*bh);
      paint({surface:{ctx:joinedCtx},x:-(reverse?width-from-n:from)*f,y:0,W:pw,u:f,
       displayHeight:bh,shift:reverse?-motion.displacement:motion.displacement});
      joinedCtx.restore();
     }
     const image=joinedCtx.getImageData(0,0,pw,rows);
     TapeMotion.joinCopies(new Uint32Array(image.data.buffer),n,height,bands.length,f);
     joinedCtx.putImageData(image,0,0);
     ctx.imageSmoothingEnabled=u<f;
     ctx.drawImage(joinedCanvas,0,0,pw,rows,left,py,right-left,displayHeight*bands.length);
    }
   }
   let py=y-upper;
   for(const [i,group] of groups.entries()){
    if(titleH){
     ctx.fillStyle=i===previous.length?'#163b46':'#122736';
     ctx.fillRect(0,py,W,titleH);
     ctx.fillStyle=i===previous.length?'#9cebd2':'#b9d1df';
     ctx.font='600 '+Math.round(11*dpr)+'px system-ui';
     ctx.textBaseline='middle';
     ctx.fillText((i+1)+' · '+group.caption+'   ·   '+group.stack[0].width+' × '+group.stack[0].height,8*dpr,py+titleH/2,W-16*dpr);
     py+=titleH;
    }
    for(const track of group.stack){
     const h=bandHeight(track.height,u);
     const end=py+h*(1+Number(!!group.top)+Number(!!group.bottom));
     if(end<=0||py>=H){
      if(i<previous.length)track.release();
      py=end;continue;
     }
     if(group.joined){renderJoined(py,group,h,track);py=end;continue}
     if(group.top){render(py,group.top,h,track);py+=h}
     render(py,'',h,track);py+=h;
     if(group.bottom){render(py,group.bottom,h,track);py+=h}
    }
   }
   join.setAttribute('aria-pressed',String(joined));
   undo.disabled=keep.disabled=!compare;
   append.setAttribute('aria-pressed',String(adding));
   for(const b of buttons)b.setAttribute('aria-pressed',String((b.dataset.side==='top'?top:bottom)===b.dataset.copy));
   scale.textContent='Масштаб '+scaleText(u);
   zoomOut.disabled=u<=Math.min(fit,1);
   zoomIn.disabled=u>=maxPitch;
   const count=1+Number(!!top)+Number(!!bottom);
   info.textContent=(compare?'Вариантов '+groups.length+' · ':'')+grid.width+' × '+grid.height+(stack.length>1?' · '+stack.length+' ряда · ось B '+data.axis:count>1?' · '+count+' ленты':'');
  }
  function center(){
   if(box){cx=(box.W/2-box.x)/box.u;cy=(box.H/2-box.y)/box.u}
  }
  function zoom(mode,px=box.W/2,py=box.H/2){
   const {x,y,W,H,u,fit}=box;
   if((mode==='out'&&u<=Math.min(fit,1))||(mode==='in'&&u>=maxPitch))return;
   pitch=mode==='fit'?0:mode==='one'?1:mode==='in'?u*2:u/2;
   if(pitch){cx=(px-x)/u+(W/2-px)/pitch;cy=(py-y)/u+(H/2-py)/pitch}
   draw();
  }
  const level=()=>data.override??(typeof data.level==='number'?data.level:data.level?.preset||0);
  function allowed(n){
   return SpiralEdges.validLevel(n)&&2*data.height+SpiralEdges.extension(n,data.height,true)<=data.limit;
  }
  function adjust(n,advance=false){
   if(!allowed(n)){slope.setCustomValidity('Укажите 0, ±¼ или шаг, кратный ½, в пределах поля');slope.reportValidity();return}
   if(!advance&&n===level()&&!(data.override==null&&data.level?.dx!=null)){
    slope.value=SpiralEdges.label(n);return;
   }
   const old=grid;
   const nextEarly=n%4!==0&&(advance?!data.early:data.early);
   beforeChange('Серп '+SpiralEdges.label(n)+(nextEarly?' · Шаг раньше':''));
   center();data.override=n;data.early=nextEarly;
   rebuild();cx*=grid.width/old.width;cy*=grid.height/old.height;
   remember();draw();
  }
  for(const b of dialog.querySelectorAll('[data-step]'))b.onclick=()=>adjust(SpiralEdges.neighbour(level(),+b.dataset.step));
  dialog.querySelector('[data-flat]').onclick=()=>adjust(0);
  wrap.onclick=()=>{
   beforeChange(data.wrap?'Серп · обычный':'Серп · по кругу');
   const old=grid;
   center();data.wrap=!data.wrap;
   rebuild();cx*=grid.width/old.width;cy*=grid.height/old.height;
   remember();draw();
  };
  early.onclick=()=>adjust(level(),true);
  for(const b of alignments)b.onclick=()=>{
   beforeChange(data.alignment===b.dataset.align?'Без выравнивания':b.textContent);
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
   beforeChange((side==='top'?'Срез сверху · ':'Срез снизу · ')+(trims[side]+Number(by)));
   trims[side]+=Number(by);
   if(side==='top')cy-=Number(by);
   rebuild();remember();draw();
  };
  dialog.querySelector('[data-uncrop]').onclick=()=>{
   beforeChange('Без среза');
   cy+=trims.top;trims.top=trims.bottom=0;rebuild();remember();draw();
  };
  function makeStack({data,layers,cuts,trims}){
   return [data.id,...layers].map(id=>{
    const t=raster({...data,id,xor:motion.xor,factor:id===data.id?data.factor:1},cuts.cols,cuts.rows);
    t.trim(trims.top,trims.bottom);
    return t;
   });
  }
  function rebuild(){
   data.configure();
   const n=level();
   wrap.setAttribute('aria-pressed',String(!!data.wrap));
   slope.setCustomValidity('');
   slope.value=data.override==null&&data.level?.dx!=null?'Линия':SpiralEdges.label(n);
   early.disabled=n%4===0;early.setAttribute('aria-pressed',String(!early.disabled&&data.early));
   for(const b of dialog.querySelectorAll('[data-step]'))b.disabled=!allowed(SpiralEdges.neighbour(n,+b.dataset.step));
   for(const b of alignments)b.setAttribute('aria-pressed',String(data.alignment===b.dataset.align));
   for(const b of layerButtons){
    b.hidden=+b.dataset.layer===data.id;
    b.setAttribute('aria-pressed',String(layers.has(+b.dataset.layer)));
   }
   stack=makeStack({data,layers,cuts,trims});
   grid=stack[0];trim();player.update();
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
   const what=cut==='rows'?'строки':'столбцы';
   beforeChange(cuts[cut]===remove?'Все '+what:'Убрать '+(remove==='odd'?'нечётные ':'чётные ')+what);
   cuts[cut]=cuts[cut]===remove?'':remove;
   rebuild();cx*=grid.width/old.width;cy*=grid.height/old.height;
   remember();draw();
  };
  for(const b of buttons)b.onclick=()=>{
   const value=b.dataset.copy;center();
   const above=b.dataset.side==='top';
   beforeChange((above?'Сверху · ':'Снизу · ')+((above?top:bottom)===value?'без копии':b.textContent));
   if(b.dataset.side==='top')top=top===value?'':value;
   else bottom=bottom===value?'':value;
   if(!top&&!bottom)joined=false;
   remember();draw();
  };
  join.onclick=()=>{
   beforeChange(joined?'Развести копии':'Совместить');
   joined=!joined;
   if(joined&&!top&&!bottom)top='mirror';
   if(joined)cy=top&&bottom?grid.height/2:top?0:grid.height;
   remember();draw();
  };
  dialog.querySelector('[data-reset]').onclick=()=>{
   if(!top&&!bottom)return;
   beforeChange('Без копий');joined=false;top=bottom='';cy=grid.height/2;remember();draw();
  };
  dialog.querySelector('[data-reset-all]').onclick=()=>{
   motion.defaults();player.home();
   previous.length=0;layers.clear();joined=adding=follow=false;caption='Исходный вид';
   top=bottom=cuts.rows=cuts.cols=data.alignment='';
   trims.top=trims.bottom=pitch=cx=0;
   data.override=0;data.early=data.wrap=false;
   rebuild();cy=grid.height/2;remember();draw();
  };
  for(const b of dialog.querySelectorAll('[data-zoom]'))b.onclick=()=>zoom(b.dataset.zoom);
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  dialog.onclose=()=>{motion.exitZen();previous.length=0;stack=[];motion.reset();remember();drag=data=box=grid=null;canvas.width=canvas.height=joinedCanvas.width=joinedCanvas.height=1};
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
   e.preventDefault();if(!e.deltaY)return;
   zoom(e.deltaY<0?'in':'out',e.offsetX*box.dpr,e.offsetY*box.dpr);
  },{passive:false});
  new ResizeObserver(draw).observe(canvas);
  return item=>{
   data=item;cx=0;
   const params=new URL(location.href).searchParams;
   data.wrap=params.get('tapeWrap')==='1';
   adding=params.get('tapeAppend')==='1';follow=false;caption='Исходный вид';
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
   joined=params.get('tapeJoin')==='1';
   if(joined&&!top&&!bottom)top='mirror';
   if(joined&&(!top||!bottom))cy=top?0:grid.height;
   dialog.querySelector('strong').textContent=item.name;
   dialog.showModal();
   const avail=Math.floor(canvas.clientHeight*(window.devicePixelRatio||1)/(3*item.height));
   const fitHeight=canvas.clientWidth*item.height/item.width;
   pitch=fitHeight>=24?0:snapPitch(Math.min(Math.max(1,item.zoom),Math.max(1,avail)));
   remember();draw();
  };
 }
 return {mount,selectAxis,compact,crop,difference,cyclicColumn,snapPitch,fitPitch,scaleText};
})();
if(typeof module!=='undefined')module.exports=SpiralTapeField;
