'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {createRequire} = require('node:module');
const {execFileSync, spawn} = require('node:child_process');
const {parseArgs} = require('node:util');

const {values: args} = parseArgs({options: {
  runtime:{type:'string'}, output:{type:'string'}, first:{type:'string', default:'1'},
  count:{type:'string', default:'512'}, fast:{type:'boolean'}, 'quick-apex':{type:'boolean'}, 'stock-apex':{type:'boolean'}, 'stock-adjacent':{type:'boolean'}, 'stock-raster':{type:'boolean'}, 'software-copy':{type:'boolean'}, preview:{type:'boolean'}, ffmpeg:{type:'string',default:'ffmpeg'}
}});
const first = Number(args.first), count = Number(args.count);
if (!args.runtime || !args.output || !Number.isSafeInteger(first) || first < 1 ||
    !Number.isSafeInteger(count) || count < 1 || first + count > 4097 || (args.preview && count !== 1)) {
  throw Error('Use --runtime DIR --output DIR --first FRAME --count COUNT [--preview].');
}
const output = path.resolve(args.output);
fs.mkdirSync(output, {recursive:true});
const root = path.resolve(__dirname, '../../..');
const engineCommit = 'fa59fe7ff30cd7afdfe4882c6c2da85b1c5f0b31';
const readSource = file => execFileSync('git', ['show', engineCommit + ':' + file],
  {cwd:root, encoding:'utf8', maxBuffer:16 * 1024 * 1024});
function loadModule(file) {
  const module = {exports:{}};
  new Function('module','exports','require',readSource(file))(
    module,module.exports,createRequire(path.join(root,file)));
  return module.exports;
}

const deps = createRequire(path.join(path.resolve(args.runtime),'package.json'));
const {JSDOM, VirtualConsole} = deps('jsdom');
const {createCanvas, ImageData, Path2D} = deps('@napi-rs/canvas');
const scene = JSON.parse(fs.readFileSync(path.join(__dirname,'scene.json'),'utf8'));
const settings = scene.settings;
const packedAdjacent = args.fast && !args['stock-adjacent'] && settings.patternArea === 'corners' &&
  settings.patternColors && settings.patternThirdMode && settings.adjacentFill &&
  !settings.patternTransitions && !settings.patternExcludeTop && !settings.markRepeats &&
  !settings.showDiagonalFill && !settings.showContourFill && !settings.colorHoleCounts &&
  !settings.largeAreaFill && !settings.joinLeft && !settings.joinRight;
const directRaster = !args['stock-raster'] && packedAdjacent && settings.apexPaint &&
  settings.cornerPhases && !settings.cornerGrid && !settings.cornerRhombs && !settings.square &&
  !settings.showBitContours && !settings.showCellContours && !settings.alternateRowColors &&
  !settings.fractalUpper && !settings.fractalLower && !settings.patternOnly && !settings.fillHoles &&
  !settings.fillBetween && !settings.fillBetweenFour;
