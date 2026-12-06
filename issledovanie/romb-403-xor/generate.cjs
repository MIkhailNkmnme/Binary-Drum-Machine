'use strict';

// Reuse the locked dependencies from tools/youtube/romb-center-4096-2026-12-06.
// Run: node issledovanie/romb-403-xor/generate.cjs /path/to/runtime [output-directory]
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const {createRequire} = require('node:module');

const [, , runtime, output = __dirname] = process.argv;
if (!runtime) throw new Error('Supply the directory containing the locked rendering dependencies.');
const root = path.resolve(__dirname, '../..');
const dependencies = createRequire(path.resolve(runtime, 'package.json'));
const {JSDOM, VirtualConsole} = dependencies('jsdom');
const {createCanvas, ImageData, Path2D} = dependencies('@napi-rs/canvas');
const scene = JSON.parse(fs.readFileSync(path.join(__dirname, 'scene.json'), 'utf8'));
const engineCommit = execFileSync('git', ['rev-parse', 'a94fae4b'], {cwd: root, encoding: 'utf8'}).trim();
const readSource = file => execFileSync('git', ['show', engineCommit + ':' + file],
  {cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024});
const localSource = file => readSource('mayatnik/' + file);

function loadModule(file) {
  const module = {exports: {}};
  new Function('module', 'exports', localSource(file))(module, module.exports);
  return module.exports;
}

