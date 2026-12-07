'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {execFileSync, spawn} = require('node:child_process');
const {createRequire} = require('node:module');
const {once} = require('node:events');
const {createHash} = require('node:crypto');

const [, , runtime, outputDirectory, mode = 'probe', argument, color = 'gold', variant] = process.argv;
if (!runtime || !outputDirectory || !['preview', 'probe', 'film', 'study', 'compare'].includes(mode)) {
  throw Error('Usage: node render.cjs RUNTIME OUTPUT preview [FRAME] [gold|cold] | probe | study [LAST] [gold|cold] | film [FFMPEG] [gold|cold] [single|wide|color] | compare [LAST]');
}
if (!['gold', 'cold'].includes(color)) throw Error('Use the gold or cold background.');
const colored = variant === 'color';
const wide = variant === 'wide' || variant === 'wide-double';
const singleSeam = colored || variant === 'wide' || variant === 'single';
const ffmpeg = mode === 'film' ? argument || 'ffmpeg' : 'ffmpeg';
const lowerPrefixFrames = colored && mode === 'film' ? Number(process.env.BITNOKOL_LOWER_PREFIX_FRAMES ?? 0) : 0;
if (!Number.isSafeInteger(lowerPrefixFrames) || lowerPrefixFrames < 0 || lowerPrefixFrames >= 2048) {
  throw Error('The recovered lower prefix must contain between 0 and 2047 frames.');
}
const previewFrame = mode === 'preview' && argument !== undefined ? Number(argument) : 1;
const studyEnd = ['study', 'compare'].includes(mode) && argument !== undefined ? Number(argument) : 4098;
if (!Number.isSafeInteger(previewFrame) || previewFrame < 1 || previewFrame > 2048) {
  throw Error('Preview frame must be between 1 and 2048.');
}
if (!Number.isSafeInteger(studyEnd) || studyEnd < 1 || studyEnd > 4098) throw Error('Study limit must be 1–4098.');
const output = path.resolve(outputDirectory);
fs.mkdirSync(output, {recursive:true});
const root = path.resolve(__dirname, '../..');
// Optional release inputs; historical invocations keep their original defaults.
const sceneOverride = process.env.BITNOKOL_SCENE ? path.resolve(process.env.BITNOKOL_SCENE) : null;
function readScene(single) {
  return JSON.parse(fs.readFileSync(path.join(__dirname, single ? 'control/scene.json' : 'scene.json'), 'utf8'));
}
const scene = sceneOverride ? JSON.parse(fs.readFileSync(sceneOverride, 'utf8')) : colored ? JSON.parse(fs.readFileSync(path.join(__dirname, 'color/scene.json'), 'utf8')) : wide
  ? JSON.parse(fs.readFileSync(path.join(__dirname, singleSeam ? 'wide/scene.json' : 'scene-2n.json'), 'utf8'))
  : readScene(singleSeam);
const engineCommit = process.env.BITNOKOL_ENGINE_COMMIT || '55e04ee590524c9c45e94186dfef80f064ba6498';
if (!/^[0-9a-f]{40}$/i.test(engineCommit)) throw Error('Use a full pinned engine commit.');
const read = name => execFileSync('git', ['show', engineCommit + ':' + name],
  {cwd:root, encoding:'utf8', maxBuffer:16 * 1024 * 1024});
const deps = createRequire(path.resolve(runtime, 'package.json'));
const {JSDOM, VirtualConsole} = deps('jsdom');
const {createCanvas, ImageData, Path2D} = deps('@napi-rs/canvas');

function readModule(name) {
  const file = 'mayatnik/' + name;
  const module = {exports:{}};
  new Function('module', 'exports', 'require', read(file))(module, module.exports, createRequire(path.join(root, file)));
  return module.exports;
}

