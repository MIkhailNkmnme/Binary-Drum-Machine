// Negative branch, using the original Hub 85 recurrence and the live Three Serps layout.
'use strict';
const stride=Number(process.env.STRIDE||8);
if(![8,16].includes(stride))throw Error("STRIDE=8 or 16");
const last=9216/stride;
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib');
const base=path.resolve(process.argv[2]);
fs.mkdirSync(base,{recursive:true});
const scene=require('../../mayatnik-journal/level-bit-6-512/scene.json');
const {mapColumn}=require('../../../mayatnik/mayatnik-edge-flow.js');
global.window={};
require('../../../mayatnik/rhomb-ink-lab.js');
const palette=window.RhombInkLab.create({storage:null,levelsOnly:true});
const W=1023,mid=511,d=256,n=W*W;
const bits=new Int8Array(n).fill(-1), levels=new Uint32Array(n);
const image=new Uint32Array(n),previous=new Int8Array(n).fill(-1);
require("../../../mayatnik/rhomb-blue-layout.js");
require("../../../mayatnik/rhomb-tip-layout.js");
require("../../../mayatnik/rhomb-three-film.js");
const film=window.RhombThreeFilm.sceneAt(stride===16&&process.env.FIRE==="1"?"fire":stride,0);
palette.load(film.ink,{persist:false});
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
require('../../../mayatnik/rhomb-three-sides.js');
const api=window.RhombTipLayout;
const layout=api.make(film.settings.phaseTips);
const log=[],cells=new Uint8Array(n);
let current=0;
for(let i=0;i<=last;i++){
  const at=stride*i;
  while(current<at)advance(current++);
  for(let j=0;j<n;j++){
    const b=bits[j];
    cells[j]=b+1;
    image[j]=b<0?0:lookup[levels[j]*2+b];
  }
  const {words,freeCells}=layout.apply(image,cells);
  const rise=Array(64).fill(0),fall=Array(64).fill(0);
  for(let y=0;y<W;y++){
    const span=Math.abs(y-mid);
    for(let x=span;x<W-span;x++){
      const j=y*W+x,k=(y&7)*8+(x&7),b=freeCells[j]-1;
      if(b===1&&previous[j]!==1)rise[k]++;
      if(b!==1&&previous[j]===1)fall[k]++;
      previous[j]=b;
    }
  }
  if(at%1024===0){
    const {createCanvas}=require("@napi-rs/canvas");
    const card=createCanvas(W,W),ctx=card.getContext("2d"),pixels=ctx.createImageData(W,W);
    const rgb=new Uint32Array(pixels.data.buffer);
    for(let j=0;j<n;j++){
      const t=Math.min(1,Math.hypot(j%W-mid,Math.floor(j/W)-mid)/(1080*Math.SQRT1_2*.9));
      rgb[j]=words[j]||(0xff000000|(Math.round(81-49*t)<<16)|(Math.round(64-42*t)<<8)|Math.round(9+2*t));
    }
    ctx.putImageData(pixels,0,0);
    fs.writeFileSync(path.join(base,"frame-"+at+".png"),card.toBuffer("image/png"));
  }
  log.push({at:-at,rise,fall});
  fs.writeFileSync(path.join(base,i+'.deflate'),z.deflateRawSync(Buffer.from(words.buffer),{level:1}));
  if(i%100===0||i===last)console.log(i,at);
}
fs.writeFileSync(path.join(base,'events.json'),JSON.stringify(log));
