"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const {spawnSync} = require("node:child_process"), {createRequire} = require("node:module");
const root = path.resolve(__dirname,"../../.."), revision = "2134a03ac1543e5355c57633b27a13b549782efa";
const sourceCache = new Map();
function source(file) {
  if (!sourceCache.has(file)) {
    const result = spawnSync("git",["show",revision+":"+file],{cwd:root,encoding:"utf8",maxBuffer:24*1024*1024});
    if (result.error) throw result.error;
    if (result.status) throw Error(result.stderr || "Missing pinned source "+file);
    sourceCache.set(file,result.stdout);
  }
  return sourceCache.get(file);
}
function moduleAt(file) {
  const module = {exports:{}};
  new Function("module","exports","require",source(file))(module,module.exports,createRequire(path.join(root,file)));
  return module.exports;
}
const sha = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const exact = (a,b) => a.length===b.length && Buffer.from(a.buffer,a.byteOffset,a.byteLength).equals(Buffer.from(b.buffer,b.byteOffset,b.byteLength));
function firstDifference(a,b,W) {
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])return {index:i,row:Math.floor(i/W),column:i%W,left:a[i],right:b[i]};
  return null;
}
function firstPixelDifference(a,b,W) {
  const witness=firstDifference(a,b,W*4);
  return witness?{byteIndex:witness.index,row:witness.row,column:Math.floor(witness.column/4),channel:["R","G","B","A"][witness.column%4],left:witness.left,right:witness.right}:null;
}
function nativeStepper(W,firstRow) {
  const text=source("mayatnik/mayatnik-rhomb-animatrix.js");
  const from=text.indexOf("    function advanceWork(job, deadline, publish = false) {");
  const to=text.indexOf("    function restore(state, keepRunning = false) {",from);
  if(from<0||to<0)throw Error("Pinned wave loop boundary missing");
  const body=text.slice(from,to);
  return new Function("W","firstRow","performance",`
    const blocks=[]; const build=null;
    const host={paintStep(){},afterComputedPass(){}};
    const memoryBytes=()=>0,paintMemoryBytes=()=>0,retainedSnapshotBytes=()=>0,captureState=()=>({mode:'mixed'});
    ${body}
    return function step(values) {
      const block={values,source:{W,H:values.length/W,val:values},firstRow,firstCell:firstRow*W,apex:null};
      const job={blocks:[block],pass:0,target:1,phase:null,block:0,cell:0,mode:'mixed',apexSeed:'source'};
      if(!advanceWork(job,Infinity).done)throw Error('Incomplete native pass');
      return values;
    };`)(W,firstRow,performance);
}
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
    while(frame<scene.frame){
      if(hasFieldAxisA && frame%2===0)fieldAxisAOffset=measureFieldAxisAOffset();
      advancePass();
    }
    if(frame!==scene.frame)throw Error('Source frame mismatch');
    const run={...runState(),...captureMotionState(),field:{W:field.W,H:field.H,val:field.val.slice()}};
    const firstCell=run.field.val.findIndex(value=>value>=0);
    syncPalette(getComputedStyle(root));
    return {W:field.W,H:field.H,seed:run.field.val.slice(),firstRow:firstCell<0?field.H:Math.floor(firstCell/field.W),sourceFrame:frame,
      render(values,previous,pass,difference=scene.settings.showFrameDifference){
        const original=showFrameDifference;showFrameDifference=difference;
        const first=values.findIndex(value=>value>=0);let last=values.length-1;while(last>=0&&values[last]<0)last--;
        const block={run,seed:run.field,values,source:{W:run.field.W,H:run.field.H,val:values},differenceBits:previous,
          firstCell:first<0?values.length:first,firstRow:first<0?run.field.H:Math.floor(first/run.field.W),endRow:Math.ceil((last+1)/run.field.W),apex:null};
        try{return waveExportPixels({blocks:[block],pass},{width:run.field.W,height:run.field.H,x:0,y:0,scale:1},true);}
        finally{showFrameDifference=original;}
      }};
  }`;
  const engineModel=new Function(...Object.keys(scope),"return (\n"+engine.slice(0,boundary)+adapter+"\n})());")(...Object.values(scope));
  const step=nativeStepper(engineModel.W,engineModel.firstRow);
  let values=engineModel.seed.slice(),previous=new Int8Array(values.length).fill(-1),pass=0;
  function advanceWave(target){
    if(!Number.isSafeInteger(target)||target<0)throw Error("Invalid pass");
    if(target<pass){values=engineModel.seed.slice();previous.fill(-1);pass=0;}
    while(pass<target){previous=values.slice();step(values);pass++;}
    return {values,previous,pass};
  }
  return {...engineModel,step,advanceWave,renderWave(target,options={}){
    const state=advanceWave(target);return engineModel.render(state.values,state.previous,state.pass,options.difference??scene.settings.showFrameDifference);
  },canvasRuntime,encoder:moduleAt("mayatnik/mayatnik-gif.js").encoder,source,moduleAt,revision,close:()=>window.close()};
}
function brent(seed,step,max=1000000){
  let power=1,lambda=1,tortoise=seed.slice(),hare=step(seed.slice()),evaluations=1,comparisons=0;
  while(!exact(tortoise,hare)){
    comparisons++;
    if(evaluations>=max)throw Error("Cycle bound exceeded "+max);
    if(power===lambda){tortoise=hare.slice();power*=2;lambda=0;}
    step(hare);evaluations++;lambda++;
  }
  let mu=0;tortoise=seed.slice();hare=seed.slice();
  for(let i=0;i<lambda;i++){step(hare);evaluations++;}
  while(!exact(tortoise,hare)){step(tortoise);step(hare);evaluations+=2;mu++;}
  return {mu,lambda,firstRepeatedPass:mu+lambda,evaluations,comparisons:comparisons+mu+2};
}
function counts(values){const result={empty:0,zero:0,one:0};for(const value of values){if(value===-1)result.empty++;else if(value===0)result.zero++;else if(value===1)result.one++;else throw Error("Nonternary value");}return result;}
function stateAt(seed,step,at){const value=seed.slice();for(let i=0;i<at;i++)step(value);return value;}
async function main(){
  const runtime=process.argv[2]||path.join(process.env.LOCALAPPDATA,"Zerkalius/video-runtime-20261207");
  const destination=path.resolve(process.argv[3]||path.join(__dirname,"results"));
  const scenePath=path.join(root,"issledovanie/animatrix-letters/scene.json");
  const sceneBytes=fs.readFileSync(scenePath),scene=JSON.parse(sceneBytes);
  const started=Date.now(),model=createModel(runtime,scene);
  console.log(JSON.stringify({stage:"seed",W:model.W,H:model.H,sourceFrame:model.sourceFrame,firstRow:model.firstRow,counts:counts(model.seed),sha256:sha(model.seed)}));
  const cycle=brent(model.seed,model.step),entry=stateAt(model.seed,model.step,cycle.mu),repeat=stateAt(model.seed,model.step,cycle.firstRepeatedPass);
  if(!exact(entry,repeat))throw Error("Exact boundary comparison failed");
  const divisors=[];for(let divisor=1;divisor<cycle.lambda;divisor++)if(cycle.lambda%divisor===0){
    const candidate=entry.slice();for(let i=0;i<divisor;i++)model.step(candidate);
    const witness=firstDifference(entry,candidate,model.W);if(!witness)throw Error("Period is not minimal");divisors.push({period:divisor,firstDifference:witness});
  }
  const transientWitness=cycle.mu?firstDifference(stateAt(model.seed,model.step,cycle.mu-1),stateAt(model.seed,model.step,cycle.mu-1+cycle.lambda),model.W):null;
  if(cycle.mu&&!transientWitness)throw Error("Transient is not minimal");
  const report={revision,sourceFrame:model.sourceFrame,width:model.W,height:model.H,cellCount:model.seed.length,firstRow:model.firstRow,
    convention:"S_0 is the unchanged Pendulum source frame 256; S_p follows exactly p top-to-bottom in-place Code mixed passes.",
    sceneSha256:sha(sceneBytes),sourceSha256:sha(model.seed),sourceCounts:counts(model.seed),cycle,
    exactEquality:"Buffer.equals over every cell byte, not a hash acceptance",boundary:{first:cycle.mu,repeated:cycle.firstRepeatedPass,allCellsEqual:true,sha256:sha(entry),counts:counts(entry)},
    minimality:{method:"Brent on complete ternary states; exact comparisons; all proper divisors rejected; preceding boundary rejected",properDivisors:divisors,transientWitness},
    requested:[133,685].map(pass=>({pass,cycleEquivalent:pass<cycle.mu?pass:cycle.mu+(pass-cycle.mu)%cycle.lambda})),
    sources:["mayatnik/mayatnik-rhomb-pendulum.js","mayatnik/mayatnik-rhomb-animatrix.js","mayatnik/mayatnik-core.js","mayatnik/mayatnik-edge-flow.js"].map(file=>({file,sha256:sha(source(file))})),seconds:(Date.now()-started)/1000};
  const visual=[];
  for(const difference of [false,true]) {
    const first=cycle.mu+(difference?1:0), repeated=first+cycle.lambda;
    const imageAt=at=>model.renderWave(at,{difference});
    const image=imageAt(first), boundaryImage=imageAt(repeated);
    if(!exact(image,boundaryImage))throw Error("Native image boundary is not periodic");
    const properDivisors=[];
    for(const proof of divisors){
      const shifted=imageAt(first+proof.period), witness=firstPixelDifference(image,shifted,model.W);
      if(!witness)throw Error("Need a whole-orbit visual period check for divisor "+proof.period);
      properDivisors.push({period:proof.period,firstByteDifference:witness});
    }
    const before=first?imageAt(first-1):null, beforeRepeated=first?imageAt(first-1+cycle.lambda):null;
    const beforeWitness=before?firstPixelDifference(before,beforeRepeated,model.W):null;
    if(first&&!beforeWitness)throw Error("Need an earlier visual transient boundary check");
    visual.push({showFrameDifference:difference,mu:first,lambda:cycle.lambda,closedRange:[first,repeated-1],repeatedBoundary:repeated,
      boundaryExactEqual:true,rgbaSha256:sha(image),precedingBoundary:{first:first-1,repeated:repeated-1,equal:false,firstByteDifference:beforeWitness},properDivisors,
      proof:"Native full RGBA exact equality and proper-divisor witnesses. Future repetition follows identical full current state (plus previous state for Difference); source motion fixed, no active history fill, apex or strobe. This is the eventual sequence period, not a claim that no isolated image accidentally repeats earlier."});
    console.log(JSON.stringify({stage:"visual",difference,mu:first,lambda:cycle.lambda}));
  }
  report.visual=visual;
  fs.mkdirSync(destination,{recursive:true});
  report.stateArtifacts=[];
  for(const at of [...new Set([0,cycle.mu-1,cycle.mu,cycle.firstRepeatedPass-1,cycle.firstRepeatedPass])].filter(at=>at>=0)){
    const value=stateAt(model.seed,model.step,at), compressed=require("node:zlib").gzipSync(value,{level:9});
    const file="cycle-state-"+String(at).padStart(4,"0")+".i8.gz";
    fs.writeFileSync(path.join(destination,file),compressed);
    report.stateArtifacts.push({pass:at,file,encoding:"gzip of row-major signed Int8, -1=0xff, 0=0x00, 1=0x01",uncompressedBytes:value.length,
      sha256:sha(value),compressedBytes:compressed.length,compressedSha256:sha(compressed)});
  }
  report.helperSha256=sha(fs.readFileSync(__filename));
  report.seconds=(Date.now()-started)/1000;
  fs.mkdirSync(destination,{recursive:true});fs.writeFileSync(path.join(destination,"cycle.json"),JSON.stringify(report,null,2)+"\n");
  console.log(JSON.stringify(report));model.close();
}
module.exports={createModel,revision,source,moduleAt,exact,sha,brent,stateAt,firstDifference,counts};
if(require.main===module)main().catch(error=>{console.error(error.stack);process.exitCode=1;});
