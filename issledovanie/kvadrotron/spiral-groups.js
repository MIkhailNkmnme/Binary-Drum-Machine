// The same dual-pin headers as Romb-2, with an independent layout for Spiral.
function mountSpiralGroups(dialog,enclosures){
 'use strict';
 const q=selector=>dialog.querySelector(selector),all=selector=>[...dialog.querySelectorAll(selector)];
 const header=q('header'),view=q('.sp-view'),search=q('#sp-find'),toggle=q('#sp-find-toggle');
 const nav=document.createElement('div'),home=document.createElement('button');
 nav.id='sp-groups';nav.setAttribute('role','navigation');nav.setAttribute('aria-label','Группы Спирали');
 header.insertBefore(nav,toggle);
 const detached=()=>search.ownerDocument!==document;
 const storageKey='kvadrotron:spiral:groups:v1';
 let state={},layer=5,drag=null;
 try{state=JSON.parse(localStorage.getItem(storageKey))||{}}catch{}
 const save=()=>{try{localStorage.setItem(storageKey,JSON.stringify(state))}catch{}};
 const groups=[];
 const single=q('#sp-single');
 let topStrips=[];
 const clamp=(x,n)=>Math.max(0,Math.min(n,x));
 const bounds=()=>[Math.max(0,dialog.clientWidth-120),Math.max(0,dialog.clientHeight-24)];
 function place(g){
  if(!g.state.pos){g.box.removeAttribute('data-free');g.box.style.left=g.box.style.top=''}
  else{
   const [w,h]=bounds();
   g.box.dataset.free='';
   const x=clamp(g.state.pos[0],w);
   const minY=Math.max(0,...topStrips.filter(r=>x<r.right&&x+120>r.left).map(r=>r.bottom+2));
   g.box.style.left=x+'px';
   g.box.style.top=clamp(Math.max(minY,g.state.pos[1]),h)+'px';
  }
  if(g.find||g.area||!g.open||!dialog.open)return;
  const r=g.ui.head.getBoundingClientRect(),below=dialog.clientHeight-r.bottom;
  const above=g.body.scrollHeight>below&&r.top>below;
  g.box.toggleAttribute('data-above',above);
  g.body.style.maxHeight=Math.max(24,above?r.top:below)+'px';
 }
 function sync(g){
  if(g.find){
   g.open=!search.hidden&&!detached();
   g.ui.title.textContent=(detached()?'поиск ↗':'поиск')+(toggle.dataset.total?' '+toggle.dataset.total:'');
   g.box.classList.toggle('active',toggle.classList.contains('on'));
  }else if(g.area){
   const detached=g.body.hasAttribute('data-detached');
   g.open=!g.body.hidden&&!detached;
   g.ui.title.textContent=detached?'окружения ↗':'окружения';
   g.box.classList.toggle('active',g.body.hasAttribute('data-highlighted'));
  }else g.body.hidden=!g.open;
  g.ui.sync({open:g.open,pinned:!!g.state.pin});
  g.box.classList.toggle('expanded',g.open);
  place(g);
 }
 function closeLoose(except){
  for(const g of groups){
   if(g===except||g.state.pin||!g.open)continue;
   if(g.find){
    if(except&&!search.hidden)toggle.click();
    continue;
   }
   if(g.area){
    if(except)enclosures.close();
    continue;
   }
   g.open=false;sync(g);
  }
 }
 function choose(g,open){
  if(open){closeLoose(g);g.box.style.zIndex=++layer}
  if(g.find){if(detached()||open===search.hidden)toggle.click()}
  else if(g.area){if(open)enclosures.show();else enclosures.close()}
  else g.open=open;
  g.state.open=open;sync(g);save();
 }
 function pin(g,enabled){
  g.state.pin=enabled;choose(g,enabled||g.open);
 }
 function group(id,title,color,items){
  const slot=document.createElement('div'),box=document.createElement('div');
  const find=id==='find',area=id==='areas';
  const body=find?search:area?enclosures.panel:document.createElement('div');
  const prefs=state[id]??={};
  const g={id,slot,box,body,find,area,state:prefs,open:!!(prefs.open&&prefs.pin)};
  const ui=g.ui=ZerkGroupHeader.create({title,dualPins:true,
   onToggle:e=>{if(!ui.head.dataset.dragged&&!e.defaultPrevented)choose(g,!g.open)},
   onPin:()=>pin(g,!prefs.pin)
  });
  groups.push(g);
  slot.className='sp-group-slot';slot.dataset.name=id;
  box.className='sp-button-group';box.style.setProperty('--c',color);
  slot.append(box);nav.append(slot);box.append(ui.head);
  if(!find&&!area){
   body.className='sp-group-list';body.id='sp-list-'+id;
   for(const item of items){
    if(item.tagName==='BUTTON'){
     if(!item.firstElementChild){
      const span=document.createElement('span');span.textContent=item.textContent;item.replaceChildren(span);
     }
     item.classList.add('gz-hx');
    }
    body.append(item);
   }
   box.append(body);
  }
  ui.head.setAttribute('aria-controls',body.id);
  ui.head.setAttribute('aria-label',title);
  ui.head.title=title+' · Перетащите за название. Треугольник закрепляет группу.';
  ui.head.oncontextmenu=e=>{e.preventDefault();pin(g,true)};
  ui.head.addEventListener('pointerdown',e=>{
   if(e.button!==0||!e.isPrimary||drag||e.target.closest('.zgh-pin'))return;
   delete ui.head.dataset.dragged;
   const r=ui.head.getBoundingClientRect();
   drag={g,id:e.pointerId,x:e.clientX,y:e.clientY,left:r.left,top:r.top};
   ui.head.setPointerCapture(e.pointerId);
  });
  ui.head.onpointermove=e=>{
   if(drag?.g!==g||drag.id!==e.pointerId)return;
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   if(!ui.head.dataset.dragged&&Math.hypot(dx,dy)<5)return;
   ui.head.dataset.dragged='1';box.style.zIndex=++layer;
   const [w,h]=bounds();
   prefs.pos=[clamp(drag.left+dx,w),clamp(drag.top+dy,h)];place(g);
  };
  ui.head.onlostpointercapture=e=>{
   if(drag?.g!==g||drag.id!==e.pointerId)return;
   drag=null;layout();save();
   setTimeout(()=>{delete ui.head.dataset.dragged},0);
  };
  ui.head.addEventListener('keydown',e=>{
   if(!e.altKey||!e.key.startsWith('Arrow'))return;
   e.preventDefault();e.stopPropagation();
   const r=ui.head.getBoundingClientRect(),[w,h]=bounds();
   prefs.pos=[clamp(r.left+120*((e.key==='ArrowRight')-(e.key==='ArrowLeft')),w),
    clamp(r.top+24*((e.key==='ArrowDown')-(e.key==='ArrowUp')),h)];
   place(g);layout();save();
  });
  box.onpointerenter=()=>{if(!drag)box.style.zIndex=++layer};
  sync(g);
  return g;
 }
 const source=q('[aria-label="Источник"]');
 const motion=q('[aria-label="Сдвиг за один шаг"]');
 const screen=q('.sp-screen'),wideNav=q('.sp-screen-nav');
 const length=q('[data-length]').closest('label');
 const dim=q('[data-dimension]');
 const heading=q('#sp-heading');
 nav.prepend(heading);
 const sourceGroup=group('source','источник','#8ce2ff',[q('#sp-build'),...source.querySelectorAll('[data-source],[data-custom]')]);
 group('size','размер','#bdaaff',[dim,length,q('[data-length-slider]'),q('[data-full]')]);
 group('move','движение','#ff9fad',[...motion.children]);
 const screenMenu=group('screen','экран','#94c4ff',[
  ...screen.querySelectorAll('[data-wide]'),...wideNav.children,q('#sp-hints'),home
 ]);
 const zoom=state.zoom??={};
 // Migrate the old left/right zoom position without changing the user's choice.
 if(!zoom.edge)try{
  const prefix='kvadrotron:classic:spiral:v1:zen-';
  zoom.edge=localStorage.getItem(prefix+'x')==='0'?'left':'right';
  zoom[zoom.edge]=Number(localStorage.getItem(prefix+'y')??.5);
 }catch{}
 const levelToggle=q('#sp-level-toggle'),levels=q('#sp-levels');
 const levelPrefs=state.levelKeys??={};
 const phaseStrip=mountSpiralStrip(levels,levelPrefs,'phaseKeys','left',()=>pinLevels(true),layout);
 const strips=[
  mountSpiralStrip(q('#sp-window-keys'),screenMenu.state,'screenKeys','left',save,layout),
  mountSpiralStrip(q('.sp-zoom'),zoom,'zoomKeys','right',save,layout),
  phaseStrip
 ];
 // Pinning the controls never changes which levels are drawn.
 let previewTimer;
 function showLevels(show){
  clearTimeout(previewTimer);
  levels.hidden=!show;
  levelToggle.setAttribute('aria-pressed',String(!!levelPrefs.pin));
  levelToggle.setAttribute('aria-expanded',String(show));
  layout();
 }
 function pinLevels(pin){
  levelPrefs.pin=pin;
  showLevels(pin);save();
 }
 function endPreview(){
  clearTimeout(previewTimer);
  previewTimer=setTimeout(()=>{
   if(levelPrefs.pin||levels.hasAttribute('data-drag')||levels.matches(':hover')||
    levelToggle.matches(':hover,:focus-visible')||levels.querySelector(':focus-visible'))return;
   showLevels(false);
  },240);
 }
 levelToggle.onclick=()=>pinLevels(!levelPrefs.pin);
 levelToggle.onpointerenter=e=>{if(e.pointerType!=='touch'&&!e.buttons)showLevels(true)};
 levelToggle.onfocus=()=>{if(levelToggle.matches(':focus-visible'))showLevels(true)};
 levels.onpointerenter=()=>clearTimeout(previewTimer);
 for(const node of [levelToggle,levels]){
  node.addEventListener('pointerleave',endPreview);
  node.addEventListener('focusout',endPreview);
  node.addEventListener('keydown',e=>{
   if(e.key!=='Escape'||levels.hidden)return;
   e.preventDefault();e.stopPropagation();
   levelToggle.focus({preventScroll:true});pinLevels(false);
  });
 }
 showLevels(!!levelPrefs.pin);
 group('view','вид','#ffcd8c',[q('[data-all]'),q('#sp-row-colors'),q('#sp-cell-grid'),q('#sp-view-source'),q('#sp-view-ab')]);
 const areas=group('areas','окружения','#ffbd72',[]);
 new MutationObserver(()=>{
  sync(areas);
  if(!dialog.open)return;
  const visible=!areas.body.hidden;
  if(areas.state.pin&&areas.state.open!==visible){
   areas.state.open=visible;save();
  }
  const url=new URL(location.href);
  if(visible)url.searchParams.set('areaPanel','1');else url.searchParams.delete('areaPanel');
  if(url.href!==location.href)history.replaceState(history.state,'',url);
 }).observe(areas.body,{attributes:true,attributeFilter:['hidden','data-detached','data-highlighted']});
 dialog.addEventListener('spiralopen',()=>{
  if((areas.state.pin&&areas.state.open)||new URLSearchParams(location.search).get('areaPanel')==='1')enclosures.show();
 });
 const find=group('find','поиск','#7effa6',[]);
 new MutationObserver(()=>sync(find)).observe(toggle,{attributes:true,attributeFilter:['data-total','aria-expanded','class']});
 toggle.hidden=source.hidden=motion.hidden=screen.hidden=true;
 home.type='button';home.className='gz-hx sp-home';
 home.innerHTML='<span>↺ на места</span>';home.title='Вернуть группы наверх, окна влево, масштаб вправо и свернуть полосу фаз';
 home.onclick=()=>{
  enclosures.close();enclosures.reset();
  for(const g of groups){
   delete g.state.pos;g.state.pin=false;g.state.open=false;
   if(g.find&&!search.hidden&&!detached())toggle.click();
   if(!g.find)g.open=false;
   sync(g);
  }
  for(const strip of strips)if(strip!==phaseStrip)strip.reset();
  delete levelPrefs.edge;
  for(const side of ['left','top','right','bottom'])delete levelPrefs[side];
  pinLevels(false);
 };
 wideNav.remove();
 dialog.addEventListener('pointerdown',e=>{
  if(!e.target.closest('#sp-groups'))closeLoose();
 },true);
 nav.addEventListener('click',e=>{
  const b=e.target.closest('.sp-group-list button');
  if(!b||b.closest('#sp-list-zoom'))return;
  closeLoose();
 });
 // Fill the gaps in the top row first, then wrap the remaining titles below.
 function topRow(leftRail,rightRail,height){
  const slots=groups.map(g=>g.slot).filter(slot=>slot.offsetWidth);
  const width=nav.clientWidth,gap=2;
  if(slots.length){
   const w=slots[0].offsetWidth,h=slots[0].offsetHeight,pitch=w+gap;
   let next=0,left=leftRail;
   function row(x,span,y){
    if(span<w)return;
    const count=Math.min(slots.length-next,Math.floor((span+gap)/pitch));
    const origin=x+Math.max(0,(span-count*pitch+gap)/2);
    for(let i=0;i<count;i++){
     const slot=slots[next++];
     slot.style.setProperty('--slot-x',origin+i*pitch+'px');
     slot.style.setProperty('--slot-y',y+'px');
    }
    if(count>0)height=Math.max(height,y+h);
   }
   for(const r of topStrips){
    row(left,r.left-left-gap,0);left=Math.max(left,r.right+gap);
   }
   row(left,width-left-rightRail,0);
   while(next<slots.length)row(leftRail,Math.max(w,width-leftRail-rightRail),height+gap);
  }
  nav.style.setProperty('--row-height',height+'px');
 }
 // Two strips on one edge share a line when possible. On short edges give
 // the second strip a parallel lane so every button stays reachable.
 function dock(edge,start,end){
  const horizontal=edge==='top'||edge==='bottom',room=end-start;
  const line=strips.filter(s=>s.node.dataset.edge===edge&&s.node.offsetWidth);
  for(const s of line){
   s.start=start;
   const rect=s.node.getBoundingClientRect();
   s.length=horizontal?rect.width:rect.height;
   s.thickness=horizontal?rect.height:rect.width;
   s.travel=Math.max(0,room-s.length);
   s.offset=s.position()*s.travel;
   s.inset=0;
  }
  const primary=line.filter(s=>s!==phaseStrip);
  if(primary.length===2){
   const [a,b]=primary;
   if(a.length+b.length+2>room)b.inset=a.thickness+2+(!single.hidden&&horizontal?single.offsetHeight+2:0);
   else{
    const [first,last]=a.offset+a.length/2<=b.offset+b.length/2?[a,b]:[b,a];
    first.offset=Math.min(first.offset,last.travel-first.length-2);
    last.offset=Math.max(last.offset,first.offset+first.length+2);
   }
  }
  // Opening a preview must not move its trigger out from under the pointer.
  // Keep the level row on the inside, leaving room for the single-pane badge.
  let depth=0;
  for(const s of line){
   if(s===phaseStrip&&primary.length){
    const windows=primary.find(bar=>bar===strips[0]);
    if(windows&&followsWindows())s.offset=clamp(windows.offset+windows.length-s.length,s.travel);
    if(primary.some(bar=>bar.offset<s.offset+s.length+2&&bar.offset+bar.length+2>s.offset)){
     const badge=windows&&horizontal&&!single.hidden?windows.thickness+2+single.offsetHeight:0;
     s.inset=Math.max(depth,badge)+2;
    }
   }
   depth=Math.max(depth,s.inset+s.thickness);
   const along=start+s.offset;
   const x=horizontal?along:edge==='left'?s.inset:view.clientWidth-s.thickness-s.inset;
   const y=!horizontal?along:edge==='top'?s.inset:view.clientHeight-s.thickness-s.inset;
   s.node.style.left=x+'px';s.node.style.top=y+'px';
  }
  return depth?depth+2:0;
 }
 // Keep Home aligned with the active square, facing into the viewport.
 function placeHome(left,right){
  const keys=strips[0].node,button=keys.children[single.dataset.field];
  if(single.hidden||!button||!keys.offsetWidth)return;
  const edge=keys.dataset.edge,vertical=edge==='left'||edge==='right';
  const rect=button.getBoundingClientRect();
  const x=rect.left,y=rect.top;
  const size=single.querySelector('button').offsetWidth;
  const reverse=vertical?edge==='right':x+button.offsetWidth/2>view.clientWidth/2;
  single.toggleAttribute('data-reverse',reverse);
  const anchor=vertical?(reverse?view.clientWidth-right-size:left):x+(button.offsetWidth-size)/2;
  const top=vertical?y+(button.offsetHeight-size)/2:edge==='top'?y+button.offsetHeight+2:y-single.offsetHeight-2;
  const width=single.getBoundingClientRect().width;
  single.style.left=clamp(anchor-(reverse?width-size:0),view.clientWidth-width)+'px';
  single.style.top=clamp(top,view.clientHeight-single.offsetHeight)+'px';
 }
 function followsWindows(){
  return !levels.hasAttribute('data-drag')&&(!levelPrefs.pin||!levelPrefs.edge);
 }
 let lastInsets='';
 function layout(){
  if(!dialog.open||!view.clientWidth)return;
  // Leave the top-left title and navigation clear on both adjoining edges.
  if(!levels.hasAttribute('data-drag')){
   phaseStrip.align(followsWindows()?strips[0].node.dataset.edge:levelPrefs.edge);
  }
  const titleWidth=heading.getBoundingClientRect().width;
  view.style.setProperty('--rail-top-width',Math.max(0,view.clientWidth-titleWidth)+'px');
  dock('top',titleWidth,view.clientWidth);
  let bottom=dock('bottom',0,view.clientWidth);
  const keys=strips[0].node;
  const extra=!single.hidden&&keys.offsetWidth?single.offsetHeight+2:0;
  if(extra&&keys.dataset.edge==='bottom')bottom=Math.max(bottom,keys.offsetHeight+2+extra);
  topStrips=strips.filter(s=>s.node.dataset.edge==='top'&&s.node.offsetWidth)
   .map(s=>s.node.getBoundingClientRect()).sort((a,b)=>a.left-b.left);
  const start=Math.max(0,...topStrips.map(r=>r.bottom),keys.dataset.edge==='top'?keys.offsetHeight+extra:0);
  if(titleWidth)topStrips.unshift(heading.getBoundingClientRect());
  const leftStart=Math.max(start,heading.offsetHeight),end=view.clientHeight-bottom;
  view.style.setProperty('--rail-height',Math.max(0,end-leftStart)+'px');
  const left=dock('left',leftStart,end),right=dock('right',start,end);
  topRow(left,right,leftStart);
  placeHome(left,right);
  const insets=[left,right,bottom,start].join('/');
  if(lastInsets!==insets){
   lastInsets=insets;
   view.style.setProperty('--rail-left',left+'px');
   view.style.setProperty('--rail-right',right+'px');
   view.style.setProperty('--rail-bottom',bottom+'px');
   view.dispatchEvent(new Event('spiraldock'));
  }
  for(const g of groups)place(g);
 }
 function wide(active){
  closeLoose();
  if(active){
   if(nav.parentElement!==view)view.prepend(nav);
  }else if(nav.parentElement!==header)header.insertBefore(nav,toggle);
  layout();
 }
 const observer=new ResizeObserver(layout);
 observer.observe(view);observer.observe(nav);observer.observe(heading);observer.observe(single);
 new MutationObserver(layout).observe(single,{attributeFilter:['data-field','hidden']});
 for(const s of strips)observer.observe(s.node);
 window.addEventListener('resize',layout);
 return {wide,focusMain:()=>q('[data-close]').focus({preventScroll:true}),focusSource:()=>sourceGroup.ui.head.focus({preventScroll:true}),
  escape(){
   const g=groups.filter(g=>!g.find&&g.open&&!g.box.closest('[hidden]')).sort((a,b)=>+b.box.style.zIndex-+a.box.style.zIndex)[0];
   if(!g)return false;
   choose(g,false);g.ui.head.focus({preventScroll:true});return true;
  }};
}

