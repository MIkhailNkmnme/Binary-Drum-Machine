"use strict";
// Exact certificate of a non-return after half of the upper bound, over GF(2).
// A row is a bitset, bit x at column x. Once the last apex has been visited,
// the exact top row is all ones on the track. Only that row contributes to
// row d of D^d. This is NOT the initial state of the empty field.
const fs=require("node:fs"),path=require("node:path");
function witness(N){
  const d=N/2, width=2*N-1, middle=N-1;
  const route=Array.from({length:2*N},(_,t)=>{
    const x=middle+(t<=d?-t:t<=3*d?t-N:2*N-t);
    return {upper:BigInt(x),lower:BigInt(width-1-x),shift:BigInt(width-1-2*x)};
  });
  const apex=((1n<<BigInt(N+1))-1n)<<BigInt(d-1);
  // The first subdiagonal of D=T+I is the XOR sum of the single-pass
  // subdiagonals. Any product of two strict terms descends at least two rows.
  let a=apex;
  for(let r=1;r<=d;r++){
    const radius=BigInt(Math.min(r,N-2-r));
    const bits=((1n<<(2n*radius+2n))-1n)/3n;
    const parents=(a<<1n)^(a>>1n);
    let next=0n;
    for(const {upper,lower,shift} of route){
      const xor=r===d?parents<<shift:parents;
      next^=xor & (bits<<((r<d?upper:lower)-radius));
    }
    a=next;
  }
  return a?{x:(a&-a).toString(2).length-1,y:d}:null;
}
const records={};
for(const N of [256,512,1024,2048,4096]){
  const changed=witness(N);
  if(!changed)throw Error("No certificate in row d for "+N);
  const start=3*N/2+1,period=2*N*N;
  records[N]={start,period,last:start+period-1,returned:start+period,changed};
  console.log(N,records[N]);
}
fs.writeFileSync(path.join(__dirname,"period.js"),"window.XorPeriod="+JSON.stringify(records,null,2)+";\n");
