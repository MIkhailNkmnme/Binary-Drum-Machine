"use strict";
// Calculated by the same field, side assembly and colour routines as Romb 2.
const fs=require("node:fs"), path=require("node:path"), {createRequire}=require("node:module");
const {execFileSync,spawn}=require("node:child_process"), {once}=require("node:events");
const crypto=require("node:crypto");
const root=path.resolve(__dirname,"../../.."), revision="1d4ebd49ec1a32256e3b71fe8ae378d8dbc7a627";
const firstFrame=Number(process.env.XOR_SCENE||651);
if(![651,1093].includes(firstFrame))throw Error("Unknown XOR scene");
const id="sides-xor-1024-"+firstFrame, width=1024;
const scene=require("../"+id+"/scene.json");
const recolor=firstFrame===1093 && process.argv[2]==="part" && Number(process.argv[3])>=2;
if(recolor){
  const {bitPalette,fieldBackground}=require("../"+id+"/color-scene.json").settings;
  Object.assign(scene.settings,{bitPalette,fieldBackground});
}
const rows=firstFrame===651?1056:1417, height=rows+(rows%2);
// CSS radial-gradient(ellipse at center, #094051, #0b1620 90%) on the field board.
function fieldPixels(){
  const background=new Uint32Array(width*height).fill(0xff000000);
  if(scene.settings.fieldBackground==="default"){
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      const t=Math.min(1,Math.hypot((2*x+1)/width-1,(2*y+1)/height-1)/(.9*Math.SQRT2));
      background[y*width+x]=0xff000000 | Math.round(9+2*t) | Math.round(64-42*t)<<8 | Math.round(81-49*t)<<16;
    }
  }
  return background;
}
const runtime=process.env.VIDEO_RUNTIME || path.join(process.env.LOCALAPPDATA,"Zerkalius/video-runtime-20261207");
const ffmpeg=process.env.FFMPEG || path.join(process.env.LOCALAPPDATA,"Zerkalius/ffmpeg-runtime/imageio_ffmpeg/binaries/ffmpeg-win-x86_64-v7.1.exe");
const destination=path.resolve(process.env.VIDEO_OUTPUT||path.join(root,"../archive/renders",id));
fs.mkdirSync(destination,{recursive:true});
function source(file){
  if(process.env.RENDER_FROM_WORKTREE==="1")return fs.readFileSync(path.join(root,file),"utf8");
  return execFileSync("git",["show",revision+":"+file],{cwd:root,encoding:"utf8",maxBuffer:16000000});
}
function moduleAt(file){
  const m={exports:{}};
  new Function("module","exports","require",source(file))(m,m.exports,createRequire(path.join(root,file)));
  return m.exports;
}
function createModel(){
  const local=createRequire(path.join(runtime,"package.json"));
  const {JSDOM,VirtualConsole}=local("jsdom"), {createCanvas,ImageData,Path2D}=local("@napi-rs/canvas");
  const html=source("mayatnik/romb-2.html");
  const dom=new JSDOM(html,{url:"https://1001100.online/mayatnik/romb-2.html",virtualConsole:new VirtualConsole()});
  const {window}=dom,{document}=window, backends=new WeakMap();
  window.HTMLCanvasElement.prototype.getContext=function(kind){
    if(kind!=="2d")return null;
    if(!backends.has(this))backends.set(this,createCanvas(this.width,this.height));
    const b=backends.get(this);
    if(b.width!==this.width)b.width=this.width;
    if(b.height!==this.height)b.height=this.height;
    return b.getContext("2d");
  };
  new Function("window","document",source("_js/zerkalius-watermark.js"))(window,document);
  window.MayatnikCellArea=moduleAt("mayatnik/mayatnik-cell-area.js");
  window.MayatnikFillPalette=moduleAt("mayatnik/mayatnik-fill-palette.js");
  for(const name of ["rhomb-color-presets","rhomb-area-fill","rhomb-pattern-colors","rhomb-corner-phases","rhomb-triangle-pair","rhomb-four-pendulums"])
    new Function("window",source("mayatnik/mayatnik-"+name+".js"))(window);
  const cssColors=Object.fromEntries(Array.from(html.matchAll(/(--romb-[\w-]+):\s*(#[0-9a-f]{6})/gi),([,key,value])=>[key,value]));
  const noop=()=>{};
  const scope={window,document,ImageData,Path2D,URLSearchParams,URL,scene,fieldPixels,matchMedia:()=>({matches:false,addEventListener:noop}),
    MAYATNIK:moduleAt("mayatnik/mayatnik-core.js"),MayatnikEdgeFlow:moduleAt("mayatnik/mayatnik-edge-flow.js"),
    location:window.location,localStorage:window.localStorage,sessionStorage:window.sessionStorage,
    getComputedStyle:element=>({getPropertyValue:name=>element.style.getPropertyValue(name)||cssColors[name]||""}),
    devicePixelRatio:1,requestAnimationFrame:()=>0,cancelAnimationFrame:noop,addEventListener:noop,
    ResizeObserver:class{observe(){}disconnect(){}},innerWidth:1600,innerHeight:900,scrollY:0};
  const engine=source("mayatnik/mayatnik-rhomb-pendulum.js");
  const boundary=engine.indexOf("  const {zoomTo, zoomBy} = bindViewport(canvas");
  if(boundary<0)throw Error("Unavailable engine adapter");
  const adapter=`
  {
    const noop=()=>{};
    stop=fit=fitCoin=syncTransport=syncEdgeButtons=announcePosition=redraw=configureCycle=save=updateCheckpointBudget=noop;
    restore(scene.settings);
    reset({...scene,frame:0,routes:scene.routes.map(entries=>new Map(entries))},{legacyEdges:false});
    checkpointLimit=0;
    syncPalette(getComputedStyle(root));
    const sample=freeSidePlacement(sideAssemblySources(),scene.settings.freeSidePositions,true);
    const {width:W,height:H}=sample;
    if(W!==1023||H!==${rows}||sample.tiles.length!==2||!sideRecolor||sample.blend!=="xor")throw Error("Unexpected geometry "+JSON.stringify([W,H,sample.tiles.length,sideRecolor,sample.blend]));
    const raster={width:W,height:H,pixels:new Uint32Array(W*H)};
    const backdrop=fieldPixels(), output=backdrop.slice();
    return (target,transparent=false)=>{
      while(frame<target)advancePass();
      const layout=freeSidePlacement(sideAssemblySources(),scene.settings.freeSidePositions,true);
      const bits=composeSideRaster(raster,0,0,1,{origin:0},null,layout,null,true);
      paintSideCompositionColors(raster,{bits,W,H,x:0,y:0,scale:1});
      if(transparent)return raster.pixels;
      for(let row=0;row<H;row++){
        for(let col=0;col<W;col++){
          const at=row*1024+col, pixel=raster.pixels[row*W+col];
          output[at]=(pixel>>>24) ? pixel|0xff000000 : backdrop[at];
        }
      }
      return output;
    };
  }`;
  const render=new Function(...Object.keys(scope),"return (\n"+engine.slice(0,boundary)+adapter+"\n})());")(...Object.values(scope));
  return {render,createCanvas,ImageData,close:()=>window.close()};
}
function png(model,filename,words,w,h){
  const canvas=model.createCanvas(w,h);
  canvas.getContext("2d").putImageData(new model.ImageData(new Uint8ClampedArray(words.buffer),w,h),0,0);
  fs.writeFileSync(filename,canvas.toBuffer("image/png"));
}
function makePoster(model,words){
  png(model,path.join(destination,id+"-"+scene.frame+".png"),words,width,height);
  const file=path.join(destination,id);
  const sha=b=>crypto.createHash("sha256").update(b).digest("hex");
  const rgba=Buffer.from(model.render(scene.frame,true).buffer);
  fs.writeFileSync(file+".rgba",rgba);
  fs.writeFileSync(file+".json",JSON.stringify({id,width:1023,height:rows,bounds:{left:0,top:0,right:1023,bottom:rows},
    fieldWidth:2047,fieldHeight:1023,frame:scene.frame,openingFrame:scene.frame,representativeReason:"saved XOR assembly",
    engineRevision:revision,engineSha256:sha(source("mayatnik/mayatnik-rhomb-pendulum.js")),sceneSha256:sha(JSON.stringify(scene)),
    rgbaSha256:sha(rgba)}));
  execFileSync(process.execPath,[path.join(__dirname,"../preset-previews/build.cjs"),runtime,destination,id],{stdio:"inherit"});
}
module.exports={createModel};
if(require.main===module && process.argv[2]==="poster"){
  const model=createModel();
  makePoster(model,model.render(scene.frame));
  model.close();
}
const total=4096, fps=5, partCount=4, count=total/partCount;
const name=i=>"part-"+i+".mp4";
async function encode(i) {
  const start=Date.now(), model=createModel();
  const part=path.join(destination,name(i)), partial=part+".partial.mp4";
  const cmd=["-loglevel","error","-nostdin","-y","-threads","1","-filter_threads","1",
    "-f","rawvideo","-pix_fmt","rgba","-s",width+"x"+height,"-framerate","5","-i","pipe:0",
    "-an","-vf","scale=iw*2:ih*2:flags=neighbor+full_chroma_int:out_color_matrix=bt709,format=yuv420p",
    "-colorspace","bt709","-color_primaries","bt709","-color_trc","bt709",
    "-c:v","libx264","-threads","1","-preset","veryfast","-crf","15","-g","25",
    "-video_track_timescale","10000",partial];
  const encoder=spawn(ffmpeg,cmd,{windowsHide:true,stdio:["pipe","ignore","inherit"]});
  const closed=once(encoder,"close");
  const first=scene.frame+scene.settings.step*count*i;
  const log=path.join(destination,"status-"+i+".json");
  for(let n=0;n<count;n++){
    const at=first+scene.settings.step*n;
    const words=model.render(at);
    const bytes=Buffer.from(words.buffer);
    await new Promise((resolve,reject)=>encoder.stdin.write(bytes,err=>err?reject(err):resolve()));
    if(n===0 || (n+1)%16===0) {
      fs.writeFileSync(log,JSON.stringify({part:i,first,at,written:n+1,recolor,seconds:Math.round((Date.now()-start)/100)/10,
        bytes:fs.existsSync(partial)?fs.statSync(partial).size:0}));
    }
  }
  encoder.stdin.end();
  const [exit]=await closed;
  model.close();
  if(exit!==0)throw Error("FFmpeg failed "+exit);
  fs.renameSync(partial,part);
  console.log("Part",i,"ready",fs.statSync(part).size);
}
if(require.main===module && process.argv[2]==="part") encode(Number(process.argv[3])).catch(e=>{console.error(e);process.exitCode=1});
if(require.main===module && process.argv[2]==="all"){
  for(let i=0;i<partCount;i++){
    const child=spawn(process.execPath,[__filename,"part",String(i)],{stdio:"inherit",windowsHide:true});
    child.on("exit",code=>{if(code!==0)process.exitCode=1;});
  }
}
