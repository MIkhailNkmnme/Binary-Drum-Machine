"use strict";
const fs=require("node:fs"),path=require("node:path");
const {createModel,revision,sha,source}=require("./model.cjs");
const {opaque}=require("../../mayatnik-journal/lower-rectangle-512-20261211/render.cjs");
const {paletteOf,verifyDecoded}=require("../../mayatnik-journal/animatrix-letters-cycle-20261211/render.cjs");
async function main(){
  const runtime=process.argv[2]||path.join(process.env.LOCALAPPDATA,"Zerkalius/video-runtime-20261207");
  const destination=path.resolve(process.argv[3]||path.join(__dirname,"../../../../archive/renders/phase-cycle-20261211"));
  const sceneBytes=fs.readFileSync(path.join(__dirname,"scene.json")),model=createModel(runtime);
  const width=model.width,height=model.height,sourceCount=100,count=sourceCount*4,fps=3;
  if(model.W!==2047||model.H!==1023||width!==1024||height!==512)throw Error("Unexpected native phase geometry");
  const filename=path.join(destination,"native-phases-source-0001-0100-3fps.gif"),temporary=filename+".partial",folder=path.join(destination,"frames");
  if(fs.existsSync(filename))throw Error("Completed GIF already exists");fs.mkdirSync(folder,{recursive:true});
  const output=await fs.promises.open(temporary,"wx"),gif=model.encoder(width,height,{mergeEqual:false});
  const {createCanvas,ImageData,loadImage}=model.canvasRuntime,canvas=createCanvas(width,height),context=canvas.getContext("2d"),check=createCanvas(width,height).getContext("2d");
  const frames=[],palettes=new Map(),started=Date.now();let closed=false;
  try{
    for(let frame=1;frame<=sourceCount;frame++){
      const rendered=model.render(frame);
      if(rendered.frame!==frame||rendered.phases.length!==4)throw Error("Native source or phase count mismatch");
      for(const part of rendered.phases){
        const index=(frame-1)*4+part.phase-1,number=index+1;
        if(part.phase!==frames.length%4+1)throw Error("Phase order mismatch");
        const rgba=opaque(part.rgba),palette=paletteOf(rgba),key=palette.join(",");if(!palettes.has(key))palettes.set(key,{id:palettes.size,colors:palette});
        context.putImageData(new ImageData(new Uint8ClampedArray(rgba),width,height),0,0);
        const png=canvas.toBuffer("image/png"),decoded=await loadImage(png);if(decoded.width!==width||decoded.height!==height)throw Error("PNG geometry changed");
        check.drawImage(decoded,0,0);if(!Buffer.from(check.getImageData(0,0,width,height).data).equals(rgba))throw Error("PNG changed native phase pixels");
        const pngName="phase-"+String(number).padStart(5,"0")+".png";fs.writeFileSync(path.join(folder,pngName),png,{flag:"wx"});
        const delayCentiseconds=Math.round(number*100/fps)-Math.round(index*100/fps);
        frames.push({index,number,sourceFrame:frame,phase:part.phase,dx:part.dx,dy:part.dy,origin:rendered.origin,png:"frames/"+pngName,pngSha256:sha(png),rgbaSha256:sha(rgba),delayCentiseconds,palette:palettes.get(key).id,decodedExactRgba:true});
        gif.add(rgba,delayCentiseconds);await output.writeFile(Buffer.from(await gif.drain().arrayBuffer()));
      }
      if(frame===1||frame%10===0)console.log(JSON.stringify({stage:"native-phases",sourceFrame:frame,phaseFrames:frames.length,total:count,seconds:(Date.now()-started)/1000}));
    }
    await output.writeFile(Buffer.from(await gif.finish().arrayBuffer()));await output.close();closed=true;
    console.log(JSON.stringify({stage:"gif-decode-verify",count}));
    const verification=await verifyDecoded(temporary,frames,width,height);fs.renameSync(temporary,filename);
    const report={version:1,status:"native-phases-rendered-and-decoded-exact",revision,file:path.basename(filename),
      sourceScene:{file:"scene.json",sha256:sha(sceneBytes),originalFrame:model.scene.frame},sourceField:{width:model.W,height:model.H},
      sampler:{entrypoint:"paintSampledTiles",sharedBy:["paintCyclePhase","paintHalfPhases"],factor:2,left:0,top:0,origin:model.origin,
        formula:"phase id 0..3: dx=id%2, dy=id>>1; source x=2*c+(dx+originX)%2, y=2*r+(dy+originY)%2. Out-of-field samples remain transparent before background compositing.",
        wholeField:true,croppedLowerPngReused:false,phaseOrder:[1,2,3,4]},
      width,height,scale:1,firstSourceFrame:1,lastSourceFrame:100,sourceFrames:100,frameCount:400,fpsRequested:3,
      durationSeconds:frames.reduce((sum,item)=>sum+item.delayCentiseconds,0)/100,
      background:"#0b1620",alpha:"opaque",audio:false,palette:"exact-per-frame; no quantization",
      strobe:{literalSceneRestore:true,manual:false,inverted:false,forcedInversion:false},
      bytes:fs.statSync(filename).size,sha256:sha(fs.readFileSync(filename)),verification,pngVerification:{decodedFrames:400,exactRgba:true},
      videoPlanned:{sourceFrames:4096,phaseFrames:16384,fps:{numerator:2048,denominator:75},durationSeconds:600,placement:{width:4096,height:2160,scale:4,x:0,y:56}},
      palettes:[...palettes.values()],frames,seconds:(Date.now()-started)/1000,
      sources:["mayatnik/mayatnik-rhomb-pendulum.js","mayatnik/mayatnik-rhomb-pattern-colors.js","mayatnik/mayatnik-core.js"].map(file=>({file,sha256:sha(source(file))})),
      harness:["model.cjs","render.cjs"].map(file=>({file,sha256:sha(fs.readFileSync(path.join(__dirname,file)))})),runtime:JSON.parse(fs.readFileSync(path.join(runtime,"package.json"))).dependencies};
    fs.writeFileSync(path.join(__dirname,"results/render-gif.json"),JSON.stringify(report,null,2)+"\n");
    console.log(JSON.stringify({stage:"complete",file:filename,bytes:report.bytes,sha256:report.sha256,width,height,frameCount:count,durationSeconds:report.durationSeconds,seconds:report.seconds}));
  }finally{if(!closed)await output.close();model.close();}
}
if(require.main===module)main().catch(error=>{console.error(error.stack);process.exitCode=1;});
