"use strict";
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const {createModel,previousDir,revision,width,height,crop}=require("./cycle.cjs");
const {paletteOf,verifyDecoded}=require("../animatrix-letters-cycle-20261211/render.cjs");
const sha=bytes=>crypto.createHash("sha256").update(bytes).digest("hex");
async function main(){
  const runtime=process.argv[2]||path.join(process.env.LOCALAPPDATA,"Zerkalius/video-runtime-20261207");
  const destination=path.resolve(process.argv[3]||path.join(__dirname,"../../../../archive/renders/lower-rectangle-animatrix-20261211"));
  const cycleBytes=fs.readFileSync(path.join(__dirname,"results/cycle.json")),proofCycle=JSON.parse(cycleBytes);
  if(!proofCycle.transition.exactRgba)throw Error("Transition not proven");
  const ordinaryProof=JSON.parse(fs.readFileSync(path.join(__dirname,"../lower-rectangle-512-20261211/results/render.json")));
  const count=proofCycle.combined.frameCount,lastPass=proofCycle.combined.waveLast,fps=3;
  const filename=path.join(destination,"lower-rectangle-pendulum-animatrix-3fps.gif"),temporary=filename+".partial";
  if(fs.existsSync(filename))throw Error("Completed destination already exists");
  const frameDirectory=path.join(destination,"frames");fs.mkdirSync(frameDirectory,{recursive:true});
  const model=createModel(runtime),{createCanvas,ImageData,loadImage}=model.canvasRuntime;
  const canvas=createCanvas(width,height),context=canvas.getContext("2d"),check=createCanvas(width,height).getContext("2d");
  const gif=model.encoder(width,height,{mergeEqual:false}),output=await fs.promises.open(temporary,"wx");
  const frames=[],palettes=new Map(),started=Date.now();let closed=false;
  try{
    for(let index=0;index<count;index++){
      const number=index+1,ordinary=number<=512,sourceFrame=ordinary?number:null,pass=ordinary?null:number-512;
      const pngName="frame-"+String(number).padStart(4,"0")+".png",pngPath=path.join(frameDirectory,pngName);
      let rgba,png;
      if(ordinary){
        const origin=path.join(previousDir,"frames",pngName);png=fs.readFileSync(origin);
        if(sha(png)!==ordinaryProof.frames[index].pngSha256)throw Error("Prefix PNG changed: "+number);
        const decoded=await loadImage(png);if(decoded.width!==width||decoded.height!==height)throw Error("Prefix dimensions changed");
        context.drawImage(decoded,0,0);rgba=Buffer.from(context.getImageData(0,0,width,height).data);
        if(sha(rgba)!==ordinaryProof.frames[index].rgbaSha256)throw Error("Prefix RGBA changed: "+number);
        fs.linkSync(origin,pngPath);
      }else{
        rgba=model.renderCrop(pass);
        context.putImageData(new ImageData(new Uint8ClampedArray(rgba),width,height),0,0);
        png=canvas.toBuffer("image/png");const decoded=await loadImage(png);check.drawImage(decoded,0,0);
        if(!Buffer.from(check.getImageData(0,0,width,height).data).equals(rgba))throw Error("PNG changed native pixels: "+pass);
        fs.writeFileSync(pngPath,png,{flag:"wx"});
      }
      const palette=paletteOf(rgba),key=palette.join(",");if(!palettes.has(key))palettes.set(key,{id:palettes.size,colors:palette});
      const delayCentiseconds=Math.round(number*100/fps)-Math.round(index*100/fps);
      frames.push({index,number,segment:ordinary?"pendulum":"animatrix",frame:sourceFrame,pass,
        delayCentiseconds,rgbaSha256:sha(rgba),png:"frames/"+pngName,pngSha256:sha(png),palette:palettes.get(key).id});
      gif.add(rgba,delayCentiseconds);await output.writeFile(Buffer.from(await gif.drain().arrayBuffer()));
      if(index===0||number%32===0||number===513||number===count)console.log(JSON.stringify({stage:"render",number,count,pass,seconds:Math.round((Date.now()-started)/1000)}));
    }
    await output.writeFile(Buffer.from(await gif.finish().arrayBuffer()));await output.close();closed=true;
    console.log(JSON.stringify({stage:"decode-verify",count}));
    const verification=await verifyDecoded(temporary,frames,width,height);fs.renameSync(temporary,filename);
    const report={version:1,status:"rendered-and-decoded-exact",revision,file:path.basename(filename),width,height,crop,scale:1,
      frameCount:count,fpsRequested:fps,durationSeconds:frames.reduce((sum,item)=>sum+item.delayCentiseconds,0)/100,
      segments:[{kind:"pendulum",firstNumber:1,lastNumber:512,firstFrame:1,lastFrame:512},{kind:"animatrix",firstNumber:513,lastNumber:count,firstPass:1,lastPass}],
      cycle:proofCycle.cycle,visualCycle:proofCycle.visual,transition:proofCycle.transition,cycleProofSha256:sha(cycleBytes),
      sourceSceneSha256:proofCycle.sourceSceneSha256,background:"#0b1620",audio:false,alpha:"opaque",palette:"exact-per-frame; no quantization",
      prefix:{mode:"hardlinked original PNGs; never recomputed",frames:512,verifiedPngAndRgba:true},
      ending:"Pass mu+lambda-1; repeated endpoint mu+lambda omitted. GIF loops back to ordinary frame1, not to the Animatrix cycle entry.",
      duplicatePass0:false,duplicateFinalEndpoint:false,bytes:fs.statSync(filename).size,sha256:sha(fs.readFileSync(filename)),verification,
      pngVerification:{decodedFrames:count,exactRgba:true},palettes:[...palettes.values()],frames,
      harness:["render.cjs","cycle.cjs","../animatrix-letters-cycle-20261211/cycle.cjs","../animatrix-letters-cycle-20261211/render.cjs"].map(file=>({file,sha256:sha(fs.readFileSync(path.join(__dirname,file)))})),
      runtime:JSON.parse(fs.readFileSync(path.join(runtime,"package.json"))).dependencies};
    fs.writeFileSync(path.join(__dirname,"results/render.json"),JSON.stringify(report,null,2)+"\n");
    console.log(JSON.stringify({stage:"complete",filename,count,bytes:report.bytes,sha256:report.sha256,durationSeconds:report.durationSeconds}));
  }finally{if(!closed)await output.close();model.close();}
}
if(require.main===module)main().catch(error=>{console.error(error.stack);process.exitCode=1;});