const html = readSource('mayatnik/romb.html');
let engine = readSource('mayatnik/mayatnik-rhomb-pendulum.js');
const width = 2048, height = 1080, fps = '1024/225';
const sheetColors = Object.fromEntries(Array.from(html.matchAll(/(--romb-[\w-]+):\s*(#[0-9a-f]{6})/gi),
  ([,key,value]) => [key,value]));
const dom = new JSDOM(html,{url:'https://1001100.online/mayatnik/romb-2.html',virtualConsole:new VirtualConsole()});
const {window} = dom, {document} = window;
document.documentElement.classList.add('romb-draft-two');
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
  let script = readSource('mayatnik/'+name);
  if (args.fast && name === 'mayatnik-rhomb-pattern-colors.js') script = require('./fast-corners.cjs')(script, Boolean(packedAdjacent));
  new Function('window',script)(window);
}

const advanceFixedApex = require('./fast-apex.cjs');
if (args['quick-apex'] || (args.fast && !args['stock-apex'])) {
  if (scene.settings.patternArea !== 'corners' || scene.settings.factor === 'unlimited' ||
      scene.settings.heightFactor === 'unlimited') throw Error('Apex acceleration requires the fixed corner scene.');
  const entry = '  function advanceApexWave(wave) {';
  if (engine.split(entry).length !== 2) throw Error('Pinned apex function missing.');
  engine = engine.replace(entry, entry + '\n    return advanceFixedApex(field, wave, options.apexPaintPrevious);');
}
const noop = () => {};
const scope = {window,document,scene,advanceFixedApex,packedAdjacent,directRaster,ImageData,Path2D,URLSearchParams,URL,
  MAYATNIK:loadModule('mayatnik/mayatnik-core.js'),MayatnikEdgeFlow:loadModule('mayatnik/mayatnik-edge-flow.js'),
  location:window.location,localStorage:window.localStorage,sessionStorage:window.sessionStorage,
  getComputedStyle:element=>({getPropertyValue:name=>element.style.getPropertyValue(name)||sheetColors[name]||''}),
  devicePixelRatio:1,requestAnimationFrame:()=>0,cancelAnimationFrame:noop,
  addEventListener:noop,ResizeObserver:class {observe(){}disconnect(){}},innerWidth:width,innerHeight:height,scrollY:0};
const boundary = engine.indexOf('  const {zoomTo, zoomBy} = bindViewport(canvas');
if (boundary < 0) throw Error('Pinned viewport boundary missing.');
const renderer = String.raw`
  {
    const noop=()=>{};
    stop=fit=fitCoin=syncTransport=syncEdgeButtons=announcePosition=redraw=configureCycle=save=updateCheckpointBudget=noop;
    restore(scene.settings);
    reset({...scene,frame:0,routes:scene.routes.map(entries=>new Map(entries))});
    checkpointLimit=0;
    const bounds=fullFieldBounds();
    const x=Math.floor((movieWidth-field.W)/2), y=Math.floor((movieHeight-field.H)/2);
    const job={width:movieWidth,height:movieHeight,x,y,scale:1,bounds,
      patterns:options.patternColors||options.searchAxes,flatSamples:createFlatSamples(movieWidth)};
    if (packedAdjacent) {
      job.painter = patternPainter = createPatternPainter();
      job.patternWidth = patternPainterWidth = field.W;
      job.patternHeight = field.H;
    }
    syncPalette(getComputedStyle(root));
    const directSource = directRaster ? new Uint32Array(field.W * field.H) : null;
    const directOutput = directRaster ? new Uint32Array(movieWidth * movieHeight) : null;
    function paintDirectFrame() {
      const {W, H, val} = field;
      const marks = updatePatternMarks(job.painter);
      const adjacent = prepareCellPaint(marks, null, false).marks.adjacent;
      const axis = marks.axis.packedMask, area = marks.area;
      const first = apexWave?.[0], second = apexWave?.[1];
      const firstMask = first?.state?.mask, secondMask = second?.state?.mask;
      if (!adjacent.packedMask) return exportFramePixels(job);
      const near = adjacent.packedMask;
      const axisColor = patternFourthMode ? [colorWords[12], colorWords[13]] : [colorWords[12], colorWords[12]];
      for (let i = 0; i < val.length; i++) {
        const bit = val[i], byte = i >> 3, mask = 1 << (i & 7);
        if (bit < 0) directSource[i] = 0;
        else if (firstMask ? firstMask[i] : first?.cells.has(i)) directSource[i] = apexPaintInks[first.color];
        else if (secondMask ? secondMask[i] : second?.cells.has(i)) directSource[i] = apexPaintInks[second.color];
        else if (axis[byte] & mask) directSource[i] = axisColor[bit];
        else if (area[byte] & mask) directSource[i] = colorWords[8 + bit];
        else if (near[byte] & mask) directSource[i] = colorWords[14];
        else directSource[i] = colorWords[bit];
      }
      directOutput.fill(0);
      for (let row = 0; row < H; row++) {
        directOutput.set(directSource.subarray(row * W, (row + 1) * W), (y + row) * movieWidth + x);
      }
      window.MayatnikRhombCornerPhases.compose(directOutput,movieWidth,movieHeight,directSource,W,H);
      return new Uint8ClampedArray(directOutput.buffer);
    }
    return {
      width:field.W,height:field.H,
      render(target) {
        while(frame<target) advanceFrame();
        if(frame!==target) throw Error('Unexpected frame '+frame);
        return directRaster ? paintDirectFrame() : exportFramePixels(job);
      }
    };
  }
`;
scope.movieWidth=width;
scope.movieHeight=height;
const model = new Function(...Object.keys(scope),
  'return (\n'+engine.slice(0,boundary)+renderer+'\n})());')(...Object.values(scope));
if (model.width!==2047 || model.height!==1023) throw Error('Unexpected source field dimensions.');

const backgroundCanvas = createCanvas(width,height);
const backgroundContext = backgroundCanvas.getContext('2d');
backgroundContext.save();
backgroundContext.scale(width/2,height/2);
const gradient = backgroundContext.createRadialGradient(1,1,0,1,1,Math.SQRT2);
gradient.addColorStop(0,'#094051');
gradient.addColorStop(.9,'#0b1620');
gradient.addColorStop(1,'#0b1620');
backgroundContext.fillStyle=gradient;
backgroundContext.fillRect(0,0,2,2);
backgroundContext.restore();
const background = new Uint32Array(backgroundContext.getImageData(0,0,width,height).data.buffer);
function framePixels(at) {
  const rgba = model.render(at);
  const words = new Uint32Array(rgba.buffer,rgba.byteOffset,width*height);
  for (let i=0;i<words.length;i++) if (!(words[i]>>>24)) words[i]=background[i];
  return rgba;
}

function preview() {
  const native = createCanvas(width,height);
  native.getContext('2d').putImageData(new ImageData(framePixels(first),width,height),0,0);
  const canvas = createCanvas(2*width,2*height), context = canvas.getContext('2d');
  context.imageSmoothingEnabled=false;
  context.drawImage(native,0,0,canvas.width,canvas.height);
  const file = path.join(output,'frame-'+String(first).padStart(4,'0')+'-4k.png');
  fs.writeFileSync(file,canvas.toBuffer('image/png'));
  console.log(JSON.stringify({frame:first,width:canvas.width,height:canvas.height,file}));
}

async function encode() {
  const native = path.join(output,'native.mov');
  const youtube = args['software-copy'] ? path.join(output,'youtube.mp4') : null;
  const encodeArgs = ['-hide_banner','-loglevel','error','-n','-f','rawvideo',
    '-pixel_format','rgba','-video_size',width+'x'+height,'-framerate',fps,'-i','pipe:0',
    '-an','-c:v','png','-pix_fmt','rgb24','-compression_level','3','-threads','2','-video_track_timescale','1024',native];
  if (youtube) encodeArgs.push('-an','-vf','scale=4096:2160:flags=neighbor:in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p',
    '-filter_threads','1','-c:v','libx264','-preset','veryfast','-crf','17','-threads','2',
    '-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709','-color_range','tv',
    '-video_track_timescale','1024',youtube);
  const encoder = spawn(args.ffmpeg,encodeArgs,{stdio:['pipe','ignore','inherit']});
  const completion = new Promise((resolve,reject) => {
    encoder.on('error',reject);
    encoder.stdin.on('error',reject);
    encoder.on('close',code=>code===0?resolve():reject(Error('FFmpeg exit '+code)));
  });
  completion.catch(noop);
  const start = Date.now();
  try {
    for (let at=first;at<first+count;at++) {
      const pixels = Buffer.from(framePixels(at).buffer);
      await new Promise((resolve,reject)=>encoder.stdin.write(pixels,error=>error?reject(error):resolve()));
      if (at===first || (at+1-first)%16===0 || at+1===first+count) {
        console.log(JSON.stringify({first,frame:at,count,seconds:Math.round((Date.now()-start)/1000)}));
      }
    }
    encoder.stdin.end();
    await completion;
    fs.writeFileSync(path.join(output,'complete.json'),JSON.stringify({engineCommit,first,count,fps,native,youtube})+'\n');
  } catch (error) {
    encoder.kill();
    throw error;
  }
}

(async()=>{
  try {if (args.preview) preview(); else await encode();}
  catch (error) {console.error(error.stack);process.exitCode=1;}
  finally {dom.window.close();}
})();
