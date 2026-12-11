"use strict";

const fs = require("node:fs");
const path = require("node:path");
const {execFileSync} = require("node:child_process");
const {createRequire} = require("node:module");

const root = path.resolve(__dirname, "../../..");
const revision = "6bc200df672119e7962fd26613f1a362601ec297";
const cache = new Map();
function source(file) {
  if (!cache.has(file)) cache.set(file, execFileSync("git", ["show", revision + ":" + file],
    {cwd:root, encoding:"utf8", maxBuffer:24 * 1024 * 1024}));
  return cache.get(file);
}
function moduleAt(file) {
  const mod = {exports:{}};
  new Function("module", "exports", "require", source(file))(mod, mod.exports, createRequire(path.join(root, file)));
  return mod.exports;
}
function readScene(file) {
  const url = fs.readFileSync(file, "utf8").trim();
  return JSON.parse(Buffer.from(new URLSearchParams(new URL(url).hash.slice(1)).get("romb"), "base64url"));
}
function excerpt(file, from, to) {
  const script = source(file), start = script.indexOf(from), end = script.indexOf(to, start);
  if (start < 0 || end < 0) throw Error("Missing pinned engine boundary in " + file);
  return script.slice(start, end);
}
function stepper(mode, apexSeed, width, firstRow) {
  const body = excerpt("mayatnik/mayatnik-rhomb-animatrix.js", "    function advanceWork(job,", "    function restore(state,");
  // This scene disables apex, previous-frame colouring, search erasures and area history.
  // The native loop therefore uses one buffer and does not need renderer side effects.
  return new Function("mode","apexSeed","width","firstRow",`
    const blocks=[],build=null,host={paintStep(){}};
    const memoryBytes=()=>0,paintMemoryBytes=()=>0,retainedSnapshotBytes=()=>0,captureState=()=>({mode});
    ${body}
    return function step(values) {
      const block={values,source:{W:width,H:values.length/width,val:values},firstRow};
      if(!advanceWork({blocks:[block],pass:0,target:1,phase:null,block:0,cell:0,mode,apexSeed}, Infinity).done)
        throw Error("Unfinished native pass");
      return values;
    };
  `)(mode,apexSeed,width,firstRow);
}
function createModel(input, runtime = process.env.ROMB_RUNTIME ||
    path.join(process.env.LOCALAPPDATA || ".", "Zerkalius/video-runtime-20261207")) {
  const scene = structuredClone(input), wave = scene.animatrix;
  if (wave.algorithm !== "codeWave" || wave.mode !== "mixed" || wave.sources.length !== 1 ||
      wave.sources[0].lap || wave.erasures?.length || scene.settings.apexPaint || scene.settings.largeAreaFill ||
      scene.settings.showFrameDifference || scene.settings.fieldBackground !== "black")
    throw Error("Expected one Code mixed source, lap 0, black background and stateless paint");
  Object.assign(scene.settings, {strobeBits:false,strobePaint:false,strobeAuto:false,strobeFrameMode:"off"});
  const runtimeRequire = createRequire(path.resolve(runtime, "package.json"));
  const {JSDOM,VirtualConsole} = runtimeRequire("jsdom");
  const {createCanvas,ImageData,Path2D} = runtimeRequire("@napi-rs/canvas");
  const html = source("mayatnik/romb-2.html");
  const dom = new JSDOM(html, {url:"https://1001100.online/mayatnik/romb-2.html", virtualConsole:new VirtualConsole()});
  const {window} = dom, {document} = window;
  const backends = new WeakMap();
  window.HTMLCanvasElement.prototype.getContext = function(kind) {
    if (kind !== "2d") return null;
    if (!backends.has(this)) backends.set(this, createCanvas(this.width,this.height));
    const backend = backends.get(this);
    if (backend.width !== this.width) backend.width = this.width;
    if (backend.height !== this.height) backend.height = this.height;
    return backend.getContext("2d");
  };
  new Function("window","document",source("_js/zerkalius-watermark.js"))(window,document);
  window.MayatnikCellArea = moduleAt("mayatnik/mayatnik-cell-area.js");
  window.MayatnikFillPalette = moduleAt("mayatnik/mayatnik-fill-palette.js");
  for (const name of ["color-presets","area-fill","axis-search","pattern-colors","corner-phases","triangle-pair","four-pendulums"])
    new Function("window",source("mayatnik/mayatnik-rhomb-"+name+".js"))(window);
  const css = Object.fromEntries(Array.from(html.matchAll(/(--romb-[\w-]+):\s*(#[0-9a-f]{6})/gi), ([,key,color])=>[key,color]));
  const idle = ()=>{};
  const scope = {scene,window,document,ImageData,Path2D,URL,URLSearchParams,location:window.location,
    localStorage:window.localStorage,sessionStorage:window.sessionStorage,MAYATNIK:moduleAt("mayatnik/mayatnik-core.js"),
    MayatnikEdgeFlow:moduleAt("mayatnik/mayatnik-edge-flow.js"),devicePixelRatio:1,requestAnimationFrame:()=>0,
    cancelAnimationFrame:idle,addEventListener:idle,ResizeObserver:class{observe(){} disconnect(){}},innerWidth:1600,innerHeight:900,scrollY:0,
    getComputedStyle:element=>({getPropertyValue:name=>element.style.getPropertyValue(name)||css[name]||""})};
  const setup = excerpt("mayatnik/mayatnik-rhomb-pendulum.js", "(() => {", "  const {zoomTo, zoomBy} = bindViewport(canvas");
  const adapter = `
    const idle=()=>{};
    stop=fit=fitCoin=syncTransport=syncEdgeButtons=announcePosition=redraw=configureCycle=save=updateCheckpointBudget=idle;
    restore(scene.settings);
    reset({...scene,frame:0,lap:0,animatrix:undefined,routes:scene.routes.map(entries=>new Map(entries))});
    checkpointLimit=0;
    while(frame<scene.animatrix.sources[0].frame) advanceFrame();
    const run={...runState(),...captureMotionState(),field:{W:field.W,H:field.H,val:field.val.slice()}};
    const {W,H,val:seed}=run.field,firstCell=seed.findIndex(value=>value>=0),firstRow=firstCell<0?H:Math.floor(firstCell/W);
    const block={run,seed:run.field,source:run.field,values:seed,firstCell,firstRow,endRow:H,apex:null};
    syncPalette(getComputedStyle(root));
    if(strobeActive()) throw Error("Unexpected active stroboscope");
    const layout=waveFieldLayout([block],true,0),bounds=layout.bounds;
    const geometry={width:bounds.right-bounds.left,height:bounds.bottom-bounds.top,x:-bounds.left,y:-bounds.top,scale:1};
    return {W,H,seed,firstRow,bounds,geometry,sourceFrame:frame,
      render(values,pass) {
        let last=values.length-1;
        while(last>=0 && values[last]<0)last--;
        const current={...block,values,source:{W,H,val:values},endRow:Math.ceil((last+1)/W)};
        return waveExportPixels({blocks:[current],pass},geometry,true,layout.items);
      }};
  `;
  try {
    const model = new Function(...Object.keys(scope),"return (\n"+setup+adapter+"\n})());")(...Object.values(scope));
    return {...model, step:stepper(wave.mode,wave.apexSeed,model.W,model.firstRow),close:()=>dom.window.close()};
  } catch (error) { dom.window.close(); throw error; }
}

module.exports = {createModel,readScene,revision,root};
