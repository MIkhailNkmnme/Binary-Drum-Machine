'use strict';
const fs=require('node:fs'),path=require('node:path'),{inflateRawSync}=require('node:zlib');
const {createCanvas,GlobalFonts}=require('@napi-rs/canvas');
const base=path.resolve(process.argv[2]),sample=process.argv[3],count=Number(process.env.COUNT||3000),side=Number(process.env.SIDE||-1);
const W=2400,H=1350,N=1023,mid=511;
for (const font of ['ZerkSerp','IBMPlexMono-Bold'])
  if(!GlobalFonts.registerFromPath(path.resolve(__dirname,'../../../_fonts',font+'.ttf'),font))throw Error(font);
const canvas=createCanvas(W,H),ctx=canvas.getContext('2d'),img=ctx.createImageData(W,H);
const raster=new Uint32Array(img.data.buffer);
function phaseMap(exchanged){
  const map=new Int32Array(W*H).fill(-1);
  const layout=require('../../../mayatnik/rhomb-85.js')(mid+1,exchanged);
  for(const {f,dx,dy,x,y,flip} of layout.tiles){
    for(let r=dy,Y=H/2+y;r<N;r+=f,Y++){
      for(let c=dx,X=W/2+x;c<N;c+=f,X++){
        if(Math.abs(c-mid)+Math.abs(r-mid)>mid)continue;
        const i=Y*W+X;
        if(X<0||Y<0||X>=W||Y>=H||map[i]!==-1)throw Error('Phase overlap or overflow '+[X,Y,f]);
        map[i]=flip ? N*N-1-r*N-c : r*N+c;
      }
    }
  }
  return map;
}
const layouts=[phaseMap(false),phaseMap(true)];
function draw(i,buf){
  // Sample zero starts the film. The 393rd picture starts at 78.4 s.
  const map=layouts[Number(i>=392||!!process.env.CARD)];
  const pixels=new Uint32Array(buf.buffer,buf.byteOffset,N*N);
  for(let j=0;j<map.length;j++)raster[j]=map[j]===-1?0xff070707:pixels[map[j]]||0xff070707;
  ctx.putImageData(img,0,0);
  const x=W/2,step=side*Number(process.env.AT||i*16),t=Math.abs(step)/((count-1)*16),p=x+54-Math.round(108*t);
  if(process.env.CARD){
    const card=createCanvas(128,128),c=card.getContext('2d');
    c.imageSmoothingQuality='high';c.drawImage(canvas,0,28,128,72);
    fs.writeFileSync(process.env.CARD,card.toBuffer('image/png'));
    return;
  }
  ctx.textAlign='center';ctx.fillStyle='#f9fcff';ctx.font='bold 17px IBMPlexMono-Bold';
  ctx.fillText(String(step).replace('-','−'),p,H-49);
  ctx.fillStyle='#b48ada';ctx.fillRect(x-54,H-39,108,2);
  ctx.fillStyle='#81dfb1';ctx.fillRect(p,H-39,x+54-p,2);
  ctx.fillStyle='white';ctx.beginPath();ctx.moveTo(p-5,H-45);ctx.lineTo(p+5,H-45);ctx.lineTo(p,H-38);ctx.fill();
  ctx.font='16px ZerkSerp';ctx.fillStyle='#b3ead6';ctx.fillText('Зеркалиус',x-68,H-14);
  ctx.fillStyle='#d6c3ee';ctx.fillText('1001100.online',x+68,H-14);
}
async function main(){
  for(let i=sample!==undefined?Number(sample):Number(process.env.FROM||0);i<Math.min(count,Number(process.env.UNTIL||count));i++){
    const file=path.join(base,'source',String(i).padStart(4,'0')+'.rgba.deflate');
    let wait=0;
    while(!fs.existsSync(file)){
      if(sample!==undefined||++wait>600)throw Error('Missing '+file);
      await new Promise(resolve=>setTimeout(resolve,500));
    }
    draw(i,inflateRawSync(fs.readFileSync(file)));
    if(process.env.CARD)return;
    if(sample!==undefined){
      const name=path.join(base,'frame-'+Number(process.env.AT||i*16));
      fs.writeFileSync(name+'.png',canvas.toBuffer('image/png'));
      const small=createCanvas(1280,720),c=small.getContext('2d');
      c.imageSmoothingQuality='high';c.drawImage(canvas,0,0,1280,720);
      fs.writeFileSync(name+'-preview.png',small.toBuffer('image/png'));
      return;
    }
    await new Promise((resolve,reject)=>process.stdout.write(canvas.data(),err=>err?reject(err):resolve()));
  }
}
main().catch(err=>{console.error(err);process.exitCode=1});
