// Lossless, ordered stroke log for the original 511-cell orbit.
// node record.cjs writes into a new directory (no existing records replaced).
'use strict';
const fs=require('node:fs'), path=require('node:path'), zlib=require('node:zlib');
const {create,W,mask}=require('./xor.cjs');
const scene=require('./scene.json'), pose=scene.settings.rhombBuilder.items[0];
const builder=require('../../mayatnik/mayatnik-rhomb-builder.js');
const schedule=fs.readFileSync(path.join(__dirname,'schedule.csv'),'utf8').trim().split(/\r?\n/).slice(1);
const last=Math.max(...schedule.map(row=>Math.max(...row.split(',').slice(2).map(Number))));
if (pose.h!==511 || builder.period(pose)!==1025 || last>65534) throw Error('Different track');
const dir=path.join(__dirname,'track');
fs.mkdirSync(dir);
const stream=create(), stride=72, records=Buffer.alloc(stride*last), anchors=[];
const route=Array.from({length:1025},(_,i)=>builder.positions(pose,i)[0]);
const firstHit=new Uint16Array(1023*W);
let filled=0;
for(let t=1;t<=last;t++){
  const {x,y}=route[(t-1)%route.length], k=(t-1)*stride, tip=(y-255)*W+x+1;
  const prev=stream.advanceTo(t-1);
  records.writeUInt16LE(x,k);
  records.writeUInt16LE(y,k+2);
  // The tip is forced only for the first daughter row. A fresh tip persists.
  if (!prev[tip]) records[k+4]|=1;
  // For each growing row, record the two parents OUTSIDE the previous row.
  // The other parents belong to that row and are known during decoding.
  for(let r=1;r<=255;r++){
    const p=tip+(r-1)*W, b=2*r-1;
    records[k+4+(b>>3)]|=(prev[p-r-1]&1)<<(b&7);
    records[k+4+((b+1)>>3)]|=(prev[p+r+1]&1)<<((b+1)&7);
  }
  const field=stream.advanceTo(t);
  if(t<=1025){
    for(let r=0;r<511;r++){
      const span=Math.min(r,510-r), mid=tip+r*W;
      for(let i=mid-span;i<=mid+span;i+=2) if(!firstHit[i]){firstHit[i]=t;filled++;}
    }
  }
  records.writeUInt32LE(filled,k+68);
  if(t%4096===0 || t===last || t===1073){
    const data=Buffer.alloc(523265*2);
    let offset=0;
    for(let row=0;row<1023;row++){
      const radius=511-Math.abs(511-row),center=row*W+512;
      for(let i=center-radius;i<=center+radius;i++){
        if(!field[i]) throw Error('Incomplete anchor');
        data.writeUInt16LE(field[i]&mask,offset);offset+=2;
      }
    }
    if(t===1073){
      const source=fs.readFileSync(path.join(__dirname,'1073.u16'));
      for(let row=0;row<1023;row++) for(let col=0;col<1023;col++){
        const cell=field[row*W+col+1];
        if((cell?cell&mask:65535)!==source.readUInt16LE((row*1023+col)*2))
          throw Error('Source mismatch at '+col+','+row);
      }
    }
    anchors.push(t);
    fs.writeFileSync(path.join(dir,t+'.gz'),zlib.gzipSync(data));
  }
}
if(filled!==523265) throw Error('Wrong occupancy');
fs.writeFileSync(path.join(dir,'passes.bin'),records);
fs.writeFileSync(path.join(dir,'first.gz'),zlib.gzipSync(Buffer.from(firstHit.buffer)));
const meta={version:1,first:1,last,stride,anchors,period:route.length,frames:schedule.length};
fs.writeFileSync(path.join(dir,'index.json'),JSON.stringify(meta,null,2)+'\n');
console.log(meta);
