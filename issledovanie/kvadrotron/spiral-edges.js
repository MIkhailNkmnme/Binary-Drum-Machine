// A level is a signed number of quarter-cell steps per displayed row.
// Integer division schedules whole-cell moves, never fractional pixels.
const SpiralEdges=(()=>{
 'use strict';
 const levels=[0,1,2,4,6,8,10,12,14,16,20];
 const labels=['0','¼','½','1','1½','2','2½','3','3½','4','5'];
 function extension(level,height){
  return Math.floor(Math.abs(level)*Math.max(0,height-1)/4);
 }
 function offset(level,y,height){
  const shift=Math.floor(Math.abs(level)*y/4);
  return level<0?extension(level,height)-shift:shift;
 }
 function key(id,q,axis){
  return id+'-'+(axis&&id!==1?axis.id+'-':'')+q;
 }
 function mount(panes,button,names,historySheet,changed){
  let open=false,base=2,picked='',sign=1,signature='',list=[],extra=0;
  const overrides=new Map();
  const panel=document.createElement('div');
  panel.id='sp-edge-tools';panel.hidden=true;panel.setAttribute('role','group');
  panel.setAttribute('aria-label','Выравнивание по границе Серпинского');
  panel.innerHTML=`<label>Серп <select aria-label="Ряд треугольников"></select></label>
   <div><button data-dir="-1" title="Сдвигать нижние строки влево">←</button><button data-dir="1" title="Сдвигать нижние строки вправо">→</button></div>
   <div data-rates></div><output></output><button data-reset title="Снять наклоны со всех рядов">Сбросить</button>`;
  const select=panel.querySelector('select'),info=panel.querySelector('output');
  const rates=levels.map((level,i)=>{
   const b=document.createElement('button');b.textContent=labels[i];b.dataset.level=String(level);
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
  function save(){
   const url=new URL(location.href);
   if(open)url.searchParams.set('serpEdge',String(base));else url.searchParams.delete('serpEdge');
   if(open&&overrides.size)url.searchParams.set('edgeRows',Array.from(overrides,([k,v])=>k+':'+v).join(','));
   else url.searchParams.delete('edgeRows');
   if(open&&picked)url.searchParams.set('edgePick',picked);else url.searchParams.delete('edgePick');
   history.replaceState(history.state,'',url);
   changed();
  }
  function apply(level){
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
  panel.querySelector('[data-reset]').onclick=()=>{picked='';sign=1;apply(0)};
  button.onclick=()=>{open=!open;save()};
  function load(params){
   const value=Number(params.get('serpEdge'));
   open=params.has('serpEdge')&&levels.includes(Math.abs(value));
   base=open?value:2;overrides.clear();
   for(const item of (params.get('edgeRows')||'').split(',',128)){
    const [k,n]=item.split(':');
    if(/^[1-7]-(?:(?:diag|anti|h|v)-)?[0-3]$/.test(k)&&levels.includes(Math.abs(Number(n))))overrides.set(k,Number(n));
   }
   picked=params.get('edgePick')||'';sign=Math.sign(get(picked))||1;
  }
  function show(hidden){
   button.hidden=hidden;panel.hidden=hidden||!open;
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
   extra=extension(Math.max(0,...list.map(k=>Math.abs(get(k)))),r);
   const caption=mixed?'Разные уровни':'+'+extension(current,r)+' кл.';
   if(info.value!==caption)info.value=caption;
   return extra;
  }
  const canvas=historySheet.canvas;
  canvas.addEventListener('pointerdown',e=>{
   const box=historySheet.box;
   if(panel.hidden||!box||e.button)return;
   const rect=canvas.getBoundingClientRect();
   const x=(e.clientX-rect.left)*box.W/rect.width,y=(e.clientY-rect.top)*box.H/rect.height;
   if(x>=box.gutter||y<box.head)return;
   const k=list[Math.floor((y-box.y)/box.dy)];
   if(k){e.stopImmediatePropagation();e.preventDefault();choose(picked===k?'':k)}
  },true);
  return {panel,load,show,prepare,get extra(){return extra},
   level:(id,q,axis)=>panel.hidden?0:get(key(id,q,axis)),
   headerLevel:()=>panel.hidden?0:get(picked||list[0]),
   selected:i=>!panel.hidden&&picked===list[i]};
 }
 return {extension,offset,key,mount};
})();
if(typeof module!=='undefined')module.exports=SpiralEdges;
