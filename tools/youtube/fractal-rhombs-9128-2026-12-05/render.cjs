'use strict';

// Renderer v0.001 for requested 0-9128 scene. Offline production rendering: the site's actual engine and exportFramePixels.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawn, execFileSync} = require('node:child_process');
const {once} = require('node:events');
const {parseArgs} = require('node:util');
const {createRequire} = require('node:module');
const {values: args} = parseArgs({options:{
  runtime:{type:'string'}, output:{type:'string'}, ffmpeg:{type:'string',default:'ffmpeg'}, 'engine-commit':{type:'string',default:'f3f86541'},
  count:{type:'string',default:'9129'}, fps:{type:'string',default:'250/33'}, scale:{type:'string',default:'1'}
}});
if (!args.runtime || !args.output) throw Error('Use --runtime <dependency directory> --output <new MOV file>.');
const deps = createRequire(path.join(path.resolve(args.runtime), 'package.json'));
const {JSDOM, VirtualConsole} = deps('jsdom');
const {createCanvas, ImageData, Path2D} = deps('@napi-rs/canvas');
const root = path.resolve(__dirname, '../../..');
const output = path.resolve(args.output), folder = path.dirname(output);
const count = Number(args.count), fpsParts=args.fps.split('/').map(Number),fps=fpsParts[0]/(fpsParts[1]||1),factor = Number(args.scale);
if (![count,factor].every(n=>Number.isSafeInteger(n)&&n>0)||!Number.isFinite(fps)||fps<=0) throw Error('Invalid output settings.');
fs.mkdirSync(folder,{recursive:true});
if (fs.existsSync(output)) throw Error('Output exists; choose a new file.');
const engineCommit = execFileSync('git',['rev-parse',args['engine-commit']],{cwd:root,encoding:'utf8'}).trim();
const source=file=>execFileSync('git',['show',engineCommit+':'+file],{cwd:root,encoding:'utf8',maxBuffer:16*1024*1024});
function loadModule(file){const module={exports:{}};new Function('module','exports','require',source(file))(module,module.exports,createRequire(path.join(root,file)));return module.exports;}
const html = source('mayatnik/romb.html');
const scene = JSON.parse(fs.readFileSync(path.join(__dirname,'scene.json'),'utf8'));
const script = source('mayatnik/mayatnik-rhomb-pendulum.js');
const engineHash = crypto.createHash('sha256').update(script).digest('hex');
const styles = Object.fromEntries(Array.from(html.matchAll(/(--romb-[\w-]+):\s*(#[0-9a-f]{6})/gi),([,key,value])=>[key,value]));
const dom = new JSDOM(html,{url:'https://1001100.online/mayatnik/romb.html',virtualConsole:new VirtualConsole()});
const window = dom.window, document = window.document;
const backends = new WeakMap();
function surface(element) {
  let backend = backends.get(element);
  if (!backend) { backend=createCanvas(Math.max(1,element.width),Math.max(1,element.height));backends.set(element,backend); }
  if (backend.width!==element.width) backend.width=Math.max(1,element.width);
  if (backend.height!==element.height) backend.height=Math.max(1,element.height);
  return backend;
}
window.HTMLCanvasElement.prototype.getContext = function(kind) {
  if (kind!=='2d') return null;
  const context=surface(this).getContext('2d');
  if (!context.nativeDrawImage) {
    context.nativeDrawImage=context.drawImage.bind(context);
    context.drawImage=(image,...rest)=>context.nativeDrawImage(backends.has(image)?surface(image):image,...rest);
  }
  return context;
};
window.MayatnikCellArea=loadModule('mayatnik/mayatnik-cell-area.js');
for (const file of ['mayatnik-rhomb-color-presets.js','mayatnik-rhomb-area-fill.js','mayatnik-rhomb-pattern-colors.js','mayatnik-rhomb-corner-phases.js'])
  new Function('window',source('mayatnik/'+file))(window);
const noop=()=>{};
const scope={window,document,scene,ImageData,Path2D,URLSearchParams,URL,
  MAYATNIK:loadModule('mayatnik/mayatnik-core.js'),
  MayatnikEdgeFlow:loadModule('mayatnik/mayatnik-edge-flow.js'),
  location:window.location,localStorage:window.localStorage,sessionStorage:window.sessionStorage,
  getComputedStyle:()=>({getPropertyValue:name=>styles[name]||''}),devicePixelRatio:1,
  requestAnimationFrame:()=>0,cancelAnimationFrame:noop,addEventListener:noop,
  ResizeObserver:class {observe(){} disconnect(){}},innerWidth:2047,innerHeight:1024,scrollY:0,
};
const cut=script.indexOf('  const {zoomTo, zoomBy} = bindViewport(canvas');
if(cut<0) throw Error('Engine/UI boundary not found.');
const capture=String.raw`
  {
  const noop=()=>{};
  stop=fit=fitCoin=syncTransport=syncEdgeButtons=announcePosition=redraw=configureCycle=save=noop;
  restore(scene.settings);
  reset({...scene,frame:0,routes:scene.routes.map(entries=>new Map(entries))},scene.version===1);
  const bounds=fullFieldBounds();
  const sourceWidth=Math.ceil(bounds.right-bounds.left),height=Math.ceil(bounds.bottom-bounds.top);
  const phaseColumns=options.cornerRhombBlend && options.cornerRhombBlend!=="off" ? 3 : 2;
  const width=options.cornerPhases && options.cornerRhombs ? phaseColumns*Math.ceil(sourceWidth/2)+(phaseColumns-1)*2 : sourceWidth;
  const film=document.createElement('canvas');film.width=width;film.height=height;
  const filmContext=film.getContext('2d');
  const styles=getComputedStyle(root);
  const samplePoints=[],previous=[];
  for(let band=0;band<8;band++)for(let row=0;row<8;row++)for(let col=0;col<16;col++) {
    const y=Math.min(field.H-1,Math.floor((band+(row+.5)/8)*Math.min(depth,field.H)/8));
    let x=Math.min(field.W-1,Math.floor((col+.5)*field.W/16));
    if((x+y-(depth-1))%2!==0)x=Math.max(0,x-1);
    samplePoints.push({x,y,band});previous.push(-1);
  }
  return {features(){
    const bands=Array.from({length:8},()=>({ones:0,zeros:0,changed:0,x:0}));
    samplePoints.forEach(({x,y,band},i)=>{const v=field.val[y*field.W+x],g=bands[band];
      if(v>=0){g.ones+=Number(v===1);g.zeros+=Number(v===0);g.x+=x/Math.max(1,field.W-1);}
      if(v!==previous[i])g.changed++;previous[i]=v;
    });
    return bands;
  },width,height,fieldWidth:field.W,fieldHeight:field.H,render(target){
    while(frame<target)advanceFrame();
    if(frame!==target)throw Error('Unexpected frame '+frame+' instead of '+target);
    syncPalette(styles);
    strobeRendering=(strobeBits||strobePaint) && (Math.floor(target*strobeNumerator/strobeDenominator+1e-9)%2===1);
    const marks=livePatternMarks();
    const rgba=exportFramePixels({width,height,x:-bounds.left,y:-bounds.top,scale:1,bounds,marks});
    filmContext.clearRect(0,0,width,height);
    filmContext.putImageData(new ImageData(rgba,width,height),0,0);
    filmContext.globalCompositeOperation='destination-over';
    filmContext.fillStyle='#000000';filmContext.fillRect(0,0,width,height);
    filmContext.globalCompositeOperation='source-over';
    return filmContext.getImageData(0,0,width,height).data;
  }};
  }
`;
const model=new Function(...Object.keys(scope),'return (\n'+script.slice(0,cut)+capture+'\n})());')(...Object.values(scope));
const ffargs=['-hide_banner','-loglevel','warning','-n','-f','rawvideo','-pixel_format','rgba',
  '-video_size',`${model.width}x${model.height}`,'-framerate',args.fps,'-i','pipe:0','-an',
  '-vf',`scale=iw*${factor}:ih*${factor}:flags=neighbor,format=rgb24`,
  '-c:v','libx264rgb','-crf','0','-preset','fast','-threads','4',
  '-metadata','title=Fractal Pendulum · Level 5 Rhombs · Frames 0-9128 · Zerkalius',
  '-metadata',`comment=Exact field frames 0-${count-1}; ${fps}fps; integer ${factor}x; no audio`,output];
console.log(JSON.stringify({phase:'render',native:[model.width,model.height],output:[model.width*factor,model.height*factor],count,fps}));
const encoder=spawn(args.ffmpeg,ffargs,{stdio:['pipe','ignore','inherit'],windowsHide:true});
const completion=new Promise((resolve,reject)=>{
  encoder.on('error',reject);encoder.stdin.on('error',reject);
  encoder.on('close',code=>code===0?resolve():reject(Error('FFmpeg exit '+code)));
});
completion.catch(()=>{});
const sampleFrames=new Set([0,1,scene.frame,128,512,2048,4096,8192,count-1]),samples=[],features=[];
const started=Date.now();
(async()=>{
  try {
    for(let target=0;target<count;target++) {
      const bytes=model.render(target);features.push({frame:target,bands:model.features()});const buffer=Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength);
      if(sampleFrames.has(target)) {
        const canvas=createCanvas(model.width,model.height);
        canvas.getContext('2d').putImageData(new ImageData(bytes,model.width,model.height),0,0);
        const file=`frame-${String(target).padStart(4,'0')}.png`;
        fs.writeFileSync(path.join(folder,file),canvas.toBuffer('image/png'));
        samples.push({frame:target,file,rgbaSha256:crypto.createHash('sha256').update(buffer).digest('hex')});
      }
      if(!encoder.stdin.write(buffer))await once(encoder.stdin,'drain');
      if(target%32===0||target===count-1)console.log(JSON.stringify({frame:target,total:count,elapsedSeconds:Math.round((Date.now()-started)/1000)}));
    }
    encoder.stdin.end();await completion;
    const manifest={source:'source-url.txt',scene:'scene.json',engineCommit,engineSha256:engineHash,
      firstFrame:0,lastFrame:count-1,frames:count,fps,durationSeconds:count/fps,
      nativeWidth:model.width,nativeHeight:model.height,width:model.width*factor,height:model.height*factor,
      scale:factor,interpolation:'nearest neighbour, integer scale',codec:'lossless H.264 RGB in Matroska',audio:false,
      fieldWidth:model.fieldWidth,fieldHeight:model.fieldHeight,samples,
      strobeSampling:'State starts; phase floor(frame*numerator/denominator) mod 2. Even 4/1 has no between-frame inversion.',
      dependencies:{jsdom:'26.1.0','@napi-rs/canvas':'0.1.81'},ffmpegArguments:ffargs,
      file:path.basename(output),bytes:fs.statSync(output).size,renderSeconds:(Date.now()-started)/1000};
    fs.writeFileSync(path.join(folder,'score-features.json'),JSON.stringify({frames:features,fps,fpsRational:args.fps,source:'1024 fixed checkerboard lattice sample sites in 8 horizontal bands; raw field bits and per-frame changes'})+'\n');
    fs.writeFileSync(path.join(folder,'render-manifest.json'),JSON.stringify(manifest,null,2)+'\n');
    console.log(JSON.stringify({phase:'complete',file:output,bytes:manifest.bytes}));
  }catch(error){encoder.kill();console.error(error.stack);process.exitCode=1;}
  finally{dom.window.close();}
})();
