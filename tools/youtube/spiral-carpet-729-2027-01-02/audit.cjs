'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {offset,total,slots,mirror,bits,side,mode}=require('./render.cjs');
const N=side*side;
const steps=Array.from({length:total},(_,i)=>offset[i+1]-offset[i]);
assert.equal(offset[0],0);
assert.equal(offset[total],N);
assert.equal(offset[total-1],531412);
assert.equal(steps[0],1);
assert.equal(steps.at(-1),29);
for(let i=1;i<steps.length;i++)assert([0,1].includes(steps[i]-steps[i-1]));
// Inverse square spiral by rings, independent of the walker.
function index(x,y){
  const r=Math.max(Math.abs(x),Math.abs(y));
  const end=(2*r+1)**2-1;
  if(x===-r)return end-r-y;
  if(y===r)return end-3*r-x;
  if(x===r)return end-5*r+y;
  return end-7*r+x;
}
for(let p=0;p<N;p++){
  const x=p%side,y=Math.floor(p/side);
  assert.equal(slots[p],index(x-364,y-364));
  assert.equal(mirror[p],N+index(y-364,x-364));
  let b=1;
  for(let s=1;s<side;s*=3)if(Math.floor(x/s)%3===1&&Math.floor(y/s)%3===1)b=0;
  assert.equal(bits[p],b);
}
const dir=process.argv[2];
const lines=fs.readFileSync(path.join(dir,mode+'-events.csv'),'utf8').trim().split(/\r?\n/).slice(1);
const log=new Map();
for(const row of lines){
  const [f,s,name,channel,n]=row.split(',');
  assert.equal(+s,offset[+f]);
  const key=[f,name,channel].join(',');
  assert(!log.has(key));log.set(key,+n);
}
function event(f,v,c,count){
  const key=[f,v,c].join(',');
  assert.equal(log.get(key)||0,count);
  log.delete(key);
}
for(let f=0;f<total;f++){
  function read(x,y,i){
    const t=offset[(total+i)%total];
    return [bits[(N+index(x,y)+t)%N],bits[(N+index(y,x)-t)%N]];
  }
  if(f%27===0){
    const counts=[0,0,0];
    for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
      const [a,b]=read(x,y,f),[c,d]=read(x,y,f-1);
      counts[0]+=a*(1-c);counts[1]+=b*(1-d);counts[2]+=a*b*(1-c*d);
    }
    if(mode==='A-B'){event(f,'kick',-1,counts[0]);event(f,'kick',1,counts[1]);}
    else event(f,'kick',0,counts[2]);
  }
  if(f%3===0)for(const sign of [-1,1]){
    const x=sign*(f%9?9:27);
    const [a,b]=read(x,0,f),[c,d]=read(x,0,f-1);
    event(f,f%9?'tick':'metal',sign,mode==='A-B'?(sign<0?a^c:b^d):a^b^c^d);
  }
}
assert.equal(log.size,0);
console.log(mode,N,'source bits and slots OK,',total,'steps OK,',lines.length,'events OK');
