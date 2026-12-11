'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {createRequire} = require('node:module');

const [, , runtime, destination, presetId] = process.argv;
if (!runtime || !destination) throw Error('Usage: node render.cjs RUNTIME OUTPUT_DIR [COUNT [FIRST] | copy | assemble | verify]');
const local = createRequire(path.resolve(runtime, 'package.json'));
const {JSDOM, VirtualConsole} = local('jsdom');
const {createCanvas, ImageData, Path2D, loadImage} = local('@napi-rs/canvas');
const root = path.resolve(__dirname, '../../..');
const crypto = require('node:crypto');
const vm = require('node:vm');
const catalogue = {window:{}};
vm.runInNewContext(fs.readFileSync(path.join(root,'mayatnik/mayatnik-rhomb-video-presets.js'),'utf8'), catalogue);
const preset = catalogue.window.MayatnikRhombVideoPresets.find(item => item.id === presetId);
if (!preset) throw Error('Unknown preset ' + presetId);
const frameOverrides = JSON.parse(fs.readFileSync(path.join(__dirname,'frames.json'),'utf8'));
const targetFrame = frameOverrides[presetId] ?? (preset.scene.frame || 1);
const wave = preset.scene.animatrix;
// Pin the exact N-block native exporter; preserve the historical ordinary renderer.
const revision = wave ? 'd9bc4cfc37d75e6ce18ec8c4f1bd509243c77a00' : 'b7a92db0dbdec75eda1fbba4861049c5d8cdec88';
if (wave && (wave.algorithm !== 'codeWave' || preset.scene.settings.apexPaint ||
    preset.scene.settings.largeAreaFill || preset.scene.settings.sequenceSearch?.enabled || wave.erasures)) {
  throw Error('This native wave adapter supports Code scenes without apex/manual/search history.');
}

// The UI transport stride does not enter advanceFrame/advancePass. Both contact
// presets therefore have the same native frame 4096; do not calculate it twice.
if (presetId === 'contact-4096-step-4') {
  const other = catalogue.window.MayatnikRhombVideoPresets.find(item => item.id === 'contact-4096-step-2');
  const withoutStride = scene => JSON.stringify({...scene,settings:{...scene.settings,step:1}});
  const otherBase = path.join(destination,other.id), targetBase = path.join(destination,presetId);
  if (withoutStride(other.scene) === withoutStride(preset.scene) && fs.existsSync(otherBase+'.json')) {
    const report = JSON.parse(fs.readFileSync(otherBase+'.json','utf8'));
    const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
    if(report.frame!==targetFrame || report.engineRevision!==revision ||
      report.sceneSha256!==sha256(Buffer.from(JSON.stringify(other.scene))))throw Error('Stale equivalent source');
    for(const [extension,key] of [['rgba','rgbaSha256'],['bits','bitsSha256']]) {
      const bytes=fs.readFileSync(otherBase+'.'+extension);
      if(sha256(bytes)!==report[key])throw Error('Equivalent source hash mismatch');
      fs.writeFileSync(targetBase+'.'+extension,bytes);
    }
    Object.assign(report,{id:presetId,sceneSha256:sha256(Buffer.from(JSON.stringify(preset.scene))),seconds:0,
      equivalentSource:{id:other.id,onlyChangedSetting:'step',from:2,to:4,
        proof:'stepCount is only used by UI transport and export stride; native advanceFrame advances one pass'}});
    fs.writeFileSync(targetBase+'.json',JSON.stringify(report,null,2)+'\n');
    console.log(JSON.stringify(report));
    process.exit(0);
  }
}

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
  const backing = backends.get(this);
  if (backing.width !== this.width) backing.width = this.width;
  if (backing.height !== this.height) backing.height = this.height;
  return backends.get(this).getContext('2d');
};

new Function('window', 'document', source('_js/zerkalius-watermark.js'))(window, document);
window.MayatnikCellArea = moduleAt('mayatnik/mayatnik-cell-area.js');
window.MayatnikFillPalette = moduleAt('mayatnik/mayatnik-fill-palette.js');
const {encoder} = moduleAt('mayatnik/mayatnik-gif.js');
for (const name of ['rhomb-color-presets', 'rhomb-area-fill', 'rhomb-axis-search', 'rhomb-pattern-colors',
  'rhomb-corner-phases', 'rhomb-triangle-pair', 'rhomb-four-pendulums']) {
  new Function('window', source('mayatnik/mayatnik-' + name + '.js'))(window);
}

if (wave) new Function('window', 'document', 'localStorage',
  source('mayatnik/mayatnik-rhomb-animatrix.js'))(window, document, window.localStorage);

