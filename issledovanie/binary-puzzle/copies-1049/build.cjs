// Run with Node from the same environment as ../three-sides.cjs.
// One little-endian uint16 per diamond cell, in row order (523265 cells).
// 0: unchanged. 1..32768: source at v*v+v+u (+16384 on the right), plus 1.
// 32769,32770: inner mirror or restoration. These apply to the second image only.
"use strict";
const fs=require("node:fs"),path=require("node:path");
const {source,api,site}=require("../three-sides.cjs");
const f=source(1049), W=1023,bg=0xff1e1409,white=0xffffffff;
const z=api.make({...api.initial(),square:true,weave:true,sideSwap:true}).apply(f.ink,Uint8Array.from(f.bits,b=>b+1)).words;
const to=(s,u,v)=>s===3?v*W+511+u:site(s,u,v);
const at=(s,u,v)=>site(s,(s?128:-128)+u,128+v);
const img=z.slice(),painted=new Uint8Array(z.length);
const address=new Uint16Array(z.length);
function place(j,side,u,v){
  img[j]=z[at(side,u,v)];
  painted[j]=1;
  address[j]=1+(side===2?16384:0)+v*v+v+u;
}
for(const s of [0,2])for(let v=0;v<128;v++)for(let u=-v;u<=v;u++)painted[at(s,u,v)]=1;
const work=[];
function gap(s,c,r,h){
 if(h<1)return;
 const sites=[];
 for(let v=0;v<h;v++)for(let u=-v;u<=v;u++){
  const j=to(s,c+u,r+2*h-1-v);
  if(z[j]===white&&!painted[j])sites.push([j,u,v])
 }
 if(sites.length)work.push({s,c,r,h,sites});
 if(r===0&&c===0&&h===128&&s===0){gap(s,0,0,64);gap(s,128,128,64);return;}
 if(r===0&&c===0&&h===128&&s===2){gap(s,0,0,64);gap(s,-128,128,64);return;}
 gap(s,c,r,h/2);gap(s,c-h,r+h,h/2);gap(s,c+h,r+h,h/2)
}
for(let i=0;i<4;i++)gap(i,0,0,128);
work.sort((a,b)=>b.h-a.h);
const dist=(a,b)=>Math.abs((a&255)-(b&255))+Math.abs(((a>>8)&255)-((b>>8)&255))+Math.abs(((a>>16)&255)-((b>>16)&255));
const inside=new Uint8Array(z.length);

for(const {s,c,r,h,sites} of work){


 const edges=[];
 for(const [j] of sites)inside[j]=1;
 for(const [j,u,v] of sites)for(const d of [1,-1,W,-W]){
  const k=j+d;
  if(inside[k]||!(painted[k]||k%W>=256&&k%W<=766&&Math.floor(k/W)>=256&&Math.floor(k/W)<=766))continue;
  edges.push([u,v,img[k],v===0||v===h-1&&Math.abs(u)===v?12:1]);
 }
 for(const [j] of sites)inside[j]=0;
 let best=null;
 for(const side of s===2?[0]:s===0?[2]:[0,2])for(const flip of [1,-1]){
  const candidates=h===128?[[0,0]]:[[0,0],[h-128,128-h],[128-h,128-h],[0,128-h],[0,64-h]];
  for(const [x,y] of candidates){
    let score=0,same=0;
    for(const [u,v,color,weight] of edges){
      const color2=z[at(side,x+flip*u,y+v)];
      score+=weight*dist(color||bg,color2||bg);same+=color===color2;
    }
    if(!best||score<best.score)best={side,flip,x,y,score,same};
  }
 }
 if(h===128&&(s===0||s===2)){
   for(const [j,u,v] of sites){
     const lower=s===0?u<=0:u>=0;
     const side=lower?s:2-s;
     const b=127-v,a=127-Math.abs(u);
     const tilt=side===0?1:-1;
     place(j,side,b*tilt,a);
   }
   continue;
 }
 const {side,flip,x,y}=best;
 for(const [j,u,v] of sites)place(j,side,x+flip*u,y+v);
}
// Mirror the outer copy across the edge of the central square. Where
// the reflected sample would still be white, recover the pre-exchange cell.
for(const [i] of window.RhombThreeSides().sideMap()){
  if(i>=511*W||z[i]!==white)continue;
  const x=i%W,dx=(x<511?512:1534)-2*x;
  address[i]=img[i+dx]===white?32770:32769;
}
const packed=Buffer.alloc(523265*2),counts=[0,0,0,0,0];
let offset=0;
for(let y=0;y<W;y++)for(let x=Math.abs(y-511);x<W-Math.abs(y-511);x++){
  const n=address[y*W+x];
  counts[!n?0:n<=16384?1:n<=32768?2:n-32766]++;
  packed.writeUInt16LE(n,offset);offset+=2;
}
fs.writeFileSync(path.join(__dirname,"origins.bin"),packed);
console.log(counts);