// Drag from any square. A click without a drag keeps its original action.
function mountSpiralStrip(node,pref,param,home,save,layout){
 'use strict';
 const sides={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'top',ArrowDown:'bottom'};
 const requested=new URLSearchParams(location.search).get(param)??pref.edge;
 const clamp=n=>Math.max(0,Math.min(1,n));
 const view=node.closest('.sp-view');
 const strip={node,position:()=>drag?.positions[edge]??(Number.isFinite(pref[edge])?clamp(pref[edge]):.5),reset,
  align(side){if(side!==edge)edge=node.dataset.edge=side}
 };
 let edge=Object.values(sides).includes(requested)?requested:home;
 let drag=null,moved=false;
 node.dataset.edge=edge;
 const horizontal=()=>edge==='top'||edge==='bottom';
 function remember(){
  pref.edge=edge;save();
  const url=new URL(location.href);
  if(url.searchParams.has(param)){
   url.searchParams.set(param,edge);
   history.replaceState(history.state,'',url);
  }
 }
 function reset(){
  edge=node.dataset.edge=home;
  for(const side of Object.values(sides))delete pref[side];
  remember();
 }
 node.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary||drag)return;
  const r=node.getBoundingClientRect();
  moved=false;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,edge,positions:{},
   grab:horizontal()?(e.clientX-r.left)/r.width:(e.clientY-r.top)/r.height};
  e.target.setPointerCapture(e.pointerId);
 };
 node.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  if(!moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)return;
  moved=true;node.dataset.drag='';
  const area=view.getBoundingClientRect(),x=e.clientX-area.left,y=e.clientY-area.top;
  const distance={left:x,top:y,right:area.width-x,bottom:area.height-y};
  // A small dead band prevents repeated turns near a corner.
  const nearest=Object.keys(distance).reduce((a,b)=>distance[a]<=distance[b]?a:b);
  if(distance[nearest]+12<distance[edge]){
   edge=node.dataset.edge=nearest;layout();
  }
  if(strip.travel){
   drag.positions[edge]=clamp(((horizontal()?x:y)-strip.start-drag.grab*strip.length)/strip.travel);
   layout();
  }
 };
 function finish(e){
  if(drag?.id!==e.pointerId)return;
  if(e.type==='pointercancel')edge=node.dataset.edge=drag.edge;
  else if(moved){Object.assign(pref,drag.positions);remember()}
  drag=null;delete node.dataset.drag;layout();
 }
 node.onpointerup=node.onpointercancel=node.onlostpointercapture=finish;
 node.addEventListener('click',e=>{
  if(moved&&e.detail){e.preventDefault();e.stopPropagation()}
  moved=false;
 },true);
 node.onkeydown=e=>{
  if(drag||e.altKey||e.ctrlKey||e.metaKey||!Object.hasOwn(sides,e.key))return;
  e.preventDefault();e.stopPropagation();
  if(e.shiftKey)edge=node.dataset.edge=sides[e.key];
  else{
   const delta=horizontal()?(e.key==='ArrowRight')-(e.key==='ArrowLeft'):(e.key==='ArrowDown')-(e.key==='ArrowUp');
   if(!delta||!strip.travel)return;
   pref[edge]=clamp((strip.offset+delta*12)/strip.travel);
  }
  remember();layout();
 };
 return strip;
}
