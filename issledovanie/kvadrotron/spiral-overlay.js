// Editable poses in whole source cells. An angle changes the dimensions of the
// bounding box; its top-left corner stays fixed, including for an odd height.
const SpiralOverlay=(()=>{
 'use strict';
 function rotate(x,y,w,h,t){
  switch(t){
   case 1:return [h-1-y,x];
   case 2:return [w-1-x,h-1-y];
   case 3:return [y,w-1-x];
   default:return [x,y];
  }
 }
 const limit=1e7;
 const valid=n=>Number.isInteger(n)&&Math.abs(n)<=limit;
 const bound=n=>Math.min(limit,Math.max(-limit,n));
 function decode(text){
  const out=new Map();
  for(const item of (text||'').split('_',28)){
   const a=item.split(',').map(Number),[key,x,y,t,fade=35]=a;
   if((a.length===4||a.length===5)&&fade>=0&&fade<=100&&a.every(valid)&&key>=4&&key<32&&t>=0&&t<4)out.set(key,{x,y,t,fade});
  }
  return out;
 }
 const encode=poses=>Array.from(poses,([k,p])=>[k,p.x,p.y,p.t,p.fade].join(',')).join('_');
 function mount(panes,names,refresh){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  canvas.className='sp-triangle-sheet sp-overlay-sheet';
  canvas.tabIndex=0;
  canvas.setAttribute('aria-label','Конструктор наложений. Перетащите фигуру. Стрелки сдвигают на клетку, Shift и стрелки — на десять.');
  canvas.title='Тяните фигуру или фон · Колесо меняет масштаб · Стрелки двигают фигуру · Shift ускоряет';
  const panel=document.createElement('div');
  panel.id='sp-overlay-tools';panel.setAttribute('role','group');panel.setAttribute('aria-label','Наложение фигур');
  panel.innerHTML=`
   <label>Слой <select aria-label="Выбрать и поднять слой" title="Выберите даже полностью закрытую фигуру, чтобы поднять её наверх"></select></label>
   <div><button data-turn="3" title="Повернуть влево на 90°">↶ 90°</button><button data-turn="2" title="Повернуть на 180°">180°</button><button data-turn="1" title="Повернуть вправо на 90°">↷ 90°</button><output title="Угол выбранной фигуры"></output></div>
   <div><label>X <input type="number" step="1" aria-label="Сдвиг по X в клетках"></label>
   <label>Y <input type="number" step="1" aria-label="Сдвиг по Y в клетках"></label></div>
   <div><button data-key="ArrowLeft" title="Влево на клетку">←</button><button data-key="ArrowUp" title="Вверх на клетку">↑</button><button data-key="ArrowDown" title="Вниз на клетку">↓</button><button data-key="ArrowRight" title="Вправо на клетку">→</button></div>
   <label title="Прозрачность выбранного слоя">Прозрачность <input type="range" min="0" max="100" value="35"><output></output></label>
   <div><button data-act="undo" title="Отменить последнее действие · Ctrl+Z">↶ Назад</button><button data-act="one" title="Вернуть выбранную фигуру на место без поворота">На место</button><button data-act="all" title="Вернуть все фигуры, углы, прозрачность и масштаб">Сбросить всё</button></div>`;
  for(const b of panel.querySelectorAll('button'))b.type='button';
  panel.hidden=canvas.hidden=true;panes.append(panel,canvas);
  const select=panel.querySelector('select'),[dx,dy,fade]=panel.querySelectorAll('input');
  const [angle,percent]=panel.querySelectorAll('output'),undo=panel.querySelector('[data-act=undo]');
  const observer=new ResizeObserver(()=>{if(!canvas.hidden)refresh()});
  observer.observe(canvas);
  let poses=new Map(),active=4,pitch=0,center=null,box=null,drag=null;
  let layers=[],signature='',undoList=[],bounds=null;
  function load(params){
   poses=decode(params.get('layers'));
   active=Number(params.get('layer'))||4;
   const [u,x,y]=(params.get('layerView')||'').split(',').map(Number);
   pitch=u>0&&u<=96&&[x,y].every(n=>Math.abs(n)<=limit*2)?u:0;
   center=pitch?[x,y]:null;undoList=[];drag=null;
  }
  function remember(){
   const url=new URL(location.href);
   for(const [k,v] of Object.entries({layers:encode(poses),layer:active===4?'':String(active),
    layerView:center?[pitch,...center].join(','):''})){
    if(v)url.searchParams.set(k,v);else url.searchParams.delete(k);
   }
   if(location.href!==url.href)history.replaceState(history.state,'',url);
  }
  function snapshot(){
   return {data:encode(poses),active,pitch,center};
  }
  function push(before){
   undoList.push(before);
   if(undoList.length>80)undoList.shift();
  }
  function pose(key){return poses.get(key)||{x:0,y:0,t:0,fade:35}}
  function raise(key,next=pose(key)){
   active=key;poses.delete(key);poses.set(key,next);
  }
  function sync(){
   const p=pose(active),alpha=p.fade;
   select.value=String(active);
   for(const [input,v] of [[dx,p.x],[dy,p.y],[fade,alpha]]){
    if(document.activeElement!==input&&input.value!==String(v))input.value=v;
   }
   if(angle.value!==p.t*90+'°')angle.value=p.t*90+'°';
   if(percent.value!==alpha+'%')percent.value=alpha+'%';
   undo.disabled=!undoList.length;
  }
  function rect(layer){
   const {x,y,t}=pose(layer.key),{w,h}=layer;
   return {x:layer.x+x,y:layer.y+y,w:t%2?h:w,h:t%2?w:h,t};
  }
  function order(){
   const rank=new Map([...poses.keys()].map((k,i)=>[k,i+1]));
   return layers.slice().sort((a,b)=>(a.key===active?99:rank.get(a.key)||0)-(b.key===active?99:rank.get(b.key)||0));
  }
  function render(){
   if(!bounds||canvas.hidden)return;
   const {width:W,height:H}=canvas,{w,h}=bounds;
   const fit=Math.min(W/w,H/h),u=pitch||fit,[cx,cy]=center||[w/2,h/2];
   const x=Math.round(W/2-cx*u),y=Math.round(H/2-cy*u);
   box={W,H,x,y,fit,u};sync();
   ctx.clearRect(0,0,W,H);ctx.imageSmoothingEnabled=u<1;
   ctx.imageSmoothingQuality='high';
   const list=order();
   const font=Math.max(10,Math.round(12*devicePixelRatio));
   ctx.font='600 '+font+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
   for(const layer of list){
    const area=rect(layer);
    if(bounds.gap*u>=font+2){
     ctx.fillStyle=layer.key===active?'#ffdb75':layer.tint;
     ctx.fillText(layer.label,x+(area.x+area.w/2)*u,y+(area.y+area.h)*u+font*.65);
    }
   }
   for(const layer of list){
    const a=rect(layer),l=x+a.x*u,t=y+a.y*u,w=a.w*u,h=a.h*u;
    if(l+w<=0||t+h<=0||l>=W||t>=H)continue;
    ctx.save();
    ctx.translate(l,t);
    if(a.t===1)ctx.transform(0,1,-1,0,w,0);
    if(a.t===2)ctx.transform(-1,0,0,-1,w,h);
    if(a.t===3)ctx.transform(0,-1,1,0,0,h);
    ctx.globalAlpha=1-(layer.key===active?pose(active).fade:poses.get(layer.key)?.fade||0)/100;
    ctx.drawImage(layer.tile.canvas,0,0,layer.w*u,layer.h*u);
    ctx.restore();
   }
   const chosen=list.find(l=>l.key===active);
   if(chosen){
    const a=rect(chosen),l=x+a.x*u,t=y+a.y*u,w=a.w*u,h=a.h*u;
    const d=Math.min(11*devicePixelRatio,w/4,h/4);
    ctx.strokeStyle='#ffdb75';ctx.lineWidth=Math.max(1,1.5*devicePixelRatio);
    ctx.beginPath();
    for(const i of [0,1])for(const j of [0,1]){
     const x0=l+i*w,y0=t+j*h;
     ctx.moveTo(x0+(i?-d:d),y0);ctx.lineTo(x0,y0);ctx.lineTo(x0,y0+(j?-d:d));
    }
    ctx.stroke();
   }
  }
  function draw(fields,r,span=2*r){
   const size=canvas.getBoundingClientRect(),dpr=devicePixelRatio||1;
   const W=Math.max(1,Math.round(size.width*dpr)),H=Math.max(1,Math.round(size.height*dpr));
   if(canvas.width!==W)canvas.width=W;
   if(canvas.height!==H)canvas.height=H;
   const spacing=Math.max(3,Math.ceil(r/12)),gap=Math.max(6,Math.ceil(r/5));
   layers=[];let row=0;
   fields.forEach((f,id)=>{
    if(!id||!f||!r)return;
    f.triangles.tiles.forEach((tile,q)=>layers.push({key:id*4+q,label:names[id]+' '+'↑→↓←'[q],
     x:spacing+q*(span+spacing),y:spacing+row*(r+gap),w:span,h:r,tile,tint:f.tint}));
    row++;
   });
   bounds={w:4*span+5*spacing,h:row*(r+gap)+spacing,gap};
   if(!layers.length){
    ctx.clearRect(0,0,W,H);ctx.fillStyle='#b6cede';ctx.font='14px system-ui';
    ctx.textAlign='center';ctx.fillText('Выберите спираль от 3 × 3',W/2,H/2,W);
    bounds=box=null;return;
   }
   const next=layers.map(l=>l.key).join(',');
   if(signature!==next){
    signature=next;select.replaceChildren(...layers.map(l=>new Option(l.label,String(l.key))));
   }
   if(!layers.some(l=>l.key===active))active=layers[0]?.key||4;
   render();
  }
  function commit(){render();remember()}
  function edit(change){
   if(!layers.length)return;
   push(snapshot());raise(active,{...pose(active),...change});commit();
  }
  function restore(){
   const last=undoList.pop();if(!last)return;
   poses=decode(last.data);active=last.active;center=last.center;pitch=last.pitch;commit();
  }
  select.onchange=()=>{push(snapshot());raise(Number(select.value));commit();canvas.focus({preventScroll:true})};
  for(const b of panel.querySelectorAll('[data-turn]')){
   b.onclick=()=>edit({t:(pose(active).t+Number(b.dataset.turn))%4});
  }
  for(const [control,name] of [[dx,'x'],[dy,'y']]){
   control.onchange=()=>{
    if(valid(control.valueAsNumber))edit({[name]:control.valueAsNumber});
    control.value=String(pose(active)[name]);
   };
   control.onkeydown=e=>{if(e.key==='Enter')control.blur()};
  }
  let beforeFade=null;
  fade.oninput=()=>{
   beforeFade??=snapshot();raise(active,{...pose(active),fade:Number(fade.value)});render();
  };
  fade.onchange=()=>{if(beforeFade)push(beforeFade);beforeFade=null;commit()};
  undo.onclick=restore;
  panel.querySelector('[data-act=one]').onclick=()=>edit({x:0,y:0,t:0,fade:35});
  panel.querySelector('[data-act=all]').onclick=()=>{
   push(snapshot());poses.clear();active=layers[0]?.key||4;pitch=0;center=null;commit();
  };
  const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
  function nudge(key,step){
   const [a,b]=directions[key],p=pose(active);
   edit({x:bound(p.x+a*step),y:bound(p.y+b*step)});
  }
  for(const b of panel.querySelectorAll('[data-key]'))b.onclick=e=>nudge(b.dataset.key,e.shiftKey?10:1);
  function keydown(e){
   if(canvas.hidden||e.altKey)return false;
   if((e.ctrlKey||e.metaKey)&&e.code==='KeyZ')restore();
   else if(!e.ctrlKey&&!e.metaKey&&Object.hasOwn(directions,e.key))nudge(e.key,e.shiftKey?10:1);
   else return false;
   e.preventDefault();return true;
  }
  function point(e){
   const rect=canvas.getBoundingClientRect();
   return [(e.clientX-rect.left)*canvas.width/rect.width,(e.clientY-rect.top)*canvas.height/rect.height];
  }
  function hit(px,py){
   const x=Math.floor((px-box.x)/box.u),y=Math.floor((py-box.y)/box.u);
   for(const layer of order().reverse()){
    const a=rect(layer),i=x-a.x,j=y-a.y;
    if(i<0||j<0||i>=a.w||j>=a.h)continue;
    const [tx,ty]=rotate(i,j,a.w,a.h,(4-a.t)%4);
    const {pixels,canvas:c}=layer.tile,sx=c.width/layer.w,sy=c.height/layer.h;
    for(let k=0;k<sy;k++)for(let l=0;l<sx;l++){
     if(pixels[(ty*sy+k)*c.width+tx*sx+l])return layer.key;
    }
   }
   return null;
  }
  function reset(integer=false){
   if(!box)return;
   if(integer){
    pitch=Math.max(1,Math.min(96,Math.floor(box.fit)));
    center=[(box.W/2-box.x)/box.u,(box.H/2-box.y)/box.u];
   }else{
    const areas=layers.map(rect);
    const l=Math.min(0,...areas.map(a=>a.x)),t=Math.min(0,...areas.map(a=>a.y));
    const r=Math.max(bounds.w,...areas.map(a=>a.x+a.w)),b=Math.max(bounds.h,...areas.map(a=>a.y+a.h));
    const fit=Math.min(box.W/(r-l),box.H/(b-t));
    pitch=fit<box.fit?fit:0;center=pitch?[(r+l)/2,(b+t)/2]:null;
   }
   commit();refresh();
  }
  function zoom(delta,at){
   if(!box||!delta)return;
   const {W,H,u,x,y,fit}=box,[px,py]=at||[W/2,H/2];
   const next=delta>0?(u<1?Math.min(1,u*1.5):Math.floor(u)+1):(u<=1?u/1.5:Math.ceil(u)-1);
   pitch=Math.min(96,Math.max(Math.min(.125,fit,u),next));
   center=[(px-x)/u+(W/2-px)/pitch,(py-y)/u+(H/2-py)/pitch];
   commit();refresh();
  }
  canvas.addEventListener('wheel',e=>{
   e.preventDefault();if(!drag)zoom(-e.deltaY,point(e));
  },{passive:false});
  canvas.onpointerdown=e=>{
   if(!box||drag||e.button>1)return;
   e.preventDefault();
   const [px,py]=point(e),key=e.button===1||e.altKey?null:hit(px,py);
   canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
   drag={key,px,py,pose:pose(key),box,id:e.pointerId,before:snapshot()};
   if(key!==null){raise(key);render()}
  };
  canvas.onpointermove=e=>{
   if(!box)return;
   const [px,py]=point(e);
   if(!drag){canvas.style.cursor=hit(px,py)===null?'grab':'move';return}
   if(drag.id!==e.pointerId)return;
   const {key,pose:p,box:b}=drag;
   const sx=(px-drag.px)/b.u,sy=(py-drag.py)/b.u;
   if(key===null){
    pitch=b.u;center=[(b.W/2-b.x)/b.u-sx,(b.H/2-b.y)/b.u-sy];
   }else raise(key,{...p,x:bound(p.x+Math.round(sx)),y:bound(p.y+Math.round(sy))});
   render();
  };
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
   if(drag?.id!==e.pointerId)return;
   if(drag.key!==null&&(drag.before.active!==active||drag.before.data!==encode(poses)))push(drag.before);
   drag=null;commit();
  };
  function show(on){
   panel.hidden=canvas.hidden=!on;
   panes.classList.toggle('sp-overlay',on);drag=null;
  }
  return {canvas,ctx,draw,load,show,zoom,reset,keydown,get box(){return box},get pitch(){return pitch}};
 }
 return {mount,rotate,decode,encode};
})();
if(typeof module!=='undefined')module.exports=SpiralOverlay;
