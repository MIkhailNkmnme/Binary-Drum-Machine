"use strict";
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),{spawnSync}=require("node:child_process"),{createRequire}=require("node:module");
const root=path.resolve(__dirname,"../../.."),revision="0761095f958748f686f172bdd848f51a60ce231e",cache=new Map();
const sha=bytes=>crypto.createHash("sha256").update(bytes).digest("hex");
function source(file){
  if(!cache.has(file)){
    const result=spawnSync("git",["show",revision+":"+file],{cwd:root,encoding:"utf8",maxBuffer:24*1024*1024});
    if(result.error)throw result.error;if(result.status)throw Error(result.stderr);cache.set(file,result.stdout);
  }return cache.get(file);
}
function moduleAt(file){const module={exports:{}};new Function("module","exports","require",source(file))(module,module.exports,createRequire(path.join(root,file)));return module.exports;}
function createModel(runtime){
  const local=createRequire(path.resolve(runtime,"package.json")),{JSDOM,VirtualConsole}=local("jsdom"),canvasRuntime=local("@napi-rs/canvas");
  const {createCanvas,ImageData,Path2D}=canvasRuntime,html=source("mayatnik/romb-2.html"),scene=JSON.parse(fs.readFileSync(path.join(__dirname,"scene-xnor.json")));
  const dom=new JSDOM(html,{url:"https://1001100.online/mayatnik/romb-2.html",virtualConsole:new VirtualConsole()}),{window}=dom,{document}=window;
  document.documentElement.classList.add("romb-draft-two");
  const backends=new WeakMap();window.HTMLCanvasElement.prototype.getContext=function(kind){
    if(kind!=="2d")return null;if(!backends.has(this))backends.set(this,createCanvas(this.width,this.height));
    const target=backends.get(this);if(target.width!==this.width)target.width=this.width;if(target.height!==this.height)target.height=this.height;return target.getContext("2d");
  };
  new Function("window","document",source("_js/zerkalius-watermark.js"))(window,document);
  window.MayatnikCellArea=moduleAt("mayatnik/mayatnik-cell-area.js");window.MayatnikFillPalette=moduleAt("mayatnik/mayatnik-fill-palette.js");
  for(const name of ["rhomb-color-presets","rhomb-area-fill","rhomb-pattern-colors","rhomb-corner-phases","rhomb-triangle-pair","rhomb-four-pendulums"])
    new Function("window",source("mayatnik/mayatnik-"+name+".js"))(window);
  const cssColors=Object.fromEntries(Array.from(html.matchAll(/(--romb-[\w-]+):\s*(#[0-9a-f]{6})/gi),([,key,value])=>[key,value]));
  new Function("window",source("mayatnik/rhomb-transport.js"))(window);
  const noop=()=>{},scope={window,RhombTransport:window.RhombTransport,document,ImageData,Path2D,URLSearchParams,URL,scene,
    MAYATNIK:moduleAt("mayatnik/mayatnik-core.js"),MayatnikEdgeFlow:moduleAt("mayatnik/mayatnik-edge-flow.js"),location:window.location,
    localStorage:window.localStorage,sessionStorage:window.sessionStorage,getComputedStyle:element=>({getPropertyValue:name=>element.style.getPropertyValue(name)||cssColors[name]||""}),
    devicePixelRatio:1,requestAnimationFrame:()=>0,cancelAnimationFrame:noop,addEventListener:noop,ResizeObserver:class{observe(){}disconnect(){}},innerWidth:1600,innerHeight:900,scrollY:0};
  const engine=source("mayatnik/mayatnik-rhomb-pendulum.js").replace("    mountSteering(anchor);",""),boundary=engine.indexOf("  const {zoomTo, zoomBy} = bindViewport(canvas");
  if(boundary<0||!engine.includes("  function paintSampledTiles("))throw Error("Pinned native sampling boundary missing");
  const adapter=`
  {

  const noop=()=>{};
    stop=fit=fitCoin=syncTransport=syncEdgeButtons=announcePosition=redraw=configureCycle=save=updateCheckpointBudget=noop;
    restore(scene.settings);reset({...scene,frame:0,animatrix:undefined,routes:scene.routes.map(entries=>new Map(entries))});checkpointLimit=0;
    bookEnabled=false;phaseCycleEnabled=false;phaseFactor=lane===4?0:2;halfPhaseLayout="free";
    syncPalette(getComputedStyle(root));
    if(lane===4){
      const {W,H}=field,packed=Buffer.alloc(W*H);
      return {W,H,width:W,height:H,render(target){
        while(frame<target) advanceFrame();
        for(let i=0;i<packed.length;i++)packed[i]=field.val[i]+1;
        // First apex wins if waves overlap. Keep the underlying bit for flood fills.
        for(let j=(apexWave?.length||0)-1;j>=0;j--){
          const wave=apexWave[j];
          for(const i of wave.cells)packed[i]=(packed[i]&3)|((wave.color+1)<<2);
        }
        return packed;
      }};
    }
    const sample=phaseSampleWindow(2),{width,height}=sample;
    const canvas=document.createElement('canvas');
    const tile={canvas,ctx:canvas.getContext('2d'),dx:lane%2,dy:lane>>1};
    tileBuffer(tile,width,height,1);
    return {width,height,W:field.W,H:field.H,render(target){
      while(frame<target) advanceFrame();
      paintSampledTiles([tile],sample,true);
      return Buffer.from(tile.image.data.buffer);
    }};
  }`;
  scope.matchMedia=()=>({matches:false,addEventListener:noop});
  scope.cancelStroke=noop;
  scope.lane=Number(process.argv[3]);
  const model=new Function(...Object.keys(scope),"return (\n"+engine.slice(0,boundary)+adapter+"\n})());")(...Object.values(scope));
  return {...model,close:()=>window.close()};
}

const dir=path.join(process.argv[2],'xnor'+process.argv[3]);
fs.mkdirSync(dir,{recursive:true});
const job=createModel(process.env.VIDEO_RUNTIME || path.join(process.env.LOCALAPPDATA,"Zerkalius/video-runtime-20261207"));
console.log(job.W,job.H,job.width,job.height);
const {deflateSync}=require("node:zlib");
for(let frame=70;frame<=2629;frame++){
  const pixels=job.render(frame);
  const filename=path.join(dir,frame+'.z');
  if(!fs.existsSync(filename)){
    fs.writeFileSync(filename+'.tmp',process.argv[3]==='4'?pixels:deflateSync(pixels,{level:1}));
    fs.renameSync(filename+'.tmp',filename);
  }
  if(frame===70 || (frame-69)%64===0)console.log(frame,new Date().toISOString());
}
job.close();
