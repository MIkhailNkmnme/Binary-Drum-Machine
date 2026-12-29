// The main Rhomb canvas uses a rectangular, mutable bit plane. Keep an
// immutable frame for the shared search and project only at paint time.
window.RhombEnclosures=(()=>{
 "use strict";
 const colors={area0:'#ffae38',area1:'#fb65d2',cut:'#ffffff',wall:'#165f65',edge:'#50cfc9',focus:'#ffffff'};
 const tones=[colors.area0,colors.area1];
 function cellAt(scene,x,y){
  const {origin,scale,square,field:{W,H}}=scene;
  const u=(x-scene.x)/scale,v=(y-scene.y)/scale;
  const c=Math.floor((square?(u-v)*Math.SQRT1_2:u)+origin);
  const r=Math.floor(square?(u+v)*Math.SQRT1_2:v);
  return c>=0&&c<W&&r>=0&&r<H?r*W+c:-1;
 }
 function plane(scene){
  const {field:{val,W,H},origin,rowOrigin}=scene;
  return {bits:val.slice(),w:W,h:H,originX:origin,originY:rowOrigin};
 }
 function matches(snapshot,scene){
  const {field:{val,W,H},origin,rowOrigin}=scene;
  if(snapshot.w!==W||snapshot.h!==H||snapshot.originX!==origin||snapshot.originY!==rowOrigin)return false;
  // Same-frame edits (including erasure) need a new scan too.
  for(let i=0;i<val.length;i++)if(val[i]!==snapshot.bits[i])return false;
  return true;
 }
 function wallImage(boundary,w,h){
  const layer=document.createElement('canvas');
  layer.width=w;layer.height=h;
  const ctx=layer.getContext('2d'),image=ctx.createImageData(w,h);
  const palette=['',colors.wall,colors.edge,tones[boundary.bit],colors.focus].map(c=>parseInt(c.slice(1),16));
  for(let i=0;i<boundary.ink.length;i++){
   const index=boundary.ink[i];
   if(!index)continue;
   const rgb=palette[index],p=4*i;
   image.data[p]=rgb>>16;image.data[p+1]=rgb>>8&255;image.data[p+2]=rgb&255;image.data[p+3]=255;
  }
  ctx.putImageData(image,0,0);
  return layer;
 }
 function mount({root,anchor,canvas,redraw,focus}){
  const group=document.createElement('div');
  group.id='romb-enclosure-group';
  group.className='romb-control-group romb-view-group';
  group.dataset.rombGroup='enclosures';
  group.setAttribute('role','group');
  group.setAttribute('aria-label','Окружения · Замкнутые области текущего кадра');
  group.innerHTML='<div class="romb-group-title" data-icon="◇">Окружения</div>'+
   '<button type="button" id="romb-enclosures" class="gz-hx" aria-haspopup="dialog" aria-expanded="false" aria-pressed="false">'+
   '<span class="gz-ic" aria-hidden="true">◇</span><span class="gz-nm">Окружения</span></button>';
  anchor.after(group);
  const toggle=group.querySelector('button');
  const view=document.createElement('div');
  view.id='romb-enclosure-window';
  view.style.cssText='position:fixed;inset:0;pointer-events:none;z-index:10020';
  root.append(view);
  let scene,model,snapshot,focused=false;
  const empty={bits:new Int8Array(0),w:0,h:0};
  const areas=mountFourEnclosures({
   view,toggle,canvas,draw:redraw,scheme:colors,appName:'Ромб-2',prefix:'romb-',
   positionKey:'romb-2.enclosures.position',stylesheet:'../issledovanie/kvadrotron/spiral-enclosures.css?v=249',
   listen:(node,event,fn)=>node.addEventListener(event,fn),
   plane(source){return snapshot=source?plane(source):empty},
   pickCell(event){
    if(!scene||canvas.hasAttribute('data-mask-edit'))return -1;
    const r=canvas.getBoundingClientRect();
    return cellAt(scene,(event.clientX-r.left)*canvas.width/r.width,(event.clientY-r.top)*canvas.height/r.height);
   },
   reveal(points,controls){
    if(!scene)return;
    focused=true;
    focus(points,scene,controls.find(el=>el.id==='sp-surround')?.getBoundingClientRect());
   }
  });
  areas.setPalette();
  window.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&!e.defaultPrevented&&!document.querySelector('dialog[open]')&&areas.escape()){
    e.preventDefault();e.stopPropagation();
   }
  },true);
  function paint(ctx,next,step,caption,target){
   view.hidden=root.classList.contains('romb-zen')&&!root.classList.contains('romb-zen-controls');
   scene=next;
   if(!scene){
    focused=false;model=null;snapshot=null;
    areas.read(null,step,target==null?'Откройте основное поле':'Переход к кадру '+target);
    return;
   }
   if(!model||model.frame!==scene.frame||model.field.val!==scene.field.val||snapshot&&!matches(snapshot,scene)){
    model=scene;
    snapshot=null;
   }
   const {result,boundary,isolated}=areas.read(model,step,caption);
   if(!boundary)focused=false;
   if(!result){snapshot=null;return}
   const {w,h,bits}=snapshot,{scale:u,origin,square,x,y}=scene;
   ctx.save();
   if(isolated)ctx.clearRect(0,0,canvas.width,canvas.height);
   ctx.translate(x,y);
   if(square)ctx.rotate(-Math.PI/4);
   ctx.translate(-origin*u,0);
   if(boundary){
    boundary.image??=wallImage(boundary,w,h);
    ctx.imageSmoothingEnabled=u<1;
    ctx.drawImage(boundary.image,0,0,w*u,h*u);
   }else{
    SpiralEnclosures.paint({ctx,u,x:0,y:0,W:w*u,H:h*u},result,null,tones,colors.cut);
   }
   if(isolated&&u>=9){
    ctx.font='bold '+Math.floor(u*.7)+'px monospace';ctx.textAlign='center';ctx.textBaseline='middle';
    const inverse=ctx.getTransform().inverse();
    const box=[[0,0],[0,canvas.height],[canvas.width,0],[canvas.width,canvas.height]].map(([x,y])=>inverse.transformPoint({x,y}));
    const xs=box.map(p=>p.x/u),ys=box.map(p=>p.y/u);
    const left=Math.max(0,Math.floor(Math.min(...xs))),right=Math.min(w,Math.ceil(Math.max(...xs)));
    const top=Math.max(0,Math.floor(Math.min(...ys))),bottom=Math.min(h,Math.ceil(Math.max(...ys)));
    const mask=boundary?.ink;
    if(!mask&&!result.found){
     result.found=new Uint8Array(bits.length);
     for(const i of result.points)result.found[i]=1;
    }
    for(let r=top;r<bottom;r++)for(let c=left;c<right;c++){
     const i=r*w+c;
     if(!(mask||result.found)[i])continue;
     ctx.fillStyle=mask&&mask[i]>1?'#081723':'#fff';
     ctx.fillText(String(bits[i]),(c+.5)*u,(r+.5)*u);
    }
   }
   ctx.restore();
  }
  return {paint,get focused(){return focused}};
 }
 return {mount,plane,cellAt,matches};
})();