const html = read('mayatnik/romb.html');
const cssColors = Object.fromEntries(Array.from(html.matchAll(/(--romb-[\w-]+):\s*(#[0-9a-f]{6})/gi), ([, k, v]) => [k, v]));
const {window} = new JSDOM(html, {url:'https://1001100.online/mayatnik/romb.html', virtualConsole:new VirtualConsole()});
const {document} = window;
const surfaces = new WeakMap();
window.HTMLCanvasElement.prototype.getContext = function(kind) {
  if (kind !== '2d') return null;
  let canvas = surfaces.get(this);
  if (!canvas) {
    canvas = createCanvas(this.width, this.height);
    surfaces.set(this, canvas);
  }
  return canvas.getContext(kind);
};
new Function('window', 'document', read('_js/zerkalius-watermark.js'))(window, document);
window.MayatnikCellArea = readModule('mayatnik-cell-area.js');
if (colored) window.MayatnikFillPalette = readModule('mayatnik-fill-palette.js');
for (const name of ['mayatnik-rhomb-color-presets.js', 'mayatnik-rhomb-area-fill.js',
  'mayatnik-rhomb-pattern-colors.js', 'mayatnik-rhomb-corner-phases.js',
  'mayatnik-rhomb-triangle-pair.js', 'mayatnik-rhomb-four-pendulums.js']) {
  new Function('window', read('mayatnik/' + name))(window);
}
const noop = () => {};
const scope = {
  window, document, scene, colored, ImageData, Path2D, URL, URLSearchParams,
  MAYATNIK:readModule('mayatnik-core.js'), MayatnikEdgeFlow:readModule('mayatnik-edge-flow.js'),
  location:window.location, localStorage:window.localStorage, sessionStorage:window.sessionStorage,
  getComputedStyle:element => ({getPropertyValue:name => element.style.getPropertyValue(name) || cssColors[name] || ''}),
  devicePixelRatio:1, requestAnimationFrame:() => 0, cancelAnimationFrame:noop, addEventListener:noop,
  ResizeObserver:class {observe() {} disconnect() {}}, innerWidth:4096, innerHeight:2048, scrollY:0
};
const engine = read('mayatnik/mayatnik-rhomb-pendulum.js');
const boundary = engine.indexOf('  const {zoomTo, zoomBy} = bindViewport(canvas');
if (boundary < 0) throw Error('Missing render boundary in the pinned engine.');
const buildModel = new Function(...Object.keys(scope), 'return (\n' + engine.slice(0, boundary) + `
{
  stop = fit = fitCoin = syncTransport = syncEdgeButtons = announcePosition = redraw = configureCycle = save = () => {};
  scene.settings.sequenceSearch.enabled = false;
  restore(scene.settings);
  reset({...scene, frame:0, routes:scene.routes.map(entries => new Map(entries))}, scene.version === 1);
  if (!isHorizontal() || horizontalMode() !== "inward" || isVertical() || upperTriangleOnly() ||
      options.buildMode !== "xor" || !options.lowerPairXor ||
      options.square || options.wrap || options.joinLeft || options.joinRight || splitAxis("x") || usesVertexSides()) {
    throw Error("The scene is not a pair of complete inward-moving XOR rhombs.");
  }
  const bounds = fullFieldBounds();
  const width = bounds.right - bounds.left;
  const height = bounds.bottom - bounds.top;
  syncPalette(getComputedStyle(root));
  function raster(top, bottom, left = bounds.left, right = bounds.right) {
    const width = right - left;
    const crop = {left, right, top, bottom};
    return exportFramePixels({width, height:bottom-top, x:-crop.left, y:-crop.top, scale:1,
      bounds:crop, marks:colored ? livePatternMarks() : undefined, flatSamples:createFlatSamples(width)});
  }
  return {bounds, width, height, depth, settings:currentSettings(), frameAt(target) {
    while (frame < target) advanceFrame();
    if (frame !== target) throw Error("Frames must be advanced in order.");
    return {frame, branches:branches.map(({column,direction}) => ({column,direction})).reverse(),
      raster, upper:() => raster(0, depth), lower:() => raster(depth, height), full:() => raster(0, height),
      bits:field.val};
  }};
}
})());`);
const model = buildModel(...Object.values(scope));
fs.writeFileSync(path.join(output, 'scene-used.json'), JSON.stringify(scene, null, 2) + '\n');
const provenance = {
  engineCommit, sceneSource:sceneOverride ? path.relative(root, sceneOverride).replaceAll('\\', '/') : null,
  sceneSha256:createHash('sha256').update(JSON.stringify(scene)).digest('hex'),
  rendererSha256:createHash('sha256').update(fs.readFileSync(__filename)).digest('hex'),
  areaFillSha256:createHash('sha256').update(read('mayatnik/mayatnik-rhomb-area-fill.js')).digest('hex'),
  effectiveSettings:model.settings, nodeVersion:process.version,
  runtime:{jsdom:deps('jsdom/package.json').version, canvas:deps('@napi-rs/canvas/package.json').version}
};
fs.writeFileSync(path.join(output, 'render-provenance.json'), JSON.stringify(provenance, null, 2) + '\n');

const width = model.width + model.width % 2;
const height = model.depth + 112;
const fps = 12;
const cream = '#f3ece1';
const light = color === 'cold'
  ? {stops:['#19334b','#102339','#050e1a','#000000'], accent:'#80abc9', footer:'#070d15'}
  : {stops:['#3b2915','#26190d','#100a05','#000000'], accent:'#b68c4f', footer:'#0c0905'};
const outputCanvas = createCanvas(width, height);
const ctx = outputCanvas.getContext('2d');
const inputCanvas = createCanvas(model.width, model.height);
const inputContext = inputCanvas.getContext('2d');

function writeJson(filename, value) {
  fs.writeFileSync(path.join(output, filename), JSON.stringify(value, null, 2) + '\n');
}
function writePng(filename, canvas = outputCanvas) {
  fs.writeFileSync(path.join(output, filename), canvas.toBuffer('image/png'));
}
function rasterImage(pixels, rows) {
  inputContext.putImageData(new ImageData(pixels, model.width, rows), 0, 0);
}
function paintBack(context = ctx, pictureHeight = model.depth) {
  const centerX = width / 2;
  const centerY = pictureHeight / 2;
  const shadow = context.createRadialGradient(centerX, centerY, 0, centerX, centerY, width * .48);
  [0, .3, .68, 1].forEach((offset, index) => shadow.addColorStop(offset, light.stops[index]));
  context.fillStyle = shadow;
  context.fillRect(0, 0, width, pictureHeight);
}
function footer(title, line) {
  ctx.fillStyle = light.footer;
  ctx.fillRect(0, model.depth, width, height - model.depth);
  ctx.fillStyle = light.accent;
  ctx.fillRect(0, model.depth, width, 3);
  ctx.fillStyle = cream;
  ctx.font = '600 42px DejaVu Sans';
  ctx.fillText(title, 46, model.depth + 71);
  ctx.textAlign = 'right';
  ctx.fillText(line, width - 46, model.depth + 71);
  ctx.textAlign = 'left';
}
function fullFrame(state) {
  paintBack();
  rasterImage(state.full(), model.height);
  const scale = model.depth / model.height;
  const imageWidth = Math.round(model.width * scale);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(inputCanvas, 0, 0, model.width, model.height, Math.floor((width-imageWidth)/2), 0, imageWidth, model.depth);
  footer((colored ? 'XOR-бинокль · цвет' : 'XOR-бинокль ЧБ') + ' · всё поле', 'Кадр ' + state.frame);
}
function halfFrame(state, half) {
  paintBack();
  const rows = half === 'upper' ? model.depth : model.height - model.depth;
  rasterImage(state[half](), rows);
  ctx.drawImage(inputCanvas, 0, 0, model.width, rows, 0, 0, model.width, rows);
  const title = half === 'upper' ? 'Верх · 1024–2048' : state.frame <= 1024 ? 'Низ · 1–1024' : 'Низ · 1025–2048';
  footer(title, 'Кадр ' + state.frame);
}
function countBits(bits) {
  const counts = [0, 0, 0];
  for (const bit of bits) counts[bit + 1]++;
  return {empty:counts[0], zero:counts[1], one:counts[2]};
}
const stills = new Set([1, 2, 3, 32, 512, 1024, 1025, 1026, 2048]);
if (colored) for (const frame of [256, 513, scene.frame]) stills.add(frame);
const timeline = [];
function capture(state) {
  timeline.push({frame:state.frame, branches:state.branches, bits:countBits(state.bits),
    sha256:createHash('sha256').update(state.bits).digest('hex')});
}
function report() {
  writeJson('field-data.json', {engineCommit, provenance, startFrameInLink:scene.frame, bounds:model.bounds, depth:model.depth,
    media:{width:filmWidth, height:filmHeight, fps, upper:[1024,2048], lower:[1,2048]}, timeline});
}

function studyLower(state) {
  const {width: stride, depth} = model;
  const left = depth, right = stride - depth;
  const rows = new Uint32Array(model.height - depth);
  const columns = new Uint32Array(stride);
  let leftOnes = 0, rightOnes = 0, insideOnes = 0, mirrorMismatches = 0;
  let minOne = stride, maxOne = -1;
  let insideEmpty = 0;
  const estimatedDyadicPeriods = [1,2,4,8,16,32,64,128,256,512,1024];
  const rowPeriods = Object.fromEntries(estimatedDyadicPeriods.map(period => [period, 0]));
  for (let r = 0; r < rows.length; r++) {
    const start = (depth + r) * stride;
    for (let x = 0; x < stride; x++) {
      const bit = state.bits[start + x];
      if (x >= left && x < right && bit < 0) insideEmpty++;
      if (bit === 1) {
        rows[r]++;
        columns[x]++;
        minOne = Math.min(minOne, x);
        maxOne = Math.max(maxOne, x);
        if (x < left) leftOnes++;
        else if (x >= right) rightOnes++;
        else insideOnes++;
      }
      if (x < (stride >> 1) && bit !== state.bits[start + stride - 1 - x]) mirrorMismatches++;
    }
    for (const period of estimatedDyadicPeriods) {
      let x = left;
      for (; x + period < right && state.bits[start + x] === state.bits[start + x + period]; x++);
      if (x + period === right) rowPeriods[period]++;
    }
  }
  return {frame:state.frame, left, right, leftOnes, insideOnes, rightOnes, mirrorMismatches,
    minOne, maxOne, insideEmpty, rowPeriods, rows:[...rows], columns:[...columns]};
}

// Draw the same native center window directly for the one-row variant.
const filmCellWidth = model.width - 2 * model.depth;
const filmWidth = singleSeam ? filmCellWidth + filmCellWidth % 2 : width;
const filmHeight = singleSeam ? model.depth : height;
if (singleSeam && (model.width !== 4 * model.depth - Number(!wide) || model.height !== 2 * model.depth - 1)) {
  throw Error('The native crop requires the expected field width and one seam row.');
}
const filmCanvas = singleSeam ? createCanvas(filmWidth, filmHeight) : outputCanvas;
const filmContext = filmCanvas.getContext('2d');
const filmRaster = singleSeam ? createCanvas(filmCellWidth, filmHeight) : inputCanvas;
const filmRasterContext = filmRaster.getContext('2d');
const sampleHashes = {};

function nativeHalf(state, half) {
  const top = half === 'upper' ? 0 : model.depth;
  const bottom = half === 'upper' ? model.depth : model.height;
  const left = model.depth;
  const rows = bottom - top;
  filmContext.save();
  filmContext.translate(-left, 0);
  paintBack(filmContext);
  filmContext.restore();
  const pixels = state.raster(top, bottom, left, left + filmCellWidth);
  filmRasterContext.putImageData(new ImageData(pixels, filmCellWidth, rows), 0, 0);
  filmContext.drawImage(filmRaster, 0, 0, filmCellWidth, rows, 0, 0, filmCellWidth, rows);
  filmContext.fillStyle = '#000';
  filmContext.fillRect(filmCellWidth, 0, filmWidth - filmCellWidth, filmHeight);
  filmContext.fillRect(0, rows, filmWidth, filmHeight - rows);
}

function rawRgbHash(rgba) {
  const rgb = Buffer.allocUnsafe(rgba.length / 4 * 3);
  for (let p = 0, i = 0; p < rgba.length; p += 4) {
    rgb[i++] = rgba[p];
    rgb[i++] = rgba[p + 1];
    rgb[i++] = rgba[p + 2];
  }
  return createHash('sha256').update(rgb).digest('hex');
}

const ffmpegArgs = ['-hide_banner','-loglevel','error','-n','-f','rawvideo','-pixel_format','rgba',
  '-video_size',filmWidth + 'x' + filmHeight,'-framerate',String(fps),'-i','pipe:0',
  '-an','-c:v','png','-pix_fmt','rgb24','-compression_level',singleSeam ? '3' : '2','-threads','2','-movflags','+faststart'];
function encoder(filename) {
  const process = spawn(ffmpeg, [...ffmpegArgs, path.join(output, filename)], {stdio:['pipe','ignore','inherit'], windowsHide:true});
  const completed = once(process, 'close').then(([code]) => {
    if (code !== 0) throw Error(filename + ' exited with code ' + code);
  });
  completed.catch(noop);
  return {async frame(sample) {
    const bytes = Buffer.from(filmContext.getImageData(0, 0, filmWidth, filmHeight).data.buffer);
    if (sample) sampleHashes[sample] = rawRgbHash(bytes);
    await new Promise((resolve, reject) => process.stdin.write(bytes, error => error ? reject(error) : resolve()));
  }, async finish() {
    process.stdin.end();
    await completed;
  }, abort() {process.kill();}};
}

function compareSeams() {
  const first = readScene(false), second = readScene(true);
  const keys = new Set([...Object.keys(first.settings), ...Object.keys(second.settings)]);
  const differences = [...keys].filter(key =>
    JSON.stringify(first.settings[key]) !== JSON.stringify(second.settings[key]));
  if (differences.length !== 1 || differences[0] !== 'singleMiddleRow') {
    throw Error('The two scenes must differ only in seam size.');
  }
  const a = singleSeam ? buildModel(...Object.values({...scope, scene:first})) : model;
  const b = singleSeam ? model : buildModel(...Object.values({...scope, scene:second}));
  const stride = a.width, split = stride * a.depth;
  if (b.width !== stride || a.height - b.height !== 1 || a.depth !== b.depth) {
    throw Error('Unexpected geometry in the seam comparison.');
  }
  const results = [];
  const probes = new Set([1, 2, 32, 200, 511, 512, 1023, 1024, 1025, 1026, studyEnd]);
  for (let frame = 1; frame <= studyEnd; frame++) {
    const oldState = a.frameAt(frame), newState = b.frameAt(frame);
    if (!probes.has(frame)) continue;
    const oldBits = Buffer.from(oldState.bits.buffer, oldState.bits.byteOffset, oldState.bits.byteLength);
    const newBits = Buffer.from(newState.bits.buffer, newState.bits.byteOffset, newState.bits.byteLength);
    const upperIdentical = oldBits.subarray(0, split).equals(newBits.subarray(0, split));
    const shiftedLowerIdentical = oldBits.subarray(split + stride).equals(newBits.subarray(split));
    const sameCoordinates = oldBits.subarray(split, oldBits.length - stride);
    let lowerDifferencesAtSameCoordinates = 0;
    for (let i = 0, pos = split; i < sameCoordinates.length; i++, pos++) {
      if (sameCoordinates[i] !== newBits[pos]) lowerDifferencesAtSameCoordinates++;
    }
    results.push({frame, upperIdentical, shiftedLowerIdentical, lowerDifferencesAtSameCoordinates,
      sameBranches:JSON.stringify(oldState.branches) === JSON.stringify(newState.branches)});
    console.log('Compared', frame, '/', studyEnd);
    writeJson('seam-comparison.json', {engineCommit, differences,
      dimensions:{double:[stride, a.height], single:[stride, b.height]},
      removedRow:a.depth, compared:results});
  }
}

async function render() {
  if (mode === 'compare') {
    compareSeams();
    return;
  }
  if (mode === 'study') {
    const probes = new Set([1,2,3,200,511,512,513,1022,1023,1024,1025,1026,2047,2048,2049,2050,4096,4097,4098]);
    const lower = [];
    const seen = new Map(), repeats = [];
    for (let frame = 1; frame <= studyEnd; frame++) {
      const state = model.frameAt(frame);
      const hash = createHash('sha256').update(state.bits).digest('hex');
      if (seen.has(hash)) repeats.push([seen.get(hash), frame]);
      else seen.set(hash, frame);
      if (probes.has(frame)) {
        capture(state);
        if (frame <= 2048) lower.push(studyLower(state));
        if ([1023,1024,1025,1026,2048].includes(frame)) {
          if (singleSeam) nativeHalf(state, 'lower');
          else halfFrame(state, 'lower');
          writePng('lower-' + frame + '.png', singleSeam ? filmCanvas : outputCanvas);
        }
      }
      if ((frame % 256) === 0 || frame === studyEnd) {
        report();
        writeJson('period-study.json', {lower, scanned:[1,frame], hash:'SHA-256 of the entire Int8 field', repeats});
        console.log('Studied', frame, '/', studyEnd);
      }
    }
    return;
  }
  if (mode === 'preview') {
    const state = model.frameAt(previewFrame);
    const native = createCanvas(width, model.height);
    const context = native.getContext('2d');
    paintBack(context, model.height);
    rasterImage(state.full(), model.height);
    context.drawImage(inputCanvas, 0, 0);
    const suffix = color === 'cold' ? '-cold-' : '-';
    writePng('preview-full' + suffix + previewFrame + '.png', native);
    halfFrame(state, 'lower');
    writePng('preview-lower' + suffix + previewFrame + '.png');
    capture(state);
    report();
    return;
  }
  if (mode === 'probe') {
    for (const frame of [...stills].sort((a, b) => a - b)) {
      const state = model.frameAt(frame);
      capture(state);
      fullFrame(state);
      writePng('full-' + frame + '.png');
      if ([1,1024,2048].includes(frame)) {
        for (const half of ['upper', 'lower']) {
          halfFrame(state, half);
          writePng(half + '-' + frame + '.png');
        }
      }
      console.log(frame, state.branches.map(branch => branch.column).join(' '));
    }
    report();
    return;
  }
  const audioFeatures = colored ? {lower:[], upper:[]} : null;
  const sample = colored ? require('./color/bit-features.cjs')(model.width, model.depth) : null;
  const lower = encoder(lowerPrefixFrames ? 'lower-tail.mov' : 'lower-0001-2048.mov');
  const upper = encoder('upper-1024-2048.mov');
  try {
    for (let frame = 1; frame <= 2048; frame++) {
      const state = model.frameAt(frame);
      if (sample) {
        audioFeatures.lower.push(sample.lower(state.bits));
        if (frame >= 1024) audioFeatures.upper.push(sample.upper(state.bits));
      }
      if (stills.has(frame)) {
        capture(state);
        fullFrame(state);
        writePng('full-' + frame + '.png');
      }
      const sampleLower = singleSeam && [200,1024,2048].includes(frame) ? 'lower-' + frame : undefined;
      const saveLower = singleSeam && ([1023,1024,1025,1026].includes(frame) || (colored && [512, scene.frame].includes(frame)));
      if (frame > lowerPrefixFrames || sampleLower || saveLower) {
        if (singleSeam) nativeHalf(state, 'lower');
        else halfFrame(state, 'lower');
        if (saveLower) writePng('lower-center-' + frame + '.png', filmCanvas);
        if (frame > lowerPrefixFrames) await lower.frame(sampleLower);
        else if (sampleLower) {
          sampleHashes[sampleLower] = rawRgbHash(filmContext.getImageData(0, 0, filmWidth, filmHeight).data);
        }
      }
      if (frame >= 1024) {
        if (singleSeam) nativeHalf(state, 'upper');
        else halfFrame(state, 'upper');
        if (singleSeam && frame === 1024) writePng('upper-center-1024.png', filmCanvas);
        await upper.frame(singleSeam && [1024,2048].includes(frame) ? 'upper-' + frame : undefined);
      }
      if (frame % 128 === 0) console.log('Rendered', frame, '/', 2048);
    }
    await Promise.all([lower.finish(), upper.finish()]);
    if (audioFeatures) writeJson('bit-features.json', {fpsRational:String(fps), provenance, ...audioFeatures});
    if (singleSeam) writeJson('native-frame-hashes.json', sampleHashes);
    report();
  } catch (error) {
    lower.abort();
    upper.abort();
    throw error;
  }
}

render().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