const cssColors = Object.fromEntries(Array.from(html.matchAll(/(--romb-[\w-]+):\s*(#[0-9a-f]{6})/gi),
  ([, name, color]) => [name, color]));
const noop = () => {};
const scope = {
  window, document, ImageData, Path2D, URLSearchParams, URL,
  scene:preset.scene,
  MAYATNIK:moduleAt('mayatnik/mayatnik-core.js'), MayatnikEdgeFlow:moduleAt('mayatnik/mayatnik-edge-flow.js'),
  location:window.location, localStorage:window.localStorage, sessionStorage:window.sessionStorage,
  getComputedStyle:element => ({getPropertyValue:name => element.style.getPropertyValue(name) || cssColors[name] || ''}),
  devicePixelRatio:1, requestAnimationFrame:() => 0, cancelAnimationFrame:noop,
  addEventListener:noop, ResizeObserver:class { observe() {} disconnect() {} }, innerWidth:1600, innerHeight:900, scrollY:0
};
const engine = source('mayatnik/mayatnik-rhomb-pendulum.js');
const boundary = engine.indexOf('  const {zoomTo, zoomBy} = bindViewport(canvas');
if (boundary < 0) throw Error('Pinned viewport boundary missing.');
const adapter = wave ? `
  {
    const noop = () => {};
    stop = fit = fitCoin = syncTransport = syncEdgeButtons = announcePosition =
      redraw = configureCycle = save = updateCheckpointBudget = noop;
    restore(scene.settings);
    reset({...scene, animatrix:undefined, frame:0, routes:scene.routes.map(entries => new Map(entries))});
    checkpointLimit = 0;
    // Use the application's private source collector and Code export run.
    // This scene has no apex paint, manual fill or search history (guarded above).
    fieldWave = window.MayatnikRhombAnimatrix.mount(root, {
      limit:maxFrame, position:()=>({frame,lap:0}), sourceLap:()=>0,
      prepareSources:prepareWaveSources, needsPrevious:()=>showFrameDifference,
      paintStep:noop, setActive:noop, refresh:noop
    });
    return {async render() {
      const run = fieldWave.createExportRun({scene, mode:'pass', sourceIndex:null});
      try {
        const result = await run.seek(scene.animatrix.pass);
        const bounds = waveFieldLayout(result.blocks, true, result.pass).bounds;
        const width = Math.ceil(bounds.right)-Math.floor(bounds.left);
        const height = Math.ceil(bounds.bottom)-Math.floor(bounds.top);
        syncPalette(getComputedStyle(root));
        const rgba = waveExportPixels(result,{width,height,x:-Math.floor(bounds.left),y:-Math.floor(bounds.top),scale:1});
        const source = result.blocks[0].source;
        return {rgba,bits:source.val,frame:scene.frame,width,height,bounds,
          fieldWidth:source.W,fieldHeight:source.H,animatrix:scene.animatrix};
      } finally {run.close();}
    }};
  }
` : `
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
    return {width:job.width, height:job.height, bounds:job.bounds, fieldWidth:field.W, fieldHeight:field.H, render(target) {
      while (frame < target) advanceFrame();
      if (frame !== target) throw Error('Unexpected frame ' + frame);
      return {rgba:exportFramePixels(job), bits:field.val, frame};
    }};
  }
`;


(async () => {
const start = Date.now();
const model = new Function(...Object.keys(scope),
  'return (\n' + engine.slice(0, boundary) + adapter + '\n})());')(...Object.values(scope));
const rendered = await model.render(targetFrame);
const {rgba,bits,frame} = rendered;
if (wave) Object.assign(model,rendered);
fs.mkdirSync(destination,{recursive:true});
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
fs.writeFileSync(path.join(destination,presetId+'.rgba'),rgba);
fs.writeFileSync(path.join(destination,presetId+'.bits'),bits);
const report={id:presetId, ...(wave ? {animatrix:wave} : {}), width:model.width,height:model.height,bounds:model.bounds,
  fieldWidth:model.fieldWidth,fieldHeight:model.fieldHeight,frame,openingFrame:preset.scene.frame,
  representativeReason:frameOverrides[presetId]!==undefined?'informative color pattern after initial line-only frames':preset.scene.frame?'saved opening frame':'first nonempty frame after empty opening frame',
  engineRevision:revision,engineSha256:hash(Buffer.from(engine)),sceneSha256:hash(Buffer.from(JSON.stringify(preset.scene))),
  rgbaSha256:hash(rgba),bitsSha256:hash(bits),seconds:(Date.now()-start)/1000};
fs.writeFileSync(path.join(destination,presetId+'.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));
window.close();
})().catch(error => {console.error(error); window.close(); process.exitCode=1;});
