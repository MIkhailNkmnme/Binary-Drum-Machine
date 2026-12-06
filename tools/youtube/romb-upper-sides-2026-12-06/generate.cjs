'use strict';

// Use the locked rendering dependencies from tools/youtube/romb-center-4096-2026-12-06.
// Run: node tools/youtube/romb-upper-sides-2026-12-06/generate.cjs /path/to/runtime [output-directory]
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const {createRequire} = require('node:module');

const [, , runtime, output = __dirname] = process.argv;
if (!runtime) throw new Error('Supply the directory containing the locked rendering dependencies.');
const root = path.resolve(__dirname, '../../..');
const sceneFile = 'issledovanie/romb-403-xor/scene.json';
const scene = {...JSON.parse(fs.readFileSync(path.join(root, sceneFile), 'utf8')), frame: 416};
const deps = createRequire(path.resolve(runtime, 'package.json'));
const {JSDOM, VirtualConsole} = deps('jsdom');
const {createCanvas, ImageData, Path2D} = deps('@napi-rs/canvas');
const engineCommit = execFileSync('git', ['rev-parse', 'a94fae4b'], {cwd: root, encoding: 'utf8'}).trim();
const readSource = file => execFileSync('git', ['show', engineCommit + ':' + file],
  {cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024});
const mayatnikSource = file => readSource('mayatnik/' + file);

function moduleExports(file) {
  const module = {exports: {}};
  new Function('module', 'exports', mayatnikSource(file))(module, module.exports);
  return module.exports;
}

const html = mayatnikSource('romb.html');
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
window.MayatnikCellArea = moduleExports('mayatnik-cell-area.js');
for (const file of ['mayatnik-rhomb-color-presets.js', 'mayatnik-rhomb-area-fill.js', 'mayatnik-rhomb-pattern-colors.js',
  'mayatnik-rhomb-triangle-pair.js', 'mayatnik-rhomb-four-pendulums.js']) {
  new Function('window', mayatnikSource(file))(window);
}

const noop = () => {};
const scope = {
  window, document, scene, ImageData, Path2D, URLSearchParams, URL,
  MAYATNIK: moduleExports('mayatnik-core.js'), MayatnikEdgeFlow: moduleExports('mayatnik-edge-flow.js'),
  location: window.location, localStorage: window.localStorage, sessionStorage: window.sessionStorage,
  getComputedStyle: element => ({getPropertyValue: name => element.style.getPropertyValue(name) || cssColors[name] || ''}),
  devicePixelRatio: 1, requestAnimationFrame: () => 0, cancelAnimationFrame: noop, addEventListener: noop,
  ResizeObserver: class {observe() {} disconnect() {}}, innerWidth: 2048, innerHeight: 1080, scrollY: 0,
};
const engine = mayatnikSource('mayatnik-rhomb-pendulum.js');
const bind = engine.indexOf('  const {zoomTo, zoomBy} = bindViewport(canvas');
if (bind < 0) throw new Error('Cannot locate viewport setup in the pinned engine.');
const draw = `{
  stop = fit = fitCoin = syncTransport = syncEdgeButtons = announcePosition = redraw = configureCycle = save = () => {};
  restore(scene.settings);
  reset({...scene, frame: 0, routes: scene.routes.map(entries => new Map(entries))}, scene.version === 1);
  while (frame < scene.frame) advanceFrame();
  const bounds = fullFieldBounds();
  bounds.bottom = bounds.top + depth;
  const width = bounds.right - bounds.left, height = bounds.bottom - bounds.top;
  syncPalette(getComputedStyle(root));
  const pixels = exportFramePixels({width, height, bounds, x: -bounds.left, y: -bounds.top,
    scale: 1, skipCornerPhases: true, flatSamples: createFlatSamples(width)});
  return {width, height, pixels, bounds};
}`;
const source = new Function(...Object.keys(scope),
  'return (\n' + engine.slice(0, bind) + draw + '\n})());')(...Object.values(scope));
source.words = new Uint32Array(source.pixels.buffer, source.pixels.byteOffset, source.width * source.height);
const apex = source.words.subarray(0, source.width).findIndex(pixel => pixel >>> 24);
if (source.width !== 1023 || source.height !== 512 || apex !== 511) throw new Error('The source geometry changed.');

function invertedPhase(phaseX, phaseY) {
  const width = Math.ceil((source.width - phaseX) / 2), height = Math.ceil((source.height - phaseY) / 2);
  const words = new Uint32Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const sy = 2 * (height - 1 - y) + phaseY, sx = 2 * (width - 1 - x) + phaseX;
    words[y * width + x] = source.words[sy * source.width + sx];
  }
  return {width, height, words, phase: [phaseX, phaseY]};
}

const width = 1080, height = 576, gap = 1;
const canvas = createCanvas(width, height), context = canvas.getContext('2d');
context.save();
context.translate(width / 2, height / 2);
context.scale(width / 2, height / 2);
const gradient = context.createRadialGradient(0, 0, 0, 0, 0, Math.SQRT2);
gradient.addColorStop(0, '#094051');
gradient.addColorStop(.9, '#0b1620');
context.fillStyle = gradient;
context.fillRect(-1, -1, 2, 2);
context.restore();
const preview = context.getImageData(0, 0, width, height);
const words = new Uint32Array(preview.data.buffer);
const occupied = new Uint8Array(width * height);

function place(tile, left, top) {
  let white = 0, black = 0;
  for (let y = 0; y < tile.height; y++) for (let x = 0; x < tile.width; x++) {
    const pixel = tile.words[y * tile.width + x];
    if (!(pixel >>> 24)) continue;
    const i = (top + y) * width + left + x;
    if (occupied[i]) throw new Error('Two source bits overlap in the preview.');
    occupied[i] = 1;
    words[i] = pixel;
    if (pixel === 0xffffffff) white++;
    else if (pixel === 0xff000000) black++;
    else throw new Error('An unexpected bit color was found.');
  }
  return {left, top, width: tile.width, height: tile.height, white, black};
}

const top = Math.floor((height - source.height) / 2), mainX = Math.floor((width - source.width) / 2);
const apexX = mainX + apex;
const left = invertedPhase(1, 0), right = invertedPhase(0, 1);
const mainBox = place(source, mainX, top);
const leftBox = place(left, apexX - gap - left.width, top);
const rightBox = place(right, apexX + gap + 1, top);
if (leftBox.white + rightBox.white !== mainBox.white || leftBox.black + rightBox.black !== mainBox.black) {
  throw new Error('The two side phases do not partition the source bits.');
}
context.putImageData(preview, 0, 0);
const png = canvas.toBuffer('image/png'), filename = 'frame-0416.png';
const sha256 = createHash('sha256').update(png).digest('hex');
fs.mkdirSync(output, {recursive: true});
fs.writeFileSync(path.join(output, filename), png);
fs.writeFileSync(path.join(output, 'verification.json'), JSON.stringify({
  frame: scene.frame, engineCommit, sceneFile, sourceBounds: source.bounds,
  image: {filename, width, height, sha256},
  layout: {gapAtApex: gap, main: {...mainBox, apex: [apexX, top]},
    left: {...leftBox, phase: left.phase, rotation: 180}, right: {...rightBox, phase: right.phase, rotation: 180}},
  scale: 1, overlapPixels: 0, fieldBackground: ['#094051', '#0b1620'],
}, null, 2) + '\n');
