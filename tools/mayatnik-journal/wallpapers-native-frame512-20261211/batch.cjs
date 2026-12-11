"use strict";
// Each candidate is restored into a fresh native engine and advanced to frame512.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const adapter=require('../lower-rectangle-512-20261211/render.cjs');
const pinned=require('../animatrix-letters-cycle-20261211/cycle.cjs');
const {createRequire}=require('node:module');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const out=path.resolve(__dirname,'../../../../archive/renders/wallpapers-native-frame512-20261211');
const results=path.join(__dirname,'results'),crop={left:512,top:511,right:1535,bottom:1023};
const runtime=path.join(process.env.LOCALAPPDATA,'Zerkalius/video-runtime-20261207');
function json(file,value){fs.writeFileSync(file,JSON.stringify(value,null,2)+'\n');}
function normalized(png){const parts=[png.subarray(0,8)];for(let p=8;p<png.length;){const n=png.readUInt32BE(p),tag=png.toString('ascii',p+4,p+8);if(['IHDR','IDAT','IEND','sRGB','gAMA','cHRM','pHYs'].includes(tag))parts.push(png.subarray(p,p+n+12));p+=n+12;}return Buffer.concat(parts);}
function tone(c,angle,variation){let r=parseInt(c.slice(1,3),16)/255,g=parseInt(c.slice(3,5),16)/255,b=parseInt(c.slice(5,7),16)/255;
 const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min,l=(max+min)/2;let h=d===0?0:max===r?((g-b)/d)%6:max===g?(b-r)/d+2:(r-g)/d+4;
 h=(h*60+angle+360)%360;const s=d===0?0:d/(1-Math.abs(2*l-1)),light=Math.max(.035,Math.min(.97,l+variation));const a=s*Math.min(light,1-light);
 return '#'+[0,8,4].map(n=>{const k=(n+h/30)%12;return Math.round(255*(light-a*Math.max(-1,Math.min(k-3,9-k,1)))).toString(16).padStart(2,'0');}).join('');}
