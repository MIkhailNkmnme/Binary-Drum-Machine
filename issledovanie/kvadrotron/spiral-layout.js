// The centre is always a cell. Only odd squares have such a centre.
const SpiralLayout=(()=>{
 'use strict';
 function plan(n,keepSquare=false){
  const radius=(Math.sqrt(n)-1)/2;
  const side=1+2*(keepSquare?Math.floor(radius):Math.ceil(radius));
  const capacity=Math.min(n,side*side);
  // A slot is a coordinate on the spiral. A visit is an index in the
  // original stream before the two shifts. Rewind without mutating bits.
  function visit(slot,placed=n){
   if(slot<0||slot>=placed||slot>=capacity)return -1;
   if(placed<=capacity)return slot;
   return placed-1-(placed-1-slot)%capacity;
  }
  function write(url){
   if(keepSquare)url.searchParams.set('square','1');
   else url.searchParams.delete('square');
   return url;
  }
  return {side,capacity,visit,write};
 }
 // Keep a lone input in its own column. Equal source indices keep A first.
 function bFirst(i,j){return j>=0&&j<i}
 return {plan,bFirst};
})();
if(typeof module!=='undefined')module.exports=SpiralLayout;
