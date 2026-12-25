// Compile an independent download including all strokes through the return.
// The 32-bit reader must also arrive at each earlier counter checkpoint.
'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const {Track,N,W}=require('./track.js');
const meta=require('./track/index.json'),period=require('./period/index.json');
const read=name=>fs.readFileSync(path.join(__dirname,name));
const prefix=read('track/orbit-1073.zkr'), tail=read('period/passes.bin');
const end=16+prefix.readUInt32LE(12);
const first=new Uint16Array(new Uint8Array(zlib.gunzipSync(prefix.subarray(16,end))).buffer);
const create=()=>new Track(prefix.subarray(end),first,new DataView(tail.buffer,tail.byteOffset,tail.byteLength));
const a=create(), b=create();
const anchors=[...meta.anchors,...period.anchors].reverse();
let cells=0;
for(const frame of anchors){
  const ext=frame>meta.last;
  const packed=zlib.gunzipSync(read((ext?'period/':'track/')+frame+'.gz'));
  const Type=ext?Uint32Array:Uint16Array;
  b.restore(frame,new Type(new Uint8Array(packed).buffer));
  if(frame===period.last){
    a.restore(frame,new Uint32Array(new Uint8Array(packed).buffer));
    continue;
  }
  a.move(frame);
  for(let y=0;y<N;y++)for(let x=1;x<=N;x++){
    const i=y*W+x;
    if(a.field[i]!==b.field[i]) throw Error('Counter mismatch at '+frame+': '+i);
    cells++;
  }
  console.log(frame);
}
a.move(0);
if(a.field.some(Boolean))throw Error('Origin is not empty');
prefix.writeUInt32LE(period.last,8);
const recording=Buffer.concat([prefix,tail]);
const report={first:1,last:period.last,bytes:recording.length,reverseAnchors:anchors.length-1,
              reversePositions:cells,counterOrOccupancyDifferences:0,returnedToEmpty:true};
fs.writeFileSync(path.join(__dirname,'period','orbit-full.zkr'),recording,{flag:'wx'});
fs.writeFileSync(path.join(__dirname,'period','inventory.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(report);
