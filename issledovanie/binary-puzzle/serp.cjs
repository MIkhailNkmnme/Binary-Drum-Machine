// Draw the three layouts straight from the phase samples at -2153.
// Dependency: @napi-rs/canvas. Run node serp.cjs in this directory.
"use strict";
const fs=require("node:fs"),{createCanvas}=require("@napi-rs/canvas");
global.window={};
require("../../mayatnik/rhomb-phase-map.js");
const data=fs.readFileSync(__dirname+"/data/seams.bin"),W=1023,span=1282;
// Derive the original level colours from the two manual moves and the CW route.
// Recurrence shared with tools/youtube/hub-85-2026-12-23/frames.cjs.
function levelInk() {
  const scene=require("../../tools/mayatnik-journal/level-bit-6-512/scene.json");
  const {mapColumn}=require("../../mayatnik/mayatnik-edge-flow.js");
  require("../../mayatnik/rhomb-ink-lab.js");
  const palette=window.RhombInkLab.create({storage:null,levelsOnly:true});
  palette.load(scene.ink,{persist:false});
  const bits=new Int8Array(W*W).fill(-1),levels=new Uint32Array(W*W),d=256;
  const turns=new Map(scene.manual.turns.map(t=>[t[0],t]));
  for (let frame=0;frame<2153;frame++) {
    const t=turns.get(frame+1),r=Math.ceil(frame/4),a=(frame-1)&3;
    const dx=t?t[1]:a===1?r:a===3?-r:0,dy=t?t[2]:a===0?-r:a===2?r:0;
    const x=d-1+mapColumn(d-dx,513,true),y=mapColumn(d-dy,513,true),at=y*W+x;
    if(bits[at]===-1){bits[at]=1;levels[at]++;}
    const saved=bits[at];bits[at]=1;
    for(let row=1;row<511;row++){
      const radius=row<d?row:510-row,center=at+row*W;
      for(let j=center-radius;j<=center+radius;j+=2){
        const add=(x+j-center>0 && bits[j-W-1]===1)^(x+j-center<W-1 && bits[j-W+1]===1);
        levels[j]+=add;
        bits[j]=(bits[j]===1)^add;
      }
    }
    bits[at]=saved;
  }
  const field={val:bits,ink:levels},result=new Uint32Array(W*W);
  for(let i=0;i<bits.length;i++)if(bits[i]>=0)result[i]=palette.ink(field,i);
  return result;
}
const ink=process.argv.includes("--bits") ? null : levelInk();
const labels=["Серп 2","Серп 4","Серп 2+4"],modes=["XOR","AND","XNOR"];
const sheet=createCanvas(1500,1316),ctx=sheet.getContext("2d");
ctx.fillStyle="#081119";ctx.fillRect(0,0,1500,1316);
ctx.imageSmoothingQuality="high";
ctx.textAlign="center";
for(let row=0;row<3;row++){
  const slots=window.RhombPhaseMap.serpLayout(W,row+1);
  const counts=new Uint8Array(span*W),ones=new Uint8Array(span*W);
  const colors=[new Uint32Array(span*W),new Uint32Array(span*W)];
  for(const {i,at:[x,y],cap} of slots) {
    const f=i?2:1,dx=i?(i-1)%2:0,dy=i?(i-1)>>1:0;
    for(let v=dy,r=0;v<W;v+=f,r++) for(let u=dx,c=0;u<W;u+=f,c++) {
      const k=v*W+u,cell=data[k>>2]>>((k&3)*2)&3;
      if(!cell)continue;
      const j=(y+r)*span+x+c+129;
      if(r<cap) counts[j]=ones[j]=colors[0][j]=colors[1][j]=0;
      if(ink) colors[cell-1][j]=ink[k];
      counts[j]++;ones[j]+=cell-1;
    }
  }
  for(let col=0;col<3;col++){
    const c=createCanvas(span,W),g=c.getContext("2d"),im=g.createImageData(span,W),rgb=new Uint32Array(im.data.buffer);
    for(let j=0;j<rgb.length;j++) {
      const n=counts[j],v=ones[j];
      if(!n)continue;
      const bit=col===1 ? Number(n===v) : (v&1)^Number(col===2 && n>1);
      rgb[j]=ink ? colors[bit][j] || (bit ? 0xffecf2e1 : 0xff7e6221) : bit ? 0xfff7f8ef : 0xff020202;
    }
    g.putImageData(im,0,0);
    const x=col*500,y=50+row*422;
    ctx.fillStyle=["#94eed9","#ccbcff","#ffca82"][col];
    ctx.font="bold 21px DejaVu Sans";
    if(!row)ctx.fillText(modes[col],x+250,34);
    if(!col){ctx.font="bold 16px DejaVu Sans";ctx.fillText(labels[row],x+69,y+31);}
    ctx.drawImage(c,x+6,y+12,488,488*W/span);
  }
}
fs.writeFileSync(process.argv[2] && process.argv[2]!=="--bits" ? process.argv[2] : __dirname+"/serp.png",sheet.toBuffer("image/png"));
