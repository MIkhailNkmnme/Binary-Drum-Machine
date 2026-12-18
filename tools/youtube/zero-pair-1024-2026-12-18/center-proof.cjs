'use strict';
const fs=require('node:fs'),path=require('node:path');
const runtime=process.env.VIDEO_RUNTIME||path.join(process.env.LOCALAPPDATA,'Zerkalius/video-runtime-20261207');
const {createCanvas,ImageData}=require(require.resolve('@napi-rs/canvas',{paths:[runtime]}));
const dir=process.argv[2],frame=Number(process.argv[3]||256);
const read=file=>fs.readFileSync(path.join(dir,file));
const s=require('./scene-xnor.json').settings,W=4096,H=2160;
const palette=['#0a2e3c',...s.bitPalette,...s.patternPalette,s.adjacentFillColor,s.patternAxisColor,s.patternFourthColor,s.apexPaintColor,s.apexPaintColorSecond]
  .map(c=>parseInt('ff'+c.slice(5,7)+c.slice(3,5)+c.slice(1,3),16));
const screen=new Uint32Array(W*H).fill(palette[0]),used=new Uint8Array(screen.length);
const field=read('color-'+frame+'.bin');
for(let y=0;y<2047;y++)for(let x=0;x<4095;x++){
  const i=(y+56)*W+x,b=field[y*4095+x];
  if(b){screen[i]=palette[b];used[i]=1;}
}
let collisions=0;
for(let lane=0;lane<4;lane++){
  const buf=read('frame-'+frame+'-'+lane+'.bin');
  if(buf.length!==2048*1024*4)throw Error('Incomplete phase '+lane);
  const a=new Uint32Array(buf.buffer,buf.byteOffset,buf.length/4);
  let first=2048,last=-1;
  for(let i=0;i<a.length;i++)if(a[i]>>>24){
    first=Math.min(first,i%2048);last=Math.max(last,i%2048);
  }
  const edge=16,ox=lane%2?W-edge-last-1:edge-first,oy=lane<2?edge:H-edge-1024;
  for(let i=0;i<a.length;i++)if(a[i]>>>24){
    const p=(oy+(i>>11))*W+ox+i%2048;
    if(used[p]){collisions++;continue;}
    screen[p]=a[i];used[p]=2;
  }
  console.log({lane,first,last,ox,oy});
}
console.log({frame,collisions});
if(!collisions){
  const canvas=createCanvas(W,H);
  canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(screen.buffer),W,H),0,0);
  fs.writeFileSync(path.join(dir,'XNOR-2048-center-'+frame+'.png'),canvas.toBuffer('image/png'));
  if(frame===256 && process.argv[4]==='palette'){
    const dest=path.resolve(__dirname,'../../../issledovanie/zero-pair-one/xnor-2048');
    const slots=new Map(palette.map((color,i)=>[color,i]));
    const indices=Buffer.alloc(screen.length);
    for(let i=0;i<indices.length;i++){
      const slot=slots.get(screen[i]);
      if(slot===undefined)throw Error('Unknown colour '+screen[i]);
      indices[i]=slot;
    }
    fs.writeFileSync(path.join(dest,'layers.bin'),require('node:zlib').gzipSync(indices,{level:9}));
    const alt=require(path.join(dest,'colors.js')).copper.map(c=>parseInt('ff'+c.slice(4)+c.slice(2,4)+c.slice(0,2),16));
    for(let i=0;i<indices.length;i++)screen[i]=alt[indices[i]];
    canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(screen.buffer),W,H),0,0);
    fs.writeFileSync(path.join(dest,'copper.png'),canvas.toBuffer('image/png'));
    const scene=require('./scene-xnor.json');
    scene.settings.rows=2048;
    scene.frame=frame;
    scene.cameras[0]={x:2047.5,y:1023.5,scale:1};
    fs.writeFileSync(path.join(dest,'scene.json'),JSON.stringify(scene)+'\n');
  }
}
