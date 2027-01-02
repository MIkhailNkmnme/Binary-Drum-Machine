// A level is a signed number of quarter-cell steps per displayed row.
// Integer division schedules whole-cell moves, never fractional pixels.
const SpiralEdges=(()=>{
 'use strict';
 const levels=[0,1,2,4,6,8,10,12,14,16,18,20,22,24,26,28,30];
 function label(level){
  const n=Math.abs(level);
  return (level<0?'−':'')+(n===1?'¼':n%4?(Math.floor(n/4)||'')+'½':String(n/4));
 }
 function neighbour(level,step){
  const i=levels.indexOf(Math.abs(level));
  return (Math.sign(level)||1)*levels[Math.max(0,Math.min(levels.length-1,i+step))];
 }
 function extension(level,height,early=false){
  return Math.floor((Math.abs(level)*Math.max(0,height-1)+(early?3:0))/4);
 }
 function offset(level,y,height,early=false){
  if(typeof level==='object'){
   return level.padding+(level.preset===undefined?atLine(level,y):offset(level.preset,y,height,early));
  }
  const shift=Math.floor((Math.abs(level)*y+(early?3:0))/4);
  return level<0?extension(level,height,early)-shift:shift;
 }
 function key(id,q,axis){
  return id+'-'+(axis&&id!==1?axis.id+'-':'')+q;
 }
 // A manual line is measured after all visible transformations. Undo the
 // previous shear at BOTH endpoints, keeping the first row's original shift.
 function through(a,b){
  if(a.y===b.y)return null;
  const direction=Math.sign(b.y-a.y);
  return {dx:(a.x-b.x+b.shift-a.shift)*direction||0,dy:Math.abs(b.y-a.y),y:a.y,base:a.shift};
 }
 function atLine(line,y){
  return line.base+Math.round((y-line.y)*line.dx/line.dy);
 }
 function lineRange(line,height){
  const a=atLine(line,0),b=atLine(line,height-1);
  return [Math.min(a,b),Math.max(a,b)];
 }
 function parseLine(values){
  const numbers=values.map(Number),[dx,dy,y,base]=numbers;
  if(values.length!==4||values.includes('')||!numbers.every(n=>Number.isSafeInteger(n)&&Math.abs(n)<=1e8)||dy<=0||y<0)return null;
  return {dx,dy,y,base};
 }
 function lineTool(panes,panel,hit,finish,pause){
  const pen=panel.querySelector('[data-line]');
  const guide=document.createElement('div');
  guide.id='sp-edge-guide';guide.hidden=true;
  guide.innerHTML='<i></i><b></b><em></em><span>1</span><span>2</span><output></output>';
  panes.append(guide);
  const [line,vertical,arrow,dot1,dot2,hint]=guide.children;
  let active=false,start=null,press=null;
  const tell=message=>{hint.textContent=message};
  function place(node,x,y){node.style.left=x+'px';node.style.top=y+'px'}
  function preview(e){
   const x=e.clientX,y=e.clientY;
   place(hint,Math.min(x+14,Math.max(0,innerWidth-hint.offsetWidth-6)),y<65?y+34:y-50);
   if(!start)return;
   const dx=x-start.cx,dy=y-start.cy;
   place(line,start.cx,start.cy);line.style.width=Math.hypot(dx,dy)+'px';
   line.style.transform='rotate('+Math.atan2(dy,dx)+'rad)';
   place(vertical,start.cx,Math.min(start.cy,y));vertical.style.height=Math.abs(dy)+'px';
   place(arrow,x,y);arrow.style.width=Math.abs(dx)+'px';
   arrow.style.transform=dx>0?'rotate(180deg)':'none';
   arrow.hidden=Math.abs(dx)<12;
   place(dot1,start.cx,start.cy);place(dot2,x,y);
  }
  function toggle(on){
   start=press=null;active=on;guide.hidden=!on;
   guide.classList.remove('marked');
   pen.setAttribute('aria-pressed',String(on));
   panes.classList.toggle('sp-draw-edge',on);
   if(on){
    pause();tell('1 · Укажите точку, которая останется на месте');
    const box=panel.getBoundingClientRect();
    place(hint,box.left+4,box.bottom+4);
   }
  }
  pen.onclick=()=>toggle(!active);
  panes.addEventListener('pointerdown',e=>{
   if(!active||e.button||!(e.target instanceof HTMLCanvasElement))return;
   e.preventDefault();e.stopImmediatePropagation();
   if(press)return;
   const p=hit(e);
   if(!p){tell('Укажите точку внутри треугольника');return}
   press={id:e.pointerId,second:!!start};
   e.target.setPointerCapture(e.pointerId);
   if(!start){
    start=p;guide.classList.add('marked');
    tell('2 · Эта точка сдвинется на вертикаль первой');
   }
   preview(e);
  },true);
  panes.addEventListener('pointermove',e=>{
   if(!active||!(e.target instanceof HTMLCanvasElement))return;
   preview(e);
  },true);
  panes.addEventListener('pointerup',e=>{
   if(!active||press?.id!==e.pointerId)return;
   e.stopImmediatePropagation();e.preventDefault();
   const second=press.second;press=null;
   if(!second&&Math.hypot(e.clientX-start.cx,e.clientY-start.cy)<5)return;
   const end=hit(e);
   if(!end||end.key!==start.key||end.frame!==start.frame||start.canvas!==end.canvas){
    tell('Выберите вторую точку в том же треугольнике');return;
   }
   const slope=through(start,end);
   if(!slope){tell('Выберите другую строку выше или ниже первой');return}
   if(!finish(start,slope))tell('Слишком широкий рисунок. Разнесите точки по высоте.');
  },true);
  panes.addEventListener('pointercancel',()=>{if(active)toggle(false)},true);
  document.addEventListener('keydown',e=>{
   if(active&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();toggle(false)}
  },true);
  panes.addEventListener('wheel',()=>{if(active)toggle(false)},true);
  window.addEventListener('resize',()=>{if(active)toggle(false)});
  return ()=>{if(active)toggle(false)};
 }
 function mount(panes,button,names,historySheet,single,pause,changed){
  let open=false,base=2,picked='',sign=1,signature='',list=[],extra=0;
  const overrides=new Map(),phases=new Set();
  const validKey=/^[1-7]-(?:(?:diag|anti|h|v)-)?[0-3]$/;
  const panel=document.createElement('div');
  panel.id='sp-edge-tools';panel.hidden=true;panel.setAttribute('role','group');
  panel.setAttribute('aria-label','Выравнивание по границе Серпинского');
  panel.innerHTML=`<label>Серп <select aria-label="Ряд треугольников"></select></label>
   <div><button data-line aria-pressed="false" title="Укажите две точки или протяните линию. Esc — отменить">╱ По 2 точкам</button>
   <button data-undo-line title="Отменить линию в выбранном ряду" aria-label="Отменить линию">↶</button></div>
   <div><button data-dir="-1" title="Сдвигать нижние строки влево">←</button><button data-dir="1" title="Сдвигать нижние строки вправо">→</button></div>
   <div data-rates></div>
   <button data-early title="При дробном наклоне сдвинуть на клетку раньше. Для ½ получится 0, 1, 1, 2… вместо 0, 0, 1, 1…">Шаг раньше</button>
   <output></output><button data-reset title="Снять наклоны со всех рядов">Сбросить</button>`;
  const select=panel.querySelector('select'),info=panel.querySelector('output');
  const rates=levels.map(level=>{
   const b=document.createElement('button');b.textContent=label(level);b.dataset.level=String(level);
   b.title=level?'Сдвиг за 4 строки в клетках — '+level+' · Только целые клетки':'Без сдвига в выбранном ряду';
   b.onclick=()=>apply(level*sign);
   panel.querySelector('[data-rates]').append(b);return b;
  });
  const arrows=[...panel.querySelectorAll('[data-dir]')];
  for(const b of panel.querySelectorAll('button'))b.type='button';
  panes.append(panel);
  // The four previews share the square grid. Reserve space above it for
  // the toolbar even if the presets wrap onto another line.
  new ResizeObserver(()=>{
   panes.style.setProperty('--edge-panel-height',panel.offsetHeight+'px');
  }).observe(panel);
  const get=k=>overrides.get(k)??base;
  // Alternating subrows can fall on different sides of a fractional line.
  // Remember the rounding choice for each slope separately.
  const phaseKey=k=>(k||'all')+':'+Math.abs(get(k));
  function early(k){
   const common=phases.has('all:'+Math.abs(get(k)));
   return k&&phases.has(phaseKey(k))?!common:common;
  }
  const round=panel.querySelector('[data-early]');
  round.onclick=()=>{
   const tag=phaseKey(picked);
   if(picked)historySheet.keepEdge();
   else for(const value of phases)if(value.endsWith(':'+Math.abs(base))&&value!==tag)phases.delete(value);
   if(phases.has(tag))phases.delete(tag);else phases.add(tag);
   save();
  };
  const lines=new Map(),previous=new Map(),rendered=new Map();
  let height=0,padding=0;
  const undo=panel.querySelector('[data-undo-line]');
  const current=k=>rendered.get(k)??get(k);
  function point(e){
   const c=e.target,rect=c.getBoundingClientRect();
   const fx=(e.clientX-rect.left)/rect.width,fy=(e.clientY-rect.top)/rect.height;
   if(fx<0||fy<0||fx>=1||fy>=1||!height)return null;
   let x,y,k,frame=0,camera;
   if(c===historySheet.canvas||c===single.canvas){
    const history=c===historySheet.canvas;
    camera=history?historySheet:single;
    const box=camera.box;if(!box)return null;
    const {u,span,gap}=box,px=fx*box.W,py=fy*box.H;
    if(history&&(px<box.gutter||py<box.head))return null;
    const dy=history?box.dy:height*u+box.line+gap;
    const dx=history?box.dx:span*u+gap;
    const row=Math.floor((py-box.y)/dy);
    frame=box.joined?0:Math.floor((px-box.x)/dx);
    if(row<0||frame<0||frame>=(history?box.cols:4))return null;
    k=list[history?row:4*row+frame];
    x=Math.floor((px-box.x-frame*dx)/u);
    y=Math.floor((py-box.y-row*dy)/u);
    if(x<0||x>=span+(box.joined?box.cols-1:0)||y<0||y>=height)return null;
   }else{
    k=c.dataset.edgeKey;
    x=Math.floor(fx*(2*height+extra));y=Math.floor(fy*height);
   }
   if(!k||!list.includes(k))return null;
   const shift=offset(current(k),y,height,early(k))-padding;
   return {key:k,x,y,shift,frame,camera,canvas:c,cx:e.clientX,cy:e.clientY};
  }
  const cancelLine=lineTool(panes,panel,point,(first,slope)=>{
   // Joined strips only allocate the visible interval. Individual tiles
   // need a complete raster, including the two samples used by A+B.
   const [left,right]=lineRange(slope,height);
   if(!panes.classList.contains('sp-joined')&&2*height+Math.max(padding,-left)+Math.max(extra-padding,right)>16383)return false;
   picked=first.key;
   if(first.camera)first.camera.pinLine(first.frame,padding);
   previous.set(picked,lines.get(picked));
   lines.set(picked,slope);
   save();return true;
  },pause);
  undo.onclick=()=>{
   if(!lines.has(picked))return;
   if(!historySheet.canvas.hidden)historySheet.pinLine(0,padding);
   if(previous.get(picked))lines.set(picked,previous.get(picked));
   else lines.delete(picked);
   previous.delete(picked);
   save();
  };
  function positionRows(r){
   rendered.clear();height=r;padding=0;
   let right=0;
   for(const k of list){
    const line=lines.get(k);
    if(line){
     const [a,b]=lineRange(line,r);
     if(panes.classList.contains('sp-joined')||2*r+Math.max(padding,-a)+Math.max(right,b)<=16383){
      padding=Math.max(padding,-a);right=Math.max(right,b);
      rendered.set(k,{...line});continue;
     }
    }
    right=Math.max(right,extension(get(k),r,early(k)));
   }
   for(const k of list){
    if(rendered.has(k))rendered.get(k).padding=padding;
    else if(padding)rendered.set(k,{preset:get(k),padding});
   }
   return right+padding;
  }
  function save(){
   cancelLine();
   const url=new URL(location.href);
   if(open)url.searchParams.set('serpEdge',String(base));else url.searchParams.delete('serpEdge');
   if(open&&overrides.size)url.searchParams.set('edgeRows',Array.from(overrides,([k,v])=>k+':'+v).join(','));
   else url.searchParams.delete('edgeRows');
   if(open&&phases.size)url.searchParams.set('edgeEarly',[...phases].join(','));
   else url.searchParams.delete('edgeEarly');
   if(open&&lines.size)url.searchParams.set('edgeLines',Array.from(lines,([k,s])=>[k,s.dx,s.dy,s.y,s.base].join(':')).join(','));
   else url.searchParams.delete('edgeLines');
   if(open&&picked)url.searchParams.set('edgePick',picked);else url.searchParams.delete('edgePick');
   history.replaceState(history.state,'',url);
   changed();
  }
  function apply(level){
   const manual=picked&&lines.has(picked);
   if(picked){lines.delete(picked);previous.delete(picked)}
   else{lines.clear();previous.clear()}
   if(manual&&!historySheet.canvas.hidden)historySheet.pinLine(0,padding);
   else if(picked)historySheet.keepEdge();
   if(!picked){base=level;overrides.clear()}
   else if(level===base)overrides.delete(picked);
   else overrides.set(picked,level);
   save();
  }
  function choose(k){
   picked=k;sign=Math.sign(get(picked))||sign;save();
  }
  select.onchange=()=>choose(select.value);
  for(const b of arrows)b.onclick=()=>{
   sign=Number(b.dataset.dir);
   if(get(picked))apply(Math.abs(get(picked))*sign);
   else save();
  };
  panel.querySelector('[data-reset]').onclick=()=>{picked='';sign=1;phases.clear();apply(0)};
  button.onclick=()=>{open=!open;save()};
  function load(params){
   const value=Number(params.get('serpEdge'));
   open=params.has('serpEdge')&&levels.includes(Math.abs(value));
   base=open?value:2;overrides.clear();
   for(const item of (params.get('edgeRows')||'').split(',',128)){
    const [k,n]=item.split(':');
    if(validKey.test(k)&&levels.includes(Math.abs(Number(n))))overrides.set(k,Number(n));
   }
   phases.clear();
   for(const item of (params.get('edgeEarly')||'').split(',',1024)){
    const [k,n]=item.split(':');
    if((k==='all'||validKey.test(k))&&levels.includes(+n)&&+n%4)phases.add(k+':'+Number(n));
   }
   lines.clear();previous.clear();
   for(const item of (params.get('edgeLines')||'').split(',',128)){
    const [k,...parts]=item.split(':'),line=parseLine(parts);
    if(validKey.test(k)&&line)lines.set(k,line);
   }
   picked=params.get('edgePick')||'';sign=Math.sign(get(picked))||1;
  }
  function show(hidden){
   cancelLine();
   button.hidden=hidden;panel.hidden=hidden||!open;
   panel.querySelector('[data-line]').disabled=panes.classList.contains('sp-overlay');
   rail.hidden=panel.hidden||!panes.classList.contains('sp-paired')&&!panes.classList.contains('sp-joined');
   button.setAttribute('aria-pressed',String(open&&!hidden));
   panes.classList.toggle('sp-serp-edge',!panel.hidden);
   if(panel.hidden){extra=padding=0;rendered.clear()}
  }
  function prepare(rows,r){
   if(panel.hidden)return 0;
   list=rows.map(({id,q,axis})=>key(id,q,axis));
   const sig=list.join(',');
   if(sig!==signature){
    signature=sig;
    select.replaceChildren(new Option('Все ряды',''),...rows.map(({id,q,axis},i)=>
     new Option([names[id],id!==1&&axis?.sign,'↑→↓←'[q]].filter(Boolean).join(' '),list[i])));
   }
   if(!list.includes(picked))picked='';
   if(select.value!==picked)select.value=picked;
   const current=get(picked),manual=lines.get(picked),mixed=!picked&&(overrides.size>0||lines.size>0);
   undo.disabled=!manual;
   for(const b of arrows){
    b.disabled=!!manual;
    b.setAttribute('aria-pressed',String(!mixed&&!manual&&Number(b.dataset.dir)===(Math.sign(current)||sign)));
   }
   rates.forEach((b,i)=>b.setAttribute('aria-pressed',String(!mixed&&!manual&&levels[i]===Math.abs(current))));
   round.disabled=!!manual||mixed||current%4===0;
   round.setAttribute('aria-pressed',String(!round.disabled&&early(picked)));
   extra=positionRows(r);
   const caption=manual&&!rendered.has(picked)?'Линия шире холста':manual?'Линия '+manual.dx+'/'+manual.dy:mixed?'Разные уровни':'+'+extension(current,r,early(picked))+' кл.';
   if(info.value!==caption)info.value=caption;
   return extra;
  }
  // Keep a real button group next to each visible triangle, sharing the
  // canvas grid cell so scrolling, browser zoom and clipping stay in sync.
  const canvas=historySheet.canvas,rail=document.createElement('div');
  rail.id='sp-edge-rows';rail.hidden=true;panes.append(rail);
  const groups=new Map();
  rail.addEventListener('wheel',e=>{
   e.preventDefault();
   canvas.dispatchEvent(new WheelEvent('wheel',e));
  },{passive:false});
  function makeGroup(k,compact){
   const group=document.createElement('div');
   const name=select.options[list.indexOf(k)+1].text;
   group.dataset.edgeRow=k;
   group.setAttribute('role','group');group.setAttribute('aria-label','Серп · '+name);
   group.classList.toggle('compact',compact);
   for(const n of compact?['prev','pick','next']:levels.filter(v=>v!==1)){
    const b=document.createElement('button');
    b.type='button';b.dataset.rate=n;
    const title=n==='prev'?'Уменьшить':n==='next'?'Увеличить':n==='pick'?'Выбрать треугольник':'Наклон '+label(n);
    b.title=name+' · '+title;b.setAttribute('aria-label',b.title);
    b.textContent=n==='prev'?'−':n==='next'?'+':n==='pick'?'':label(n);
    b.onclick=()=>{
     if(n==='pick'){choose(k);return}
     const old=get(k);
     sign=Math.sign(old)||(picked===k?sign:1);picked=k;
     apply(sign*(compact?neighbour(Math.abs(old),n==='prev'?-1:1):n));
    };
    group.append(b);
   }
   groups.set(k,group);rail.append(group);
   return group;
  }
  function placeRows(box,top,bottom){
   if(rail.hidden)return;
   const {head,H,gutter,dpr,y,dy,gap}=box;
   rail.style.width=gutter/dpr+'px';
   rail.style.clipPath='inset('+head/dpr+'px 0 0)';
   const live=new Set();
   for(let i=top;i<bottom;i++){
    const start=Math.max(head,y+i*dy),end=Math.min(H,y+(i+1)*dy-gap);
    const room=(end-start)/dpr;
    if(room<38||gutter/dpr<64)continue;
    const compact=room<218,k=list[i],level=get(k);
    live.add(k);
    let group=groups.get(k);
    if(group&&group.classList.contains('compact')!==compact){group.remove();group=null}
    if(!group)group=makeGroup(k,compact);
    group.style.top=(start+end)/(2*dpr)+'px';
    const manual=lines.has(k),value=manual?'line':String(level);
    if(group.dataset.value===value)continue;
    group.dataset.value=value;
    if(compact){
     group.children[1].textContent=manual?'╱':label(level);
     group.children[0].disabled=!level;
     group.children[2].disabled=Math.abs(level)===levels.at(-1);
    }
    else for(const b of group.children){
     const n=Number(b.dataset.rate);
     b.setAttribute('aria-pressed',String(!manual&&n===Math.abs(level)));
     b.textContent=label(level<0?-n:n);
    }
   }
   for(const [k,group] of groups)if(!live.has(k)){group.remove();groups.delete(k)}
  }
  function labelShift(height,width){
   if(rail.hidden||width<64||height<38)return 0;
   return height<218?10:96;
  }
  canvas.addEventListener('pointerdown',e=>{
   const box=historySheet.box;
   if(panel.hidden||!box||e.button)return;
   const rect=canvas.getBoundingClientRect();
   const x=(e.clientX-rect.left)*box.W/rect.width,y=(e.clientY-rect.top)*box.H/rect.height;
   if(x>=box.gutter||y<box.head)return;
   const k=list[Math.floor((y-box.y)/box.dy)];
   if(k){e.stopImmediatePropagation();e.preventDefault();choose(picked===k?'':k)}
  },true);
  return {panel,load,show,prepare,placeRows,labelShift,get extra(){return extra},get padding(){return padding},
   level:(id,q,axis)=>panel.hidden?0:current(key(id,q,axis)),
   early:(id,q,axis)=>!panel.hidden&&early(key(id,q,axis)),
   headerOffset:r=>{
    const k=picked||list[0];
    return panel.hidden?0:offset(current(k),r-1,r,early(k));
   },
   selected:i=>!panel.hidden&&picked===list[i]};
 }
 return {extension,offset,key,label,neighbour,through,atLine,lineRange,parseLine,mount};
})();
if(typeof module!=='undefined')module.exports=SpiralEdges;
