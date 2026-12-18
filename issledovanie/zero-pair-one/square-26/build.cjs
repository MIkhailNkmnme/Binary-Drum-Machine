"use strict";
// Calculated by the same field, side assembly and colour routines as Romb 2.
const fs=require("node:fs"), path=require("node:path"), {createRequire}=require("node:module");
const root=path.resolve(__dirname,'../../..'),scene=require('./scene.json');
const runtime=process.env.VIDEO_RUNTIME || path.join(process.env.LOCALAPPDATA,'Zerkalius/video-runtime-20261207');
const source=file=>fs.readFileSync(path.join(root,file),'utf8');
function moduleAt(file){
  const m={exports:{}};
  new Function("module","exports","require",source(file))(m,m.exports,createRequire(path.join(root,file)));
  return m.exports;
}
function createModel(input=scene, initialize=null){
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
  new Function("window","document",source("mayatnik/rhomb-transport.js"))(window,document);
  window.MayatnikCellArea=moduleAt("mayatnik/mayatnik-cell-area.js");
  window.MayatnikFillPalette=moduleAt("mayatnik/mayatnik-fill-palette.js");
  for(const name of ["rhomb-color-presets","rhomb-area-fill","rhomb-pattern-colors","rhomb-corner-phases","rhomb-triangle-pair","rhomb-four-pendulums"])
    new Function("window",source("mayatnik/mayatnik-"+name+".js"))(window);
  const cssColors=Object.fromEntries(Array.from(html.matchAll(/(--romb-[\w-]+):\s*(#[0-9a-f]{6})/gi),([,key,value])=>[key,value]));
  const noop=()=>{};
  const scope={cancelStroke:noop,RhombTransport:window.RhombTransport,window,document,ImageData,Path2D,URLSearchParams,URL,scene:input,matchMedia:()=>({matches:false,addEventListener:noop}),
    MAYATNIK:moduleAt("mayatnik/mayatnik-core.js"),MayatnikEdgeFlow:moduleAt("mayatnik/mayatnik-edge-flow.js"),
    location:window.location,localStorage:window.localStorage,sessionStorage:window.sessionStorage,
    getComputedStyle:element=>({getPropertyValue:name=>element.style.getPropertyValue(name)||cssColors[name]||""}),
    devicePixelRatio:1,requestAnimationFrame:()=>0,cancelAnimationFrame:noop,addEventListener:noop,
    ResizeObserver:class{observe(){}disconnect(){}},innerWidth:1600,innerHeight:900,scrollY:0};
  const engine=source("mayatnik/mayatnik-rhomb-pendulum.js").replace("mountSteering(anchor);","");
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

    ${initialize ? "return ("+initialize.toString()+")();" : ""}
    return target=>{
    while(frame<target)advancePass();
    const layout=freeSidePlacement(sideAssemblySources(),scene.settings.freeSidePositions,true);
    const {width,height}=layout, pixels=new Uint32Array(width*height);
    const marks=updatePatternMarks(createPatternPainter());
    const paint=prepareAssemblyPaint(marks);
    const bits=composeSideRaster({width,height,pixels},0,0,1,paint,marks,layout,null,false,true);
    return {width,height,pixels,bits,tiles:layout.tiles};
    };
  }`;
  const result=new Function(...Object.keys(scope),"return (\n"+engine.slice(0,boundary)+adapter+"\n})());")(...Object.values(scope));
  return {render:result,close:()=>window.close(),createCanvas,ImageData};
}
module.exports=createModel;
if (require.main!==module) return;
const {render,close,createCanvas,ImageData}=createModel();

function png(name,w,h,data){
  const canvas=createCanvas(w,h);
  canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data.buffer),w,h),0,0);
  fs.writeFileSync(path.join(__dirname,name+'.png'),canvas.toBuffer('image/png'));
}
const write=(file,data)=>fs.writeFileSync(path.join(__dirname,file),data);
const {original}=require('./geometry.js')();
const pairs=[];
for(let y=0;y<637;y++)for(let x=191;x<446;x++){
  const k=original(x-191,y),other=original(y-191,636-x);
  if(k>=0&&other>=0)pairs.push([k,other]);
}
const entries=new Map(),palette=[],movie=[],csv=['frame,ones,zeros,empty,quarterDifferences,mirrorDifferences'];
for(let t=2;t<=256;t+=2){
  const {bits,pixels,width,height,tiles}=render(t);
  if(t===scene.frame){
    png('frame',width,height,pixels);
    write('frame.bin',bits);
    require('./square.cjs')({bits,pixels,width,height,tiles,png,write});
  }
  const data=Buffer.alloc(bits.length);
  let one=0,zero=0,diff=0,mirror=0;
  for(let i=0;i<bits.length;i++){
    const key=pixels[i]*4+bits[i]+1;
    if(!entries.has(key)){
      if(palette.length===256)throw Error('Palette overflow');
      entries.set(key,palette.length);
      palette.push([pixels[i],bits[i]]);
    }
    data[i]=entries.get(key);
    one+=bits[i]===1;zero+=bits[i]===0;
    mirror+=bits[i]!==bits[bits.length-1-i];
  }
  for(const [a,b] of pairs)diff+=bits[a]!==bits[b];
  csv.push([t,one,zero,105603-one-zero,diff,mirror].join(','));
  movie.push(data);
}
close();
write('sequence.bin',require('node:zlib').gzipSync(Buffer.concat(movie),{level:9}));
write('palette.json',JSON.stringify(palette)+'\n');
write('frames.csv',csv.join('\n')+'\n');
