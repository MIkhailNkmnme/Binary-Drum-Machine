"use strict";
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const {createRequire}=require("node:module");
const pinned=require("../animatrix-letters-cycle-20261211/cycle.cjs");
const {source,moduleAt,revision}=pinned;
const {paletteOf,verifyDecoded}=require("../animatrix-letters-cycle-20261211/render.cjs");
const sha=bytes=>crypto.createHash("sha256").update(bytes).digest("hex");
function createModel(runtime,inputScene) {
  const local=createRequire(path.resolve(runtime,"package.json"));
  const {JSDOM,VirtualConsole}=local("jsdom"), canvasRuntime=local("@napi-rs/canvas");
  const {createCanvas,ImageData,Path2D}=canvasRuntime;
  const html=source("mayatnik/romb.html"), scene=JSON.parse(JSON.stringify(inputScene));
  const dom=new JSDOM(html,{url:"https://1001100.online/mayatnik/romb-2.html",virtualConsole:new VirtualConsole()});
  const {window}=dom,{document}=window;document.documentElement.classList.add("romb-draft-two");
  const backends=new WeakMap();
  window.HTMLCanvasElement.prototype.getContext=function(kind){
    if(kind!=="2d")return null;
    if(!backends.has(this))backends.set(this,createCanvas(this.width,this.height));
    const backend=backends.get(this);
    if(backend.width!==this.width)backend.width=this.width;
    if(backend.height!==this.height)backend.height=this.height;
    return backend.getContext("2d");
  };
  new Function("window","document",source("_js/zerkalius-watermark.js"))(window,document);
  window.MayatnikCellArea=moduleAt("mayatnik/mayatnik-cell-area.js");
  window.MayatnikFillPalette=moduleAt("mayatnik/mayatnik-fill-palette.js");
  for(const name of ["rhomb-color-presets","rhomb-area-fill","rhomb-pattern-colors","rhomb-corner-phases","rhomb-triangle-pair","rhomb-four-pendulums"])
    new Function("window",source("mayatnik/mayatnik-"+name+".js"))(window);
  const cssColors=Object.fromEntries(Array.from(html.matchAll(/(--romb-[\w-]+):\s*(#[0-9a-f]{6})/gi),([,key,value])=>[key,value]));
  const noop=()=>{};
  const scope={window,document,ImageData,Path2D,URLSearchParams,URL,scene,
    MAYATNIK:moduleAt("mayatnik/mayatnik-core.js"),MayatnikEdgeFlow:moduleAt("mayatnik/mayatnik-edge-flow.js"),
    location:window.location,localStorage:window.localStorage,sessionStorage:window.sessionStorage,
    getComputedStyle:element=>({getPropertyValue:name=>element.style.getPropertyValue(name)||cssColors[name]||""}),
    devicePixelRatio:1,requestAnimationFrame:()=>0,cancelAnimationFrame:noop,addEventListener:noop,
    ResizeObserver:class{observe(){}disconnect(){}},innerWidth:1600,innerHeight:900,scrollY:0};
  const engine=source("mayatnik/mayatnik-rhomb-pendulum.js");
  const boundary=engine.indexOf("  const {zoomTo, zoomBy} = bindViewport(canvas");
  if(boundary<0)throw Error("Pinned engine adapter boundary missing");

  const adapter=`
  {
    const noop=()=>{};
    stop=fit=fitCoin=syncTransport=syncEdgeButtons=announcePosition=redraw=configureCycle=save=updateCheckpointBudget=noop;
    restore(scene.settings);
    reset({...scene,frame:0,animatrix:undefined,routes:scene.routes.map(entries=>new Map(entries))});
    checkpointLimit=0;
    syncPalette(getComputedStyle(root));
    return {W:field.W,H:field.H,depth,fullBounds:fullFieldBounds(),
      render(target,area){
        if(target<frame)throw Error('Native sequence must advance monotonically');
        while(frame<target)advanceFrame();
        if(frame!==target)throw Error('Source frame mismatch');
        const job=videoGeometry(false,area??fullFieldBounds());
        job.patterns=options.patternColors||options.searchAxes;
        job.flatSamples=createFlatSamples(job.width,true);
        patternMarks=null;
        const rgba=exportFramePixels(job);
        return {rgba,width:job.width,height:job.height,frame,area:job.bounds,
          firstPaintedRow,endPaintedRow,rhombs:sourceRhombs()};
      }};
  }`;
  const model=new Function(...Object.keys(scope),"return (\n"+engine.slice(0,boundary)+adapter+"\n})());")(...Object.values(scope));
  return {...model,canvasRuntime,encoder:moduleAt("mayatnik/mayatnik-gif.js").encoder,revision,close:()=>window.close()};
}
function opaque(input,background="#0b1620"){
  const pixels=Buffer.from(input),rgb=[1,3,5].map(at=>parseInt(background.slice(at,at+2),16));
  for(let i=0;i<pixels.length;i+=4){const a=pixels[i+3];if(a!==255)for(let c=0;c<3;c++)pixels[i+c]=Math.round((pixels[i+c]*a+rgb[c]*(255-a))/255);pixels[i+3]=255;}
  return pixels;
}
function writePng(model,filename,result,overlay){
  const {createCanvas,ImageData}=model.canvasRuntime;
  const canvas=createCanvas(result.width,result.height),context=canvas.getContext("2d");
  const bytes=opaque(result.rgba);
  context.putImageData(new ImageData(new Uint8ClampedArray(bytes),result.width,result.height),0,0);
  if(overlay){context.strokeStyle="#ff544a";context.lineWidth=2;context.strokeRect(overlay.left+1,overlay.top+1,overlay.right-overlay.left-2,overlay.bottom-overlay.top-2);}
  fs.writeFileSync(filename,canvas.toBuffer("image/png"));
  return {file:path.basename(filename),frame:result.frame,width:result.width,height:result.height,rgbaSha256:sha(bytes),pngSha256:sha(fs.readFileSync(filename))};
}
async function main(){
  const runtime=process.argv[2]||path.join(process.env.LOCALAPPDATA,"Zerkalius/video-runtime-20261207");
  const destination=path.resolve(process.argv[3]||path.join(__dirname,"../../../..", "archive/renders/lower-rectangle-512-20261211"));
  const mode=process.argv[4]||"preview";
  if(mode==="gif")return renderGif(runtime,destination);
  if(mode!=="preview")throw Error("Mode must be preview or gif");
  fs.mkdirSync(destination,{recursive:true});
  const scene=JSON.parse(fs.readFileSync(path.join(__dirname,"scene.json"))),model=createModel(runtime,scene);
  const candidate={left:model.depth,top:model.depth-1,right:model.depth*3-1,bottom:model.H};
  const full399=model.render(399),full447=model.render(447),crop447=model.render(447,candidate);
  const files=[writePng(model,path.join(destination,"frame-0399-full.png"),full399),
    writePng(model,path.join(destination,"frame-0447-full.png"),full447),
    writePng(model,path.join(destination,"frame-0447-crop-proposal.png"),full447,candidate),
    writePng(model,path.join(destination,"frame-0447-lower-rectangle.png"),crop447)];
  const report={revision,sourceSceneSha256:sha(fs.readFileSync(path.join(__dirname,"scene.json"))),nativeWidth:model.W,nativeHeight:model.H,depth:model.depth,
    sourceFrame:scene.frame,screenshotFrame:447,cropCandidate:candidate,cropWidth:crop447.width,cropHeight:crop447.height,
    frame399Geometry:{firstPaintedRow:full399.firstPaintedRow,endPaintedRow:full399.endPaintedRow,rhombs:full399.rhombs},
    frame447Geometry:{firstPaintedRow:full447.firstPaintedRow,endPaintedRow:full447.endPaintedRow,rhombs:full447.rhombs},
    requestedRange:{first:1,last:512,step:1,fps:3},background:"#0b1620",scale:1,status:"crop proposal; full GIF not started",files};
  fs.mkdirSync(path.join(__dirname,"results"),{recursive:true});
  fs.writeFileSync(path.join(__dirname,"results/preview.json"),JSON.stringify(report,null,2)+"\n");
  console.log(JSON.stringify({...report,frame399Geometry:undefined,frame447Geometry:undefined}));model.close();
}
async function renderGif(runtime,destination){
  const sceneBytes=fs.readFileSync(path.join(__dirname,"scene.json"));
  const scene=JSON.parse(sceneBytes),model=createModel(runtime,scene);
  const crop={left:512,top:511,right:1535,bottom:1023};
  const width=1023,height=512,first=1,last=512,fps=3;
  if(model.W!==2047||model.H!==1023||model.depth!==512)throw Error("Approved source geometry changed");
  fs.mkdirSync(destination,{recursive:true});
  const pngDirectory=path.join(destination,"frames");fs.mkdirSync(pngDirectory,{recursive:true});
  const filename=path.join(destination,"lower-rectangle-frames-0001-0512-3fps.gif"),temporary=filename+".partial";
  if(fs.existsSync(filename))throw Error("Completed output already exists");
  const output=await fs.promises.open(temporary,"wx"),gif=model.encoder(width,height,{mergeEqual:false});
  const {createCanvas,ImageData,loadImage}=model.canvasRuntime;
  const canvas=createCanvas(width,height),context=canvas.getContext("2d");
  const pngCheck=createCanvas(width,height).getContext("2d");
  const frames=[],palettes=new Map(),started=Date.now();let closed=false;
  try{
    for(let frame=first;frame<=last;frame++){
      const index=frame-first,result=model.render(frame,crop);
      if(result.width!==width||result.height!==height||result.frame!==frame)throw Error("Native frame mismatch");
      const rgba=opaque(result.rgba),palette=paletteOf(rgba),key=palette.join(",");
      if(!palettes.has(key))palettes.set(key,{id:palettes.size,colors:palette});
      const delayCentiseconds=Math.round((index+1)*100/fps)-Math.round(index*100/fps);
      const pngName="frame-"+String(frame).padStart(4,"0")+".png";
      context.putImageData(new ImageData(new Uint8ClampedArray(rgba),width,height),0,0);
      const png=canvas.toBuffer("image/png"),decoded=await loadImage(png);
      pngCheck.drawImage(decoded,0,0);
      const rgbaSha256=sha(rgba);
      if(sha(pngCheck.getImageData(0,0,width,height).data)!==rgbaSha256)throw Error("PNG differs from native pixels: "+frame);
      fs.writeFileSync(path.join(pngDirectory,pngName),png,{flag:"wx"});
      frames.push({index,frame,delayCentiseconds,rgbaSha256,palette:palettes.get(key).id,png:"frames/"+pngName,pngSha256:sha(png)});
      gif.add(rgba,delayCentiseconds);await output.writeFile(Buffer.from(await gif.drain().arrayBuffer()));
      if(index===0||frame%32===0)console.log(JSON.stringify({phase:"render",frame,last,seconds:Math.round((Date.now()-started)/1000)}));
    }
    await output.writeFile(Buffer.from(await gif.finish().arrayBuffer()));await output.close();closed=true;
    console.log(JSON.stringify({phase:"decode-verify",frames:frames.length}));
    const verification=await verifyDecoded(temporary,frames,width,height);
    fs.renameSync(temporary,filename);
    const reference=path.join(__dirname,"reference-frame-447.png");
    const proof={version:1,status:"rendered-and-decoded-exact",revision,file:path.basename(filename),
      sourceScene:{file:"scene.json",sha256:sha(sceneBytes),originalFrame:scene.frame},
      reference:{file:path.basename(reference),sha256:sha(fs.readFileSync(reference)),purpose:"crop boundaries; UI excluded"},
      nativeWidth:model.W,nativeHeight:model.H,crop,boundsConvention:"zero-based half-open",width,height,scale:1,
      firstFrame:first,lastFrame:last,step:1,frameCount:frames.length,fpsRequested:fps,
      durationSeconds:frames.reduce((sum,item)=>sum+item.delayCentiseconds,0)/100,
      cycleClaim:false,loopTransition:"last selected frame to first selected frame; period not established",
      background:"#0b1620",alpha:"opaque",audio:false,palette:"exact-per-frame; no quantization",
      bytes:fs.statSync(filename).size,sha256:sha(fs.readFileSync(filename)),verification,
      pngVerification:{decodedFrames:frames.length,exactRgba:true},palettes:[...palettes.values()],frames,
      harness:["render.cjs","../animatrix-letters-cycle-20261211/cycle.cjs","../animatrix-letters-cycle-20261211/render.cjs"].map(file=>({file,sha256:sha(fs.readFileSync(path.join(__dirname,file)))})),
      runtime:JSON.parse(fs.readFileSync(path.join(runtime,"package.json"))).dependencies};
    fs.mkdirSync(path.join(__dirname,"results"),{recursive:true});
    fs.writeFileSync(path.join(__dirname,"results/render.json"),JSON.stringify(proof,null,2)+"\n");
    console.log(JSON.stringify({phase:"complete",filename,bytes:proof.bytes,sha256:proof.sha256,durationSeconds:proof.durationSeconds}));
  }finally{if(!closed)await output.close();model.close();}
}
module.exports={createModel,opaque,writePng,revision};
if(require.main===module)main().catch(error=>{console.error(error.stack);process.exitCode=1;});
