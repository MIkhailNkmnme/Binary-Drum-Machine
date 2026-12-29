// Центр поля — неподвижная клетка, x направлен вправо, y вниз.
// У каждого отражения собственная обратная карта совпадает с прямой.
const SpiralAxis=(()=>{
 'use strict';
 const choices=[
  {id:'diag',sign:'↘',name:'Диагональ ↘',first:'влево',xy:(x,y)=>[y,x]},
  {id:'anti',sign:'↗',name:'Диагональ ↗',first:'вправо',xy:(x,y)=>[-y,-x]},
  {id:'h',sign:'↔',name:'Горизонталь',first:'вниз',xy:(x,y)=>[x,-y]},
  {id:'v',sign:'↕',name:'Вертикаль',first:'вверх',xy:(x,y)=>[-x,y]}
 ];
 const get=id=>choices.find(axis=>axis.id===id)||choices[0];
 // Evaluate the four maps without allocating coordinate pairs per pixel.
 function map(side,id){
  const last=side-1;
  switch(id){
   case 'anti':return p=>(last-p%side)*side+last-Math.floor(p/side);
   case 'h':return p=>(last-Math.floor(p/side))*side+p%side;
   case 'v':return p=>p+last-2*(p%side);
   default:return p=>p%side*side+Math.floor(p/side);
  }
 }
 function write(url,id){
  if(id==='diag')url.searchParams.delete('bAxis');
  else url.searchParams.set('bAxis',id);
  return url;
 }
 function buttons(host,change,compact=false){
  const all=choices.map(axis=>{
   const b=document.createElement('button'),label=document.createElement('span');
   b.type='button';b.dataset.bAxis=axis.id;
   if(compact)b.className='gz-hx';
   label.textContent=compact?axis.sign:'Ось B · '+axis.sign;
   b.title=axis.name+' · От центра B идёт '+axis.first;
   b.setAttribute('aria-label',b.title);b.append(label);host.append(b);
   b.onclick=()=>{if(b.getAttribute('aria-pressed')!=='true')change(axis.id)};
   return b;
  });
  return id=>all.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.bAxis===id)));
 }
 return {get,map,write,buttons};
})();
if(typeof module!=='undefined')module.exports=SpiralAxis;
