'use strict';
// Follow only the exterior perimeter of a four-connected finding, with
// the finding on the right. The first scanned cell has an exposed top.
// Opposite bits on islands inside the finding do not form its outer wall.
function fourOuterRim(values,w,first,visit){
 const side=[-w,1,w,-1],bit=values[first];
 let p=first,d=0;
 do{
  const front=side[(d+1)&3],out=side[d];
  if(visit(p+out)===false)return false;
  if(values[p+front]!==bit)d=(d+1)&3;
  else if(values[p+front+out]===bit){p+=front+out;d=(d+3)&3}
  else p+=front;
 }while(p!==first||d!==0);
 return true;
}
function fourEnclosureBoundary({bits,w},{points,regions},index){
 const current=regions[index],bit=current.bit,opposite=1-bit;
 const ink=new Uint8Array(bits.length),queue=new Int32Array(bits.length);
 const side=[-w,1,w,-1];
 let cells=0,parts=0,open=false,minX=w,minY=bits.length/w,maxX=0,maxY=0;
 function flood(seed){
  if(ink[seed])return;
  parts++;
  let next=cells;
  ink[seed]=1;queue[cells++]=seed;
  while(next<cells){
   const p=queue[next++],x=p%w,y=Math.floor(p/w);
   minX=Math.min(minX,x);maxX=Math.max(maxX,x);
   minY=Math.min(minY,y);maxY=Math.max(maxY,y);
   for(const step of side){
    const q=p+step;
    if(q<0||q>=bits.length||(step===1&&x===w-1)||(step===-1&&x===0)||bits[q]<0){
     open=true;ink[p]=2;
    }else if(bits[q]!==opposite)ink[p]=2;
    else if(!ink[q]){ink[q]=1;queue[cells++]=q}
   }
  }
 }
 fourOuterRim(bits,w,points[current.start],flood);
 let others=0,otherCells=0;
 for(const region of regions){
  if(region.bit!==bit)continue;
  if(region!==current){
   if(!fourOuterRim(bits,w,points[region.start],p=>ink[p]===1||ink[p]===2))continue;
   others++;otherCells+=region.end-region.start;
  }
  for(let j=region.start;j<region.end;j++)ink[points[j]]=region===current?4:3;
 }
 return {ink,cells,parts,open,minX,maxX,minY,maxY,others,otherCells,bit,size:current.end-current.start};
}

