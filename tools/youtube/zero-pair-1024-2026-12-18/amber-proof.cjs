'use strict';
// Integer placement of five native grids. Transparent cells don't obscure other layers.
const fs=require('node:fs'),path=require('node:path');
const runtime=process.env.VIDEO_RUNTIME||path.join(process.env.LOCALAPPDATA,'Zerkalius/video-runtime-20261207');
const {createCanvas,ImageData}=require(require.resolve('@napi-rs/canvas',{paths:[runtime]}));
const work=process.argv[2],t=Number(process.argv[3]),W=4096,H=2160;
const screen=new Uint32Array(W*H),occupied=new Uint8Array(W*H);
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const r=Math.min(1,Math.hypot((2*x+1)/W-1,(2*y+1)/H-1)/(.9*Math.SQRT2));
  screen[y*W+x]=0xff000000 | Math.round(9+2*r) | Math.round(64-42*r)<<8 | Math.round(81-49*r)<<16;
}
const layers=Array.from({length:5},(_,i)=>{
  const buf=fs.readFileSync(path.join(work,'2048-'+t+'-'+i+'.rgba'));
  const pixels=new Uint32Array(buf.buffer,buf.byteOffset,buf.length/4);
  const width=i?2048:4095,height=i?1024:2047;
  let left=width,right=-1;
  for(let k=0;k<pixels.length;k++)if(pixels[k]>>>24){
    left=Math.min(left,k%width);right=Math.max(right,k%width);
  }
  // Anchor the entire phase, including hidden, unpainted cells. Otherwise a
  // sparse phase would jump sideways between frames when a region disappears.
  const dx=(i-1)&1,dy=(i-1)>>1;
  const bound=1025-t+(dy?0:1);
  const first=Math.ceil((bound-dx)/2),last=Math.floor((4094-bound-dx)/2);
  const x=i===0?0:i%2?16-first:W-17-last;
  const y=i===0?56:i<3?16:H-height-16;
  return {pixels,width,height,x,y,span:right-left+1};
});
function paint(index,behind=false){
  const {pixels,width,x,y}=layers[index];
  let overlaps=0;
  for(let k=0;k<pixels.length;k++)if(pixels[k]>>>24){
    const column=k%width+x,row=Math.floor(k/width)+y;
    if(column<0||column>=W||row<0||row>=H)throw Error('Grid outside frame');
    const i=row*W+column;
    if(occupied[i]){
      overlaps++;
      if(behind)continue;
    }
    screen[i]=pixels[k];occupied[i]=1;
  }
  return overlaps;
}
function save(label){
  const canvas=createCanvas(W,H),ctx=canvas.getContext('2d');
  ctx.putImageData(new ImageData(new Uint8ClampedArray(screen.buffer),W,H),0,0);
  const filename='XNOR-2048-amber-'+t+label+'.png';
  fs.writeFileSync(path.join(work,filename),canvas.toBuffer('image/png'));
  console.log(filename);
}
paint(0);
const offsets=[1,2,3,4].map(i=>paint(i,true));
console.log(t,layers.map(a=>a.span),offsets);
save('');
if(offsets.some(Boolean)){
  for(let i=1;i<=4;i++)paint(i);
  save('-phases');
}
