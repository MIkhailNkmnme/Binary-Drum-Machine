'use strict';
const stride=Number(process.env.STRIDE||8);
if(![8,16].includes(stride))throw Error("STRIDE=8 or 16");
const last=9216/stride;
const fs=require('node:fs'),path=require('node:path'),{inflateRawSync}=require('node:zlib');
const {createCanvas,GlobalFonts}=require('@napi-rs/canvas');
const dir=path.resolve(process.argv[2]),W=1920,H=1080,N=1023;
for(const font of ['ZerkSerp','IBMPlexMono-Bold'])
  if(!GlobalFonts.registerFromPath(path.resolve(__dirname,'../../../_fonts',font+'.ttf'),font))throw Error(font);
const canvas=createCanvas(W,H),ctx=canvas.getContext('2d'),img=ctx.createImageData(W,H);
const px=new Uint32Array(img.data.buffer),base=new Uint32Array(px.length);
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const t=Math.min(1,Math.hypot(x-W/2,y-H/2)/(H*Math.SQRT1_2*.9));
  base[y*W+x]=0xff000000|(Math.round(81-49*t)<<16)|(Math.round(64-42*t)<<8)|Math.round(9+2*t);
}
async function compose(){
 for(let i=0;i<=last;i++){
  const data=inflateRawSync(fs.readFileSync(path.join(dir,i+'.deflate')));
  const src=new Uint32Array(data.buffer,data.byteOffset,N*N);
  px.set(base);
  for(let y=0;y<N;y++)for(let x=Math.abs(511-y);x<N-Math.abs(511-y);x++){
    const c=src[y*N+x];
    if(c)px[(y+2)*W+449+x]=c;
  }
  ctx.putImageData(img,0,0);
  const at=stride*i,p=1068-Math.round(216*at/9216);
  ctx.textAlign='center';ctx.fillStyle='#f9fcff';ctx.font='bold 17px IBMPlexMono-Bold';
  ctx.fillText(at?'−'+at:'0',p,1042);
  ctx.fillStyle='#b48ada';ctx.fillRect(852,1051,216,2);
  ctx.fillStyle='#81dfb1';ctx.fillRect(p,1051,1068-p,2);
  ctx.fillStyle='white';ctx.beginPath();ctx.moveTo(p-5,1046);ctx.lineTo(p+5,1046);ctx.lineTo(p,1052);ctx.fill();
  ctx.font='16px ZerkSerp';ctx.fillStyle='#b3ead6';ctx.fillText('Зеркалиус',893,1073);
  ctx.fillStyle='#d6c3ee';ctx.fillText('1001100.online',1028,1073);
  if(i===last)fs.writeFileSync(path.join(dir,'three-serps-9216.png'),canvas.toBuffer('image/png'));
  const frame=canvas.data();
  for(let j=0;j<(i===last?11:1);j++)
    if(!process.stdout.write(frame))await new Promise(resolve=>process.stdout.once('drain',resolve));
 }
}
compose().catch(err=>{console.error(err);process.exitCode=1});
