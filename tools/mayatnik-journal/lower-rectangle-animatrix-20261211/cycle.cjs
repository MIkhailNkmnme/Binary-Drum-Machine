"use strict";
const fs=require("node:fs"),path=require("node:path"),zlib=require("node:zlib");
const base=require("../animatrix-letters-cycle-20261211/cycle.cjs");
const {opaque}=require("../lower-rectangle-512-20261211/render.cjs");
const {exact,sha,brent,stateAt,firstDifference,counts,revision}=base;
const crop={left:512,top:511,right:1535,bottom:1023},width=1023,height=512;
const previousDir=path.resolve(__dirname,"../../../../archive/renders/lower-rectangle-512-20261211");
function createModel(runtime){
  const scenePath=path.join(__dirname,"../lower-rectangle-512-20261211/scene.json");
  const sourceBytes=fs.readFileSync(scenePath),scene=JSON.parse(sourceBytes);scene.frame=512;scene.lap=0;
  if(scene.settings.showFrameDifference||scene.settings.strobe)throw Error("Unexpected temporal paint mode");
  const model=base.createModel(runtime,scene);
  if(model.W!==2047||model.H!==1023)throw Error("Source geometry mismatch");
  function cropPixels(full){
    if(full.length!==model.W*model.H*4)throw Error("Full native raster size mismatch");
    const result=Buffer.alloc(width*height*4);
    for(let y=0;y<height;y++)Buffer.from(full.buffer,full.byteOffset+(crop.top+y)*model.W*4+crop.left*4,width*4).copy(result,y*width*4);
    return opaque(result);
  }
  return {...model,scene,sourceSceneSha256:sha(sourceBytes),width,height,crop,
    renderCrop(pass){return cropPixels(model.renderWave(pass,{difference:false}));},
    paint(values,previous,pass){return cropPixels(model.render(values,previous,pass,false));}};
}
function pixelWitness(a,b){const w=firstDifference(a,b,width*4);return w?{row:w.row,column:Math.floor(w.column/4),channel:w.column%4,left:w.left,right:w.right}:null;}
async function main(){
  const runtime=process.argv[2]||path.join(process.env.LOCALAPPDATA,"Zerkalius/video-runtime-20261207");
  const model=createModel(runtime),started=Date.now();
  try{
    const png=fs.readFileSync(path.join(previousDir,"frames/frame-0512.png"));
    const decoded=await model.canvasRuntime.loadImage(png),ctx=model.canvasRuntime.createCanvas(width,height).getContext("2d");ctx.drawImage(decoded,0,0);
    const original=ctx.getImageData(0,0,width,height).data,zero=model.renderCrop(0);
    if(!exact(original,zero))throw Error("TRANSITION MISMATCH: "+JSON.stringify(pixelWitness(original,zero)));
    console.log(JSON.stringify({stage:"transition-exact",sourceFrame:512,W:model.W,H:model.H,rgbaSha256:sha(zero),sourceCounts:counts(model.seed),maximumBrentEvaluations:16384}));
    const cycle=brent(model.seed,model.step,16384),entry=stateAt(model.seed,model.step,cycle.mu),repeat=stateAt(model.seed,model.step,cycle.mu+cycle.lambda);
    if(!exact(entry,repeat))throw Error("Full boundary failed");
    const properDivisors=[];
    for(let d=1;d<cycle.lambda;d++)if(cycle.lambda%d===0){
      const shifted=entry.slice();for(let i=0;i<d;i++)model.step(shifted);
      const witness=firstDifference(entry,shifted,model.W);if(!witness)throw Error("Nonminimal raw period");properDivisors.push({period:d,witness});
    }
    const before=cycle.mu?stateAt(model.seed,model.step,cycle.mu-1):null;
    const beforeRepeat=cycle.mu?stateAt(model.seed,model.step,cycle.mu+cycle.lambda-1):null;
    const transientWitness=before?firstDifference(before,beforeRepeat,model.W):null;
    if(cycle.mu&&!transientWitness)throw Error("Nonminimal raw transient");
    console.log(JSON.stringify({stage:"raw-cycle",...cycle,seconds:(Date.now()-started)/1000}));
    let visualPeriod=cycle.lambda;const visualDivisors=[];
    const entryImage=model.renderCrop(cycle.mu);
    for(const {period:d} of properDivisors){
      let witness=pixelWitness(entryImage,model.renderCrop(cycle.mu+d)),offset=0;
      if(!witness){
        const left=entry.slice(),right=stateAt(model.seed,model.step,cycle.mu+d);let pl=before,pr=stateAt(model.seed,model.step,cycle.mu+d-1);
        for(offset=1;offset<cycle.lambda;offset++){
          pl=left.slice();pr=right.slice();model.step(left);model.step(right);
          witness=pixelWitness(model.paint(left,pl,cycle.mu+offset),model.paint(right,pr,cycle.mu+d+offset));if(witness)break;
        }
      }
      visualDivisors.push({period:d,allOrbitEqual:!witness,offset,witness});
      if(!witness){visualPeriod=d;break;}
    }
    let visualMu=cycle.mu;
    let visualBefore=visualMu?pixelWitness(model.renderCrop(visualMu-1),model.renderCrop(visualMu-1+visualPeriod)):null;
    if(visualMu&&!visualBefore){
      // The crop can hide early transient changes. Find the last unequal pair over the complete finite prefix.
      const left=model.seed.slice(),right=stateAt(model.seed,model.step,visualPeriod);let pl=new Int8Array(left.length).fill(-1),pr=visualPeriod?stateAt(model.seed,model.step,visualPeriod-1):pl;
      visualMu=0;
      for(let p=0;p<cycle.mu;p++){
        const witness=pixelWitness(model.paint(left,pl,p),model.paint(right,pr,p+visualPeriod));
        if(witness){visualMu=p+1;visualBefore=witness;}
        pl=left.slice();pr=right.slice();model.step(left);model.step(right);
      }
    }
    const visualEntry=model.renderCrop(visualMu),visualRepeat=model.renderCrop(visualMu+visualPeriod);
    if(!exact(visualEntry,visualRepeat))throw Error("Visual boundary failed");
    const directory=path.join(__dirname,"results");fs.mkdirSync(directory,{recursive:true});
    const artifacts=[];
    for(const pass of [...new Set([0,cycle.mu-1,cycle.mu,cycle.mu+cycle.lambda-1,cycle.mu+cycle.lambda])].filter(p=>p>=0)){
      const state=stateAt(model.seed,model.step,pass),bytes=zlib.gzipSync(state,{level:9}),file="state-"+String(pass).padStart(4,"0")+".i8.gz";
      fs.writeFileSync(path.join(directory,file),bytes);artifacts.push({pass,file,sha256:sha(state),bytes:state.length,gzipSha256:sha(bytes),gzipBytes:bytes.length});
    }
    const report={version:1,revision,sourceSceneSha256:model.sourceSceneSha256,sourceFrame:512,sourceLap:0,algorithm:"native Code mixed",width:model.W,height:model.H,crop,renderWidth:width,renderHeight:height,
      convention:"S0 is the unchanged full ordinary Pendulum frame512; Sp follows p native in-place Code mixed passes. Only rendering is cropped.",
      transition:{exactRgba:true,ordinaryFrame:512,wavePass:0,pngSha256:sha(png),rgbaSha256:sha(zero)},cycle,
      fullStateProof:{comparison:"Buffer.equals over every ternary cell byte",entry:cycle.mu,repeated:cycle.mu+cycle.lambda,sha256:sha(entry),counts:counts(entry),properDivisors,transientWitness},
      visual:{mu:visualMu,lambda:visualPeriod,repeated:visualMu+visualPeriod,exactBoundary:true,rgbaSha256:sha(visualEntry),properDivisors:visualDivisors,precedingBoundaryWitness:visualBefore,showFrameDifference:false,
        proof:"Native cropped RGBA; rejected proper periods have concrete pixel witnesses. Equal candidates require the complete orbit. Transient is the last unequal shifted pair; identical full states guarantee the infinite tail."},
      combined:{ordinaryFirst:1,ordinaryLast:512,waveFirst:1,waveLast:cycle.mu+cycle.lambda-1,frameCount:512+cycle.mu+cycle.lambda-1,fps:3,duplicatePass0:false,duplicateFinalEndpoint:false},
      stateArtifacts:artifacts,helperSha256:sha(fs.readFileSync(__filename)),seconds:(Date.now()-started)/1000};
    fs.writeFileSync(path.join(directory,"cycle.json"),JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify({stage:"complete",cycle,visual:report.visual,combined:report.combined,seconds:report.seconds}));
  }finally{model.close();}
}
module.exports={createModel,pixelWitness,previousDir,revision,width,height,crop};
if(require.main===module)main().catch(error=>{console.error(error.stack);process.exitCode=1;});
