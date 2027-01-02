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
  const shift=Math.floor((Math.abs(level)*y+(early?3:0))/4);
  return level<0?extension(level,height,early)-shift:shift;
 }
 function key(id,q,axis){
  return id+'-'+(axis&&id!==1?axis.id+'-':'')+q;
 }
 function mount(panes,button,names,historySheet,changed){
  let open=false,base=2,picked='',sign=1,signature='',list=[],extra=0;
  const overrides=new Map(),phases=new Set();
  const validKey=/^[1-7]-(?:(?:diag|anti|h|v)-)?[0-3]$/;
  const panel=document.createElement('div');
  panel.id='sp-edge-tools';panel.hidden=true;panel.setAttribute('role','group');
  panel.setAttribute('aria-label','Выравнивание по границе Серпинского');
  panel.innerHTML=`<label>Серп <select aria-label="Ряд треугольников"></select></label>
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
  function save(){
   const url=new URL(location.href);
   if(open)url.searchParams.set('serpEdge',String(base));else url.searchParams.delete('serpEdge');
   if(open&&overrides.size)url.searchParams.set('edgeRows',Array.from(overrides,([k,v])=>k+':'+v).join(','));
   else url.searchParams.delete('edgeRows');
   if(open&&phases.size)url.searchParams.set('edgeEarly',[...phases].join(','));
   else url.searchParams.delete('edgeEarly');
   if(open&&picked)url.searchParams.set('edgePick',picked);else url.searchParams.delete('edgePick');
   history.replaceState(history.state,'',url);
   changed();
  }
  function apply(level){
   if(picked)historySheet.keepEdge();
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
   picked=params.get('edgePick')||'';sign=Math.sign(get(picked))||1;
  }
  function show(hidden){
   button.hidden=hidden;panel.hidden=hidden||!open;
   rail.hidden=panel.hidden||!panes.classList.contains('sp-paired')&&!panes.classList.contains('sp-joined');
   button.setAttribute('aria-pressed',String(open&&!hidden));
   panes.classList.toggle('sp-serp-edge',!panel.hidden);
   if(panel.hidden)extra=0;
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
   const current=get(picked),mixed=!picked&&overrides.size>0;
   for(const b of arrows)b.setAttribute('aria-pressed',String(!mixed&&Number(b.dataset.dir)===(Math.sign(current)||sign)));
   rates.forEach((b,i)=>b.setAttribute('aria-pressed',String(!mixed&&levels[i]===Math.abs(current))));
   round.disabled=mixed||current%4===0;
   round.setAttribute('aria-pressed',String(!round.disabled&&early(picked)));
   extra=Math.max(0,...list.map(k=>extension(get(k),r,early(k))));
   const caption=mixed?'Разные уровни':'+'+extension(current,r,early(picked))+' кл.';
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
    if(group.dataset.value===String(level))continue;
    group.dataset.value=level;
    if(compact){
     group.children[1].textContent=label(level);
     group.children[0].disabled=!level;
     group.children[2].disabled=Math.abs(level)===levels.at(-1);
    }
    else for(const b of group.children){
     const n=Number(b.dataset.rate);
     b.setAttribute('aria-pressed',String(n===Math.abs(level)));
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
  return {panel,load,show,prepare,placeRows,labelShift,get extra(){return extra},
   level:(id,q,axis)=>panel.hidden?0:get(key(id,q,axis)),
   early:(id,q,axis)=>!panel.hidden&&early(key(id,q,axis)),
   headerOffset:r=>{
    const k=picked||list[0];
    return panel.hidden?0:offset(get(k),r-1,r,early(k));
   },
   selected:i=>!panel.hidden&&picked===list[i]};
 }
 return {extension,offset,key,label,neighbour,mount};
})();
if(typeof module!=='undefined')module.exports=SpiralEdges;
