'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const root=path.resolve(__dirname,'../../..'),site=path.join(root,'mayatnik');
const read=p=>fs.readFileSync(p,'utf8').replace(/\r/g,'');
const sha=v=>createHash('sha256').update(v).digest('hex');
const square=process.argv[2]==='square-26',overlap=process.argv[2]==='sides-overlap-308';
const subdir=square?'square-26':process.argv[2]?'wrap-256':'';
const relative=overlap?'tools/mayatnik-journal/sides-overlap-308':'issledovanie/zero-pair-one'+(subdir?'/'+subdir:'');
const src=path.join(root,relative);
// Reuse the side renderer alone. No square construction or changes to its data.
function renderSides(){
  const model=read(path.join(root,'issledovanie/zero-pair-one/square-26/build.cjs'));
  const source=model.slice(0,model.indexOf('const {render,close,createCanvas,ImageData}=createModel();'));
  const engine=new Function('require','__dirname',source+'return createModel();')(require('module').createRequire(path.join(src,'scene.json')),src);
  try{return engine.render(JSON.parse(read(path.join(src,'scene.json'))).frame);}
  finally{engine.close();}
}
const shot=overlap?renderSides():null;
const raw=square?path.join(src,'frame.bin'):process.argv[2];
const {W,H,run,move,area}=shot?{W:shot.width,H:shot.height,area:shot.bits.length}:square?{W:255,H:637,area:255*637}:raw?{W:1023,H:255,area:1023*255}:require(path.join(src,'calculate.cjs'));
const helper=read(path.join(root,'tools/mayatnik-journal/preset-previews/build.cjs'));
const {choosePhase,sourceAxes}=new Function('SIZE',helper.slice(helper.indexOf('function metrics('),helper.indexOf('async function build('))+'return {choosePhase,sourceAxes};')(128);
const entries={},cards=[];
const target=path.join(site,'preset-previews'),file=path.join(target,'manifest.json');
const manifest=JSON.parse(read(file));
const runtime=process.env.VIDEO_RUNTIME||path.join(process.env.LOCALAPPDATA,'Zerkalius/video-runtime-20261207');
const {createCanvas,loadImage}=require(require.resolve('@napi-rs/canvas',{paths:[runtime]}));
async function card(id,sceneFile,image,name,shortName,description){
  const scene=JSON.parse(read(path.join(src,sceneFile)));
  const rel=relative+'/'+sceneFile;
  cards.push({id,theme:square||overlap?'motion':'color',name,shortName,description,source:'https://1001100.online/'+rel,
    scene,restoreView:true,provenance:{kind:'direct',sourceFiles:[{path:rel,sha256:sha(read(path.join(src,sceneFile)))}],overrides:{}}});
  const m=shot||(raw?{bits:new Int8Array(fs.readFileSync(raw))}:run(scene.settings)),b=[1,-1].map(direction=>({column:511,direction}));
  if(!raw)for(let t=1;t<=scene.frame;t++){const branch=b[(t-1)&1];move(branch,t-1);m.advance(branch.column,t);}
  const ctx=createCanvas(W,H).getContext('2d');
  if(shot){
    const frame=ctx.createImageData(W,H);
    frame.data.set(new Uint8ClampedArray(shot.pixels.buffer));
    ctx.putImageData(frame,0,0);
  }else ctx.drawImage(await loadImage(path.join(src,raw?'':'frames',image+'.png')),0,0);
  const rgba=ctx.getImageData(0,0,W,H).data, pixels=new Uint32Array(rgba.buffer);
  let left=W,top=H,right=-1,bottom=-1;
  for(let i=0;i<area;i++){
    if(m.bits[i]<0){pixels[i]=0;continue;}
    const x=i%W,y=Math.floor(i/W);
    left=Math.min(x,left);right=Math.max(x,right);top=Math.min(y,top);bottom=Math.max(y,bottom);
  }
  const meta={id,width:W,height:H,fieldWidth:W,fieldHeight:H,frame:scene.frame,openingFrame:scene.frame,
    bounds:{left:0,top:0,right:W,bottom:H},occupiedBounds:{left,top,right,bottom},
    sceneSha256:sha(JSON.stringify(scene)),rgbaSha256:sha(rgba),bitsSha256:sha(m.bits)};
  const original=sourceAxes(pixels,meta,m.bits),p=choosePhase(pixels,meta,m.bits,original);
  const exact=proof=>['vertical','horizontal'].filter(k=>!proof[k].mismatchedPairs);
  const bitAxes=exact(p.bitProof),occupiedAxes=exact(p.occupiedProof),axis=bitAxes.length?bitAxes:occupiedAxes;
  const basis=bitAxes.length||!occupiedAxes.length?'source bits':'rendered occupied mask';
  const x=Math.floor((128-p.w)/2),y=Math.floor((128-p.h)/2);
  const out=createCanvas(128,128),c=out.getContext('2d'),im=c.createImageData(p.w,p.h);
  im.data.set(new Uint8Array(p.rgba.buffer));c.putImageData(im,x,y);
  const bytes=out.toBuffer('image/png');
  fs.writeFileSync(path.join(target,id+'.png'),bytes);
  const entry={id,file:id+'.png',size:{width:128,height:128},phase:{factor:p.q,dx:p.dx,dy:p.dy,width:p.w,height:p.h,
    pixelScale:1,originalSampleSize:{width:p.sampleWidth,height:p.sampleHeight},emptyBorderCrop:p.crop,
    firstSourcePixel:{x:p.sourceLeft,y:p.sourceTop},padding:{left:x,top:y,right:128-x-p.w,bottom:128-y-p.h}},
    frame:scene.frame,openingFrame:scene.frame,source:meta,axis,
    symmetryProof:{basis,congruent:p.congruent,bitAxes,occupiedAxes,rgba:p.rgbaProof,occupied:p.occupiedProof,bits:p.bitProof,original},
    selection:p.selection,verification:{exactSourceSamples:p.w*p.h,pngSha256:sha(bytes),bytes:bytes.length}};
  entries[id]={frame:scene.frame,factor:p.q,dx:p.dx,dy:p.dy,axis,basis,rgbaAxes:exact(p.rgbaProof)};
  fs.writeFileSync(path.join(target,id+'.json'),JSON.stringify(entry,null,2)+'\n');
  manifest.presets[id]=entry;
}
(async()=>{
  if(overlap){
    await card('sides-overlap-308','scene.json',null,'СтороныЧерёд · наложение 308','Наложение 308','Кадр 308. N = 256. Второй и третий ромбы совмещены. Третий и четвёртый отражены сверху вниз. XOR, шаг 1.');
  }else if(square){
    await card('sides-square-26','scene.json','frame','СтороныЧерёд · к квадрату','К квадрату','Кадр 26. N = 256. Четыре ромба по вертикали, XOR, шаг 2. Исходная сборка для квадрата 892 × 892.');
  }else if(raw){
    await card('zero-pair-wrap-42839','scene.json','frame','Возврат рисунка · период 1 538','Цикл 1 538','Кадр 42 839. N = 256. Перескок, 0 на 0 → 1, шаг 2. Через 450 ходов рисунок повторяется в обратном проходе.');
  }else{
  await card('zero-pair-one-358','scene.json','new358','Другой маятник · 0 на 0 → 1','0 на 0 → 1','Кадр 358. N = 512. Нулевой вклад в ноль даёт единицу. Стороны и углы, Соседи, шаг 2.');
  await card('zero-pair-empty-160','scene160.json','both160','Чёткая раскраска · обычный XOR','Чёткий XOR','Кадр 160. N = 512. Оба правила пустоты, По сторонам, Соседи, шаг 2.');
  }
  manifest.count=Object.keys(manifest.presets).length;
  fs.writeFileSync(file,JSON.stringify(manifest)+'\n');
  function prepend(file,anchor,data,from,to){
    const f=path.join(site,file),s=read(f);
    if(!s.includes(cards[0].id))fs.writeFileSync(f,s.replace(from,to).replace(anchor,anchor+'\n'+JSON.stringify(data,null,2).slice(2,-2)+','));
  }
  prepend('mayatnik-rhomb-video-presets.js','window.MayatnikRhombVideoPresets = [',cards,overlap?'v0.026':square?'v0.025':raw?'v0.024':'v0.023 · 2026-12-17',overlap?'v0.027':square?'v0.026':raw?'v0.025':'v0.024 · 2026-12-18');
  prepend('mayatnik-rhomb-preset-previews.js','  const entries = {',entries,overlap?'v0.019':square?'v0.018':raw?'v0.017':'v0.016',overlap?'v0.020':square?'v0.019':raw?'v0.018':'v0.017');
})();
