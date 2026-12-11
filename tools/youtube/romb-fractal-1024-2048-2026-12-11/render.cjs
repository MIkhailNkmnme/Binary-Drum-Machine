'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {createRequire} = require('node:module');

const [, , runtime, destination, countArg = '2048', firstArg = '1'] = process.argv;
const count = Number(countArg);
const first = Number(firstArg);
if (!runtime || !destination) throw Error('Usage: node render.cjs RUNTIME OUTPUT_DIR [COUNT [FIRST] | copy | assemble | verify]');
const local = createRequire(path.resolve(runtime, 'package.json'));
const {JSDOM, VirtualConsole} = local('jsdom');
const {createCanvas, ImageData, Path2D, loadImage} = local('@napi-rs/canvas');
const root = path.resolve(__dirname, '../../..');
const revision = '0f39abba737e5811523510887e7b83959b4c97c5';

function source(file) {
  const result = spawnSync('git', ['show', revision + ':' + file], {
    cwd:root, encoding:'utf8', maxBuffer:16 * 1024 * 1024
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(result.stderr || 'Missing pinned source ' + file);
  return result.stdout;
}

function moduleAt(file) {
  const module = {exports:{}};
  new Function('module', 'exports', 'require', source(file))(
    module, module.exports, createRequire(path.join(root, file)));
  return module.exports;
}

const html = source('mayatnik/romb.html');
const dom = new JSDOM(html, {
  url:'https://1001100.online/mayatnik/romb-2.html', virtualConsole:new VirtualConsole()
});
const {window} = dom, {document} = window;
document.documentElement.classList.add('romb-draft-two');
const backends = new WeakMap();
window.HTMLCanvasElement.prototype.getContext = function(kind) {
  if (kind !== '2d') return null;
  if (!backends.has(this)) backends.set(this, createCanvas(this.width, this.height));
  return backends.get(this).getContext('2d');
};

new Function('window', 'document', source('_js/zerkalius-watermark.js'))(window, document);
window.MayatnikCellArea = moduleAt('mayatnik/mayatnik-cell-area.js');
window.MayatnikFillPalette = moduleAt('mayatnik/mayatnik-fill-palette.js');
const {encoder} = moduleAt('mayatnik/mayatnik-gif.js');
for (const name of ['rhomb-color-presets', 'rhomb-area-fill', 'rhomb-pattern-colors',
  'rhomb-corner-phases', 'rhomb-triangle-pair', 'rhomb-four-pendulums']) {
  new Function('window', source('mayatnik/mayatnik-' + name + '.js'))(window);
}

const cssColors = Object.fromEntries(Array.from(html.matchAll(/(--romb-[\w-]+):\s*(#[0-9a-f]{6})/gi),
  ([, name, color]) => [name, color]));
const noop = () => {};
const scope = {
  window, document, ImageData, Path2D, URLSearchParams, URL,
  scene:JSON.parse(fs.readFileSync(path.join(__dirname, 'scene.json'), 'utf8')),
  MAYATNIK:moduleAt('mayatnik/mayatnik-core.js'), MayatnikEdgeFlow:moduleAt('mayatnik/mayatnik-edge-flow.js'),
  location:window.location, localStorage:window.localStorage, sessionStorage:window.sessionStorage,
  getComputedStyle:element => ({getPropertyValue:name => element.style.getPropertyValue(name) || cssColors[name] || ''}),
  devicePixelRatio:1, requestAnimationFrame:() => 0, cancelAnimationFrame:noop,
  addEventListener:noop, ResizeObserver:class { observe() {} disconnect() {} }, innerWidth:1600, innerHeight:900, scrollY:0
};
const engine = source('mayatnik/mayatnik-rhomb-pendulum.js');
const boundary = engine.indexOf('  const {zoomTo, zoomBy} = bindViewport(canvas');
if (boundary < 0) throw Error('Pinned viewport boundary missing.');
const adapter = `
  {
    const noop = () => {};
    stop = fit = fitCoin = syncTransport = syncEdgeButtons = announcePosition =
      redraw = configureCycle = save = updateCheckpointBudget = noop;
    restore(scene.settings);
    reset({...scene, frame:0, routes:scene.routes.map(entries => new Map(entries))});
    checkpointLimit = 0;
    const job = videoGeometry(false, fullFieldBounds());
    job.patterns = options.patternColors || options.searchAxes;
    job.flatSamples = createFlatSamples(job.width);
    syncPalette(getComputedStyle(root));
    return {width:job.width, height:job.height, delay, render(target) {
      while (frame < target) advanceFrame();
      if (frame !== target) throw Error('Unexpected frame ' + frame);
      return exportFramePixels(job);
    }};
  }
`;

async function main() {
  if (countArg === 'verify') return verifyOutputs();
  if (countArg === 'assemble') return assemblePng();
  if (countArg === 'copy') return copyParts();
  if (!Number.isSafeInteger(count) || count < 1 || !Number.isSafeInteger(first) || first < 1 || first+count > 2049) throw Error('Range must be within 1..2048');
  const crypto = require('node:crypto');
  const model = new Function(...Object.keys(scope),
    'return (\n' + engine.slice(0, boundary) + adapter + '\n})());')(...Object.values(scope));
  const {width, height} = model;
  fs.mkdirSync(destination, {recursive:true});
  const pngDir = path.join(destination, 'png');
  fs.mkdirSync(pngDir, {recursive:true});
  const canvas = createCanvas(width, height), context = canvas.getContext('2d');
  const gif = encoder(width, height, {mergeEqual:false});
  const gifPath = path.join(destination, 'romb-fractal-1-2048-native.gif');
  const output = await fs.promises.open(gifPath + '.partial', 'wx');
  const start = Date.now(), hashes = [];
  console.log(JSON.stringify({width,height,count,revision,background:'#0b1620',fps:12}));
  try {
    for (let frame = first; frame < first+count; frame++) {
      const rgba = model.render(frame);
      const words = new Uint32Array(rgba.buffer, rgba.byteOffset, width * height);
      for (let i = 0; i < words.length; i++) if (!(words[i] >>> 24)) words[i] = 0xff20160b;
      const bytes = Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength);
      const delayCs = Math.floor(frame * 100 / 12) - Math.floor((frame - 1) * 100 / 12);
      hashes.push({frame,delayCs,rgbaSha256:crypto.createHash('sha256').update(bytes).digest('hex')});
      context.putImageData(new ImageData(new Uint8ClampedArray(bytes),width,height),0,0);
      fs.writeFileSync(path.join(pngDir,String(frame).padStart(4,'0')+'.png'),canvas.toBuffer('image/png'));
      gif.add(rgba,delayCs);
      await output.writeFile(Buffer.from(await gif.drain().arrayBuffer()));
      if (frame === first || frame % 16 === 0) {
        const seconds = (Date.now()-start)/1000;
        console.log(JSON.stringify({frame,width,height,seconds,fps:(frame-first+1)/seconds}));
      }
    }
    await output.writeFile(Buffer.from(await gif.finish().arrayBuffer()));
  } finally {await output.close();}
  fs.renameSync(gifPath+'.partial',gifPath);
  const report = {revision,width,height,first,last:first+count-1,count,fps:12,background:'#0b1620',
    scale:1,mergeEqual:false,seconds:(Date.now()-start)/1000,frames:hashes};
  fs.writeFileSync(path.join(destination,'render.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({...report,frames:undefined}));
}

async function copyParts() {
  const crypto = require('node:crypto'), copied=[];
  const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  for(let frame=1025;frame<=2048;frame++) {
    const part=frame<=1536?'part-1025-1536':'part-1537-2048';
    const last=frame<=1536?1536:2048;
    const partDir=path.join(destination,'..',part),name=String(frame).padStart(4,'0')+'.png';
    const source=path.join(partDir,'png',name),target=path.join(destination,'png',name);
    const ready=frame===last?path.join(partDir,'render.json'):path.join(partDir,'png',String(frame+1).padStart(4,'0')+'.png');
    while(!fs.existsSync(ready))await new Promise(resolve=>setTimeout(resolve,1000));
    const sha256=hash(source), existed=fs.existsSync(target);
    if(existed) {if(hash(target)!==sha256)throw Error('Existing PNG mismatch '+frame);}
    else {fs.copyFileSync(source,target+'.copying');fs.renameSync(target+'.copying',target);}
    copied.push({frame,sha256,existed});
    if(frame%64===0)console.log(JSON.stringify({copied:frame,existed}));
  }
  fs.writeFileSync(path.join(destination,'copy-parts.json'),JSON.stringify({atomicRename:true,existingFilesPreserved:true,frames:copied},null,2)+'\n');
}

async function assemblePng() {
  const crypto = require('node:crypto');
  const width=2047,height=1023,canvas=createCanvas(width,height),context=canvas.getContext('2d');
  const gif=encoder(width,height,{mergeEqual:false});
  const gifPath=path.join(destination,'romb-fractal-1-2048-native.gif');
  const out=await fs.promises.open(gifPath+'.assembled.partial','wx');
  const frames=[],start=Date.now();
  try {
    for(let frame=1;frame<=2048;frame++) {
      const pngPath=path.join(destination,'png',String(frame).padStart(4,'0')+'.png');
      const ready=frame===2048?path.join(destination,'copy-parts.json'):
        path.join(destination,'png',String(frame+1).padStart(4,'0')+'.png');
      while(!fs.existsSync(ready))await new Promise(resolve=>setTimeout(resolve,1000));
      const image=await loadImage(pngPath);
      if(image.width!==width||image.height!==height)throw Error('PNG dimensions frame '+frame);
      context.clearRect(0,0,width,height);context.drawImage(image,0,0);
      const rgba=context.getImageData(0,0,width,height).data;
      const rgbaSha256=crypto.createHash('sha256').update(rgba).digest('hex');
      const delayCs=Math.floor(frame*100/12)-Math.floor((frame-1)*100/12);
      frames.push({frame,delayCs,rgbaSha256,pngSha256:crypto.createHash('sha256').update(fs.readFileSync(pngPath)).digest('hex')});
      gif.add(rgba,delayCs);await out.writeFile(Buffer.from(await gif.drain().arrayBuffer()));
      if(frame%64===0)console.log(JSON.stringify({assembled:frame,seconds:(Date.now()-start)/1000}));
    }
    await out.writeFile(Buffer.from(await gif.finish().arrayBuffer()));
  } finally {await out.close();}
  for (const name of ['part-1025-1536','part-1537-2048']) {
    const part=JSON.parse(fs.readFileSync(path.join(destination,'..',name,'render.json'),'utf8'));
    for(const item of part.frames) if(frames[item.frame-1].rgbaSha256!==item.rgbaSha256)throw Error('PNG vs chunk RGBA mismatch frame '+item.frame);
  }
  fs.renameSync(gifPath+'.assembled.partial',gifPath);
  const report={revision,width,height,first:1,last:2048,count:2048,fps:12,background:'#0b1620',scale:1,mergeEqual:false,
    assemblySeconds:(Date.now()-start)/1000,hashSource:'decoded lossless native PNG; frames1025..2048 also checked against source RGBA manifests',frames};
  fs.writeFileSync(path.join(destination,'render.json.tmp'),JSON.stringify(report,null,2)+'\n');
  fs.renameSync(path.join(destination,'render.json.tmp'),path.join(destination,'render.json'));
  console.log(JSON.stringify({...report,frames:undefined}));
}

async function verifyOutputs() {
  const {spawn} = require('node:child_process');
  const crypto = require('node:crypto');
  const report = JSON.parse(fs.readFileSync(path.join(destination,'render.json'),'utf8'));
  const gifPath = path.join(destination,'romb-fractal-1-2048-native.gif');
  const size = report.width * report.height * 4;
  const child = spawn('ffmpeg',['-v','error','-i',gifPath,'-fps_mode','passthrough','-f','rawvideo','-pix_fmt','rgba','pipe:1'],{stdio:['ignore','pipe','pipe']});
  const closed = new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',resolve);});
  const frameBuffer = Buffer.allocUnsafe(size);
  let filled = 0, index = 0, stderr = '';
  child.stderr.on('data',chunk=>stderr+=chunk);
  for await (const chunk of child.stdout) {
    let offset = 0;
    while (offset < chunk.length) {
      const take = Math.min(size-filled,chunk.length-offset);
      chunk.copy(frameBuffer,filled,offset,offset+take);
      filled += take; offset += take;
      if (filled === size) {
        const actual = crypto.createHash('sha256').update(frameBuffer).digest('hex');
        if (actual !== report.frames[index]?.rgbaSha256) {child.kill();throw Error('Decoded RGBA mismatch frame '+(index+1));}
        filled = 0; index++;
      }
    }
  }
  const code = await closed;
  if (code || filled || index !== report.count) throw Error('Decode failed: '+JSON.stringify({code,index,remainder:filled,stderr}));
  const probe = spawnSync('ffprobe',['-v','error','-count_frames','-show_streams','-show_format','-of','json',gifPath],{encoding:'utf8'});
  if (probe.status) throw Error(probe.stderr);
  const packetsProbe = spawnSync('ffprobe',['-v','error','-show_entries','packet=pts,duration','-of','json',gifPath],{encoding:'utf8',maxBuffer:16*1024*1024});
  if (packetsProbe.status) throw Error(packetsProbe.stderr);
  const packets = JSON.parse(packetsProbe.stdout).packets;
  let durationCs = 0;
  if (packets.length !== report.count) throw Error('Unexpected packet count '+packets.length);
  for (let i=0;i<packets.length;i++) {
    if (packets[i].pts !== durationCs || packets[i].duration !== report.frames[i].delayCs) throw Error('GIF timing mismatch frame '+(i+1));
    durationCs += packets[i].duration;
  }
  const verification = {decodedRgbaMatch:true,verifiedFrames:index,timingMatch:true,durationCs,sha256:crypto.createHash('sha256').update(fs.readFileSync(gifPath)).digest('hex'),
    metadata:JSON.parse(probe.stdout),gifBytes:fs.statSync(gifPath).size};
  fs.writeFileSync(path.join(destination,'verification.json'),JSON.stringify(verification,null,2)+'\n');
  console.log(JSON.stringify(verification));
}
main().catch(error=>{console.error(error.stack);process.exitCode=1;}).finally(()=>dom.window.close());


