// The same dual-pin headers as Romb-2, with an independent layout for Spiral.
function mountSpiralGroups(dialog){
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
 const clamp=(x,n)=>Math.max(0,Math.min(n,x));
 const bounds=()=>[Math.max(0,dialog.clientWidth-120),Math.max(0,dialog.clientHeight-24)];
 function place(g){
  if(!g.state.pos){g.box.removeAttribute('data-free');g.box.style.left=g.box.style.top=''}
  else{
   const [w,h]=bounds();
   g.box.dataset.free='';
   g.box.style.left=clamp(g.state.pos[0],w)+'px';
   g.box.style.top=clamp(g.state.pos[1],h)+'px';
  }
  if(g.find||!g.open||!dialog.open)return;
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
   g.open=false;sync(g);
  }
 }
 function choose(g,open){
  if(open){closeLoose(g);g.box.style.zIndex=++layer}
  if(g.find){if(detached()||open===search.hidden)toggle.click()}
  else g.open=open;
  g.state.open=open;sync(g);save();
 }
 function pin(g,enabled){
  g.state.pin=enabled;choose(g,enabled||g.open);
 }
 function group(id,title,color,items){
  const slot=document.createElement('div'),box=document.createElement('div');
  const find=id==='find',body=find?search:document.createElement('div');
  const prefs=state[id]??={};
  const g={id,box,body,find,state:prefs,open:!!(prefs.open&&prefs.pin)};
  const ui=g.ui=ZerkGroupHeader.create({title,dualPins:true,
   onToggle:e=>{if(!ui.head.dataset.dragged&&!e.defaultPrevented)choose(g,!g.open)},
   onPin:()=>pin(g,!prefs.pin)
  });
  groups.push(g);
  slot.className='sp-group-slot';slot.dataset.name=id;
  box.className='sp-button-group';box.style.setProperty('--c',color);
  slot.append(box);nav.append(slot);box.append(ui.head);
  if(!find){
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
   drag=null;save();
   setTimeout(()=>{delete ui.head.dataset.dragged},0);
  };
  ui.head.addEventListener('keydown',e=>{
   if(!e.altKey||!e.key.startsWith('Arrow'))return;
   e.preventDefault();e.stopPropagation();
   const r=ui.head.getBoundingClientRect(),[w,h]=bounds();
   prefs.pos=[clamp(r.left+120*((e.key==='ArrowRight')-(e.key==='ArrowLeft')),w),
    clamp(r.top+24*((e.key==='ArrowDown')-(e.key==='ArrowUp')),h)];
   place(g);save();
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
 const heading=q('header strong');
 const main=group('main',heading.textContent,'#bce6ff',[
  q('[data-close]'),q('#sp-fold-source'),...wideNav.children,q('#sp-hints'),home
 ]);
 main.ui.title.replaceChildren(...heading.childNodes);
 heading.remove();
 const sourceGroup=group('source','источник','#8ce2ff',[...source.querySelectorAll('[data-source],[data-custom]')]);
 group('size','размер','#bdaaff',[dim,length,q('[data-length-slider]'),q('[data-full]')]);
 group('move','движение','#ff9fad',[...motion.children]);
 const screenMenu=group('screen','экран','#94c4ff',[...screen.querySelectorAll('[data-keys],[data-wide]')]);
 const resetKeys=mountSpiralWindowKeys(q('#sp-window-keys'),screenMenu,save);
 group('view','вид','#ffcd8c',[q('[data-all]'),q('[data-phases]'),q('#sp-row-colors'),q('#sp-cell-grid'),q('#sp-view-source'),q('#sp-view-ab')]);
 const find=group('find','поиск','#7effa6',[]);
 new MutationObserver(()=>sync(find)).observe(toggle,{attributes:true,attributeFilter:['data-total','aria-expanded','class']});
 toggle.hidden=source.hidden=motion.hidden=screen.hidden=true;
 home.type='button';home.className='gz-hx sp-home';
 home.innerHTML='<span>↺ на места</span>';home.title='Вернуть группы наверх, свернуть списки и поставить кнопки окон слева';
 home.onclick=()=>{
  for(const g of groups){
   delete g.state.pos;g.state.pin=false;g.state.open=false;
   if(g.find&&!search.hidden&&!detached())toggle.click();
   if(!g.find)g.open=false;
   sync(g);
  }
  resetKeys();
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
 function layout(){
  for(const g of groups)place(g);
 }
 function wide(active){
  closeLoose();
  if(active){
   if(nav.parentElement!==view)view.prepend(nav);
  }else if(nav.parentElement!==header)header.insertBefore(nav,toggle);
  layout();
 }
 new ResizeObserver(layout).observe(dialog);
 window.addEventListener('resize',layout);
 return {wide,focusMain:()=>main.ui.head.focus({preventScroll:true}),focusSource:()=>sourceGroup.ui.head.focus({preventScroll:true}),
  escape(){
   const g=groups.filter(g=>!g.find&&g.open&&!g.box.closest('[hidden]')).sort((a,b)=>+b.box.style.zIndex-+a.box.style.zIndex)[0];
   if(!g)return false;
   choose(g,false);g.ui.head.focus({preventScroll:true});return true;
  }};
}

// The same five controls stay inside the view when it enters native fullscreen.
function mountSpiralWindowKeys(keys,menu,save){
 'use strict';
 const track=keys.parentElement,choices=[...menu.body.querySelectorAll('[data-keys]')];
 const clamp=n=>Math.max(0,Math.min(1,n));
 const pref=menu.state,query=new URLSearchParams(location.search).get('screenKeys');
 const valid=value=>choices.some(button=>button.dataset.keys===value);
 let edge=valid(query)?query:valid(pref.edge)?pref.edge:'left';
 let positions={left:pref.left??.5,top:pref.top??.5};
 let drag=null,moved=false;
 function show(){
  keys.hidden=edge==='off';
  keys.dataset.edge=edge;
  keys.style.setProperty('--pos',positions[edge]??.5);
  for(const b of choices)b.setAttribute('aria-pressed',String(edge===b.dataset.keys));
 }
 function remember(){
  Object.assign(pref,positions,{edge});save();
  const url=new URL(location.href);
  if(url.searchParams.has('screenKeys')){
   url.searchParams.set('screenKeys',edge);
   history.replaceState(history.state,'',url);
  }
 }
 for(const b of choices)b.onclick=()=>{edge=b.dataset.keys;show();remember()};
 const along=()=>edge==='top'?'x':'y';
 const span=box=>edge==='top'?box.width:box.height;
 keys.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary||drag)return;
  const box=keys.getBoundingClientRect(),axis=along();
  moved=false;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,edge,positions:{...positions},
   grab:(e[axis==='x'?'clientX':'clientY']-box[axis])/span(box)};
  e.target.setPointerCapture(e.pointerId);
 };
 keys.onpointermove=e=>{
  if(drag?.id!==e.pointerId)return;
  if(!moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5)return;
  moved=true;keys.dataset.drag='';
  const area=track.getBoundingClientRect(),at={x:e.clientX-area.left,y:e.clientY-area.top};
  // Keep the grabbed square under the pointer, even when the row turns.
  const side=at.y+12<at.x?'top':at.x+12<at.y?'left':edge;
  if(side!==edge){edge=side;show()}
  const length=span(keys.getBoundingClientRect()),room=span(area)-length;
  if(room>0)positions[edge]=clamp((at[along()]-drag.grab*length)/room);
  show();
 };
 function finish(e){
  if(drag?.id!==e.pointerId)return;
  if(e.type==='pointercancel'){
   edge=drag.edge;positions=drag.positions;show();
  }else if(moved)remember();
  drag=null;delete keys.dataset.drag;
 }
 keys.onpointerup=keys.onpointercancel=keys.onlostpointercapture=finish;
 keys.addEventListener('click',e=>{
  if(moved&&e.detail){e.preventDefault();e.stopPropagation()}
  moved=false;
 },true);
 keys.onkeydown=e=>{
  if(drag||e.altKey||e.ctrlKey||e.metaKey||!e.key.startsWith('Arrow'))return;
  e.preventDefault();e.stopPropagation();
  if(e.shiftKey){
   if(e.key==='ArrowLeft')edge='left';
   else if(e.key==='ArrowUp')edge='top';
   else return;
  }else{
   const delta=edge==='top'?(e.key==='ArrowRight')-(e.key==='ArrowLeft'):(e.key==='ArrowDown')-(e.key==='ArrowUp');
   const room=span(track.getBoundingClientRect())-span(keys.getBoundingClientRect());
   if(!delta||room<=0)return;
   positions[edge]=clamp(positions[edge]+delta*12/room);
  }
  show();remember();
 };
 show();
 return ()=>{edge='left';positions={left:.5,top:.5};show();remember()};
}
