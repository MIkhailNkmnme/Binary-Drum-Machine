'use strict';

// Use the locked rendering dependencies from tools/youtube/romb-center-4096-2026-12-06.
// Run: node tools/youtube/romb-upper-sides-2026-12-06/generate.cjs /path/to/runtime [output-directory]
// Append --film /path/to/ffmpeg to render the RGB24 MOV and its frame manifest.
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync, spawn} = require('node:child_process');
const {createHash} = require('node:crypto');
const {createRequire} = require('node:module');
const {crc32, deflateSync} = require('node:zlib');

const [, , runtime, output = __dirname, mode, ffmpeg = 'ffmpeg'] = process.argv;
if (!runtime) throw new Error('Supply the directory containing the locked rendering dependencies.');
if (mode && mode !== '--film') throw new Error('The optional mode is --film.');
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
  const bounds = fullFieldBounds();
  bounds.bottom = bounds.top + depth;
  const width = bounds.right - bounds.left, height = bounds.bottom - bounds.top;
  syncPalette(getComputedStyle(root));
  const job = {width, height, bounds, x: -bounds.left, y: -bounds.top,
    scale: 1, skipCornerPhases: true, flatSamples: createFlatSamples(width)};
  return target => {
    while (frame < target) advanceFrame();
    if (frame !== target) throw new Error('Cannot move backward in the frame renderer.');
    const pixels = exportFramePixels(job);
    return {width, height, bounds, words: new Uint32Array(pixels.buffer, pixels.byteOffset, width * height)};
  };
}`;
const renderField = new Function(...Object.keys(scope),
  'return (\n' + engine.slice(0, bind) + draw + '\n})());')(...Object.values(scope));

function invertedPhase(source, phaseX, phaseY) {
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
const background = context.getImageData(0, 0, width, height).data;

function place(tile, left, top, words, occupied) {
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

function renderFrame(sourceIndex) {
  const source = renderField(sourceIndex);
  const apex = source.words.subarray(0, source.width).findIndex(pixel => pixel >>> 24);
  if (source.width !== 1023 || source.height !== 512 || apex !== 511) throw new Error('The source geometry changed.');
  const preview = new ImageData(new Uint8ClampedArray(background), width, height);
  const words = new Uint32Array(preview.data.buffer);
  const occupied = new Uint8Array(width * height);
  const top = Math.floor((height - source.height) / 2), mainX = Math.floor((width - source.width) / 2);
  const apexX = mainX + apex;
  const left = invertedPhase(source, 1, 0), right = invertedPhase(source, 0, 1);
  const mainBox = place(source, mainX, top, words, occupied);
  const leftBox = place(left, apexX - gap - left.width, top, words, occupied);
  const rightBox = place(right, apexX + gap + 1, top, words, occupied);
  if (leftBox.white + rightBox.white !== mainBox.white || leftBox.black + rightBox.black !== mainBox.black) {
    throw new Error('The two side phases do not partition the source bits.');
  }
  const layout = {gapAtApex: gap, main: {...mainBox, apex: [apexX, top]},
    left: {...leftBox, phase: left.phase, rotation: 180}, right: {...rightBox, phase: right.phase, rotation: 180}};
  return {preview, occupied, sourceBounds: source.bounds, layout};
}

function digest(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

function writeJson(name, data) {
  fs.writeFileSync(path.join(output, name), JSON.stringify(data, null, 2) + '\n');
}

function writePreview() {
  const {preview, layout, sourceBounds} = renderFrame(scene.frame);
  context.putImageData(preview, 0, 0);
  const png = canvas.toBuffer('image/png'), filename = 'frame-0416.png';
  fs.writeFileSync(path.join(output, filename), png);
  writeJson('verification.json', {frame: scene.frame, engineCommit, sceneFile, sourceBounds,
    image: {filename, width, height, sha256: digest(png)}, layout,
    scale: 1, overlapPixels: 0, fieldBackground: ['#094051', '#0b1620']});
}

function pngChunk(type, bytes) {
  const chunk = Buffer.allocUnsafe(bytes.length + 12);
  chunk.writeUInt32BE(bytes.length, 0);
  chunk.write(type, 4, 'ascii');
  bytes.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, 8 + bytes.length)), 8 + bytes.length);
  return chunk;
}

function rgbPngEncoder(width, height) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2; // PNG truecolor, three channels and no alpha.
  const prefix = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), pngChunk('IHDR', header)]);
  const suffix = pngChunk('IEND', Buffer.alloc(0));
  const stride = width * 3, scanlines = Buffer.alloc((stride + 1) * height);
  return rgb => {
    for (let y = 0; y < height; y++) {
      rgb.copy(scanlines, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
    }
    return Buffer.concat([prefix, pngChunk('IDAT', deflateSync(scanlines, {level: 6})), suffix]);
  };
}

function rgbVariants({preview, occupied}) {
  const pixels = preview.data;
  const normal = Buffer.allocUnsafe(occupied.length * 3), inverse = Buffer.allocUnsafe(normal.length);
  for (let i = 0; i < occupied.length; i++) {
    const change = occupied[i] ? 255 : 0;
    for (let channel = 0; channel < 3; channel++) {
      const color = pixels[4 * i + channel];
      normal[3 * i + channel] = color;
      inverse[3 * i + channel] = color ^ change;
    }
  }
  return [normal, inverse];
}

async function writeFilm() {
  const last = 512, fps = 34, flips = 17;
  const master = path.join(output, 'romb-upper-sides-0001-0512-rgb-lossless.mov');
  const partial = path.join(output, '.rgb-lossless.in-progress.mov');
  const manifest = path.join(output, 'state-manifest.json');
  if ([master, partial, manifest].some(file => fs.existsSync(file))) {
    throw new Error('A master, interrupted master, or manifest already exists. Use a fresh output directory.');
  }
  const encoder = rgbPngEncoder(width, height);
  const muxer = spawn(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-xerror', '-f', 'image2pipe', '-framerate', String(fps),
    '-c:v', 'png', '-i', 'pipe:0', '-map', '0:v:0', '-c:v', 'copy', '-an', '-video_track_timescale', '34000',
    '-movflags', '+faststart', '-f', 'mov', partial], {stdio: ['pipe', 'inherit', 'inherit']});
  const finished = new Promise((resolve, reject) => {
    muxer.once('error', reject);
    muxer.once('close', (code, signal) => code === 0 ? resolve() : reject(new Error('FFmpeg stopped: ' + (signal || code))));
  });
  finished.catch(() => {});
  muxer.stdin.on('error', error => muxer.kill());
  const write = packet => new Promise((resolve, reject) => muxer.stdin.write(packet, error => error ? reject(error) : resolve()));
  const states = [];
  try {
    for (let sourceIndex = 1; sourceIndex <= last; sourceIndex++) {
      const frame = renderFrame(sourceIndex);
      const variants = rgbVariants(frame);
      const packets = variants.map(encoder);
      states.push({sourceIndex, rgbHashes: variants.map(digest), pngBytes: packets.map(packet => packet.length),
        bitPixels: frame.layout.main.white + frame.layout.main.black + frame.layout.left.white + frame.layout.left.black +
          frame.layout.right.white + frame.layout.right.black});
      for (let subframe = 0; subframe < fps; subframe++) {
        const phase = ((sourceIndex - 1) * flips + Math.floor(subframe / 2)) % 2;
        await write(packets[phase]);
      }
      if (sourceIndex === 1 || sourceIndex % 16 === 0) console.log(JSON.stringify({stage: 'master', sourceIndex, last}));
    }
    muxer.stdin.end();
    await finished;
  } catch (error) {
    muxer.kill();
    await finished.catch(() => {});
    throw error;
  }
  fs.renameSync(partial, master);
  writeJson(path.basename(manifest), {engineCommit, sceneFile, frames: last * fps, width, height, fps, seconds: last,
    firstSourceFrame: 1, lastSourceFrame: last, flipsPerSecond: flips, framesPerPhase: 2, states});
}

fs.mkdirSync(output, {recursive: true});
if (mode === '--film') writeFilm().catch(error => {console.error(error);process.exitCode=1;});
else writePreview();
