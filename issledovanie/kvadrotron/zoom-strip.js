// The field owns the scale and fullscreen state. Both views use the same
// seven buttons and the same drag / keyboard behaviour.
function fillZoomStrip(node){
 node.innerHTML=`
      <button data-larger aria-label="Увеличить масштаб" title="Увеличить сторону клетки на пиксель">+</button>
      <button data-fit aria-label="Квадратные клетки" title="Квадратные клетки с целым шагом, вернуть центр"><span>1</span></button>
      <button data-smaller aria-label="Уменьшить масштаб" title="Уменьшить сторону клетки на пиксель">−</button>
      <button data-overview aria-pressed="false" title="Уместить всё поле · O">Обзор</button>
      <button type="button" data-zen aria-pressed="false" aria-label="Дзен · На весь экран с кнопками" aria-keyshortcuts="Z" aria-description="Тяните любую кнопку к одному из четырёх краёв. Shift со стрелкой меняет край, стрелки сдвигают полосу.">Дзен</button>
      <button data-digits title="Приблизить до цифр · 24 пикселя на клетку" aria-label="Приблизить до цифр">01</button>
      <button type="button" data-lens aria-pressed="false" aria-label="Лупа" aria-keyshortcuts="L Escape" title="Лупа · L / Д · щелчок фиксирует точку, колесо над лупой меняет увеличение, Esc закрывает">Лупа</button>`;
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
