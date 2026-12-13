"use strict";
// N=512, ordinary inward XOR, no edge folding. Pack even and odd x separately.
function inwardField() {
  const H=511, W=1023, stride=16, block=H*stride;
  const bits=new Uint32Array(2*block), used=new Uint32Array(2*block);
  const mask=new Uint32Array(513*block);
  const a=new Uint32Array(18), b=new Uint32Array(18);
  let frame=0, left=255, right=767;
  for(let t=0;t<=512;t++) for(let y=0;y<H;y++){
    const r=Math.min(y,510-y), start=(255+t-r)>>1, end=(255+t+r)>>1;
    const base=t*block+y*stride;
    for(let k=start>>5;k<=end>>5;k++){
      mask[base+k]=(k===start>>5 ? -1<<(start&31) : -1) & (k===end>>5 ? -1>>>(31-(end&31)) : -1);
    }
  }
  function step(){
    const turn=frame++%1024, t=Math.min(turn,1024-turn);
    left=255+t; right=767-t;
    const first=t*block, second=(512-t)*block, single=t===256;
    // Within each branch read the updated row above. Both branches read the
    // same old target row. Merge contributions only after computing both.
    for(let y=0;y<H;y++){
      const parity=(left+y)&1, row=y*stride, offset=parity*block+row;
      let lastA=0, lastB=0;
      for(let j=0;j<stride;j++){
        const i=offset+j, k=row+j, m=mask[first+k], n=single?0:mask[second+k];
        const x=a[j+1], z=b[j+1], old=bits[i];
        const pa=parity ? (x>>>1)|(a[j+2]<<31) : (x<<1)|(lastA>>>31);
        const pb=parity ? (z>>>1)|(b[j+2]<<31) : (z<<1)|(lastB>>>31);
        const da=(x^pa)&m, db=(z^pb)&n;
        lastA=x; lastB=z;
        a[j+1]=y ? old^da : old|m;
        b[j+1]=y ? old^db : old|n;
        bits[i]=y ? old^da^db : old|m|n;
        if(frame<=257) used[i]|=m|n;
      }
    }
  }
  function cell(x,y){
    const i=(x&1)*block+y*stride+(x>>6), m=1<<((x>>1)&31);
    return used[i]&m ? Number(!!(bits[i]&m)) : -1;
  }
  function side(x,y){
    if(!(frame&1)||x<0||x>=1046||y<0||y>=1046) return -1;
    const dx=Math.abs(x%535-255), row=y%535;
    if(dx>Math.min(row,510-row))return -1;
    return cell((y<535?right:left)+(x<535?-dx:dx),row);
  }
  return {get frame(){return frame},get centers(){return [right,left]},bits,used,step,cell,side,
    reset(){frame=0;left=255;right=767;used.fill(0);bits.fill(0)},
    field(){return Int8Array.from({length:W*H},(_,i)=>cell(i%W,Math.floor(i/W)))},
    assembly(){return Int8Array.from({length:1046**2},(_,i)=>side(i%1046,Math.floor(i/1046)))}
  };
}
if(typeof module!=="undefined") module.exports=inwardField;