const html = localSource('romb.html');
const cssColors = Object.fromEntries(Array.from(html.matchAll(/(--romb-[\w-]+):\s*(#[0-9a-f]{6})/gi),
  ([, name, value]) => [name, value]));
const {window} = new JSDOM(html, {url: 'https://1001100.online/mayatnik/romb.html', virtualConsole: new VirtualConsole()});
const {document} = window;
const canvases = new WeakMap();
window.HTMLCanvasElement.prototype.getContext = function (kind) {
  if (kind !== '2d') return null;
  if (!canvases.has(this)) canvases.set(this, createCanvas(this.width, this.height));
  return canvases.get(this).getContext(kind);
};
new Function('window', 'document', readSource('_js/zerkalius-watermark.js'))(window, document);
window.MayatnikCellArea = loadModule('mayatnik-cell-area.js');
for (const file of ['mayatnik-rhomb-color-presets.js', 'mayatnik-rhomb-area-fill.js', 'mayatnik-rhomb-pattern-colors.js',
  'mayatnik-rhomb-corner-phases.js', 'mayatnik-rhomb-triangle-pair.js', 'mayatnik-rhomb-four-pendulums.js']) {
  new Function('window', localSource(file))(window);
}

const noop = () => {};
const scope = {
  window, document, scene, ImageData, Path2D, URLSearchParams, URL,
  MAYATNIK: loadModule('mayatnik-core.js'), MayatnikEdgeFlow: loadModule('mayatnik-edge-flow.js'),
  location: window.location, localStorage: window.localStorage, sessionStorage: window.sessionStorage,
  getComputedStyle: element => ({getPropertyValue: name => element.style.getPropertyValue(name) || cssColors[name] || ''}),
  devicePixelRatio: 1, requestAnimationFrame: () => 0, cancelAnimationFrame: noop, addEventListener: noop,
  ResizeObserver: class {observe() {} disconnect() {}}, innerWidth: 2048, innerHeight: 1080, scrollY: 0,
};

// Read the exact source samples sent to the production corner-phase compositor.
const cornerPhases = window.MayatnikRhombCornerPhases;
const compose = cornerPhases.compose;
let captured;
cornerPhases.compose = function (out, width, height, source, sourceWidth, sourceHeight, originX, originY, mode, blend) {
  captured = {width, height, source, sourceWidth, sourceHeight, originX, originY, mode, blend};
  return compose(...arguments);
};

const engine = localSource('mayatnik-rhomb-pendulum.js');
const bind = engine.indexOf('  const {zoomTo, zoomBy} = bindViewport(canvas');
if (bind < 0) throw new Error('Cannot locate viewport setup in the pinned engine.');
const draw = `{
  stop = fit = fitCoin = syncTransport = syncEdgeButtons = announcePosition = redraw = configureCycle = save = () => {};
  restore(scene.settings);
  reset({...scene, frame: 0, routes: scene.routes.map(entries => new Map(entries))}, scene.version === 1);
  while (frame < scene.frame) advanceFrame();
  const bounds = fullFieldBounds();
  const tileWidth = Math.ceil((bounds.right - bounds.left) / 2);
  const tileHeight = Math.ceil((bounds.bottom - bounds.top) / 2);
  const width = 3 * tileWidth + 4, height = 2 * tileHeight;
  syncPalette(getComputedStyle(root));
  const pixels = exportFramePixels({width, height, bounds, x: -bounds.left, y: -bounds.top,
    scale: 1, flatSamples: createFlatSamples(width)});
  return {pixels, frame, bounds, field: [field.W, field.H], tileWidth, tileHeight};
}`;
const frame = new Function(...Object.keys(scope),
  'return (\n' + engine.slice(0, bind) + draw + '\n})());')(...Object.values(scope));
if (!captured || captured.mode !== 'rhombs' || captured.blend?.mode !== 'xor') {
  throw new Error('The saved scene did not produce an XOR composition of corner rhombs.');
}

const {width, height, source, sourceWidth, sourceHeight, originX, originY, blend} = captured;
const {tileWidth, tileHeight} = frame;
const montageWidth = 2 * tileWidth;
const montageHeight = 2 * tileHeight;
const montage = new Uint32Array(montageWidth * montageHeight).fill(0xff16110e);
const byPhase = {};
for (let phaseY = 0; phaseY < 2; phaseY++) for (let phaseX = 0; phaseX < 2; phaseX++) {
  const dx = ((phaseX - originX) % 2 + 2) % 2;
  const dy = ((phaseY - originY) % 2 + 2) % 2;
  const sampleWidth = Math.ceil((sourceWidth - dx) / 2);
  const sampleHeight = Math.ceil((sourceHeight - dy) / 2);
  const counts = {size: [sampleWidth, sampleHeight], zeros: 0, ones: 0, empty: 0};
  for (let y = 0; y < sampleHeight; y++) for (let x = 0; x < sampleWidth; x++) {
    const index = (dy + 2 * y) * sourceWidth + dx + 2 * x;
    const sample = blend.bits[index];
    if (sample === 0) counts.zeros++;
    else if (sample === 1) counts.ones++;
    else counts.empty++;
    montage[(phaseY * tileHeight + y) * montageWidth + phaseX * tileWidth + x] = source[index] || 0xff16110e;
  }
  byPhase['phase' + phaseX + phaseY] = counts;
}

const words = new Uint32Array(frame.pixels.buffer, frame.pixels.byteOffset, width * height);
const tileStride = tileWidth + 2;
const background = words[0];
let differentCenterRight = 0, visibleLeft = 0, visibleRight = 0;
for (let y = 0; y < height; y++) for (let x = 0; x < tileWidth; x++) {
  const left = words[y * width + x];
  const center = words[y * width + tileStride + x];
  const right = words[y * width + tileStride * 2 + x];
  visibleLeft += Number(left !== background);
  visibleRight += Number(right !== background);
  differentCenterRight += Number(center !== right);
}

fs.mkdirSync(output, {recursive: true});
function writePng(file, words, width, height) {
  const rgba = new Uint8ClampedArray(words.buffer, words.byteOffset, words.byteLength);
  const canvas = createCanvas(width, height);
  canvas.getContext('2d').putImageData(new ImageData(rgba, width, height), 0, 0);
  const png = canvas.toBuffer('image/png');
  fs.writeFileSync(path.join(output, file), png);
  return {width, height, sha256: createHash('sha256').update(png).digest('hex')};
}

const images = {
  'source-field.png': writePng('source-field.png', source, sourceWidth, sourceHeight),
  'phases.png': writePng('phases.png', montage, montageWidth, montageHeight),
  'rhombs.png': writePng('rhombs.png', words, width, height),
};
const result = {
  engineCommit, frame: frame.frame, field: frame.field, sourceBounds: frame.bounds, byPhase,
  comparison: {tileSize: [tileWidth, height], comparedPixels: tileWidth * height,
    differentCenterRight, visibleLeft, visibleRight, columnOffsets: [0, tileStride, 2 * tileStride]},
  images,
};
fs.writeFileSync(path.join(output, 'verification.json'), JSON.stringify(result, null, 2) + '\n');