// The Spiral controls move as one DOM subtree, including when undocked.
// A shadow root isolates their IDs from the Spiral dialog in Kvatroskop.
function mountFourEnclosures({view,toggle,listen,draw,canvas,reveal,scheme,
 appName='Квадроромб',prefix='four-',stylesheet='spiral-enclosures.css?v=303',
 plane=model=>FourSigns.plane(model),pickCell,positionKey='kvadrotron:four:enclosures:position'}){
 const key=name=>prefix+name;
 const host=document.createElement('div');
 host.className='fk-areas';
 const root=host.attachShadow({mode:'open'});
 root.innerHTML=`
  <link rel="stylesheet" href="${stylesheet}">
  <style>
   #spiral{position:absolute;inset:0;--rail-left:0px;--rail-right:0px;--rail-bottom:0px;--sp-top:0px}
   #sp-surround{pointer-events:auto}
  </style>
  <div id="spiral"><div id="sp-surround" role="dialog" aria-label="Окружения · ${appName}" hidden></div></div>`;
 view.append(host);
 const params=new URLSearchParams(location.search);
 const tones=[],colors=[];
 function setPalette(){
  tones[0]=scheme.area0;tones[1]=scheme.area1;
  ['sp-zero-in-one','sp-one-in-zero'].forEach((id,i)=>{
   colors[i]=parseInt(tones[i].slice(1),16);
   const b=areas.panel.querySelector('#'+id);
   b.style.setProperty('--area-ink',tones[i]);
   b.style.setProperty('--area-text',FieldPalette.dark(tones[i])?'#fff':'#081723');
  });
  if(boundary?.view)boundary.view.colors=boundaryColors(boundary.bit);
 }
 function boundaryColors(bit){
  const rgb=c=>parseInt(c.slice(1),16);
  return [null,rgb(scheme.wall),rgb(scheme.edge),colors[bit],rgb(scheme.focus)];
 }
 // The button travels with the panel into its detached window.
 const row=document.createElement('div');
 row.className='sp-area-row';row.hidden=true;
 row.innerHTML=`
  <button type="button" id="sp-area-wall" title="Показать окружающий участок до его края">Граница</button>
  <button type="button" id="sp-area-prev" aria-label="Предыдущая находка">‹</button>
  <span id="sp-area-index"></span>
  <button type="button" id="sp-area-next" aria-label="Следующая находка">›</button>
  <button type="button" id="sp-area-fit" title="Вписать окружающий участок целиком">Показать</button>`;
 const detail=document.createElement('output');
 detail.style.cssText='white-space:pre-line;text-align:center;font-size:12px;line-height:1.5';
 detail.hidden=true;
 const control=id=>row.querySelector('#sp-area-'+id);
 const wall=control('wall'),back=control('prev'),forward=control('next'),fit=control('fit'),label=control('index');
 const initial=Number(params.get(key('wall')));
 let focus=Number.isSafeInteger(initial)&&initial>0?initial-1:-1;
 let latest=null,field=null,boundary=null;
 const bitLabel=bit=>bit?'единицы':'нули';
 function syncBoundary(){
  const n=latest?.regions.length||0;
  row.hidden=!latest;
  wall.setAttribute('aria-pressed',String(focus>=0));
  back.disabled=forward.disabled=fit.disabled=!n;
  wall.disabled=!n&&focus<0;
  label.textContent=focus<0?'Нажмите на находку':n?(focus+1)+' / '+n:'Нет находок';
  detail.hidden=!boundary;
  if(!boundary)return;
  const x0=field.originX??(field.w-1)/2,y0=field.originY??x0,b=boundary;
  detail.textContent='Выбрано '+b.bit+' · '+b.size+' кл.   Ещё '+(b.bit?'единиц':'нулей')+' по фильтру · '+b.otherCells+' в '+b.others+' обл.\n'+
   'Окружающие '+(b.bit?'нули':'единицы')+' · '+b.cells+' кл. · '+(b.parts>1?'участков '+b.parts+' · ':'')+(b.open?'до пустоты':'снаружи только '+bitLabel(b.bit))+'\n'+
   'X '+(b.minX-x0)+'…'+(b.maxX-x0)+'   Y '+(b.minY-y0)+'…'+(b.maxY-y0)+'   ·   белым выбранная область';
 }
 function select(index,zoom=false){
  initialFit=false;focus=index;
  boundary=null;
  const url=new URL(location.href);
  if(index>=0)url.searchParams.set(key('wall'),String(index+1));else url.searchParams.delete(key('wall'));
  history.replaceState(history.state,'',url);
  syncOnly(!only.disabled);
  resolveBoundary();syncBoundary();draw();
  if(zoom&&boundary){
   const {minX,maxX,minY,maxY}=boundary;
   const controls=Array.from(view.querySelectorAll('.fk-brand,.fk-player,.fk-group,.fk-body,.fk-signs,.sp-zoom,.fk-area-toggle,.fk-find-toggle,.fk-sign-toggle,.fk-assembly-toggle'));
   if(!areas.panel.hasAttribute('data-detached'))controls.push(areas.panel);
   reveal([[minX,minY],[maxX,minY],[maxX,maxY],[minX,maxY]],controls);
  }
 }
 wall.onclick=()=>select(focus<0?0:-1,focus<0);
 back.onclick=()=>select(focus<0?latest.regions.length-1:(focus+latest.regions.length-1)%latest.regions.length,true);
 forward.onclick=()=>select((focus+1)%latest.regions.length,true);
 fit.onclick=()=>select(Math.max(0,focus),true);
 // A click on a found cell, never a pan or a rectangle selection.
 let down=null;
 listen(canvas,'pointerdown',e=>{
  down=e.button===0&&!canvas.classList.contains('fk-picking')?[e.clientX,e.clientY]:null;
 });
 listen(canvas,'pointerup',e=>{
  if(!down||e.clientX!==down[0]||e.clientY!==down[1]||areas.panel.hidden||!latest?.regions.length)return;
  const i=pickCell?pickCell(e):fourCell(e);
  if(i<0||i>=field.bits.length)return;
  if(boundary&&boundary.ink[i]<3)return;
  const j=latest.points.indexOf(i);
  if(j>=0)select(latest.regions.findIndex(r=>r.start<=j&&j<r.end));
 });
 function fourCell(e){
  const box=canvas.getBoundingClientRect();
  const p=canvas.getContext('2d').getTransform().inverse().transformPoint({
   x:(e.clientX-box.left)*canvas.width/box.width,y:(e.clientY-box.top)*canvas.height/box.height
  });
  const w=latest.width,x=Math.floor(p.x+w/2),y=Math.floor(p.y+w/2);
  return x<0||x>=w||y<0||y>=w?-1:y*w+x;
 }
 const only=document.createElement('button');
 only.type='button';only.id='sp-area-only';only.textContent='Только находки';
 let isolated=params.get(key('only'))==='1';
 function syncOnly(active){
  only.disabled=!active;
  only.style.opacity=active?'1':'.55';
  only.title=active?'Скрыть всё, кроме клеток найденных окружений':'Сначала включите «0 в 1» или «1 в 0»';
  only.setAttribute('aria-pressed',String(isolated&&focus<0));
 }
 function setOnly(on){
  isolated=on;
  const url=new URL(location.href);
  if(on)url.searchParams.set(key('only'),'1');else url.searchParams.delete(key('only'));
  history.replaceState(history.state,'',url);
 }
 only.onclick=()=>{
  setOnly(focus>=0||!isolated);
  if(focus>=0)select(-1);
  else{syncOnly(true);draw()}
 };
 const areas=SpiralEnclosures.mount(root.getElementById('spiral'),model=>{
  // Same binary projection as the sign finder. An absent bit stays -1.
  field=plane(model);
  const {bits,w}=field;
  return {values:bits,width:w,height:field.h??w};
 },draw,{
  appName,prefix,windowHeight:362,dockText:'↙ В '+appName,
  positionKey,home:view.clientWidth<900?[.5,1]:[1,.72],
  onVisibility(open){
   const url=new URL(location.href);
   if(open)url.searchParams.set(key('areas'),'1');else url.searchParams.delete(key('areas'));
   if(url.href!==location.href)history.replaceState(history.state,'',url);
  },
  notify(open,mask){
   if(!mask&&isolated)setOnly(false);
   if(!mask&&focus>=0){
    focus=-1;
    const url=new URL(location.href);
    url.searchParams.delete(key('wall'));history.replaceState(history.state,'',url);
   }
   syncOnly(!!mask);
   toggle.setAttribute('aria-expanded',String(open));
   toggle.classList.toggle('on',!!mask);
   if(pickCell)toggle.setAttribute('aria-pressed',String(!!mask));
   toggle.title='Окружения по всему полю · '+(['выкл','0 в 1','1 в 0','оба режима'][mask])+(pickCell?'':' · Перетащите для перемещения');
  }
 });
 areas.panel.querySelector('#sp-area-open').before(only);
 areas.panel.append(row,detail);
 areas.load(params);
 if(params.get(key('areas'))==='1')areas.show();
 // A seek in Rhomb can display several intermediate frames before
 // the requested one exists. Wait for a resolved, nonempty boundary.
 let initialFit=focus>=0;
 function fitOnLoad(){
  if(!initialFit||!boundary)return;
  initialFit=false;
  const sheet=root.querySelector('link');
  const showInitial=()=>requestAnimationFrame(()=>{
   if(host.isConnected&&boundary&&focus===Math.min(initial-1,latest.regions.length-1))select(focus,true);
  });
  if(sheet.sheet)showInitial();
  else sheet.addEventListener('load',showInitial,{once:true});
 }
 listen(toggle,'click',()=>{if(!toggle.dataset.dragged)areas.toggle()});
 function scan(model,step,caption){
  const result=areas.single(model,step,caption||({5:'A ⊕ C',10:'B ⊕ D',15:'XOR 4'})[model.xor]||'ИЛИ');
  if(latest!==result){
   latest=result;boundary=null;
   if(!result)field=null;
   if(result?.regions.length)focus=Math.min(focus,result.regions.length-1);
   syncBoundary();
  }
  return result;
 }
 function resolveBoundary(){
  if(focus>=0&&latest?.regions.length&&!boundary){
   boundary=fourEnclosureBoundary(field,latest,focus);
   syncBoundary();
  }
 }
 function read(model,step,caption){
  const result=scan(model,step,caption);
  resolveBoundary();fitOnLoad();
  return {result,boundary,isolated:isolated||focus>=0};
 }
 function projection(model,step){
  if(!isolated&&focus<0)return;
  const {result}=read(model,step);
  if(!result)return;
  if(boundary){
   const {ink,bit}=boundary;
   boundary.view??={...model,ink,mask:ink,channels:7,values:[0,1,2,3,4],
    colors:boundaryColors(bit)};
   return boundary.view;
  }
  if(!result.projection){
   // Only replace the occupancy plane. Zeroes stay occupied, and every
   // positive layer count corresponds to a 1 in the binary scan.
   const ink=new Uint8Array(model.ink.length);
   for(const i of result.points)ink[i]=1;
   result.projection={...model,ink,channels:1,values:model.values.map(n=>Number(n>0))};
  }
  return result.projection;
 }
 function paint(ctx,model,step){
  const result=scan(model,step);
  if(!result?.regions.length)return;
  // Keep the same camera as the bits. Spiral paints in backing pixels
  // from the top-left corner of the visible rectangle, before rotation.
  const m=ctx.getTransform(),u=Math.hypot(m.a,m.b),{width,height}=ctx.canvas;
  if(!u||!width||!height)return;
  const inv=m.inverse(),corners=[[0,0],[width,0],[width,height],[0,height]].map(([x,y])=>inv.transformPoint({x,y}));
  const xs=corners.map(p=>p.x),ys=corners.map(p=>p.y);
  const l=Math.min(...xs),t=Math.min(...ys);
  ctx.save();
  ctx.translate(l,t);ctx.scale(1/u,1/u);
  SpiralEnclosures.paint({ctx,u,x:(-model.w/2-l)*u,y:(-model.w/2-t)*u,
   W:(Math.max(...xs)-l)*u,H:(Math.max(...ys)-t)*u},result,null,tones,scheme.cut);
  ctx.restore();
 }
 return {paint,projection,read,colors,setPalette,reset:areas.reset,escape:areas.escape,destroy:areas.destroy};
}
