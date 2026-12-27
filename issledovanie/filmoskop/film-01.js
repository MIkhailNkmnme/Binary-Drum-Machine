// «Девять уровней ромба». Исходный кадр Кватроскопа I, 384 ряда,
// нечётная шахматка, шаг в половину рамки, правило «хотя бы 1».
// Для этого построения на нечётном ряду r ровно r единиц.
// X отсчитывается от середины 768 столбцов, Y от центра ряда 384.
(()=>{
 'use strict';
 const rows=384,sizes=[1,2,4,8,16,32,64,128,256];
 const colors=['#F48080','#F4B280','#F4E180','#B8F480','#80F4B2','#80F4F0','#80CCF4','#8096F4','#C080F4'];
 const quarters=[{x:0,y:0},{x:1,y:-1},{x:1,y:0},{x:0,y:-1}];
 let front=sizes.reduce((a,b)=>a+b,0)/4;
 const layers=sizes.map(size=>{
  const cubes=[],rhombZ=front-size/4;
  front-=size/2;
  // Рамки 1 и 2 привязаны к одной и той же единице. Для старших
  // размеров учитываем только полные рамки, начиная с первой строки.
  const pitch=Math.max(2,size);
  for(let r=1;r<=rows;r+=2){
   const top=size===1?r:size===2?r-1:1+(r-1)*size/2;
   if(top+size>rows+1)break;
   const y=top+3*size/4-(rows+.5);
   for(let k=0;k<r;k++)cubes.push({x:(k-r/2)*pitch+size/4,y,reflectedRow:false});
  }
  const n=cubes.length;
  for(let k=0;k<n;k++){
   const {x,y}=cubes[k];
   if(y-size/4<-.5)cubes.push({x,y:-y,reflectedRow:true});
  }
  return {size,cubes,rhombZ};
 });
 kvPremiere({layers,sizes,rows,quarters,corner:i=>i,color:size=>colors[sizes.indexOf(size)]});
})();
