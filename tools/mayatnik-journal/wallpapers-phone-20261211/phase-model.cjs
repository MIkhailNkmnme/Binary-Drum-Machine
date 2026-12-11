// Native sampler adapter derived from phase-cycle/model.cjs; only input scene parameter added.
"use strict";
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto"),{spawnSync}=require("node:child_process"),{createRequire}=require("node:module");
const root=path.resolve(__dirname,"../../.."),revision="1d29455519ac11895e69ea51f40e760f6e8e2c57",cache=new Map();
const sha=bytes=>crypto.createHash("sha256").update(bytes).digest("hex");
function source(file){
  if(!cache.has(file)){
    const result=spawnSync("git",["show",revision+":"+file],{cwd:root,encoding:"utf8",maxBuffer:24*1024*1024});
    if(result.error)throw result.error;if(result.status)throw Error(result.stderr);cache.set(file,result.stdout);
  }return cache.get(file);
}
function moduleAt(file){const module={exports:{}};new Function("module","exports","require",source(file))(module,module.exports,createRequire(path.join(root,file)));return module.exports;}
function createModel(runtime,inputScene){
  const local=createRequire(path.resolve(runtime,"package.json")),{JSDOM,VirtualConsole}=local("jsdom"),canvasRuntime=local("@napi-rs/canvas");
  const {createCanvas,ImageData,Path2D}=canvasRuntime,html=source("mayatnik/romb.html"),scene=JSON.parse(JSON.stringify(inputScene));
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
  const noop=()=>{},scope={window,document,ImageData,Path2D,URLSearchParams,URL,scene,
    MAYATNIK:moduleAt("mayatnik/mayatnik-core.js"),MayatnikEdgeFlow:moduleAt("mayatnik/mayatnik-edge-flow.js"),location:window.location,
    localStorage:window.localStorage,sessionStorage:window.sessionStorage,getComputedStyle:element=>({getPropertyValue:name=>element.style.getPropertyValue(name)||cssColors[name]||""}),
    devicePixelRatio:1,requestAnimationFrame:()=>0,cancelAnimationFrame:noop,addEventListener:noop,ResizeObserver:class{observe(){}disconnect(){}},innerWidth:1600,innerHeight:900,scrollY:0};
  const engine=source("mayatnik/mayatnik-rhomb-pendulum.js"),boundary=engine.indexOf("  const {zoomTo, zoomBy} = bindViewport(canvas");
  if(boundary<0||!engine.includes("  function paintSampledTiles("))throw Error("Pinned native sampling boundary missing");
  const adapter=`
  {
    const noop=()=>{};
    stop=fit=fitCoin=syncTransport=syncEdgeButtons=announcePosition=redraw=configureCycle=save=updateCheckpointBudget=noop;
    restore(scene.settings);reset({...scene,frame:0,animatrix:undefined,routes:scene.routes.map(entries=>new Map(entries))});checkpointLimit=0;
    bookEnabled=false;phaseCycleEnabled=true;phaseOrder=[0,1,2,3];subframe=0;zoomMode="compare";
    if(!frameSequenceActive())throw Error('Native phase sequence is inactive');
    syncPalette(getComputedStyle(root));
    const width=Math.ceil(field.W/2),height=Math.ceil(field.H/2);
    const tiles=phaseOrder.map(id=>{const canvas=document.createElement('canvas'),tile={canvas,ctx:canvas.getContext('2d'),dx:id%2,dy:id>>1};tileBuffer(tile,width,height,1);return tile;});
    return {W:field.W,H:field.H,width,height,origin:halfPhaseOrigin(),bounds:projectedBounds(),
      render(target){
        if(!Number.isSafeInteger(target)||target<frame)throw Error('Source frames must advance monotonically');
        while(frame<target)advanceFrame();
        if(frame!==target)throw Error('Source frame mismatch');
        patternMarks=null;screenDifference=currentFrameDifference();
        const oldStrobe=strobeRendering;strobeRendering=strobeActive()&&strobe.inverted;
        try{
          const marks=livePatternMarks();
          paintSampledTiles(tiles,{factor:2,left:0,top:0,width,height},marks,false);
          return {frame,width,height,origin:halfPhaseOrigin(),nativeManual:strobe.manual,nativeInverted:strobe.inverted,
            phases:tiles.map((tile,index)=>({phase:index+1,dx:tile.dx,dy:tile.dy,rgba:tile.image.data.slice()}))};
        }finally{strobeRendering=oldStrobe;screenDifference=null;}
      }};
  }`;
  const model=new Function(...Object.keys(scope),"return (\n"+engine.slice(0,boundary)+adapter+"\n})());")(...Object.values(scope));
  return {...model,canvasRuntime,scene,revision,encoder:moduleAt("mayatnik/mayatnik-gif.js").encoder,close:()=>window.close()};
}
module.exports={createModel,revision,sha,source};
