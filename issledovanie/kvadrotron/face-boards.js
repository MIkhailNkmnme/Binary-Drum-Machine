// One unit is a cube edge. A1 is at (0,0,0), +Y points down.
// B starts one step below A1. Each other B is a rigid quarter or half
// turn of that whole board about A1. No translation or scaling.
const FaceBoards=(()=>{
 'use strict';
 const faces=[
  ['Низ','+Y','#86edaa',[1,2,3]],
  ['Справа','+X','#ffba59',[2,-1,3]],
  ['Спереди','+Z','#ff829d',[1,-3,2]],
  ['Слева','−X','#c5a0ff',[-2,1,3]],
  ['Сзади','−Z','#f5ed76',[1,3,-2]],
  ['Верх','−Y','#82afff',[1,-2,-3]]
 ];
 const bits=[2,4,8,16];
 function advance(mask,forward){
  const bit=(forward?bits:bits.slice().reverse()).find(b=>Boolean(mask&b)!==forward);
  return bit?mask^bit:mask;
 }
 function build(base,mask){
  const cubes=[];
  for(const d of base){
   if(d.members==='A'){cubes.push(d);continue}
   if(d.members!=='B')throw Error('Нужны только A и B');
   const v=[d.x,d.y,d.z];
   for(let i=0;i<faces.length;i++)if(mask&(1<<i)){
    const [,,tint,axes]=faces[i];
    const [x,y,z]=axes.map(a=>Math.sign(a)*v[Math.abs(a)-1]);
    // Indeed |x|, |z| < y on B before rotating. Its strictly largest
    // signed coordinate identifies the face, so two copies never overlap.
    cubes.push({x,y,z,phase:d.phase,bit:d.bit,band:d.band,members:'B',face:i,tint});
   }
  }
  return cubes;
 }
 function corners(r){
  return Array.from({length:8},(_,i)=>({x:i&1?r:-r,y:i&2?r:-r,z:i&4?r:-r}));
 }
 function outline(c,r,axes,ox,oy,scale){
  const pts=corners(r+.5).map(({x,y,z})=>[ox,oy].map((o,i)=>o+scale*(x*axes[0][i]+y*axes[1][i]+z*axes[2][i])));
  c.save();c.strokeStyle='#79bde1';c.globalAlpha=.58;c.lineWidth=1;c.setLineDash([5,5]);c.beginPath();
  pts.forEach((v,i)=>{for(const b of [1,2,4])if(!(i&b)){c.moveTo(...v);c.lineTo(...pts[i|b])}});
  c.stroke();c.restore();
 }
 return {faces,advance,build,corners,outline};
})();
if(typeof module!=='undefined')module.exports=FaceBoards;
