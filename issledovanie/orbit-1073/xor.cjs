'use strict';
// Orbit 1073 only. Valid for the full odd 511 x 511 XOR tile centred at
// (511,511), starting on an empty board with the upper tip forced for row 1.
// The whole sweep is in [0,1022]^2. 0 is empty. Flagged entries use the low
// 17 bits for the exact count and bit 0 for the current binary value.
const builder=require('../../mayatnik/mayatnik-rhomb-builder.js');
const p=require('./scene.json').settings.rhombBuilder.items[0];
const W=1025,flag=1<<17,mask=flag-1;
function create(wide=false){
 const occupied=wide?1<<22:flag;
 const a=new Uint32Array(1023*W);
 let current=0;
 function advanceTo(t){
  if(t<current||t>=occupied)throw RangeError(t);
  while(current<t){
   const {x,y}=builder.positions(p,current++)[0];
   const tip=(y-255)*W+x+1;
   const saved=a[tip]||(occupied+1);
   a[tip]=occupied+1;
   for(let r=1;r<511;r++){
    const radius=r<256?r:510-r,center=tip+r*W;
    for(let k=center-radius,end=center+radius;k<=end;k+=2)
      a[k]=(a[k]|occupied)+((a[k-W-1]^a[k-W+1])&1);
   }
   a[tip]=saved;
  }
  return a;
 }
 return {advanceTo};
}
module.exports={create,mask,W};
