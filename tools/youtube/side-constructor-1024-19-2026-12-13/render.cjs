'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { execFileSync, spawn } = require('node:child_process');
const { once } = require('node:events');
const { createHash } = require('node:crypto');

const revision = '1d4ebd49ec1a32256e3b71fe8ae378d8dbc7a627';
const root = path.resolve(__dirname, '../../..');
const source = file => execFileSync('git', ['show', revision + ':' + file], {
  cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024
});
const scene = JSON.parse(fs.readFileSync(path.join(__dirname, 'scene.json'), 'utf8'));
const first = scene.frame, stride = scene.settings.step, total = 4096, fps = 5;

function createModel(runtime, accelerated = true) {
  const local = createRequire(path.join(runtime, 'package.json'));
  const { JSDOM, VirtualConsole } = local('jsdom');
  const { createCanvas, ImageData, Path2D } = local('@napi-rs/canvas');
  const html = source('mayatnik/romb-2.html');
  const dom = new JSDOM(html, {
    url: 'https://1001100.online/mayatnik/romb-2.html',
    virtualConsole: new VirtualConsole()
  });
  const { window } = dom, { document } = window;
  document.documentElement.classList.add('romb-draft-two');
  const canvases = new WeakMap();
  window.HTMLCanvasElement.prototype.getContext = function (kind) {
    if (kind !== '2d') return null;
    if (!canvases.has(this)) canvases.set(this, createCanvas(this.width, this.height));
    const canvas = canvases.get(this);
    if (canvas.width !== this.width) canvas.width = this.width;
    if (canvas.height !== this.height) canvas.height = this.height;
    return canvas.getContext('2d');
  };
  function moduleAt(file) {
    const module = { exports: {} };
    new Function('module', 'exports', 'require', source(file))(
      module, module.exports, createRequire(path.join(root, file))
    );
    return module.exports;
  }
  const css = Object.fromEntries(Array.from(html.matchAll(/(--romb-[\w-]+):\s*(#[0-9a-f]{6})/gi),
    ([, property, value]) => [property, value]));
  const noop = () => {};
  const scope = {
    window, document, scene, ImageData, Path2D, URL, URLSearchParams, createCanvas,
    MAYATNIK: moduleAt('mayatnik/mayatnik-core.js'),
    MayatnikEdgeFlow: moduleAt('mayatnik/mayatnik-edge-flow.js'),
    location:window.location, localStorage:window.localStorage, sessionStorage:window.sessionStorage,
    getComputedStyle:element => ({ getPropertyValue:property => element.style.getPropertyValue(property) || css[property] || '' }),
    devicePixelRatio:1, matchMedia:() => ({matches:false, addEventListener:noop, removeEventListener:noop}), requestAnimationFrame:() => 0, cancelAnimationFrame:noop, addEventListener:noop,
    ResizeObserver:class { observe() {} disconnect() {} }, innerWidth:1920, innerHeight:1080, scrollY:0
  };
  new Function('window','document',source('_js/zerkalius-watermark.js'))(window,document);
  window.MayatnikCellArea = moduleAt('mayatnik/mayatnik-cell-area.js');
  window.MayatnikFillPalette = moduleAt('mayatnik/mayatnik-fill-palette.js');
  for (const name of ['color-presets','area-fill','pattern-colors','corner-phases','triangle-pair','four-pendulums']) {
    let script = source('mayatnik/mayatnik-rhomb-' + name + '.js');
    if (name === 'pattern-colors' && accelerated) script = require('./fast-sides.cjs')(script);
    new Function('window','document',script)(window,document);
  }
  const engine = source('mayatnik/mayatnik-rhomb-pendulum.js');
  const boundary = engine.indexOf('  const {zoomTo, zoomBy} = bindViewport(canvas');
  if (boundary < 0) throw Error('Native renderer boundary missing');
  const adapter = `
    {
      const noop = () => {};
      stop = fit = fitCoin = syncTransport = syncEdgeButtons = announcePosition = redraw = configureCycle = save = updateCheckpointBudget = noop;
      restore(scene.settings);
      reset({...scene, frame:0, routes:scene.routes.map(list => new Map(list))},{legacyEdges:false});
      checkpointLimit = 0;
      if (selectedAssembly !== 'sides' || !sideRecolor || freeSideBlend !== 'xor')
        throw Error('Expected colour from the XOR of the restored constructor.');
      syncPalette(getComputedStyle(root));
      const placed = scene.settings.freeSidePositions;
      const assembly = freeSidePlacement(sideAssemblySources(),placed,true);
      const {width:W,height:H} = assembly;
      if (assembly.tiles.length !== 2 || W !== 1023 || H !== 1417) throw Error('Unexpected assembly geometry');
      const left = Math.min(...placed.slice(0,2).map(p=>p[0]));
      const top = Math.min(...placed.slice(0,2).map(p=>p[1]));
      const crop = {left,top,right:left+W,bottom:top+H};
      const outW = W + W%2, outH = H + H%2;
      const raster = {width:W,height:H,pixels:new Uint32Array(W*H)};
      const pixels = new Uint32Array(outW*outH).fill(0xff000000);
      const movie = createCanvas(outW,outH);
      return {
        width:outW, height:outH, crop, movie,
        render(target) {
          if (target < frame) throw Error('Native frames must advance monotonically');
          while (frame < target) advancePass();
          if (frame !== target) throw Error('Wrong native frame');
          const layout = freeSidePlacement(sideAssemblySources(),placed,true);
          const bits = composeSideRaster(raster,0,0,1,{origin:0},null,layout,null,true);
          paintSideCompositionColors(raster,{bits,W,H,x:0,y:0,scale:1});
          for (let y=0;y<H;y++) {
            const row = y*W, dst = y*outW;
            for (let x=0;x<W;x++) pixels[dst+x] = raster.pixels[row+x] | 0xff000000;
          }
          return Buffer.from(pixels.buffer);
        }
      };
    }`;
  const model = new Function(...Object.keys(scope), 'return (\n' + engine.slice(0,boundary) + adapter + '\n})());')(...Object.values(scope));
  return { ...model, close:() => window.close() };
}

async function main() {
  const [runtime, ffmpeg, destination, mode, rangeStart, rangeEnd] = process.argv.slice(2);
  if (!runtime || !ffmpeg || !destination || !['preview','render','verify'].includes(mode))
    throw Error('Usage: node render.cjs RUNTIME FFMPEG OUTPUT preview|render|verify [START_INDEX END_INDEX]');
  const start = rangeStart === undefined ? 0 : Number(rangeStart);
  const end = rangeEnd === undefined ? total : Number(rangeEnd);
  if (![start,end].every(Number.isSafeInteger) || start < 0 || end > total || start >= end)
    throw Error('Invalid output range');
  fs.mkdirSync(destination, {recursive:true});
  const model = createModel(runtime);
  let encoder;
  try {
    const metadata = { revision, firstFrame:first, lastFrame:first+(total-1)*stride, frameCount:total,
      stride, fps, durationSeconds:total/fps, audio:false, width:model.width, height:model.height, crop:model.crop };
    if (mode === 'verify') {
      const stock = createModel(runtime,false), proofs=[];
      try {
        for (const frame of [19,83,255,651,1093]) {
          const before = Date.now(), expected = Buffer.from(stock.render(frame)), stockMs = Date.now()-before;
          const startFast = Date.now(), actual = model.render(frame), fastMs = Date.now()-startFast;
          if (!actual.equals(expected)) throw Error('Optimised raster changed pixels at frame '+frame);
          proofs.push({frame,stockMs,fastMs,sha256:createHash('sha256').update(actual).digest('hex')});
          console.log(JSON.stringify(proofs.at(-1)));
        }
      } finally { stock.close(); }
      fs.writeFileSync(path.join(destination,'acceleration.json'),JSON.stringify(proofs,null,2)+'\n');
      return;
    }
    if (mode === 'preview') {
      const rgba = model.render(first);
      model.movie.getContext('2d').putImageData(
        new (createRequire(path.join(runtime,'package.json'))('@napi-rs/canvas').ImageData)(
          new Uint8ClampedArray(rgba.buffer),model.width,model.height),0,0);
      const { createCanvas, ImageData } = createRequire(path.join(runtime,'package.json'))('@napi-rs/canvas');
      const factor = Math.ceil(Math.max(model.width,model.height)/128), offset = Math.floor(factor/2);
      const sampleW = Math.floor((model.width-1-offset)/factor)+1, sampleH = Math.floor((model.height-1-offset)/factor)+1;
      const image = new ImageData(128,128);
      const left = Math.floor((128-sampleW)/2), top = Math.floor((128-sampleH)/2);
      for (let y=0; y<sampleH; y++) for (let x=0; x<sampleW; x++) {
        const at = 4*((offset+y*factor)*model.width + offset+x*factor);
        image.data.set(rgba.subarray(at,at+4),4*((y+top)*128+x+left));
      }
      const preview = createCanvas(128,128);
      preview.getContext('2d').putImageData(image,0,0);
      fs.writeFileSync(path.join(destination,'preview.png'),preview.toBuffer('image/png'));
      metadata.preview = {factor, dx:offset, dy:offset, sampleW, sampleH};
      fs.writeFileSync(path.join(destination,'first.png'),model.movie.toBuffer('image/png'));
      fs.writeFileSync(path.join(destination,'geometry.json'),JSON.stringify(metadata,null,2)+'\n');
      console.log(JSON.stringify(metadata));
      return;
    }
    const master = path.join(destination, 'side-constructor-4096-5fps.partial.mov');
    const upload = path.join(destination, 'side-constructor-4096-5fps.partial.mp4');
    encoder = spawn(ffmpeg, ['-nostdin','-hide_banner','-loglevel','warning','-n','-f','rawvideo',
      '-pixel_format','rgba','-video_size',model.width+'x'+model.height,'-framerate',String(fps),'-i','pipe:0',
      '-an','-c:v','png','-compression_level','1','-pix_fmt','rgb24','-threads','1',master,
      '-an','-c:v','libx264','-preset','veryfast','-crf','17','-pix_fmt','yuv420p','-threads','1','-movflags','+faststart',upload],
      {stdio:['pipe','inherit','inherit']});
    const finished = once(encoder,'close');
    const started = Date.now(), representative = [];
    encoder.stdin.on('error', () => {});
    let streamError;
    encoder.stdin.on('error', error => { streamError = error; });
    for (let index = start; index < end; index++) {
      if (streamError) throw streamError;
      const frame = first + index * stride, pixels = model.render(frame);
      if ([0,255,1023,2047,4095].includes(index)) representative.push({
        frame, rgbaSha256:createHash('sha256').update(pixels).digest('hex')
      });
      if (!encoder.stdin.write(pixels)) await once(encoder.stdin,'drain');
      if (index === start || (index-start+1)%32 === 0 || index+1 === end)
        console.log(JSON.stringify({frame, complete:index-start+1, total:end-start, seconds:(Date.now()-started)/1000}));
    }
    encoder.stdin.end();
    const [code,signal] = await finished;
    if (code !== 0) throw Error('FFmpeg failed: ' + (signal || code));
    for (const file of [master,upload]) fs.renameSync(file,file.replace('.partial',''));
    fs.writeFileSync(path.join(destination,'render.json'),JSON.stringify({...metadata, range:[start,end], representative},null,2)+'\n');
  } finally {
    if (encoder && encoder.exitCode === null) encoder.kill();
    model.close();
  }
}
main().catch(error => { console.error(error.stack); process.exitCode = 1; });
