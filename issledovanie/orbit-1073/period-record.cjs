// After coverage, each stroke is fully specified by its pose and the
// preceding field. Store every pose, the actual level at the last cell,
// and periodic full-width counters for reversible random access.
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const {create,W}=require('./xor.cjs'), builder=require('../../mayatnik/mayatnik-rhomb-builder.js');
const p=require('./scene.json').settings.rhombBuilder.items[0];
const prior=require('./track/index.json'), period=require('./binary-period.json');
const stream=create(true), mask=(1<<22)-1;
const dir=path.join(__dirname,'period');
fs.mkdirSync(dir);
const first=prior.last+1, last=period.frame+period.frames;
const records=Buffer.alloc((last-first+1)*8),anchors=[];
const route=Array.from({length:period.period},(_,i)=>builder.positions(p,i)[0]);
const ref=fs.readFileSync(path.join(__dirname,'1073.u16'));
const start=stream.advanceTo(prior.last);
const endPrior=zlib.gunzipSync(fs.readFileSync(path.join(__dirname,'track',prior.last+'.gz')));
let j=0;
for(const cell of start) if(cell && (cell&mask)!==endPrior.readUInt16LE(2*j++)) throw Error('Seam');
for(let t=first;t<=last;t++){
  const a=stream.advanceTo(t),{x,y}=route[(t-1)%route.length],k=(t-first)*8;
  records.writeUInt16LE(x,k); records.writeUInt16LE(y,k+2);
  records.writeUInt32LE(a[(y+255)*W+x+1]&mask,k+4);
  if(t%32768===0 || t===last){
    const data=new Uint32Array(523265);
    let n=0;
    for(let row=0;row<1023;row++)for(let col=0;col<1023;col++){
      const v=a[row*W+1+col];
      if(v) data[n++]=v&mask;
      if(t===last){
        const original=ref.readUInt16LE((row*1023+col)*2);
        if((original===65535)!==(!v) || v && (original&1)!==(v&1)) throw Error('Binary return mismatch');
      }
    }
    if(n!==data.length) throw Error('Coverage');
    anchors.push(t);
    fs.writeFileSync(path.join(dir,t+'.gz'),zlib.gzipSync(Buffer.from(data.buffer),{level:2}));
    console.log(t,n);
  }
}
fs.writeFileSync(path.join(dir,'passes.bin'),records);
const meta={first,last,anchors,stride:8,reference:period.frame,period:period.frames,compared:1023*1023,binaryDifferences:0};
fs.writeFileSync(path.join(dir,'index.json'),JSON.stringify(meta,null,2)+'\n');
console.log(meta);
