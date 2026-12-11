"use strict";
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const {createModel,opaque,revision}=require("../../mayatnik-journal/lower-rectangle-512-20261211/render.cjs");
const sha=bytes=>crypto.createHash("sha256").update(bytes).digest("hex");
const first=1,last=4096,fps={numerator:512,denominator:75},durationSeconds=600;
function optionsOf(argv){
  const opts={first,last,reuse:false,runtime:path.join(process.env.LOCALAPPDATA,"Zerkalius/video-runtime-20261207"),
    destination:path.resolve(__dirname,"../../../../archive/renders/primary-lower-4096-20261211")};
  for(let i=0;i<argv.length;i++){
    const name=argv[i];if(name==="--reuse"){opts.reuse=true;continue;}
    if(!["--crop","--runtime","--output","--mode","--first","--last"].includes(name)||i+1>=argv.length)throw Error("Unknown or incomplete argument: "+name);
    opts[name==="--output"?"destination":name.slice(2)]=argv[++i];
  }
  if(!["lower","whole"].includes(opts.crop))throw Error("Explicit approved --crop lower|whole is required");
  if(!["preview","render","merge"].includes(opts.mode))throw Error("Explicit --mode preview|render|merge is required");
  opts.first=Number(opts.first);opts.last=Number(opts.last);
  if(!Number.isSafeInteger(opts.first)||!Number.isSafeInteger(opts.last)||opts.first<first||opts.last>last||opts.first>opts.last)throw Error("Invalid inclusive frame range");
  opts.destination=path.resolve(opts.destination);return opts;
}
function saveJson(filename,value){
  const temporary=filename+".next";fs.writeFileSync(temporary,JSON.stringify(value,null,2)+"\n");fs.renameSync(temporary,filename);
}
async function main(){
  const opts=optionsOf(process.argv.slice(2)),scenePath=path.join(__dirname,"scene.json"),sceneBytes=fs.readFileSync(scenePath),scene=JSON.parse(sceneBytes);
  if(scene.animatrix)throw Error("Expected ordinary Pendulum source");
  if(opts.mode==="merge")return mergeRanges(opts,scene,sceneBytes);
  const model=createModel(opts.runtime,scene),started=Date.now();
  try{
    if(model.W!==2047||model.H!==1023||model.depth!==512)throw Error("Unexpected native source dimensions");
    const crop=opts.crop==="lower"?{left:512,top:511,right:1535,bottom:1023}:{left:0,top:0,right:model.W,bottom:model.H};
    const width=crop.right-crop.left,height=crop.bottom-crop.top,scale=opts.crop==="lower"?4:2;
    const placement={width:4096,height:2160,scale,x:(4096-width*scale)/2,y:(2160-height*scale)/2};
    const folder=path.join(opts.destination,opts.mode==="preview"?"previews":"frames");fs.mkdirSync(folder,{recursive:true});
    const resultsDirectory=path.join(__dirname,"results");fs.mkdirSync(resultsDirectory,{recursive:true});
    const rangeName=String(opts.first).padStart(4,"0")+"-"+String(opts.last).padStart(4,"0");
    const ranged=opts.mode==="render"&&(opts.first!==first||opts.last!==last);
    const finalPath=path.join(resultsDirectory,opts.mode==="render"?(ranged?"render-range-"+rangeName+".json":"render.json"):"render-preview.json");
    const progressPath=path.join(resultsDirectory,ranged?"render-progress-"+rangeName+".json":"render-progress.json");
    if(fs.existsSync(finalPath))throw Error("Completed proof already exists: "+finalPath);
    const {createCanvas,ImageData,loadImage}=model.canvasRuntime;
    const canvas=createCanvas(width,height),context=canvas.getContext("2d"),check=createCanvas(width,height).getContext("2d");
    const previews=new Set([256,276,2048,4096]),frames=[];
    const targets=opts.mode==="preview"?[...previews]:Array.from({length:opts.last-opts.first+1},(_,i)=>opts.first+i);
    const metadata={version:1,revision,sourceSceneSha256:sha(sceneBytes),originalLinkFrame:scene.frame,algorithm:"ordinary native Pendulum; no Animatrix",cropMode:opts.crop,crop,boundsConvention:"zero-based half-open",
      width,height,nativeWidth:model.W,nativeHeight:model.H,scale:1,firstFrame:first,lastFrame:last,step:1,frameCount:last-first+1,range:{first:opts.first,last:opts.last},fps,fpsExpression:"512/75",durationSeconds,videoPlacement:placement,
      background:"#0b1620",alpha:"opaque",audio:false,sceneSettingsUnchanged:true,
      strobe:{bits:scene.settings.strobeBits,paint:scene.settings.strobePaint,auto:scene.settings.strobeAuto,frameMode:scene.settings.strobeFrameMode,
        restoredManualPhase:false,restoredInverted:false,forcedInversion:false,note:"Literal native restore resets the unsaved manual phase; selected channels alone do not invert the palette."},
      harness:["render.cjs","../../mayatnik-journal/lower-rectangle-512-20261211/render.cjs","../../mayatnik-journal/animatrix-letters-cycle-20261211/cycle.cjs"].map(file=>({file,sha256:sha(fs.readFileSync(path.join(__dirname,file)))}))};
    for(const frame of targets){
      const rendered=model.render(frame,crop);if(rendered.frame!==frame||rendered.width!==width||rendered.height!==height)throw Error("Native frame/crop mismatch");
      const rgba=opaque(rendered.rgba),name="frame-"+String(frame).padStart(4,"0")+".png",filename=path.join(folder,name);
      const reusedExisting=fs.existsSync(filename);if(reusedExisting&&!opts.reuse)throw Error("PNG already exists: "+filename);
      let png;
      if(reusedExisting)png=fs.readFileSync(filename);
      else{context.putImageData(new ImageData(new Uint8ClampedArray(rgba),width,height),0,0);png=canvas.toBuffer("image/png");}
      const decoded=await loadImage(png);if(decoded.width!==width||decoded.height!==height)throw Error("PNG dimensions mismatch");
      check.drawImage(decoded,0,0);if(!Buffer.from(check.getImageData(0,0,width,height).data).equals(rgba))throw Error("PNG changed native pixels at frame "+frame);
      if(!reusedExisting)fs.writeFileSync(filename,png,{flag:"wx"});
      frames.push({index:frame-first,number:frame,frame,png:path.relative(opts.destination,filename).replaceAll("\\","/"),width,height,rgbaSha256:sha(rgba),pngSha256:sha(png),pngBytes:png.length,decodedExactRgba:true,reusedExisting,preview:previews.has(frame)});
      if(previews.has(frame)&&opts.mode==="render"){
        const previewDirectory=path.join(opts.destination,"previews");fs.mkdirSync(previewDirectory,{recursive:true});
        const previewPath=path.join(previewDirectory,name);
        if(fs.existsSync(previewPath)){if(!fs.readFileSync(previewPath).equals(png))throw Error("Existing preview differs: "+frame);}
        else fs.linkSync(filename,previewPath);
      }
      if(frames.length===1||frames.length%32===0||frame===opts.last||opts.mode==="preview"){
        const seconds=(Date.now()-started)/1000,progress={phase:opts.mode,frame,complete:frames.length,total:targets.length,seconds,framesPerSecond:frames.length/seconds};
        console.log(JSON.stringify(progress));saveJson(progressPath,{...metadata,status:"in-progress",progress});
      }
    }
    const seconds=(Date.now()-started)/1000,proof={...metadata,status:"native-png-rendered-and-decoded-exact",mode:opts.mode,verification:{decodedFrames:frames.length,exactRgba:true,method:"Native RGBA versus decoded PNG, Buffer.equals over every byte"},
      completedFrames:frames.length,seconds,framesPerSecond:frames.length/seconds,frames,runtime:JSON.parse(fs.readFileSync(path.join(opts.runtime,"package.json"))).dependencies};
    saveJson(finalPath,proof);saveJson(progressPath,{...metadata,status:"complete",completedFrames:frames.length,seconds});
    console.log(JSON.stringify({phase:"complete",proof:finalPath,frames:frames.length,width,height,seconds}));
  }finally{model.close();}
}
async function mergeRanges(opts,scene,sceneBytes){
  const directory=path.join(__dirname,"results"),finalPath=path.join(directory,"render.json");
  if(fs.existsSync(finalPath))throw Error("Completed final proof already exists");
  const windows=[[1,1024],[1025,2048],[2049,3072],[3073,4096]];
  const loaded=windows.map(([from,to])=>{
    const file="render-range-"+String(from).padStart(4,"0")+"-"+String(to).padStart(4,"0")+".json",bytes=fs.readFileSync(path.join(directory,file)),proof=JSON.parse(bytes);
    if(proof.status!=="native-png-rendered-and-decoded-exact"||proof.mode!=="render"||proof.range.first!==from||proof.range.last!==to||proof.completedFrames!==to-from+1||proof.frames.length!==to-from+1||proof.sourceSceneSha256!==sha(sceneBytes)||proof.revision!==revision||proof.cropMode!==opts.crop||proof.verification.exactRgba!==true)throw Error("Incomplete or incompatible range proof: "+file);
    for(const source of proof.harness)if(sha(fs.readFileSync(path.join(__dirname,source.file)))!==source.sha256)throw Error("Harness changed after range: "+source.file);
    return {file,sha256:sha(bytes),proof};
  });
  const base=loaded[0].proof,model=createModel(opts.runtime,scene),started=Date.now(),frames=[];
  try{
    const {loadImage,createCanvas}=model.canvasRuntime,context=createCanvas(base.width,base.height).getContext("2d");
    for(const part of loaded){
      if(JSON.stringify(part.proof.crop)!==JSON.stringify(base.crop)||part.proof.width!==base.width||part.proof.height!==base.height||JSON.stringify(part.proof.fps)!==JSON.stringify(fps))throw Error("Range geometry or timing mismatch");
      for(const frame of part.proof.frames){
        const expected=frames.length+1;
        if(frame.number!==expected||frame.frame!==expected||frame.index!==expected-1||frame.png!=="frames/frame-"+String(expected).padStart(4,"0")+".png"||frame.decodedExactRgba!==true)throw Error("Frame gap or wrong identity: "+expected);
        const png=fs.readFileSync(path.join(opts.destination,frame.png));if(sha(png)!==frame.pngSha256)throw Error("PNG changed after native comparison: "+expected);
        const decoded=await loadImage(png);if(decoded.width!==base.width||decoded.height!==base.height)throw Error("Merged PNG size mismatch");
        context.drawImage(decoded,0,0);if(sha(context.getImageData(0,0,base.width,base.height).data)!==frame.rgbaSha256)throw Error("Merged PNG pixels differ: "+expected);
        frames.push(frame);
      }
      console.log(JSON.stringify({phase:"merge-verify",complete:frames.length,total:last,seconds:(Date.now()-started)/1000}));
    }
    if(frames.length!==4096)throw Error("Final frame count mismatch");
    const mergeSeconds=(Date.now()-started)/1000,seconds=Math.max(...loaded.map(p=>p.proof.seconds))+mergeSeconds;
    const proof={...base,range:{first,last},status:"native-png-rendered-and-decoded-exact",completedFrames:frames.length,
      verification:{decodedFrames:frames.length,exactRgba:true,method:"Each worker compared native RGBA with decoded PNG byte-for-byte; merge rechecked every PNG and decoded RGBA SHA256."},
      seconds,framesPerSecond:frames.length/seconds,frames,
      parallel:{workers:4,independentNativeModels:true,eachStartsAtZero:true,rangeProofs:loaded.map(p=>({file:p.file,sha256:p.sha256,range:p.proof.range,seconds:p.proof.seconds,reusedExisting:p.proof.frames.filter(f=>f.reusedExisting).length})),mergeSeconds}};
    saveJson(finalPath,proof);saveJson(path.join(directory,"render-progress.json"),{status:"complete",completedFrames:4096,seconds,parallel:proof.parallel});
    console.log(JSON.stringify({phase:"complete",proof:finalPath,frames:4096,width:base.width,height:base.height,parallelWorkers:4}));
  }finally{model.close();}
}
if(require.main===module)main().catch(error=>{console.error(error.stack);process.exitCode=1;});
module.exports={optionsOf};
