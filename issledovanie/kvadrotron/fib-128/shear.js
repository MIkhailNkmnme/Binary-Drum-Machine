// Measure the finished tape. A shear translates each row once, after XOR.
const FibShear=(()=>{
 'use strict';
 const node=typeof module!=='undefined';
 const {scene}=node?require('./model.js'):FibTapes;
 const edge=node?require('../spiral-edges.js'):SpiralEdges;
 const {width:w,height:h}=scene;
 const levels=[],cases=[];
 for(let s=-167*4;s<=167*4;s++)if(edge.validLevel(s)){
  levels.push(s);
  cases.push({s,early:false});
  if(s%4)cases.push({s,early:true});
 }
 function place(s,early=false){
  const offsets=Array.from({length:h},(_,y)=>edge.offset(s,y,h,early));
  return {offsets,width:w+edge.extension(s,h,early)};
 }
 function move(data,s,early){
  const {offsets,width}=place(s,early);
  const out=new Int8Array(h*width).fill(-1);
  for(let y=0;y<h;y++)out.set(data.subarray(y*w,(y+1)*w),y*width+offsets[y]);
  return out;
 }
 // A+B moves as one paired sample. Only exterior blanks are excluded.
 function wrapRows(lanes,s,early=false){
  const {offsets}=place(s,early),out=lanes.map(a=>a.slice());
  for(let y=0;y<h;y++){
   let start=y*w,end=start+w;
   while(start<end&&lanes.every(a=>a[start]<0))start++;
   while(end>start&&lanes.every(a=>a[end-1]<0))end--;
   const n=end-start;
   if(!n)continue;
   const k=((offsets[y]-offsets[0])%n+n)%n;
   for(let i=0;i<lanes.length;i++){
    out[i].set(lanes[i].subarray(end-k,end),start);
    out[i].set(lanes[i].subarray(start,end-k),start+k);
   }
  }
  return out;
 }
 function measure(lanes,s,early=false,wrap=false){
  if(wrap)lanes=wrapRows(lanes,s,early);
  const {offsets,width}=place(wrap?0:s,early);
  let zeros=0,ones=0,different=0,five=0;
  // Follow each occupied cell into the original coordinates of the row above.
  // Two alternating buffers count vertical runs without padding a wide image.
  const runs=new Uint8Array(2*w);
  for(const data of lanes){
   for(let y=0;y<h;y++){
    const p=y*w,lo=y%2*w,hi=w-lo,dx=offsets[y]-offsets[y-1];
    for(let x=0;x<w;x++){
     const v=data[p+x],u=x+dx;
     const a=y&&u>=0&&u<w?data[p-w+u]:-1;
     let len=v<0?0:1;
     if(v>=0&&a>=0){
      if(a===v){
       if(v)ones++;else zeros++;
       len=runs[hi+u]+1;
       if(len>=5)five++;
      }else different++;
     }
     runs[lo+x]=len;
    }
   }
  }
  return {s,early,width,zeros,ones,same:ones+zeros,different,n:zeros+ones+different,five};
 }
 function scan(index,wrap=false){
  const lanes=scene.read(index);
  const rows=cases.map(({s,early})=>measure(lanes,s,early,wrap));
  const peak=key=>rows.reduce((a,b)=>b[key]>a[key]||b[key]===a[key]&&Math.abs(b.s)<Math.abs(a.s)?b:a);
  return {rows,best:peak('same'),contrast:peak('different'),tall:peak('five'),base:rows.find(d=>!d.s)};
 }
 const label=s=>(s>0?'+':'')+edge.label(s);
 return {levels,cases,place,move,wrapRows,measure,scan,label};
})();
if(typeof module!=='undefined')module.exports=FibShear;
