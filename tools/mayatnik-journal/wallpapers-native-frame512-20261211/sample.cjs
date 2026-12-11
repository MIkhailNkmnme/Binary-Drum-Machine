"use strict";
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const adapter=require('../lower-rectangle-512-20261211/render.cjs');
const pinned=require('../animatrix-letters-cycle-20261211/cycle.cjs');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
async function main(){
 const runtime=path.join(process.env.LOCALAPPDATA,'Zerkalius/video-runtime-20261207');
 const output=path.resolve(__dirname,'../../../../archive/renders/wallpapers-native-frame512-20261211');
 const results=path.join(__dirname,'results');fs.mkdirSync(results,{recursive:true});fs.mkdirSync(output,{recursive:true});
 const input=JSON.parse(fs.readFileSync(path.join(__dirname,'../../youtube/primary-lower-4096-2026-12-11/scene.json'),'utf8'));
 const win={};new Function('window',pinned.source('mayatnik/mayatnik-rhomb-color-presets.js'))(win);
 const preset=win.MayatnikRhombColorPresets.find(p=>p.id==='fire');
 const scene=JSON.parse(JSON.stringify(input));scene.settings={...scene.settings,...preset.settings};scene.frame=512;
 fs.writeFileSync(path.join(__dirname,'scene.json'),JSON.stringify(scene,null,2)+'\n');
 const url='https://1001100.online/mayatnik/romb-2.html#romb='+Buffer.from(JSON.stringify(scene)).toString('base64url');
 fs.writeFileSync(path.join(__dirname,'scene.url.txt'),url+'\n');
 const model=adapter.createModel(runtime,scene);
 try {
  const native=model.render(512,{left:512,top:511,right:1535,bottom:1023});
  const raw=adapter.opaque(native.rgba),nativeProof=adapter.writePng(model,path.join(output,'frame-512-fire-native.png'),native);
  const {createCanvas,ImageData,loadImage}=model.canvasRuntime;
  const canvas=createCanvas(4096,2160),ctx=canvas.getContext('2d');
  const pixels=Buffer.alloc(4096*2160*4);for(let p=0;p<pixels.length;p+=4){pixels[p]=11;pixels[p+1]=22;pixels[p+2]=32;pixels[p+3]=255;}
  for(let y=0;y<512;y++)for(let x=0;x<1023;x++)for(let dy=0;dy<4;dy++)for(let dx=0;dx<4;dx++){
   const a=(y*1023+x)*4,b=((56+y*4+dy)*4096+2+x*4+dx)*4;raw.copy(pixels,b,a,a+4);
  }
  ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels),4096,2160),0,0);
  const png=canvas.toBuffer('image/png'),file='frame-512-fire-4k.png';
  ctx.clearRect(0,0,4096,2160);ctx.drawImage(await loadImage(png),0,0);
  if(!pixels.equals(Buffer.from(ctx.getImageData(0,0,4096,2160).data)))throw Error('Decoded pixels differ');
  fs.writeFileSync(path.join(output,file),png);fs.copyFileSync(path.join(output,'frame-512-fire-native.png'),path.join(results,'frame-512-fire-native.png'));
  const proof={version:1,sourceFrame:512,method:'native engine with built-in color preset parameters; no raster recoloring',preset,revision:adapter.revision,native:nativeProof,width:4096,height:2160,scale:4,padding:{left:2,right:2,top:56,bottom:56},file,sha256:sha(png),decodedEveryPixelExact:true,sceneSha256:sha(fs.readFileSync(path.join(__dirname,'scene.json'))),changedSettings:Object.keys(preset.settings).filter(k=>JSON.stringify(input.settings[k])!==JSON.stringify(scene.settings[k]))};
  fs.writeFileSync(path.join(results,'sample.json'),JSON.stringify(proof,null,2)+'\n');console.log(JSON.stringify({file:path.join(output,file),native:path.join(output,'frame-512-fire-native.png'),sha256:proof.sha256,changedSettings:proof.changedSettings}));
 } finally {model.close();}
}
main().catch(e=>{console.error(e.stack);process.exitCode=1;});
