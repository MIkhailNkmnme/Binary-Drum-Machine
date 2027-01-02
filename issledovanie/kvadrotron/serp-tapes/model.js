const TapeLab=(()=>{
 'use strict';
 const node=typeof module!=='undefined';
 const src=node?require('../spiral-sources.js'):KvSearchSource;
 const layout=node?require('../spiral-layout.js'):SpiralLayout;
 const axis=node?require('../spiral-axis.js'):SpiralAxis;
 const tri=node?require('../spiral-triangles.js'):SpiralTriangles;
 const edge=node?require('../spiral-edges.js'):SpiralEdges;
 const bits=Uint8Array.from(src.sierpinski('serp90',64).join(''),Number);
 const count=bits.length,{side}=layout.plan(count),height=(side-1)/2,width=2*height+count-1,size=height*width;
 const path=src.squarePath(side),slots=new Int32Array(side*side).fill(-1),parts=tri.positions(side);
 for(let i=0;i<count;i++)slots[path[i]]=i;
 const axes=['diag','anti','h','v'].map(id=>axis.get(id));
 const names=['','A','B','A+B','XOR'];
 const tracks=tri.tracks([null,1,1,1,1],axes).map(({id,q,axis:a})=>({
  id,q,axis:a.id,name:names[id]+(id===1?'':' · '+a.sign)+'  '+'↑→↓←'[q]
 }));
 const cache=new Map();
 function read(index){
  if(cache.has(index))return cache.get(index);
  const {id,q,axis:a}=tracks[index],mirror=axis.map(side,a);
  const lanes=Array.from({length:id===3?2:1},()=>new Int8Array(size).fill(-1));
  for(let y=0;y<height;y++)for(let x=height-1-y;x<width-height+1+y;x++){
   const age=tri.stripAge(height,x,y,count-1),frame=count-1-age;
   const p=tri.address(parts[q],height,x-age,y),i=slots[p],j=slots[mirror(p)];
   const u=i<0?-1:bits[(i+frame)%count],v=j<0?-1:bits[(j+count-frame)%count];
   const k=y*width+x;
   lanes[0][k]=id===2?v:id===4?(u<0||v<0?-1:u^v):u;
   if(id===3)lanes[1][k]=v;
  }
  cache.set(index,lanes);
  return lanes;
 }
 // Compare on the fixed grid of the first tape. A gap is never a zero.
 function shift(level,row,early){
  return Math.sign(level)*edge.offset(Math.abs(level),row,height,early);
 }
 function compare(first,second,dx=0,dy=0,turn=false,level=0,early=false,expand=false){
  if(!Number.isInteger(dx)||!Number.isInteger(dy))throw RangeError('Только целые клетки');
  const a=read(first),b=read(second);
  const end=dx+shift(level,height-1,early);
  const min=expand?Math.min(0,dx,end):0,span=width-min+(expand?Math.max(0,dx,end):0);
  const lanes=[];
  for(let l=0;l<Math.max(a.length,b.length);l++){
   const left=a[l]||a[0],right=b[l]||b[0];
   const rows=Array.from({length:5},()=>new Int8Array(span*height).fill(-1));
   const pairs=[0,0,0,0];
   for(let y=0;y<height;y++)rows[0].set(left.subarray(y*width,(y+1)*width),y*span-min);
   for(let y=0;y<height;y++)for(let x=0;x<span;x++){
    const yy=y-dy,xx=min+x-dx-shift(level,yy,early);
    if(xx<0||xx>=width||yy<0||yy>=height)continue;
    const k=y*span+x,p=yy*width+xx;
    const u=rows[0][k],v=right[turn?size-1-p:p];
    rows[1][k]=v;
    if(u<0||v<0)continue;
    pairs[2*u+v]++;
    rows[2][k]=u^v;rows[3][k]=u&v;rows[4][k]=1-(u^v);
   }
   lanes.push({rows,pairs,span,min});
  }
  return lanes;
 }
 // Packed bit masks keep the complete sweep integer-exact. Each row has
 // two zero guard words so shifts never import bits from the next row.
 const words=Math.ceil(width/32);
 function pack(values,turn){
  return Array.from({length:height},(_,y)=>{
   const valid=new Uint32Array(words+2),ones=new Uint32Array(words+2);
   for(let x=0;x<width;x++){
    const k=y*width+x,v=values[turn?size-1-k:k];
    if(v<0)continue;
    const j=1+(x>>>5),mask=1<<(x&31);
    valid[j]|=mask;if(v)ones[j]|=mask;
   }
   return {valid,ones};
  });
 }
 function pop(v){
  v-=(v>>>1)&0x55555555;
  v=(v&0x33333333)+((v>>>2)&0x33333333);
  return Math.imul((v+(v>>>4))&0x0f0f0f0f,0x01010101)>>>24;
 }
 function tally(a,b,shift,out){
  if(Math.abs(shift)>=width)return;
  const lo=Math.max(0,shift)>>5,hi=Math.ceil((width+Math.min(0,shift))/32);
  const start=shift>>5,bits=shift&31;
  let n=0,xor=0,and=0;
  for(let i=lo+1;i<=hi;i++){
   const j=i-start;
   let mask=b.valid[j]<<bits,v=b.ones[j]<<bits;
   if(bits){mask|=b.valid[j-1]>>>(32-bits);v|=b.ones[j-1]>>>(32-bits)}
   mask&=a.valid[i];
   n+=pop(mask);xor+=pop((a.ones[i]^v)&mask);and+=pop(a.ones[i]&v);
  }
  out.n+=n;out.xor+=xor;out.and+=and;
 }
 // Include the first selectable slope that moves a row beyond the width.
 const last=2*Math.ceil(width*2/(height-1));
 const levels=[0,1];
 for(let k=2;k<=last;k+=2)levels.push(k);
 function scan({first,second,dx=0,dy=0,turn=false}){
  const a=read(first),b=read(second);
  const packed=Array.from({length:Math.max(a.length,b.length)},(_,i)=>[
   pack(a[i]||a[0],false),pack(b[i]||b[0],turn)
  ]);
  const results=[];
  function trial(x,s,e){
   const stat={x,s,e,n:0,xor:0,and:0};
   for(const [u,v] of packed)for(let y=0;y<height;y++){
    const row=y-dy;
    if(row>=0&&row<height)tally(u[y],v[row],x+shift(s,row,e),stat);
   }
   stat.xnor=stat.n-stat.xor;results.push(stat);
  }
  for(const s of [...levels.slice(1).reverse().map(n=>-n),...levels]){
   trial(dx,s,false);
   if(s%4)trial(dx,s,true);
  }
  return results;
 }
 return {width,height,size,count,tracks,read,compare,scan,levels,shift};
})();
if(typeof module!=='undefined')module.exports=TapeLab;
