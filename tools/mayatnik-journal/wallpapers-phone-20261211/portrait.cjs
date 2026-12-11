"use strict";
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {createRequire}=require('node:module');
const runtime=path.join(process.env.LOCALAPPDATA,'Zerkalius/video-runtime-20261207');
const {createCanvas,ImageData,loadImage}=createRequire(path.join(runtime,'package.json'))('@napi-rs/canvas');
const output=path.resolve(__dirname,'../../../../archive/renders/wallpapers-phone-20261211');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
async function main(){
 const source=fs.readFileSync(path.join(output,'phone-source-270.png'));
 const native=createCanvas(511,511),nc=native.getContext('2d');nc.drawImage(await loadImage(source),0,0);
 const raw=Buffer.from(nc.getImageData(0,0,511,511).data),width=1080,height=2400,scale=2,x=29,y=689;
 const rgba=Buffer.alloc(width*height*4);
 for(let i=0;i<rgba.length;i+=4){rgba[i]=11;rgba[i+1]=22;rgba[i+2]=32;rgba[i+3]=255;}
 for(let sy=0;sy<511;sy++)for(let sx=0;sx<511;sx++)for(let dy=0;dy<scale;dy++)for(let dx=0;dx<scale;dx++){
  const from=(sy*511+sx)*4,to=((y+sy*scale+dy)*width+x+sx*scale+dx)*4;raw.copy(rgba,to,from,from+4);
 }
 const canvas=createCanvas(width,height),ctx=canvas.getContext('2d');
 ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba),width,height),0,0);
 const png=canvas.toBuffer('image/png');ctx.clearRect(0,0,width,height);ctx.drawImage(await loadImage(png),0,0);
 if(!rgba.equals(Buffer.from(ctx.getImageData(0,0,width,height).data)))throw Error('PNG pixel verification failed');
 const file='phone-frame270-1080x2400.png';fs.writeFileSync(path.join(output,file),png);
 fs.copyFileSync(path.join(output,file),path.join(__dirname,'results',file));
 const scene=JSON.parse(fs.readFileSync(path.join(__dirname,'scene.json'),'utf8'));scene.frame=270;
 fs.writeFileSync(path.join(__dirname,'scene-frame270.json'),JSON.stringify(scene,null,2)+'\n');
 fs.writeFileSync(path.join(__dirname,'scene-frame270.url.txt'),'https://1001100.online/mayatnik/romb-2.html#romb='+Buffer.from(JSON.stringify(scene)).toString('base64url')+'\n');
 const proof={file,width,height,frame:270,sourceWidth:511,sourceHeight:511,sourceSha256:sha(source),scale,placement:{x,y},padding:{left:29,right:29,top:689,bottom:689},background:'#0b1620',sha256:sha(png),decodedEveryPixelExact:true,method:'native Zerkalius scene; integer nearest-neighbor placement; no color substitutions'};
 fs.writeFileSync(path.join(__dirname,'results/portrait.json'),JSON.stringify(proof,null,2)+'\n');console.log(JSON.stringify(proof));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
