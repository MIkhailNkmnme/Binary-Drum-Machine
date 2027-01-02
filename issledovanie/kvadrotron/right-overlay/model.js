// Two right-aligned A strips. x runs from left to right in the 509-column window.
const RightOverlay=(()=>{
 'use strict';
 const W=509,H=128,N=256,origin=W-N;
 // Flatten rule 90 (row n starts at n²), followed by the zero bottom.
 function bit(i){
  if(i>=256**2)return 0;
  const n=Math.floor(Math.sqrt(i)),k=i-n*n;
  return Number(!(k&1)&&((k>>1)&n)===(k>>1));
 }
 function sample(quarter,x,y){
  const d=y+1,t=W-1-x;
  // Walking left along the joined strip continues the index past the edge.
  if(quarter===1)return bit(4*d*d-2*d+t);
  return bit(t===0?(2*d+1)**2-1:(2*d-1)**2+t-1);
 }
 function build(negate=false){
  const top=new Uint8Array(W*H),bottom=new Uint8Array(W*H);
  const layer=new Int8Array(W*H).fill(-1),counts=[0,0,0,0];
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   const i=y*W+x;
   top[i]=sample(0,x,y);bottom[i]=sample(1,x,y);
   if(x>=W-2*(y+1)){
    const out=(H-1-y)*W+origin+W-1-x;
    layer[out]=bottom[i]^Number(negate);
   }
  }
  for(let i=0;i<layer.length;i++)if(layer[i]>=0)counts[2*top[i]+layer[i]]++;
  return {top,bottom,layer,counts};
 }
 return {W,H,N,origin,build};
})();
if(typeof module!=='undefined')module.exports=RightOverlay;