async function main(){
 for(const dir of [results,path.join(results,'recipes'),path.join(out,'native'),path.join(out,'wallpapers'),path.join(out,'delivery'),path.join(out,'recipes')])fs.mkdirSync(dir,{recursive:true});
 const approved=fs.readFileSync(path.join(__dirname,'scene.json')),sample=JSON.parse(fs.readFileSync(path.join(results,'sample.json')));
 const base=JSON.parse(fs.readFileSync(path.join(__dirname,'../../youtube/primary-lower-4096-2026-12-11/scene.json')));
 const win={};new Function('window',pinned.source('mayatnik/mayatnik-rhomb-color-presets.js'))(win);
 const presets=['fire','ice','neon','copper','glass'].map(id=>win.MayatnikRhombColorPresets.find(p=>p.id===id));
 const colors=['patternPalette','transitionPalette','bitPalette','diagonalPalette','contourPalette'];
 const scalarColors=['patternAxisColor','patternFourthColor','adjacentFillColor'];
 const {createCanvas,ImageData,loadImage}=createRequire(path.join(runtime,'package.json'))('@napi-rs/canvas');
 const canvas=createCanvas(4096,2160),ctx=canvas.getContext('2d'),nativeCanvas=createCanvas(1023,512),nc=nativeCanvas.getContext('2d');
 const sheet=createCanvas(1920,1160),sc=sheet.getContext('2d');sc.fillStyle='#101720';sc.fillRect(0,0,1920,1160);sc.imageSmoothingEnabled=false;
 const files=[],hashes=new Set(),started=Date.now();
 for(let index=1;index<=100;index++){
  const family=Math.floor((index-1)/20),v=(index-1)%20,preset=presets[family];
  const scene=index===1?JSON.parse(approved):JSON.parse(JSON.stringify(base));
  if(index!==1){scene.settings={...scene.settings,...JSON.parse(JSON.stringify(preset.settings))};scene.frame=512;
   if(v){const angle=(v%2?1:-1)*Math.ceil(v/2)*5,light=((v%5)-2)*.012;
    for(const key of colors)scene.settings[key]=scene.settings[key].map(c=>tone(c,angle,light));
    for(const key of scalarColors)scene.settings[key]=tone(scene.settings[key],angle,light);
    scene.settings.patternArea=['sides','corners','diagonal','chess0'][v%4];
    scene.settings.patternTransitions=v%3!==0;scene.settings.transitionLevels=1+v%3;
    scene.settings.patternThirdMode=v%3!==1;scene.settings.patternFourthMode=v%4===0;
    scene.settings.patternSkipRows=1+v%3;
   }
  }
  const geometry={...scene.settings};for(const key of Object.keys(preset.settings))delete geometry[key];
  const baseGeometry={...base.settings};for(const key of Object.keys(preset.settings))delete baseGeometry[key];
  if(JSON.stringify(geometry)!==JSON.stringify(baseGeometry)||JSON.stringify(scene.routes)!==JSON.stringify(base.routes))throw Error('Generator geometry/route changed');
  const label=String(index).padStart(3,'0'),name=preset.name+' · '+String(v+1).padStart(2,'0');
  const sceneText=index===1?approved.toString():JSON.stringify(scene,null,2)+'\n',packed=Buffer.from(JSON.stringify(scene)).toString('base64url');
  const code='0.'+packed,url='https://1001100.online/mayatnik/romb-2.html#romb='+packed;
  const recipe='recipes/native-512-'+label,sceneFile=recipe+'.scene.json',urlFile=recipe+'.url.txt',codeFile=recipe+'.code.txt';
  for(const root of [results,out]){fs.writeFileSync(path.join(root,sceneFile),sceneText);fs.writeFileSync(path.join(root,urlFile),url+'\n');fs.writeFileSync(path.join(root,codeFile),code+'\n');}
  let raw,nativePng,png,model;
  try{
   if(index===1){nativePng=fs.readFileSync(path.join(out,sample.native.file));png=fs.readFileSync(path.join(out,sample.file));
    if(sha(nativePng)!==sample.native.pngSha256||sha(png)!==sample.sha256)throw Error('Approved Fire file changed');
    nc.drawImage(await loadImage(nativePng),0,0);raw=Buffer.from(nc.getImageData(0,0,1023,512).data);
    if(sha(raw)!==sample.native.rgbaSha256)throw Error('Approved Fire native pixels differ');
   }else{model=adapter.createModel(runtime,scene);const r=model.render(512,crop);if(r.width!==1023||r.height!==512||r.frame!==512)throw Error('Wrong native geometry');
    raw=adapter.opaque(r.rgba);nc.putImageData(new ImageData(new Uint8ClampedArray(raw),1023,512),0,0);nativePng=nativeCanvas.toBuffer('image/png');}
   const pixels=Buffer.alloc(4096*2160*4);for(let p=0;p<pixels.length;p+=4){pixels[p]=11;pixels[p+1]=22;pixels[p+2]=32;pixels[p+3]=255;}
   for(let y=0;y<512;y++)for(let x=0;x<1023;x++){let from=(y*1023+x)*4,to=((56+y*4)*4096+2+x*4)*4;for(let dy=0;dy<4;dy++)for(let dx=0;dx<4;dx++)raw.copy(pixels,to+dy*4096*4+dx*4,from,from+4);}
   if(index!==1){ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels),4096,2160),0,0);png=normalized(canvas.toBuffer('image/png'));}
   const decoded=await loadImage(png);ctx.clearRect(0,0,4096,2160);ctx.drawImage(decoded,0,0);
   if(!pixels.equals(Buffer.from(ctx.getImageData(0,0,4096,2160).data)))throw Error('Decoded 4K differs from native 4x pixels and padding');
   const digest=sha(png);if(hashes.has(digest))throw Error('Duplicate native render '+index);hashes.add(digest);
   const delivery=normalized(png);if(delivery.length>8*1024*1024||delivery[24]!==8||![2,6].includes(delivery[25]))throw Error('Journal PNG limits/format');
   ctx.clearRect(0,0,4096,2160);ctx.drawImage(await loadImage(delivery),0,0);if(!pixels.equals(Buffer.from(ctx.getImageData(0,0,4096,2160).data)))throw Error('Delivery changed pixels');
   const file='wallpapers/native-frame512-'+label+'.png',nativeFile='native/native-frame512-'+label+'.png',deliveryFile='delivery/native-frame512-'+label+'.png';
   fs.writeFileSync(path.join(out,file),png);fs.writeFileSync(path.join(out,nativeFile),nativePng);fs.writeFileSync(path.join(out,deliveryFile),delivery);
   const changedSettings=Object.keys(scene.settings).filter(k=>JSON.stringify(scene.settings[k])!==JSON.stringify(base.settings[k]));
   const entry={index,file,name,preset:preset.id,nativeFile,nativeWidth:1023,nativeHeight:512,nativeRgbaSha256:sha(raw),nativePngSha256:sha(nativePng),sha256:digest,bytes:png.length,rgbaSha256:sha(pixels),width:4096,height:2160,deliveryFile,deliverySha256:sha(delivery),deliveryBytes:delivery.length,sceneFile,urlFile,codeFile,sceneSha256:sha(Buffer.from(sceneText)),sceneCodeSha256:sha(Buffer.from(code)),sourceFrame:512,changedSettings,nativeEngineRender:true,approvedFirst:index===1,decodedEveryPixelExact:true};
   files.push(entry);json(path.join(results,'batch-progress.json'),{version:1,status:'rendering',revision:adapter.revision,sourceFrame:512,completed:files.length,files});
   json(path.join(out,'batch-progress.json'),{version:1,status:'rendering',revision:adapter.revision,sourceFrame:512,completed:files.length,files});
   sc.drawImage(decoded,(index-1)%10*192,Math.floor((index-1)/10)*116,192,101);sc.fillStyle='#f1f5f9';sc.font='12px sans-serif';sc.fillText(label+' '+name,(index-1)%10*192+3,Math.floor((index-1)/10)*116+113);
   console.log(JSON.stringify({rendered:index,total:100,seconds:Math.round((Date.now()-started)/1000),bytes:png.length}));
  }finally{model?.close();if(global.gc)global.gc();}
 }
 const sheetPng=sheet.toBuffer('image/png');fs.writeFileSync(path.join(out,'contact-sheet.png'),sheetPng);
 const proof={version:1,status:'100-native-engine-renders-decoded-exact',sourceFrame:512,revision:adapter.revision,method:'fresh native model and advanceFrame to512 for each scene; first approved Fire reused exactly; no raster recoloring',geometry:{crop,width:4096,height:2160,nativeWidth:1023,nativeHeight:512,scale:4,padding:{left:2,right:2,top:56,bottom:56,color:'#0b1620'}},sceneCodeFormat:'0.base64url(JSON native rhomb scene); native URL #romb=',sourceSceneSha256:sha(fs.readFileSync(path.join(__dirname,'../../youtube/primary-lower-4096-2026-12-11/scene.json'))),approvedSceneSha256:sha(approved),uniqueImages:hashes.size,decodedEveryRgbaByte:true,maxBytes:Math.max(...files.map(f=>f.deliveryBytes)),contactSheet:{file:'contact-sheet.png',sha256:sha(sheetPng)},files};
 json(path.join(results,'batch.json'),proof);json(path.join(out,'manifest.json'),proof);console.log(JSON.stringify({complete:true,directory:out,count:100,seconds:Math.round((Date.now()-started)/1000)}));
}
main().catch(e=>{console.error(e.stack);process.exitCode=1;});
