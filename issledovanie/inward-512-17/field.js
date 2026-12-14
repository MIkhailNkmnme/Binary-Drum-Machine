"use strict";
// N=512 by default, ordinary inward XOR, no edge folding. Pack even and odd x separately.
function inwardField(n=512) {
  if(![8,16,32,64,128,256,512,1024].includes(n))throw RangeError("Unsupported size");
  const radius=n/2-1, far=radius+n, pitch=n+23, size=2*n+22;
  const H=n-1, W=2*n-1, stride=Math.ceil(n/32), block=H*stride;
  const bits=new Uint32Array(2*block), used=new Uint32Array(2*block);
  const mask=new Uint32Array((n+1)*block);
  const a=new Uint32Array(stride+2), b=new Uint32Array(stride+2);
  let frame=0, left=radius, right=far;
  for(let t=0;t<=n;t++) for(let y=0;y<H;y++){
    const r=Math.min(y,H-1-y), start=(radius+t-r)>>1, end=(radius+t+r)>>1;
    const base=t*block+y*stride;
    for(let k=start>>5;k<=end>>5;k++){
      mask[base+k]=(k===start>>5 ? -1<<(start&31) : -1) & (k===end>>5 ? -1>>>(31-(end&31)) : -1);
    }
  }
  function step(){
    const turn=frame++%(2*n), t=Math.min(turn,2*n-turn);
    left=radius+t; right=far-t;
    const first=t*block, second=(n-t)*block, single=t===n/2;
    // Within each branch read the updated row above. Both branches read the
    // same old target row. Merge contributions only after computing both.
    for(let y=0;y<H;y++){
      const parity=(left+y)&1, row=y*stride, offset=parity*block+row;
      let lastA=0, lastB=0;
      for(let j=0;j<stride;j++){
        const i=offset+j, k=row+j, m=mask[first+k], other=single?0:mask[second+k];
        const x=a[j+1], z=b[j+1], old=bits[i];
        const pa=parity ? (x>>>1)|(a[j+2]<<31) : (x<<1)|(lastA>>>31);
        const pb=parity ? (z>>>1)|(b[j+2]<<31) : (z<<1)|(lastB>>>31);
        const da=(x^pa)&m, db=(z^pb)&other;
        lastA=x; lastB=z;
        a[j+1]=y ? old^da : old|m;
        b[j+1]=y ? old^db : old|other;
        bits[i]=y ? old^da^db : old|m|other;
        if(frame<=n/2+1) used[i]|=m|other;
      }
    }
  }
  function cell(x,y){
    const i=(x&1)*block+y*stride+(x>>6), m=1<<((x>>1)&31);
    return used[i]&m ? Number(!!(bits[i]&m)) : -1;
  }
  function side(x,y){
    if(!(frame&1)||x<0||x>=size||y<0||y>=size) return -1;
    const dx=Math.abs(x%pitch-radius), row=y%pitch;
    if(dx>Math.min(row,H-1-row))return -1;
    return cell((y<pitch?right:left)+(x<pitch?-dx:dx),row);
  }
  return {get frame(){return frame},get centers(){return [right,left]},bits,used,step,cell,side,
    reset(){frame=0;left=radius;right=far;used.fill(0);bits.fill(0)},
    field(){return Int8Array.from({length:W*H},(_,i)=>cell(i%W,Math.floor(i/W)))},
    assembly(){return Int8Array.from({length:size**2},(_,i)=>side(i%size,Math.floor(i/size)))}
  };
}
if(typeof module!=="undefined") module.exports=inwardField;
