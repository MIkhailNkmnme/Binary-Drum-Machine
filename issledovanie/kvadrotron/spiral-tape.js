// One history row, with adjacent copies in the same cell grid.
const SpiralTapeField=(()=>{
 'use strict';
 function mount(){
  const dialog=document.createElement('dialog');
  dialog.id='sp-tape-field';dialog.setAttribute('aria-label','Поле одной ленты');
  dialog.innerHTML=`<div class="tape-bar">
   <button data-close>← К рядам</button><strong></strong>
   <div>Сверху <button data-side="top" data-copy="mirror">↕ Зеркало</button><button data-side="top" data-copy="turn">↻ 180°</button></div>
   <div>Снизу <button data-side="bottom" data-copy="mirror">↕ Зеркало</button><button data-side="bottom" data-copy="turn">↻ 180°</button></div>
   <div><button data-reset>Без копий</button><button data-zoom="out" aria-label="Уменьшить">−</button>
   <button data-zoom="one">1:1</button><button data-zoom="in" aria-label="Увеличить">+</button><button data-zoom="fit">Вписать</button></div>
   <output></output></div><canvas aria-label="Лента и копии. Тяните поле мышью, колесо меняет масштаб"></canvas>`;
  document.body.append(dialog);
  const canvas=dialog.querySelector('canvas'),ctx=canvas.getContext('2d'),surface={canvas,ctx};
  const buttons=dialog.querySelectorAll('[data-copy]'),info=dialog.querySelector('output');
  let data,top='',bottom='',pitch=0,cx=0,cy=0,drag=null,box;
  function remember(){
   const url=new URL(location.href);
   if(dialog.open)url.searchParams.set('tapeField',[data.key,top,bottom].join('.'));
   else url.searchParams.delete('tapeField');
   history.replaceState(history.state,'',url);
  }
  function draw(){
   if(!dialog.open||!data)return;
   const dpr=window.devicePixelRatio||1;
   const W=Math.max(1,Math.round(canvas.clientWidth*dpr)),H=Math.max(1,Math.round(canvas.clientHeight*dpr));
   if(canvas.width!==W)canvas.width=W;
   if(canvas.height!==H)canvas.height=H;
   const {width,height,paint}=data,count=1+Number(!!top)+Number(!!bottom);
   const fit=Math.min(W/width,H/(count*height)),u=pitch||fit;
   const left=Math.round(Math.max(Math.min(W-width*u,0),Math.min(0,W/2-cx*u)));
   const x=width*u<=W?Math.round((W-width*u)/2):left;
   const upper=top?height:0,lower=bottom?2*height:height;
   const y=Math.round(count*height*u<=H?(H+(upper-lower)*u)/2:
    Math.max(H-lower*u,Math.min(upper*u,H/2-cy*u)));
   box={x,y,W,H,u,fit,dpr};
   ctx.clearRect(0,0,W,H);
   function render(j,kind){
    const py=y+j*height*u;
    if(py>=H||py+height*u<=0)return;
    const reverse=kind==='turn',flip=!!kind;
    ctx.save();
    // Mirror about the outside of the first/last cell, without repeating
    // or skipping a column at the ends of an off-screen, rotated ribbon.
    ctx.setTransform(reverse?-1:1,0,0,flip?-1:1,reverse?W:0,flip?H:0);
    paint({surface,W,H,u,x:reverse?W-x-width*u:x,y:flip?H-py-height*u:py});
    ctx.restore();
   }
   if(top)render(-1,top);
   render(0,'');
   if(bottom)render(1,bottom);
   for(const b of buttons)b.setAttribute('aria-pressed',String((b.dataset.side==='top'?top:bottom)===b.dataset.copy));
   info.textContent=width+' × '+height+(count>1?' · '+count+' ленты':'')+' · '+Number(u.toFixed(3))+'×';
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
  for(const b of buttons)b.onclick=()=>{
   const value=b.dataset.copy;center();
   if(b.dataset.side==='top')top=top===value?'':value;
   else bottom=bottom===value?'':value;
   remember();draw();
  };
  dialog.querySelector('[data-reset]').onclick=()=>{top=bottom='';cy=data.height/2;remember();draw()};
  for(const b of dialog.querySelectorAll('[data-zoom]'))b.onclick=()=>zoom(b.dataset.zoom);
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  dialog.onclose=()=>{remember();drag=data=box=null;canvas.width=canvas.height=1};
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
   data=item;cx=0;cy=item.height/2;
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
 return {mount};
})();
