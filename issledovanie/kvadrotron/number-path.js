// Путь положительных чисел из «Шкалы» в координатах готовой сборки ABCDEF.
kvCatalog.mountNumberPath=function(host,changed){
 'use strict';
 const get=id=>host.querySelector('#sq-path-'+id);
 const toggle=get('toggle'),bar=get('bar'),input=get('bits'),strip=get('strip');
 const counts=get('counts'),detail=get('detail'),pairs=get('pairs');
 const colors={number:'#83d5ff',same:'#7be4b6',anti:'#ff91bb',axis:'#ffda72',blank:'#9cacc0'};
 let enabled=false,active=false,selected=0,entries=[],lastCubes=null,lastKey='',bits='';
 const clean=value=>String(value??'').replace(/[.·]/g,'-').replace(/[^01-]/g,'').slice(0,63);

 // The completed level of both 2k−1 and 2k is v2(2k). The apex at
 // Y=0 belongs to A. Excel's extra display row 0 is not a positive integer.
 function target(n){
  const even=n+(n&1),level=31-Math.clz32(even&-even),corner=(level-1)%4;
  const x=corner<2?1-(n&1):n&1;
  const z=corner===1||corner===2?(n&1?-1:1):0;
  return {n,x,y:n,z,level};
 }
 function describe(n){
  if(n>bits.length)return {kind:'number',bit:''};
  const other=bits.length+1-n,bit=bits[n-1],opposite=bits[other-1];
  const kind=bit==='-'||opposite==='-'?'blank':other===n?'axis':bit===opposite?'same':'anti';
  return {kind,other,bit:bit==='-'?'·':bit};
 }
 function summarize(){
  const groups={same:0,anti:0,blank:0};
  for(let i=1;i<=Math.floor(bits.length/2);i++)groups[describe(i).kind]++;
  pairs.replaceChildren();
  if(!bits)return;
  for(const [kind,title] of [['same','Совпали'],['anti','Антибиты'],['blank','Без пары']]){
   if(kind==='blank'&&!groups.blank)continue;
   const tag=document.createElement('b');
   tag.style.color=colors[kind];tag.textContent=title+' '+groups[kind];pairs.append(tag);
  }
  const xor=document.createElement('b');
  xor.textContent='XOR '+[...bits].map((bit,i)=>{
   const mirror=bits[bits.length-1-i];
   return bit==='-'||mirror==='-'?'·':Number(bit!==mirror);
  }).join('');
  xor.title='Сравнение с обратной записью. 1 — противоположные биты, 0 — равные, точка — нет данных';
  pairs.append(xor);
  if(bits.length%2){
   const n=(bits.length+1)/2,tag=document.createElement('b');
   tag.style.color=colors.axis;tag.textContent='Ось №'+n+' · '+describe(n).bit;pairs.append(tag);
  }
 }
 function label(p){
  const value=p.bit?' · '+(p.bit==='·'?'пропуск':'бит '+p.bit):'';
  const source=p.outside?'за пределами рядов':!p.cell?'нет кубика':p.cell.members+(p.hidden?' · скрыт':'');
  return '№'+p.n+value+' · X '+p.x+' Y '+p.y+' Z '+p.z+' · '+source;
 }
 function focus(){
  const p=entries[selected-1],other=p&&entries[p.other-1];
  for(const entry of entries){
   entry.button.setAttribute('aria-pressed',String(p===entry||other===entry));
  }
  detail.textContent=p?label(p)+(other&&other!==p?' ↔ '+label(other):''):
   'Нажмите номер для координат · × нет кубика · точка в записи означает пропуск';
 }
 function sync(){
  toggle.setAttribute('aria-pressed',String(enabled));
  bar.hidden=!active||!enabled;
 }
 function update(cubes,height,isVisible){
  if(bar.hidden)return;
  // Match actual centers only. A hidden row or a cut is not a hole.
  const mask=cubes.map(d=>isVisible(d)?'1':'0').join('');
  const key=[height,bits,mask].join('/');
  if(lastCubes===cubes&&lastKey===key)return;
  lastCubes=cubes;lastKey=key;
  const byRow=new Map(cubes.map((d,i)=>[d.y,{cell:d,hidden:mask[i]==='0'}]));
  const size=Math.max(height-1,bits.length);
  entries=[];strip.replaceChildren();
  let missing=0,hidden=0;
  for(let n=1;n<=size;n++){
   const p={...target(n),...describe(n),...byRow.get(n),outside:n>=height};
   if(!p.outside&&!p.cell)missing++;
   if(p.hidden)hidden++;
   const b=p.button=document.createElement('button');
   b.type='button';b.className='btn';b.style.setProperty('--path-color',colors[p.kind]);
   b.toggleAttribute('data-missing',!p.cell);b.toggleAttribute('data-clipped',!!p.hidden);
   b.title=label(p);b.setAttribute('aria-label',b.title);
   for(const value of [n,p.bit||' ',p.outside?'…':p.cell?.members||'×']){
    const line=document.createElement('b');line.textContent=value;b.append(line);
   }
   b.onclick=()=>{selected=selected===n?0:n;focus();changed(false);};
   entries.push(p);strip.append(b);
  }
  if(selected>size)selected=0;
  counts.textContent='В сборке '+(height-1-missing)+' из '+(height-1)+' · Нет кубика '+missing+
   (hidden?' · Скрыто '+hidden:'')+(bits.length>=height?' · Для всей записи нужно рядов '+(bits.length+1):'');
  summarize();focus();
 }
 toggle.onclick=()=>{enabled=!enabled;sync();changed(true);};
 input.oninput=()=>{
  bits=clean(input.value);
  if(input.value!==bits)input.value=bits;
  selected=0;changed(true);
 };
 input.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter')input.blur();};

 function paint(ctx,visible,axes,cube,project){
  // Fade the entire background once, so stacked outer faces cannot
  // collectively hide the selected cubes. Draw only matched centers.
  ctx.save();ctx.setTransform(1,0,0,1,0,0);
  ctx.globalCompositeOperation='destination-out';ctx.globalAlpha=.84;
  ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);ctx.restore();
  const pair=entries[selected-1]?.other;
  // A cross is a coordinate marker only. Never add a cube to an empty site.
  for(const p of entries){
   if(p.cell||p.outside)continue;
   const point=project(p);
   if(!point)continue;
   const [x,y,r]=point;
   ctx.save();ctx.translate(x,y);ctx.globalAlpha=1;
   ctx.strokeStyle=p.n===selected||p.n===pair?'#fff':'#ff876c';ctx.lineWidth=2;
   ctx.beginPath();ctx.moveTo(-r,-r);ctx.lineTo(r,r);ctx.moveTo(-r,r);ctx.lineTo(r,-r);ctx.stroke();
   ctx.restore();
  }
  const route=[];
  for(const v of visible){
   const p=entries[v.d.y-1];
   if(!p||p.cell!==v.d)continue;
   const depth=v.d.x*axes[0][2]+v.d.y*axes[1][2]+v.d.z*axes[2][2];
   route.push({...v,p,depth,lit:p.n===selected||p.n===pair});
  }
  route.sort((a,b)=>Number(a.lit)-Number(b.lit)||a.depth-b.depth);
  for(const {x,y,edge,p,d,mesh,lit} of route){
   const color=colors[p.kind];
   ctx.save();ctx.translate(x,y);ctx.scale(edge,edge);
   cube(ctx,edge,d.phase,1,2,color,mesh,true);
   ctx.restore();
   if(edge<8&&!lit)continue;
   ctx.save();ctx.translate(x,y);ctx.globalAlpha=1;
   const font=Math.max(lit?13:8,Math.min(21,edge*.48));
   ctx.font='bold '+font+'px monospace';ctx.textAlign='center';ctx.textBaseline='middle';
   const text=p.bit||String(p.n);
   const w=ctx.measureText(text).width+4,h=font+3;
   ctx.fillStyle='#081722';ctx.fillRect(-w/2,-h/2,w,h);
   if(lit){ctx.strokeStyle='#ffffff';ctx.lineWidth=2;ctx.strokeRect(-w/2,-h/2,w,h);}
   ctx.fillStyle=color;ctx.fillText(text,0,0);ctx.restore();
  }
 }
 return {
  get enabled(){return enabled&&active;},
  setActive(value){active=value;sync();},
  restore(m){
   enabled=m.numberPath===true;bits=clean(m.pathBits);input.value=bits;
   selected=0;lastCubes=null;sync();
  },
  snapshot:()=>({numberPath:enabled,pathBits:bits}),
  update,paint,target
 };
};
