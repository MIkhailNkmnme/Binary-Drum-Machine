'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {createRequire} = require('node:module');

const [, , runtime, destination] = process.argv;
if (!runtime || !destination) throw Error('Usage: node render.cjs RUNTIME OUTPUT.gif');
const local = createRequire(path.resolve(runtime, 'package.json'));
const {JSDOM, VirtualConsole} = local('jsdom');
const {createCanvas, ImageData, Path2D} = local('@napi-rs/canvas');
const root = path.resolve(__dirname, '../../..');
const revision = '73506d58a826085afa0079dfe8f6c5e18846ff6d';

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

function doublePixels(rgba, width, height, output) {
  const words = new Uint32Array(rgba.buffer, rgba.byteOffset, width * height);
  // Opaque #0b1620, the Romb video canvas background.
  const background = 0xff20160b;
  for (let row = 0; row < height; row++) {
    const first = row * width * 4;
    for (let col = 0; col < width; col++) {
      const word = words[row * width + col];
      const pixel = word >>> 24 ? word : background;
      output[first + 2 * col] = pixel;
      output[first + 2 * col + 1] = pixel;
    }
    output.copyWithin(first + 2 * width, first, first + 2 * width);
  }
}

async function main() {
  const model = new Function(...Object.keys(scope),
    'return (\n' + engine.slice(0, boundary) + adapter + '\n})());')(...Object.values(scope));
  const first = 1, count = 2048, width = model.width * 2, height = model.height * 2;
  const words = new Uint32Array(width * height), rgba = new Uint8Array(words.buffer);
  const gif = encoder(width, height, {mergeEqual:false});
  const temporary = destination + '.partial';
  const output = await fs.promises.open(temporary, 'wx');
  const start = Date.now();
  try {
    for (let index = 0; index < count; index++) {
      const frame = first + index;
      doublePixels(model.render(frame), model.width, model.height, words);
      const delay = Math.round((index + 1) * model.delay / 10) - Math.round(index * model.delay / 10);
      gif.add(rgba, delay);
      await output.writeFile(Buffer.from(await gif.drain().arrayBuffer()));
      if (frame === first || frame % 32 === 0) {
        console.log(JSON.stringify({frame, width, height, count, seconds:Math.round((Date.now() - start) / 1000)}));
      }
    }
    await output.writeFile(Buffer.from(await gif.finish().arrayBuffer()));
  } finally {
    await output.close();
  }
  await fs.promises.rename(temporary, destination);
  console.log(JSON.stringify({first, last:first + count - 1, width, height, count, delayMs:model.delay, revision}));
}

main().catch(error => { console.error(error.stack); process.exitCode = 1; }).finally(() => dom.window.close());
