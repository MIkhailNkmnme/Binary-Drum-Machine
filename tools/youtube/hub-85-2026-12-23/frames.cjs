// Fast replay of this one scene. The original Hub capture is the reference.
// Keep the two hand moves, joint route, actual palette and counts of ones.
'use strict';
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib');
const base=path.resolve(process.argv[2]),count=+(process.env.COUNT||3000);
const source=path.join(base,'source');
fs.mkdirSync(source,{recursive:true});
const scene=require('../../mayatnik-journal/level-bit-6-512/scene.json');
const {mapColumn}=require('../../../mayatnik/mayatnik-edge-flow.js');
global.window={};
require('../../../mayatnik/rhomb-ink-lab.js');
const palette=window.RhombInkLab.create({storage:null,levelsOnly:true});
palette.load(scene.ink,{persist:false});
const W=1023,mid=511,d=256,n=W*W;
const bits=new Int8Array(n).fill(-1), levels=new Uint32Array(n);
const image=new Uint32Array(n),previous=new Int8Array(n).fill(-1);
const lookup=new Uint32Array(2*48001);
const f={val:[0,1],ink:[0,0]};
for(let j=0;j<=48000;j++){
  f.ink.fill(j);
  lookup[j*2]=palette.ink(f,0);lookup[j*2+1]=palette.ink(f,1);
}
// Same XOR recurrence for the expanding and contracting rows. The two
// halves share the middle row. The apex drives row 1 before restoration.
const turns=new Map(scene.manual.turns.map(t=>[t[0],t]));
function advance(frame){
  const t=turns.get(frame+1),r=Math.ceil(frame/4),a=(frame-1)&3;
  const dx=t?t[1]:a===1?r:a===3?-r:0,dy=t?t[2]:a===0?-r:a===2?r:0;
  const x=d-1+mapColumn(d-dx,513,true),y=mapColumn(d-dy,513,true);
  const at=y*W+x;
  if(bits[at]===-1){bits[at]=1;levels[at]++}
  const saved=bits[at];bits[at]=1;
  for(let row=1;row<511;row++){
    const span=row<d?row:510-row,center=at+row*W;
    for(let j=center-span,end=center+span;j<=end;j+=2){
      const add=(x+j-center>0 && bits[j-W-1]===1)^(x+j-center<W-1 && bits[j-W+1]===1);
      levels[j]+=add;
      bits[j]=(bits[j]===1)^add;
    }
  }
  bits[at]=saved;
}
const log=[];
for(let i=0;i<count;i++){
  if(i)for(let j=16*(i-1);j<16*i;j++)advance(j);
  const rise=Array(64).fill(0),fall=Array(64).fill(0);
  for(let y=0;y<W;y++){
    const distance=Math.abs(y-mid);
    for(let x=distance;x<W-distance;x++){
      const j=y*W+x,bit=bits[j],k=(y&7)*8+(x&7);
      image[j]=bit<0?0:lookup[levels[j]*2+bit];
      if(bit===1&&previous[j]!==1)rise[k]++;
      if(previous[j]===1&&bit===0)fall[k]++;
      previous[j]=bit;
    }
  }
  log.push({at:-16*i,rise,fall});
  const file=path.join(source,String(i).padStart(4,'0')+'.rgba.deflate');
  const bytes=Buffer.from(image.buffer);
  if(fs.existsSync(file)){
    const saved=z.inflateRawSync(fs.readFileSync(file));
    if(!bytes.equals(saved)){
      let j=0;while(j<n&&saved.readUInt32LE(j*4)===image[j])j++;
      throw Error('Capture mismatch at '+[i,j%W,Math.floor(j/W),saved.readUInt32LE(j*4).toString(16),image[j].toString(16)]);
    }
  }else{
    fs.writeFileSync(file+'.part',z.deflateRawSync(bytes,{level:1}));fs.renameSync(file+'.part',file);
  }
  if(i%100===0||i===394||i===count-1)console.log(new Date().toISOString(),i,-16*i);
}
fs.writeFileSync(path.join(base,'events.json'),JSON.stringify(log));
