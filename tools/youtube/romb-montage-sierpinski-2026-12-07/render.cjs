'use strict';
// Ромбомонтаж киноленты Серпинского · reproducible video renderer v0.002.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {createRequire} = require('node:module');
const {spawn, execFileSync} = require('node:child_process');
const {parseArgs} = require('node:util');
const {values: args} = parseArgs({options: {
  runtime: {type:'string'}, output: {type:'string'},
  geometry: {type:'string', default:'4098x2160'},
  first: {type:'string', default:'3'}, count: {type:'string', default:'4096'},
  fps: {type:'string', default:'12'}, preview: {type:'boolean'},
  ffmpeg: {type:'string', default:'ffmpeg'}, ffprobe: {type:'string', default:'ffprobe'}
}});
const root = path.resolve(__dirname, '../../..');
const engineCommit = 'cf5e05ae376fb513ad77703b751caf906b076fd3';
const first = Number(args.first), count = Number(args.count), fps = Number(args.fps);
if (!args.runtime || !args.output || !['4098x2160','3840x2160'].includes(args.geometry) ||
    !Number.isInteger(first) || first < 1 || !Number.isInteger(count) || count < 1 ||
    !Number.isInteger(fps) || fps < 1 || fps > 60 || first + count > 4100) {
  throw Error('Use --runtime DIR --output NEW.mp4 [--preview --count 4] [--geometry 4098x2160|3840x2160].');
}
const output = path.resolve(args.output), folder = path.dirname(output);
fs.mkdirSync(folder, {recursive:true});
if (fs.existsSync(output)) throw Error('Output exists; choose a new file.');
const sceneFile = path.join(root, 'issledovanie/romb-montage-sierpinski/scene.json');
const sceneText = fs.readFileSync(sceneFile, 'utf8'), scene = JSON.parse(sceneText);
// Explicit video-only instruction: no sequence search or its highlights.
const videoOverrides = {sequenceSearch:{enabled:false}};
scene.settings.sequenceSearch.enabled = false;
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const sourceHashes = {};
const readSource = file => {
  const source = execFileSync('git', ['show', engineCommit + ':' + file],
    {cwd:root, encoding:'utf8', maxBuffer:20*1024*1024});
  sourceHashes[file] = hash(source);
  return source;
};
function loadModule(file) {
  const module = {exports:{}};
  new Function('module','exports','require',readSource(file))(
    module,module.exports,createRequire(path.join(root,file)));
  return module.exports;
}
const deps = createRequire(path.join(path.resolve(args.runtime), 'package.json'));
const {JSDOM,VirtualConsole} = deps('jsdom');
const {createCanvas,ImageData,Path2D} = deps('@napi-rs/canvas');
const html = readSource('mayatnik/romb.html');
const engine = readSource('mayatnik/mayatnik-rhomb-pendulum.js');
const sheetColors = Object.fromEntries(Array.from(html.matchAll(/(--romb-[\w-]+):\s*(#[0-9a-f]{6})/gi),
  ([,key,value]) => [key,value]));
const dom = new JSDOM(html,{url:'https://1001100.online/mayatnik/romb.html',virtualConsole:new VirtualConsole()});
const {window} = dom, {document} = window;
const backends = new WeakMap();
window.HTMLCanvasElement.prototype.getContext = function(kind) {
  if (kind !== '2d') return null;
  let canvas = backends.get(this);
  if (!canvas) {canvas=createCanvas(this.width,this.height);backends.set(this,canvas);}
  return canvas.getContext('2d');
};
new Function('window','document',readSource('_js/zerkalius-watermark.js'))(window,document);
window.MayatnikCellArea = loadModule('mayatnik/mayatnik-cell-area.js');
for (const name of ['mayatnik-rhomb-color-presets.js','mayatnik-rhomb-area-fill.js',
  'mayatnik-rhomb-pattern-colors.js','mayatnik-rhomb-corner-phases.js',
  'mayatnik-rhomb-triangle-pair.js','mayatnik-rhomb-four-pendulums.js']) {
  new Function('window',readSource('mayatnik/'+name))(window);
}

const profile={fieldMs:0,rasterMs:0,composeMs:0,encodeWaitMs:0};
const noop=()=>{};
const stylesFor=element=>({getPropertyValue:name=>element.style.getPropertyValue(name)||sheetColors[name]||''});
const scope={window,document,scene,profile,ImageData,Path2D,URLSearchParams,URL,
  MAYATNIK:loadModule('mayatnik/mayatnik-core.js'),MayatnikEdgeFlow:loadModule('mayatnik/mayatnik-edge-flow.js'),
  location:window.location,localStorage:window.localStorage,sessionStorage:window.sessionStorage,
  getComputedStyle:stylesFor,devicePixelRatio:1,requestAnimationFrame:()=>0,cancelAnimationFrame:noop,
  addEventListener:noop,ResizeObserver:class {observe(){}disconnect(){}},innerWidth:4098,innerHeight:2160,scrollY:0};
const boundary=engine.indexOf('  const {zoomTo, zoomBy} = bindViewport(canvas');
if(boundary<0) throw Error('Pinned viewport boundary missing.');
const filmModel=String.raw`
  {
    const noop=()=>{};
    stop=fit=fitCoin=syncTransport=syncEdgeButtons=announcePosition=redraw=configureCycle=save=noop;
    restore(scene.settings);
    reset({...scene,frame:0,routes:scene.routes.map(entries=>new Map(entries))},scene.version===1);
    const bounds={left:0,top:0,right:field.W,bottom:field.H};
    const job={width:field.W,height:field.H,x:0,y:0,scale:1,bounds,flatSamples:createFlatSamples(field.W)};
    const styles=getComputedStyle(root);syncPalette(styles);
    return {
      width:field.W,height:field.H,
      advance(target) {
        while(frame<target) {
          const at=Date.now();advanceFrame();profile.fieldMs+=Date.now()-at;
        }
        if(frame!==target) throw Error('Unexpected frame '+frame);
      },
      raster(){return exportFramePixels(job);},
      guides(context,x,y,scale){paintFieldGuides(context,x,y,scale,1,styles);},
      bits(){return field.val;},motion(){return captureMotionState();},
      searchStats(){return {sequenceSearchEnabled:false};}
    };
  }
`;
const model=new Function(...Object.keys(scope),
  'return (\n'+engine.slice(0,boundary)+filmModel+'\n})());')(...Object.values(scope));
if(model.width!==2049 || model.height!==1023) throw Error('Unexpected source field dimensions.');
const [width,height]=args.geometry.split('x').map(Number);
const scale=width===4098?2:1;
const fieldX=Math.floor((width-model.width*scale)/2);
const fieldY=Math.floor((height-model.height*scale)/2);
const outputCanvas=createCanvas(width,height), context=outputCanvas.getContext('2d');
const nativeCanvas=createCanvas(model.width,model.height), nativeContext=nativeCanvas.getContext('2d');
const background=createCanvas(width,height), backgroundContext=background.getContext('2d');
backgroundContext.fillStyle='#0b1620';backgroundContext.fillRect(0,0,width,height);
backgroundContext.save();backgroundContext.translate(fieldX,fieldY);
backgroundContext.scale(model.width*scale/2,model.height*scale/2);
const gradient=backgroundContext.createRadialGradient(1,1,0,1,1,Math.SQRT2);
gradient.addColorStop(0,'#094051');gradient.addColorStop(.9,'#0b1620');gradient.addColorStop(1,'#0b1620');
backgroundContext.fillStyle=gradient;backgroundContext.fillRect(0,0,2,2);backgroundContext.restore();
const samples=[], frameHashes=[], started=Date.now();
const sampleFrames=new Set([first,first+1,174,515,1024,2048,first+count-1]);
let encoder, completion;
function compose(frame,pixels) {
  context.drawImage(background,0,0);
  nativeContext.putImageData(new ImageData(pixels,model.width,model.height),0,0);
  context.imageSmoothingEnabled=false;
  context.drawImage(nativeCanvas,0,0,model.width,model.height,fieldX,fieldY,model.width*scale,model.height*scale);
  model.guides(context,fieldX,fieldY,scale);
  context.fillStyle='#e1f2ec';context.textAlign='left';context.textBaseline='middle';
  context.font='24px Arial';
  const labelY=scale===2?28:fieldY-44;
  context.fillText('Ромбомонтаж киноленты Серпинского',32,labelY);
  context.textAlign='right';
  context.fillText('Кадр '+frame+'  ·  '+fps+' кадр/с  ·  Зеркалиус',width-32,labelY);
  return Buffer.from(context.getImageData(0,0,width,height).data.buffer);
}
if(!args.preview) {
  encoder=spawn(args.ffmpeg,['-hide_banner','-loglevel','warning','-n','-f','rawvideo',
    '-pixel_format','rgba','-video_size',width+'x'+height,'-framerate',String(fps),'-i','pipe:0','-an',
    '-vf','scale=in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p',
    '-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-color_range','tv',
    '-c:v','libx264','-crf','12','-preset','veryfast','-threads','4','-movflags','+faststart',
    '-metadata','title=Ромбомонтаж киноленты Серпинского',output],{stdio:['pipe','ignore','inherit']});
  completion=new Promise((resolve,reject)=>{
    encoder.on('error',reject);encoder.stdin.on('error',reject);
    encoder.on('close',code=>code===0?resolve():reject(Error('FFmpeg exit '+code)));
  });
  completion.catch(noop);
}
(async()=>{
  try {
    for(let index=0;index<count;index++) {
      const frame=first+index;
      model.advance(frame);
      let at=Date.now();const pixels=model.raster();profile.rasterMs+=Date.now()-at;
      at=Date.now();const rgba=compose(frame,pixels);profile.composeMs+=Date.now()-at;
      const rawHash=hash(rgba);frameHashes.push(rawHash);
      if(args.preview || sampleFrames.has(frame)) {
        const name='frame-'+String(frame).padStart(4,'0')+'.png';
        fs.writeFileSync(path.join(folder,name),outputCanvas.toBuffer('image/png'));
        if(args.preview) fs.writeFileSync(path.join(folder,'native-'+String(frame).padStart(4,'0')+'.png'),nativeCanvas.toBuffer('image/png'));
        samples.push({frame,file:name,fieldSha256:hash(model.bits()),rgbaSha256:rawHash,...model.searchStats()});
      }
      at=Date.now();
      if(encoder) await new Promise((resolve,reject)=>encoder.stdin.write(rgba,error=>error?reject(error):resolve()));
      profile.encodeWaitMs+=Date.now()-at;
      if(index<2 || index%16===15 || index===count-1) {
        const progress={phase:'render',index:index+1,count,frame,elapsedSeconds:Math.round((Date.now()-started)/1000),...model.searchStats(),profile};
        fs.writeFileSync(path.join(folder,'render-progress.json'),JSON.stringify(progress,null,2)+'\n');
        console.log(JSON.stringify(progress));
      }
    }
    if(encoder){encoder.stdin.end();await completion;}
    const probe=encoder?JSON.parse(execFileSync(args.ffprobe,['-v','error','-show_streams','-show_format','-of','json',output],{encoding:'utf8'})):null;
    if(probe && (probe.streams.length!==1 || probe.streams[0].width!==width || probe.streams[0].height!==height ||
        Number(probe.streams[0].nb_frames)!==count || probe.streams[0].avg_frame_rate!==fps+'/1')) throw Error('Encoded stream geometry/count/rate differs.');
    const manifest={version:'0.002',engineCommit,sourceHashes,sceneSha256:hash(sceneText),videoOverrides,
      firstFrame:first,lastFrame:first+count-1,frames:count,fps,seconds:count/fps,
      field:[model.width,model.height],output:[width,height],scale,fieldOffset:[fieldX,fieldY],
      title:'Ромбомонтаж киноленты Серпинского',audio:'No audio sources or audio stream.',
      coloring:'Pinned stock exportFramePixels and original bit palette. Sequence search and its highlights explicitly disabled for this video; source scene file unchanged.',
      guides:'Pinned paintFieldGuides export contours, axis and boundary. The separate RGB UI overlay is not part of the stock export.',
      sampling:'Consecutive frames; exact integer cell blocks; no cropping or fractional resampling.',
      encoding:'H.264 CRF12 yuv420p BT.709 (lossy delivery copy)',preview:!!args.preview,
      elapsedSeconds:(Date.now()-started)/1000,profile,samples,sequenceRows:scene.settings.sequenceSearch.rows.length,
      finalSearch:model.searchStats(),videoBytes:encoder?fs.statSync(output).size:null,probe};
    fs.writeFileSync(path.join(folder,'render-manifest.json'),JSON.stringify(manifest,null,2)+'\n');
    fs.writeFileSync(path.join(folder,'raster-sha256.txt'),frameHashes.join('\n')+'\n');
    console.log(JSON.stringify({phase:'complete',output,manifest:path.join(folder,'render-manifest.json')}));
  } catch(error) {encoder?.kill();console.error(error.stack);process.exitCode=1;}
  finally {dom.window.close();}
})();
