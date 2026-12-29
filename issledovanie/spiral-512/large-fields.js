'use strict';
// Compare the very same coordinates at two shifts. Only the viewport is cropped.
function mountLargeFields(small,large,length){
 const el=id=>document.getElementById('big-'+id);
 const delta=el('delta'),xor=el('xor'),source=el('source'),step=el('step'),range=el('range');
 const zero=el('zero'),order=el('order'),overview=el('overview');
 const {slot,resolve,dark}=SpiralPalette,colors=resolve();
 const tone=(channel,bit)=>colors[channel==='A'?(bit==='1'?slot.a1:slot.zoomA):(bit==='1'?slot.b1:slot.zoomB)];
 const size=7,unit=delta.width/size,half=unit/2;
 const params=new URLSearchParams(location.search);
 let model,n,s,x,y,x0,y0;
 function select(at,spot,remember=true){
  model=source.value==='7'?small:large;
  n=model===small?28:length;
  step.max=range.max=n-1;
  x=y=model.r;
  if(spot&&+spot[1]<model.side&&+spot[2]<model.side){
   x=+spot[1];y=+spot[2];
  }
  show(at,remember);
 }
 function read(x,y,ref){
  const p=y*model.side+x,current=model.read(p,s),old=model.read(p,ref);
  const a={id:'A',bit:current.u,old:old.u,num:current.i};
  const b={id:'B',bit:current.v,old:old.v,num:current.j};
  const columns=order.checked&&SpiralLayout.bFirst(a.num,b.num)?[b,a]:[a,b];
  const result=a.num<0||b.num<0?null:a.bit^b.bit;
  return {a,b,columns,result};
 }
 function tile(g,x,y,w,fill,text){
  g.fillStyle=fill;g.fillRect(x+1,y+1,w-2,w-2);
  g.fillStyle=dark(fill)?'#fff':'#061422';
  g.font='bold '+(w===half?25:38)+'px monospace';
  g.fillText(text,x+w/2,y+w/2+1);
 }
 function render(canvas,ref){
  const g=canvas.getContext('2d');
  g.fillStyle=colors[slot.bg];g.fillRect(0,0,canvas.width,canvas.height);
  g.textAlign='center';g.textBaseline='middle';
  for(let row=0;row<size;row++)for(let col=0;col<size;col++){
   const {columns,result}=read(x0+col,y0+row,ref),l=col*unit,t=row*unit;
   if(canvas===xor){
    if(result===null)continue;
    if(overview.checked){
     tile(g,l,t,unit,colors[result?slot.xor1:slot.xor0],result);
     continue;
    }
   }
   columns.forEach(({id,num,bit,old},i)=>{
    if(num<0)return;
    tile(g,l+i*half,t,half,tone(id,bit),bit);
    tile(g,l+i*half,t+half,half,tone(id,old),bit^old);
   });
  }
  g.lineWidth=4;g.strokeStyle='#ffed50';
  g.strokeRect((x-x0)*unit+2,(y-y0)*unit+2,unit-4,unit-4);
 }
 function detail(ref){
  const {a,b,columns,result}=read(x,y,ref);
  const value=v=>v??'·';
  el('coord').textContent='Клетка ('+(x-model.r)+', '+(y-model.r)+')';
  el('read').textContent='Кадр '+ref+' → '+s+' · AB '+value(a.old)+value(b.old)+' → '+value(a.bit)+value(b.bit);
  const table=el('cell');table.replaceChildren();
  function add(text,bg,fg){
   const node=document.createElement('span');
   node.textContent=text;
   if(bg)node.style.background=bg;
   node.style.color=fg||(dark(bg)?'#fff':'#061422');
   table.append(node);
  }
  add('Источник',null,'var(--mute)');
  for(const c of columns)add(c.id+(c.num<0?' · —':' №'+(c.num+1)),null,c.id==='A'?'var(--blue)':'var(--pink)');
  for(const lower of [false,true]){
   add(lower?'Изменился':'Сейчас',null,'var(--mute)');
   for(const c of columns){
    if(c.num<0)add('',colors[slot.bg]);
    else add(lower?c.old^c.bit:c.bit,tone(c.id,lower?c.old:c.bit));
   }
  }
  el('result').textContent=result===null?(a.num<0&&b.num<0?'Оба входа пусты':'Без пары · XOR пуст'):'XOR = '+a.bit+' ⊕ '+b.bit+' = '+result;
 }
 function show(at,remember=true){
  s=(at+n)%n;step.value=range.value=s;
  const ref=zero.checked?0:(s+n-1)%n;
  const start=p=>Math.max(0,Math.min(model.side-size,p-(size-1)/2));
  x0=start(x);y0=start(y);
  render(delta,ref);render(xor,ref);detail(ref);
  el('crop').textContent=model===small?'Всё поле 7 × 7':'Фрагмент 7 × 7 из 363 × 363';
  const url=new URL('../kvadrotron/?v=256&pane=six&empty=0&pitch=24',location.href);
  if(order.checked)url.searchParams.set('order','source');
  if(zero.checked)url.searchParams.set('compare','zero');
  url.searchParams.set('spot',x+','+y);
  url.hash='spiral/serp/'+source.value+'/'+n+'/both/'+s;
  el('open').href=url;
  if(remember){
   const here=new URL(location.href);
   here.hash='large-fields';
   const set=(key,v)=>v===null?here.searchParams.delete(key):here.searchParams.set(key,v);
   set('big',model===small?null:'512');
   set('bigStep',s);
   set('bigSpot',x===model.r&&y===model.r?null:x+','+y);
   set('bigZero',zero.checked?'1':null);
   set('bigOverview',overview.checked?'1':null);
   set('order',order.checked?'source':null);
   history.replaceState(history.state,'',here);
  }
 }
 for(const canvas of [delta,xor]){
  canvas.onclick=e=>{
   const box=canvas.getBoundingClientRect();
   const cell=f=>Math.max(0,Math.min(size-1,Math.floor(f*size)));
   x=x0+cell((e.clientX-box.left)/box.width);
   y=y0+cell((e.clientY-box.top)/box.height);
   show(s);
  };
  canvas.onkeydown=e=>{
   const move={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
   if(!move)return;
   e.preventDefault();
   const bound=p=>Math.max(0,Math.min(model.side-1,p));
   x=bound(x+move[0]);y=bound(y+move[1]);show(s);
  };
 }
 el('prev').onclick=()=>show(s-1);
 el('next').onclick=()=>show(s+1);
 el('center').onclick=()=>{x=y=model.r;show(s)};
 el('edge').onclick=()=>{
  const p=model.a.findIndex((v,k)=>v>=0&&model.b[k]<0);
  x=p%model.side;y=Math.floor(p/model.side);show(s);
 };
 step.onchange=()=>show(step.value&&step.validity.valid?step.valueAsNumber:s);
 range.oninput=()=>show(range.valueAsNumber);
 for(const input of [zero,order,overview])input.onchange=()=>show(s);
 const example=()=>source.value==='7'?2:494;
 source.onchange=()=>select(example());
 if(params.get('big')==='512')source.value='512';
 order.checked=params.get('order')==='source';
 zero.checked=params.get('bigZero')==='1';
 overview.checked=params.get('bigOverview')==='1';
 const initial=Number(params.get('bigStep'));
 select(params.has('bigStep')&&Number.isSafeInteger(initial)&&initial>=0&&initial<(source.value==='7'?28:length)?initial:example(),
  params.get('bigSpot')?.match(/^(\d+),(\d+)$/),false);
}
