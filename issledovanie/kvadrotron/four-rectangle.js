'use strict';
// Coordinates here are cell centres relative to (0,0), independent of the
// current raster radius, playback, zoom and the 45° camera rotation.
const FourRectangle=(()=>{
 function box(x1,y1,x2,y2){
  return {x:Math.min(x1,x2),y:Math.min(y1,y2),width:Math.abs(x2-x1)+1,height:Math.abs(y2-y1)+1};
 }
 // Non-overlapping strips, even for a single cell, row or column.
 function strips({x,y,width:w,height:h}){
  const parts=[[x,y,w,1]];
  if(h>1)parts.push([x,y+h-1,w,1]);
  if(h>2){
   parts.push([x,y+1,1,h-2]);
   if(w>1)parts.push([x+w-1,y+1,1,h-2]);
  }
  return parts;
 }
 function value({radius,w,ink,channels,values,mask},x,y){
  if(Math.abs(x)>radius||Math.abs(y)>radius)return -1;
  const i=(y+radius)*w+x+radius;
  return ink[i]&channels?values[mask[i]]:-1;
 }
 // One output pixel per cell. Never sample the rescaled canvas or its overlays.
 function raster(source,colors,rect,edge,data){
  const {x,y,width,height}=rect;
  const parts=edge?strips(rect):[[x,y,width,height]];
  for(const [left,top,w,h] of parts){
   for(let row=top;row<top+h;row++){
    let i=((row-y)*width+left-x)*4;
    for(let col=left;col<left+w;col++,i+=4){
     const c=colors[value(source,col,row)];
     if(c==null)continue;
     data[i]=c>>16;data[i+1]=c>>8&255;data[i+2]=c&255;data[i+3]=255;
    }
   }
  }
 }
 function mount({view,brand,canvas,listen,read,draw,showRectangle,pause,signs,signPanel}){
  const toggle=document.createElement('button');
  toggle.type='button';toggle.dataset.rectangle='';
  toggle.title='Выделить прямоугольник по битам · Рамка толщиной 1 бит';
  toggle.setAttribute('aria-label','Выделить прямоугольник');
  const caption=window.HubButtonText.shortCaption;
  toggle.innerHTML='▭<span> '+caption('Выделить')+'</span>';
  brand.append(toggle);
  const hint=document.createElement('output');
  hint.className='fk-rect-hint';hint.hidden=true;canvas.parentElement.append(hint);
  const dock=document.createElement('div');
  dock.className='fk-rect';dock.hidden=true;
  dock.setAttribute('role','region');dock.setAttribute('aria-label','Выделенный прямоугольник');
  const button=(id,text,title)=>'<button type="button" class="gz-hx" data-r="'+id+'" title="'+title+'" aria-label="'+title+'"><span>'+caption(text)+'</span></button>';
  dock.innerHTML='<div class="fk-rect-bar"><b></b><span data-r="frame"></span>'+
   '<div class="fk-rect-coords">'+['X₁','Y₁','X₂','Y₂'].map(label=>'<label>'+label+'<input type="number" step="1" aria-label="'+label+'"></label>').join('')+'</div>'+
   button('again','Заново','Выделить другой прямоугольник')+
   button('edge','Граница','Оставить только периметр толщиной 1 бит')+
   '<div class="fk-rect-zoom">'+button('less','−','Уменьшить фрагмент')+button('fit','Вписать','Вписать фрагмент целиком')+
   button('one','1:1','Один пиксель на бит')+button('more','+','Увеличить фрагмент')+'</div>'+
   '<output></output>'+button('close','×','Убрать выделение · Esc')+'</div>'+
   '<div class="fk-rect-scroll"><canvas aria-label="Выделенные биты до поворота поля"></canvas></div>';
  view.append(dock);
  const by=id=>dock.querySelector('[data-r="'+id+'"]');
  const out=dock.querySelector('canvas'),scroll=out.parentElement,ctx=out.getContext('2d');
  const inputs=Array.from(dock.querySelectorAll('input')),info=dock.querySelector('output');
  let rect=null,drag=null,armed=false,edge=false,zoom=0,scale=1,lastSource,lastKey;
  const pressed=(button,on)=>button.setAttribute('aria-pressed',String(on));
  const size=r=>r.width+' × '+r.height;
  function fit(){
   if(!rect||dock.hidden||scroll.clientWidth<5||scroll.clientHeight<5)return;
   const {width,height}=rect;
   const dpr=window.devicePixelRatio||1;
   const max=Math.min((scroll.clientWidth-4)*dpr/width,(scroll.clientHeight-4)*dpr/height,40);
   scale=zoom||(max>=1?Math.floor(max):max);
   out.style.width=width*scale/dpr+'px';out.style.height=height*scale/dpr+'px';
   out.style.imageRendering=scale<1?'auto':'pixelated';
   pressed(by('fit'),!zoom);pressed(by('one'),zoom===1);
   by('less').disabled=scale<=1;by('more').disabled=scale>=40;
  }
  const observer=new ResizeObserver(fit);observer.observe(scroll);
  function arm(on){
   if(on&&canvas.classList.contains('fk-picking'))signs.escape();
   armed=on;drag=null;hint.hidden=!on;
   hint.textContent='Потяните от угла до угла · Рамка 1 бит · Esc отмена';
   pressed(toggle,on||!!rect);pressed(by('again'),on);
   canvas.classList.toggle('fk-selecting',on);
  }
  function commit(next){
   rect=next;arm(false);
   dock.hidden=!rect;view.classList.toggle('fk-has-rect',!!rect);
   lastSource=hover=null;info.textContent='';
   if(rect){
    const {x,y,width,height}=rect;
    [x,y,x+width-1,y+height-1].forEach((n,i)=>{inputs[i].value=n});
    dock.querySelector('b').textContent=size(rect);
    fit();
   }
   showRectangle(rect);
  }
  function restore(text){
   if(!text||!/^(-?\d{1,4},){3}-?\d{1,4}$/.test(text))return;
   const coords=text.split(',').map(Number);
   if(coords.every(n=>Math.abs(n)<=read().model.radius))commit(box(...coords));
  }
  function escape(){
   if(armed){arm(false);draw();return true}
   if(!rect)return false;
   commit(null);return true;
  }
  arm(false);pressed(by('edge'),false);
  listen(toggle,'click',()=>{if(!escape())arm(true)});
  listen(by('close'),'click',()=>commit(null));
  listen(by('again'),'click',()=>{arm(!armed);draw()});
  listen(by('edge'),'click',()=>{edge=!edge;pressed(by('edge'),edge);draw()});
  for(const [id,step] of [['less',-1],['more',1],['one',1],['fit',0]]){
   listen(by(id),'click',()=>{
    zoom=id==='one'||id==='fit'?step:Math.min(40,Math.max(1,Math.floor(scale)+step));
    fit();
   });
  }
  for(const input of inputs){
   listen(input,'keydown',e=>{if(e.key==='Enter')input.blur()});
   listen(input,'change',()=>{
    const {radius}=read().model;
    const n=input.valueAsNumber;
    if(!Number.isInteger(n)){commit(rect);return}
    input.value=Math.max(-radius,Math.min(radius,n));
    commit(box(...inputs.map(i=>i.valueAsNumber)));
   });
  }
  let hover;
  function showBit(){
   if(!hover)return;
   const [x,y]=hover;
   const v=value(read().model,x,y);
   info.textContent='X '+x+' · Y '+y+' · '+(v<0?'пусто':v?'1':'0');
  }
  listen(out,'pointermove',e=>{
   const bounds=out.getBoundingClientRect();
   const x=rect.x+Math.floor((e.clientX-bounds.left)*rect.width/bounds.width);
   const y=rect.y+Math.floor((e.clientY-bounds.top)*rect.height/bounds.height);
   hover=[x,y];showBit();
  });
  listen(out,'pointerleave',()=>{hover=null;info.textContent=''});
  // The sign sampler also captures the left pointer. Only one tool can own it.
  listen(signPanel,'click',e=>{if(armed&&e.target.closest('[data-s="pick"]'))escape()},true);
  function point(e){
   const {radius}=read().model,dpr=window.devicePixelRatio||1;
   const p=canvas.getContext('2d').getTransform().inverse().transformPoint({x:e.offsetX*dpr,y:e.offsetY*dpr});
   const cell=n=>Math.min(radius,Math.max(-radius,Math.floor(n+.5)));
   return [cell(p.x),cell(p.y)];
  }
  function move(e){
   const [x,y]=point(e);
   if(drag.x===x&&drag.y===y)return;
   drag.x=x;drag.y=y;drag.box=box(...drag.start,x,y);
   hint.textContent=size(drag.box)+' · X '+x+' · Y '+y;
   draw();
  }
  listen(canvas,'pointerdown',e=>{
   if(!armed||e.button||!e.isPrimary)return;
   e.stopImmediatePropagation();pause();canvas.setPointerCapture(e.pointerId);
   drag={id:e.pointerId,start:point(e)};move(e);
  },true);
  listen(canvas,'pointermove',e=>{
   if(drag?.id!==e.pointerId)return;
   e.stopImmediatePropagation();move(e);
  },true);
  listen(canvas,'pointerup',e=>{
   if(drag?.id!==e.pointerId)return;
   e.stopImmediatePropagation();move(e);
   zoom=0;commit(drag.box);
   scroll.scrollLeft=scroll.scrollTop=0;
  },true);
  for(const type of ['pointercancel','lostpointercapture']){
   listen(canvas,type,e=>{if(drag?.id===e.pointerId)escape()});
  }
  function paint(field,source,colors){
   if(view.classList.contains('fk-clean'))return;
   const r=drag?.box||rect;
   if(!r)return;
   field.save();field.fillStyle='#ffdf52';field.globalAlpha=.75;
   for(const [x,y,w,h] of strips(r))field.fillRect(x-.5,y-.5,w,h);
   field.restore();
   if(!rect||drag)return;
   const {k}=read(),key=[k,edge,...colors].join('/');
   if(source===lastSource&&lastKey===key)return;
   lastSource=source;lastKey=key;showBit();
   by('frame').textContent='Кадр '+k;
   const {width,height}=rect;
   if(out.width!==width)out.width=width;
   if(out.height!==height)out.height=height;
   const image=ctx.createImageData(width,height);
   raster(source,colors,rect,edge,image.data);
   ctx.putImageData(image,0,0);
  }
  return {paint,escape,restore,clean(){if(armed)arm(false)},destroy(){observer.disconnect()},
   get coordinates(){return rect&&[rect.x,rect.y,rect.x+rect.width-1,rect.y+rect.height-1].join(',')}
  };
 }
 return {box,strips,value,raster,mount};
})();
if(typeof module!=='undefined')module.exports=FourRectangle;
