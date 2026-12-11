"use strict";
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const adapter=require('../lower-rectangle-512-20261211/render.cjs');
const phaseAdapter=require('./phase-model.cjs');
const runtime=path.join(process.env.LOCALAPPDATA,'Zerkalius/video-runtime-20261207');
const output=path.resolve(__dirname,'../../../../archive/renders/wallpapers-phone-20261211');
const results=path.join(__dirname,'results');
const scene=JSON.parse(fs.readFileSync(path.join(__dirname,'scene-frame270.json'),'utf8'));
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
async function main(){
 const model=adapter.createModel(runtime,scene),phasesModel=phaseAdapter.createModel(runtime,scene);
 try{
  const {createCanvas,ImageData,loadImage}=model.canvasRuntime;
  const crop={left:256,top:0,right:767,bottom:511},frames=new Map();
  for(const frame of [269,270,271])frames.set(frame,adapter.opaque(model.render(frame,crop).rgba));
  const base=frames.get(270),original=createCanvas(511,511),oc=original.getContext('2d');
  oc.drawImage(await loadImage(fs.readFileSync(path.join(output,'phone-source-270.png'))),0,0);
  if(!base.equals(Buffer.from(oc.getImageData(0,0,511,511).data)))throw Error('Approved native center changed');
  const phases=phasesModel.render(270);
  if(phases.width!==512||phases.height!==256)throw Error('Unexpected native phase dimensions');
  const phasePixels=phases.phases.map(p=>adapter.opaque(p.rgba));
  const width=1080,height=2400,entries=[];
  const reflect=n=>{let t=((n%1022)+1022)%1022;return t<511?t:1021-t;};
  for(const kind of ['mirror','phases','neighbors']){
   const pixels=Buffer.alloc(width*height*4);
   for(let i=0;i<pixels.length;i+=4){pixels[i]=11;pixels[i+1]=22;pixels[i+2]=32;pixels[i+3]=255;}
   for(let y=0;y<height;y++)for(let x=29;x<1051;x++){
    let src=base,sx=Math.floor((x-29)/2),sy=Math.floor((y-689)/2),sw=511;
    if(y<689||y>=1711){
     if(kind==='mirror')sy=reflect(sy);
     else if(kind==='neighbors'){
      src=frames.get(y<689?269:271);sy=y<689?sy+511:sy-511;
     } else continue;
    }
    const from=(sy*sw+sx)*4,to=(y*width+x)*4;src.copy(pixels,to,from,from+4);
   }
   if(kind==='phases'){
    // Each full native phase is 512x256, enlarged by exactly two.
    // Phases 1 and 3 are complete; the outer phases 2 and 4 end at the wallpaper edge.
    const bands=[{id:1,top:-335},{id:0,top:177},{id:2,top:1711},{id:3,top:2223}];
    for(const {id,top} of bands)for(let y=Math.max(0,top);y<Math.min(height,top+512);y++)for(let x=28;x<1052;x++){
     if(y>=689&&y<1711)continue;
     const from=(Math.floor((y-top)/2)*512+Math.floor((x-28)/2))*4,to=(y*width+x)*4;
     phasePixels[id].copy(pixels,to,from,from+4);
    }
   }
   // Every pixel of the approved central composition must remain untouched.
   for(let y=0;y<1022;y++)for(let x=0;x<1022;x++){
    const a=(Math.floor(y/2)*511+Math.floor(x/2))*4,b=((689+y)*width+29+x)*4;
    if(!pixels.subarray(b,b+4).equals(base.subarray(a,a+4)))throw Error('Center was altered');
   }
   const canvas=createCanvas(width,height),ctx=canvas.getContext('2d');
   ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels),width,height),0,0);
   const png=canvas.toBuffer('image/png');ctx.clearRect(0,0,width,height);ctx.drawImage(await loadImage(png),0,0);
   if(!pixels.equals(Buffer.from(ctx.getImageData(0,0,width,height).data)))throw Error('Decoded PNG differs');
   const file=`phone-frame270-${kind}-1080x2400.png`;
   fs.writeFileSync(path.join(output,file),png);fs.copyFileSync(path.join(output,file),path.join(results,file));
   entries.push({kind,file,width,height,scale:2,bytes:png.length,sha256:sha(png),decodedEveryPixelExact:true,approvedCenterEveryPixelPreserved:true});
  }
  const sheet=createCanvas(1620,1232),ctx=sheet.getContext('2d');ctx.fillStyle='#0b1620';ctx.fillRect(0,0,1620,1232);
  ctx.font='20px sans-serif';ctx.fillStyle='#e1f2ec';ctx.imageSmoothingEnabled=false;
  const names=['1 · Зеркальное продолжение','2 · Уменьшенные фазы','3 · Кадры 269 / 270 / 271'];
  for(let i=0;i<entries.length;i++){ctx.fillText(names[i],i*540+12,23);ctx.drawImage(await loadImage(path.join(output,entries[i].file)),i*540,32,540,1200);}
  const contact='phone-variants-contact-sheet.png';fs.writeFileSync(path.join(output,contact),sheet.toBuffer('image/png'));fs.copyFileSync(path.join(output,contact),path.join(results,contact));
  const proof={version:1,sourceFrame:270,sourceRevision:adapter.revision,phaseRevision:phaseAdapter.revision,phaseOrigin:phases.origin,sceneSha256:sha(fs.readFileSync(path.join(__dirname,'scene-frame270.json'))),sourceNativeRgbaSha256:sha(base),noColorSubstitution:true,entries,contactSheet:contact,
   layout:{center:{x:29,y:689,width:1022,height:1022},mirror:'reflect native rows at both horizontal edges; no interpolation',neighbors:'previous269 above / current270 center / next271 below; outer frames cropped at wallpaper edges',phases:'native full-field half-sampling; phase2 partial then phase1 complete above; phase3 complete then phase4 partial below; each 2x2'}};
  fs.writeFileSync(path.join(results,'variants.json'),JSON.stringify(proof,null,2)+'\n');console.log(JSON.stringify({output,entries,contact}));
 }finally{model.close();phasesModel.close();}
}
main().catch(e=>{console.error(e.stack);process.exitCode=1;});
