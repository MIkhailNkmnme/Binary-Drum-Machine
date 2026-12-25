// Assemble the downloadable recording and its per-frame inventory.
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const {Track,W,N,flag,mask,stride,word}=require('./track.js');
const {create}=require('./xor.cjs');
const dir=path.join(__dirname,'track'), meta=require('./track/index.json');
const read=name=>fs.readFileSync(path.join(dir,name));
const put=(name,data)=>fs.writeFileSync(path.join(dir,name),data,{flag:'wx'});
const bytes=read('passes.bin'), firstZ=read('first.gz');
const first=new Uint16Array(new Uint8Array(zlib.gunzipSync(firstZ)).buffer);
const track=new Track(bytes,first), original=create();
const csv=['frame,x,y,ones,zeros,empty,incoming,total'];
let ones=0,total=0,checked=0,delta=0,prev=new Uint32Array(N*W);
const summaries=new Map(require('./frames.json').map(s=>[s.t,s]));
for(let t=1;t<=meta.last;t++){
  const out=track.move(t), field=original.advanceTo(t);
  const k=(t-1)*stride,x=bytes.readUInt16LE(k),y=bytes.readUInt16LE(k+2);
  let incoming=0;
  for(let r=0;r<511;r++){
    const span=Math.min(r,510-r),mid=word(x,y-255+r);
    for(let i=mid-span;i<=mid+span;i+=2){
      if(!out[i]||!field[i]||(out[i]&mask)!==(field[i]&((1<<17)-1))) throw Error('Different cell '+t+' '+i);
      ones+=(field[i]&1)-(prev[i]&1);
      incoming+=(field[i]&((1<<17)-1))-(prev[i]&((1<<17)-1));
      prev[i]=field[i];checked++;
    }
  }
  total+=incoming;
  const occupied=track.occupied(),zeros=occupied-ones,empty=N*N-occupied,s=summaries.get(t);
  if(s && (s.ones!==ones||s.zeros!==zeros||s.empty!==empty||s.total!==total||s.x!==x||s.y!==y))
    throw Error('Different summary '+t);
  csv.push([t,x,y,ones,zeros,empty,incoming,total].join(','));
  if(meta.anchors.includes(t)){
    const packed=zlib.gunzipSync(read(t+'.gz'));
    const comparison=new Track(bytes,first);
    comparison.restore(t,new Uint16Array(new Uint8Array(packed).buffer));
    for(let i=0;i<field.length;i++) if(comparison.field[i]!==out[i]) throw Error('Anchor '+t);
  }
}
for(let t=meta.last;t>0;t--){
  const out=track.move(t-1);
  // Each reverse update only touches its recorded diamond. An empty cell
  // must be restored exactly on its recorded first visit.
  const k=(t-1)*stride,x=bytes.readUInt16LE(k),y=bytes.readUInt16LE(k+2);
  for(let r=0;r<511;r++){
    const span=Math.min(r,510-r),mid=word(x,y-255+r);
    for(let i=mid-span;i<=mid+span;i+=2){
      if(first[i]===t && out[i]!==0) delta++;
      if(first[i]<t && !(out[i]&flag)) delta++;
    }
  }
}
if(delta||track.field.some(Boolean)) throw Error('Reverse occupancy mismatch');
const header=Buffer.alloc(16);
header.write('ZK1073v1');
header.writeUInt32LE(meta.last,8);header.writeUInt32LE(firstZ.length,12);
put('orbit-1073.zkr',Buffer.concat([header,firstZ,bytes]));
put('start.bin',bytes.subarray(0,1073*stride));
put('frames.csv.gz',zlib.gzipSync(csv.join('\n')+'\n'));
const report={first:1,last:meta.last,records:meta.last,updatedCellsCompared:checked,
  differences:0,sourceSummaries:summaries.size,anchors:meta.anchors.length,reverseOccupancyDifferences:delta};
put('inventory.json',JSON.stringify(report,null,2)+'\n');
console.log(report);
