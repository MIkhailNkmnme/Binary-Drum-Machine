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
 // Reserve the final odd square before searching. Each stage repeats its
 // own complete prefix, including both the seed and any matching zeros.
 function cyclePlan(rows,seed='010'){
  if(seed!=='01'&&seed!=='010')throw RangeError('Неверное начало цикла');
  const offsets=[seed.length];
  for(const row of rows)offsets.push(offsets.at(-1)+row.length);
  const stream=seed+rows.join(''),side=plan(stream.length).side;
  // The square size is fixed, but each match can change the next period.
  let resolved=seed;
  function append(i,word){
   if(offsets[i]!==resolved.length||word.length!==rows[i].length||!/^[01]+$/.test(word))
    throw RangeError('Неверная строка цикла');
   resolved+=word;
  }
  function prefix(i){
   const end=offsets[i];
   return end<=resolved.length?resolved.slice(0,end):resolved+stream.slice(resolved.length,end);
  }
  return {side,total:stream.length,prefix,append};
 }
 function cycleRows(period,side){
  const n=side*side;
  const bits=period.repeat(Math.floor(n/period.length))+period.slice(0,n%period.length);
  return Array.from({length:side},(_,i)=>bits.slice(i*side,(i+1)*side));
 }
 // Compare exact normalised distances from the two centre axes.
 // On a diagonal, use the sector immediately clockwise. Centre stays fixed.
 function sector(x,y,w,h){
  const dx=(2*x+1-w)*h,dy=(2*y+1-h)*w;
  if(!dx&&!dy)return 0;
  if(Math.abs(dy)>Math.abs(dx)||(Math.abs(dy)===Math.abs(dx)&&dx*dy>0))
   return dy<0?1:4;
  return dx>0?2:8;
 }
 // One-based odd rows/columns come first. Each quadrant takes its
 // own coordinates from A, B, A+B or XOR, in the original window order.
 function checkerboard(n){
  const half=Math.ceil(n/2);
  const quarters=Array.from({length:4},(_,i)=>{
   const x=i%2?half:0,y=i>=2?half:0;
   const w=x?n-half:half,h=y?n-half:half;
   return {id:i+1,x,y,w,h,origin:(i>>1)*n+i%2-2*(y*n+x)};
  });
  function source(x,y){
   const q=quarters[2*Number(y>=half)+Number(x>=half)];
   return {id:q.id,p:q.origin+2*(y*n+x)};
  }
  function place(p){
   const x=p%n,y=Math.floor(p/n);
   const q=quarters[2*(y%2)+x%2];
   return {id:q.id,x:q.x+Math.floor(x/2),y:q.y+Math.floor(y/2)};
  }
  return {quarters,source,place};
 }
 return {plan,bFirst,cyclePlan,cycleRows,sector,checkerboard};
})();
if(typeof module!=='undefined')module.exports=SpiralLayout;
