// A region is four-connected. Its border includes the diagonals, even at
// concave corners. Missing bits, including the outer edge, never close it.
const SpiralEnclosures=(()=>{
 'use strict';
 function scan({values,width,height,scale=1},mask=3,limit=1,area=0,exact=false){
  // Numeric limits support the original ≤ and = calls. A list of inclusive
  // intervals allows disjoint choices, with early exit above the last one.
  const counts=Array.isArray(limit)?limit:null;
  if(counts)limit=counts.at(-1)?.[1]??max;
  const matches=count=>counts ? !counts.length||includes(counts,count) : !exact||count===limit;
  const totals=[0,1].map(()=>({full:0,corner:0,cells:0})),regions=[],points=[];
  const cuts=new Uint8Array(values.length),gaps=new Set();
  const result={totals,regions,points,width,scale,cuts};
  if(width<2*scale+1||height<3||!mask)return result;
  // One real cell on either side, also on the doubled source lattice.
  const stride=width+2*scale,grid=new Int8Array(stride*(height+2)).fill(-1);
  const raw=p=>(Math.floor(p/stride)-1)*width+p%stride-scale;
  for(let y=0;y<height;y++)grid.set(values.subarray(y*width,(y+1)*width),(y+1)*stride+scale);
  const edges=[-stride,scale,stride,-scale];
  const corners=[-stride-scale,-stride+scale,stride-scale,stride+scale];
  const state=new Uint8Array(grid.length),queue=new Int32Array(values.length);
  for(let seed=stride;seed<grid.length-stride;seed++){
   const bit=grid[seed];
   if(bit<0||state[seed]||!(mask&(1<<bit)))continue;
   let n=1,closed=true;gaps.clear();
   queue[0]=seed;state[seed]=1;
   for(let j=0;j<n;j++){
    const p=queue[j];
    for(let d=0;d<4;d++){
     const q=p+edges[d],other=grid[q];
     if(other<0)closed=false;
     else if(other===bit&&!state[q]){state[q]=1;queue[n++]=q}
    }
   }
   if(area&&(typeof area==='number'?area!==n:!area[n]))closed=false;
   // Only now is membership known. A diagonal of the same region is
   // internal. Count each distinct outside cell once for the entire region.
   for(let j=0;closed&&j<n;j++){
    for(let d=0;d<4;d++){
     const q=queue[j]+corners[d],other=grid[q];
     if(other<0){closed=false;break}
     if(other!==bit||state[q]===1)continue;
     gaps.add(q);
     if(gaps.size>limit){closed=false;break}
     cuts[raw(queue[j])]|=1<<d;
    }
   }
   if(closed&&!matches(gaps.size))closed=false;
   const start=points.length;
   for(let j=0;j<n;j++){
    state[queue[j]]=2;
    if(closed)points.push(raw(queue[j]));
   }
   if(!closed)continue;
   regions.push({bit,start,end:points.length});
   totals[bit][gaps.size?'corner':'full']++;
   totals[bit].cells+=n;
  }
  return result;
 }

 const ink=['#ffae38','#fb65d2'];
 function paint(field,result,layer=null,tones=ink,corner='#ffffff'){
  const {points,regions,width,scale,cuts}=result,{ctx,u}=field;
  if(!regions.length||u<=0)return;
  const w=layer===null?u:u/2,h=w;
  const dx=layer===1?w:0,dy=layer===2?h:0;
  const large=w>=6,pen=Math.min(3,Math.max(1,w/7));
  ctx.save();ctx.lineWidth=pen;
  function draw(tile,x,y,cut){
   const left=tile.x+x*u+dx,top=tile.y+y*u+dy;
   if(left+w<=0||top+h<=0||left>=tile.W||top>=tile.H)return;
   if(!large){
    ctx.fillRect(left,top,w,h);return;
   }
   ctx.globalAlpha=.35;ctx.fillRect(left,top,w,h);
   ctx.globalAlpha=1;
   const pad=pen/2+Math.min(1,w/10);
   ctx.strokeRect(left+pad,top+pad,w-2*pad,h-2*pad);
   if(!cut||w<10)return;
   ctx.fillStyle=corner;
   for(let d=0;d<4;d++)if(cut&(1<<d)){
    // scan stores top-left, top-right, bottom-left, bottom-right.
    const cutX=d%2?1:-1,cutY=d>=2?1:-1;
    const cx=left+(cutX>0?w:0),cy=top+(cutY>0?h:0);
    ctx.beginPath();ctx.moveTo(cx,cy);
    ctx.lineTo(cx-cutX*w*.38,cy);ctx.lineTo(cx,cy-cutY*h*.38);
    ctx.closePath();ctx.fill();
   }
   ctx.fillStyle=ctx.strokeStyle;
  }
  for(const region of regions){
   ctx.fillStyle=ctx.strokeStyle=tones[region.bit];
   for(let j=region.start;j<region.end;j++){
    const p=points[j],x=p%width/scale,y=Math.floor(p/width);
    if(!field.noBase)draw(field,x,y,cuts[p]);
    if(field.branches)for(const q of field.branches){
     const xy=q.tile.local(y*q.side+x);if(xy)draw(q,...xy,0);
    }
    // Project the original result into every visible phase. Adjacent
    // pixels of different phase tiles never become neighbours in scan().
    if(field.corners)for(const tiles of field.groups){
     const {nx,ny}=tiles[0];
     draw(tiles[x%nx+nx*(y%ny)],Math.floor(x/nx),Math.floor(y/ny),0);
    }
   }
  }
  ctx.restore();
 }

 const max=1568771; // 512 rows, frame 1023, reflected about the last row.
 function rangesOf(text,min=1){
  if(!text.trim())return [];
  const entries=text.trim().replace(/\s*(?:[-–—−]|\.\.)\s*/g,'-').split(/[\s,;]+/);
  const ranges=[];
  for(const entry of entries){
   const parts=entry.match(/^(\d+)(?:-(\d+)|(\+))?$/);
   if(!parts)return null;
   const lo=Number(parts[1]),hi=parts[3]?max:Number(parts[2]||parts[1]);
   if(lo<min||hi<lo||hi>max)return null;
   ranges.push([lo,hi]);
  }
  return merge(ranges);
 }
 function merge(ranges){
  const list=[];
  for(const [lo,hi] of ranges.sort((a,b)=>a[0]-b[0])){
   const last=list.at(-1);
   if(last&&lo<=last[1]+1)last[1]=Math.max(last[1],hi);
   else list.push([lo,hi]);
  }
  return list;
 }
 const label=([a,b])=>a===b?String(a):b===max?a+'+':a+'-'+b;
 const includes=(ranges,lo,hi=lo)=>ranges.some(([a,b])=>a<=lo&&hi<=b);
 function toggleRange(ranges,lo,hi){
  if(!includes(ranges,lo,hi))return merge([...ranges,[lo,hi]]);
  const rest=[];
  for(const [a,b] of ranges){
   if(b<lo||a>hi)rest.push([a,b]);
   else{
    if(a<lo)rest.push([a,lo-1]);
    if(b>hi)rest.push([hi+1,b]);
   }
  }
  return rest;
 }
 // One set of controls for both instruments, including the detached window.
 const controls=`
      <div class="sp-area-row" id="sp-area-head">
        <button type="button" id="sp-area-grip" title="Перетащить окно · Стрелки для сдвига · Двойной щелчок для возврата на место" aria-label="Переместить окно окружений">⠿ Окружения</button><span id="sp-area-frame"></span>
        <button type="button" id="sp-area-open" title="Открыть окружения в отдельном окне браузера">↗ Окно</button>
        <button type="button" id="sp-area-dock" hidden>↙ В Спираль</button>
        <button type="button" id="sp-area-collapse" aria-label="Свернуть настройки окружений">×</button>
      </div>
      <div class="sp-area-row">
        <button type="button" id="sp-zero-in-one" aria-pressed="false" title="Выделить оранжевым все области нулей среди единиц">0 в 1</button>
        <button type="button" id="sp-one-in-zero" aria-pressed="false" title="Выделить розовым все области единиц среди нулей">1 в 0</button>
        <span>Угловых прорех</span>
        <span class="sp-gap-rule">
          <button type="button" id="sp-area-max" aria-label="Не больше заданного числа угловых прорех" aria-pressed="true">≤</button>
          <button type="button" id="sp-area-exact" aria-label="Выбранные числа и диапазоны угловых прорех" aria-pressed="false">=</button>
          <input id="sp-area-limit" type="text" spellcheck="false" autocomplete="off" value="1" placeholder="Все" aria-label="Угловые прорехи, например 1, 3–5, 8" title="Числа и диапазоны через запятую, например 1, 3–5, 8">
        </span>
      </div>
      <div id="sp-gap-presets" class="sp-area-row" role="group" aria-label="Число угловых прорех. Shift и щелчок выбирают диапазон">
        <button type="button" id="sp-gap-all" aria-label="Любое число угловых прорех">Все</button>
      </div>
      <div class="sp-area-row">
        <label>Клеток <input id="sp-area-size" type="text" spellcheck="false" autocomplete="off" placeholder="Все размеры · например 2, 5–8, 12" aria-label="Размеры областей, отдельные числа и диапазоны через запятую"></label>
        <button type="button" id="sp-area-all">Все</button>
      </div>
      <div id="sp-area-presets" class="sp-area-row" role="group" aria-label="Можно выбрать несколько размеров"></div>
      <output id="sp-area-note" role="status" hidden></output>
      <output id="sp-area-error" role="status" hidden></output>
      <output id="sp-area-result" aria-live="off" hidden></output>`;
 function mount(view,plane,schedule,options={}){
  const {appName='Спираль',prefix='',home=[1,0],notify}=options;
  const byId=id=>view.querySelector('#sp-'+id);
  const bar=byId('surround');
  if(!bar.children.length)bar.innerHTML=controls;
  const buttons=[byId('zero-in-one'),byId('one-in-zero')];
  const size=byId('area-size'),output=byId('area-result'),frame=byId('area-frame');
  const ruleMax=byId('area-max'),ruleExact=byId('area-exact'),amount=byId('area-limit');
  const gapPresets=byId('gap-presets'),gapAll=byId('gap-all');
  const opener=byId('area-open'),dock=byId('area-dock'),collapse=byId('area-collapse');
  const presets=byId('area-presets'),all=byId('area-all'),error=byId('area-error'),note=byId('area-note');
  const cache=new Map(),names=['Исх','A','B','A+B','XOR'];
  let mask=0,limit=1,exact=false,anchor=null,ranges=[],area=0,geometry=null,stamp='';
  const head=byId('area-head'),grip=byId('area-grip');
  const positionKey=options.positionKey||'kvadrotron:spiral:enclosures:position';
  if(options.dockText)dock.textContent=options.dockText;
  let position=home,drag=null;
  function place(x,y,save=false){
   const clamp=v=>Math.max(0,Math.min(1,v));
   position=[clamp(x),clamp(y)];
   bar.style.setProperty('--area-x',position[0]);
   bar.style.setProperty('--area-y',position[1]);
   if(save)try{localStorage.setItem(positionKey,JSON.stringify(position))}catch{}
  }
  place(...home);
  try{
   const saved=JSON.parse(localStorage.getItem(positionKey));
   if(Array.isArray(saved)&&saved.length===2&&saved.every(Number.isFinite))place(...saved);
  }catch{}
  function move(start,dx,dy,save){
   const inset=name=>parseFloat(view.style.getPropertyValue('--'+name))||0;
   const width=view.clientWidth-inset('rail-left')-inset('rail-right')-8-bar.offsetWidth;
   const height=view.clientHeight-inset('sp-top')-inset('rail-bottom')-8-bar.offsetHeight;
   place(start[0]+(width>0?dx/width:0),start[1]+(height>0?dy/height:0),save);
  }
  head.onpointerdown=e=>{
   if(tool.active()||!e.isPrimary||e.button!==0||e.target.closest('button:not(#sp-area-grip)'))return;
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:position};
   e.target.setPointerCapture(e.pointerId);
  };
  head.onpointermove=e=>{
   if(drag?.id===e.pointerId)move(drag.start,e.clientX-drag.x,e.clientY-drag.y,false);
  };
  head.onlostpointercapture=e=>{
   if(drag?.id!==e.pointerId)return;
   drag=null;place(...position,true);
  };
  const reset=()=>place(...home,true);
  grip.ondblclick=reset;
  grip.onkeydown=e=>{
   if(!e.key.startsWith('Arrow'))return;
   e.preventDefault();
   move(position,12*((e.key==='ArrowRight')-(e.key==='ArrowLeft')),
    12*((e.key==='ArrowDown')-(e.key==='ArrowUp')),true);
  };
  function inline(show){
   bar.hidden=!show;
   note.hidden=true;notify?.(show,mask);options.onVisibility?.(show);
  }
  const tool=mountSpiralWindow(bar,{
   appName,title:'Окружения',bodyId:'sp-area-window',styles:['spiral-enclosures.css'],
   after(win){
    bar.toggleAttribute('data-detached',!!win);
    opener.hidden=collapse.hidden=!!win;dock.hidden=!win;
    inline(true);
   },
   blocked(){
    note.textContent='Окно не открылось. Настройки доступны здесь.';note.hidden=false;
   }
  });
  function show(){if(!tool.focus())inline(true)}
  opener.onclick=()=>tool.open(500,(options.windowHeight||245)+42);
  dock.onclick=()=>{tool.dock();size.focus({preventScroll:true})};
  collapse.onclick=()=>inline(false);
  bar.addEventListener('keydown',e=>{
   if(e.key!=='Escape'){e.stopPropagation();return}
   if(!tool.active()){e.preventDefault();e.stopPropagation();inline(false)}
  });
  function addPresets(row,labels,min,select,before=null){
   for(const text of labels){
    const button=document.createElement('button'),[lo,hi]=rangesOf(text,min)[0];
    button.type='button';button.textContent=text.replace('-','–');
    button.dataset.min=lo;button.dataset.max=hi;
    if(min===0)button.title='Щелчок добавляет или убирает число. Shift + щелчок выбирает диапазон.';
    button.onclick=e=>select(lo,hi,e.shiftKey);
    row.insertBefore(button,before);
   }
  }
  addPresets(presets,['1','2','3','4','5','6-10','11-20','21-50','51+'],1,(lo,hi)=>{
   size.value=toggleRange(ranges,lo,hi).map(label).join(', ');
   update();
  });
  const gapRanges=()=>exact?limit:[];
  function setGaps(list){
   amount.value=includes(list,0,max)?'':list.map(label).join(', ');
   update(true,true);
  }
  addPresets(gapPresets,['0','1','2','3','4','5','6','7','8','9+'],0,(lo,hi,shift)=>{
   const list=gapRanges();
   if(shift&&anchor!==null)setGaps(merge([...list,[Math.min(anchor,lo),Math.max(anchor,hi)]]));
   else{anchor=lo;setGaps(toggleRange(list,lo,hi))}
  },gapAll);
  gapAll.onclick=()=>{anchor=null;setGaps([])};
  function sync(save){
   cache.clear();
   buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(!!(mask&(1<<i)))));
   bar.toggleAttribute('data-highlighted',!!mask);notify?.(!bar.hidden,mask);
   ruleMax.setAttribute('aria-pressed',String(!exact));ruleExact.setAttribute('aria-pressed',String(exact));
   gapAll.setAttribute('aria-pressed',String(exact&&!limit.length));
   for(const button of gapPresets.querySelectorAll('[data-min]')){
    button.setAttribute('aria-pressed',String(includes(gapRanges(),+button.dataset.min,+button.dataset.max)));
   }
   all.setAttribute('aria-pressed',String(!ranges.length));
   for(const button of presets.children){
    button.setAttribute('aria-pressed',String(includes(ranges,+button.dataset.min,+button.dataset.max)));
   }
   output.hidden=!mask;
   if(!mask)output.textContent='';
   if(save){
    const url=new URL(location.href);
    const corner=exact?limit.map(label).join(',')||'0+':String(limit);
    for(const [key,value] of [['enclosed',['','0','1','both'][mask]],['corner',corner==='1'?'':corner],
      ['rule',exact?'exact':''],['area',ranges.map(label).join(',')]]){
     if(value)url.searchParams.set(prefix+key,value);
     else url.searchParams.delete(prefix+key);
    }
    history.replaceState(history.state,'',url);
    schedule();
   }
  }
  function update(save=true,useExact=exact){
   const next=rangesOf(size.value),counts=rangesOf(amount.value,0);
   size.setAttribute('aria-invalid',String(!next));amount.setAttribute('aria-invalid',String(!counts));
   error.hidden=!!next&&!!counts;
   if(!error.hidden){
    error.textContent=(!counts?'Прорехи от 0 до 1568771, например 1, 3–5, 8.':'Размеры от 1 до 1568771, например 2, 5–8, 12.')+' Пока действует предыдущий фильтр.';
    return;
   }
   exact=useExact||counts.length!==1||counts[0][0]!==counts[0][1];
   limit=exact?counts:counts[0][0];
   if(exact&&includes(limit,0,max))limit=[];
   ranges=next;
   area=ranges.length?new Uint8Array(ranges.at(-1)[1]+1):0;
   for(const [a,b] of ranges)area.fill(1,a,b+1);
   sync(save);
  }
  function load(params){
   mask=Math.max(0,['','0','1','both'].indexOf(params.get(prefix+'enclosed')));
   anchor=null;
   const counts=rangesOf(params.get(prefix+'corner')||'1',0);
   amount.value=counts?.length?(includes(counts,0,max)?'':counts.map(label).join(', ')):'1';
   size.value=(rangesOf(params.get(prefix+'area')||'')||[]).map(label).join(', ');
   update(false,params.get(prefix+'rule')==='exact');
  }
  buttons.forEach((button,i)=>button.onclick=()=>{mask^=1<<i;sync(true)});
  ruleMax.onclick=()=>{
   anchor=null;
   if(exact)amount.value=limit.at(-1)?.[1]??max;
   update(true,false);
  };
  ruleExact.onclick=()=>update(true,true);
  all.onclick=()=>{size.value='';update()};
  amount.oninput=()=>{anchor=null;if(exact||amount.value.trim())update()};
  amount.onchange=()=>{if(!amount.value.trim())setGaps([])};
  size.oninput=()=>update();
  size.onchange=()=>{if(!size.value.trim())size.value='';update()};
  function render(fields,slots,key,split,exporting=false,step){
   if(!exporting&&frame.textContent!=='Кадр '+step)frame.textContent='Кадр '+step;
   if(!mask)return;
   // A frame change never moves the source rows.
   if(geometry!==slots){
    cache.clear();geometry=slots;
   }else if(stamp!==key){
    for(const id of cache.keys())if(id!==0)cache.delete(id);
   }
   stamp=key;
   const shown=new Map();
   function apply(field,i,layer){
    if(!cache.has(i))cache.set(i,scan(plane(i),mask,limit,area,exact));
    const result=cache.get(i);
    paint(field,result,layer);
    shown.set(i,result.totals);
   }
   fields.forEach((field,i)=>{
    if(field.section.hidden)return;
    if(field.largeXor)apply(field,4);
    else if(field.triple){apply(field,1,0);apply(field,2,1);apply(field,4,2)}
    else if(field.delta||i===3&&split){apply(field,1,0);apply(field,2,1)}
    else apply(field,i);
   });
   if(!exporting)report(shown,names);
  }
  function report(shown,labels){
   const lines=[];
   for(let bit=0;bit<2;bit++)if(mask&(1<<bit)){
    const items=[];
    for(const [id,totals] of shown){
     const {full,corner,cells}=totals[bit];
     items.push((labels?.[id]?labels[id]+' ':'')+(full+corner)+(shown.size===1?' обл. · '+cells+' кл. · без прорех '+full+' · с прорехами '+corner:''));
    }
    lines.push(bit+' в '+(1-bit)+'  —  '+items.join(' · '));
   }
   const text=lines.join('\n');
   if(output.textContent!==text)output.textContent=text;
  }
  // A single mutable view reads an immutable frame. Keep its scan across
  // camera changes, and let sync() invalidate it whenever a filter changes.
  function single(model,step,name){
   const caption='Кадр '+step+' · '+name;
   if(frame.textContent!==caption)frame.textContent=caption;
   if(!mask){geometry=null;return null}
   if(geometry!==model||!cache.has(0)){
    geometry=model;
    const result=scan(plane(model),mask,limit,area,exact);
    cache.set(0,result);
    report(new Map([[0,result.totals]]));
   }
   return cache.get(0);
  }
  function close(){tool.dock();inline(false)}
  function toggle(){if(bar.hidden||tool.active())show();else inline(false)}
  function escape(){
   if(bar.hidden||tool.active())return false;
   inline(false);return true;
  }
  return {panel:bar,show,close,toggle,escape,reset,load,render,single,destroy:tool.destroy,sourceChanged:()=>cache.delete(0)};
 }
 return {scan,paint,mount,colors:ink.map(c=>parseInt(c.slice(1),16))};
})();
