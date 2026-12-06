'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const {spawn, execFileSync} = require('node:child_process');
const {createRequire} = require('node:module');
const {isDeepStrictEqual, parseArgs} = require('node:util');

const {values: args} = parseArgs({options: {
  runtime: {type: 'string'}, output: {type: 'string'}, ffmpeg: {type: 'string', default: 'ffmpeg'},
  mode: {type: 'string', default: 'xor'}, count: {type: 'string', default: '2048'},
  prefix: {type: 'string'}, ffprobe: {type: 'string', default: 'ffprobe'},
  scene: {type: 'string', default: path.join(__dirname, 'scene.json')},
  slow: {type: 'string', default: '1'}, fps: {type: 'string'}, lossless: {type: 'boolean'},
  engine: {type: 'string', default: '74bf857c'}, 'stock-coloring': {type: 'boolean'},
  'paired-scene': {type: 'string'}, 'paired-output': {type: 'string'}, 'fast-pattern': {type: 'boolean'}
}});
const count = Number(args.count);
const slowdown = Number(args.slow);
const explicitRate = args.fps === undefined ? null : /^([1-9]\d*)(?:\/([1-9]\d*))?$/.exec(args.fps);
const explicitFps = explicitRate ? Number(explicitRate[1]) / Number(explicitRate[2] || 1) : null;
if (!args.runtime || !args.output || !['xor', 'xnor'].includes(args.mode) ||
    !Number.isInteger(count) || count < 1 || count > 2048 || ![1, 2].includes(slowdown) ||
    (args.fps !== undefined && (!explicitRate || !Number.isFinite(explicitFps) || explicitFps < 1 || explicitFps > 60)) ||
    (args.lossless && (args.prefix || path.extname(args.output) !== '.mov')) ||
    Boolean(args['paired-scene']) !== Boolean(args['paired-output']) ||
    (args['paired-output'] && (!args.lossless || path.extname(args['paired-output']) !== '.mov'))) {
  throw new Error('Use --runtime DIRECTORY --output FILE.mp4 [--mode xor|xnor] [--count 1–2048] [--prefix FILE.mp4] [--scene FILE.json] [--slow 1|2] [--fps RATE] [--lossless for MOV] [--paired-scene FILE --paired-output FILE.mov].');
}

const root = path.resolve(__dirname, '../../..');
const output = path.resolve(args.output);
const folder = path.dirname(output);
fs.mkdirSync(folder, {recursive: true});
if (fs.existsSync(output)) throw new Error('Choose a new video file.');

const deps = createRequire(path.join(path.resolve(args.runtime), 'package.json'));
const {JSDOM, VirtualConsole} = deps('jsdom');
const {createCanvas, ImageData, Path2D} = deps('@napi-rs/canvas');
const scene = JSON.parse(fs.readFileSync(args.scene, 'utf8'));
const pairedOutput = args['paired-output'] && path.resolve(args['paired-output']);
if (pairedOutput) {
  const paired = JSON.parse(fs.readFileSync(args['paired-scene'], 'utf8'));
  const motionSettings = ({cornerPhases, fixedExactZoom, ...settings}) => settings;
  if (!scene.settings.cornerPhases || !scene.settings.cornerRhombs || paired.settings.cornerPhases ||
      !isDeepStrictEqual(motionSettings(scene.settings), motionSettings(paired.settings)) ||
      !isDeepStrictEqual(scene.routes, paired.routes) || scene.version !== paired.version ||
      path.dirname(pairedOutput) === folder || fs.existsSync(pairedOutput)) {
    throw new Error('The paired scene must match the corner scene except for its display settings.');
  }
  fs.mkdirSync(path.dirname(pairedOutput), {recursive: true});
}
if (args.mode === 'xnor') {
  Object.assign(scene.settings, {
    buildMode: 'xnor',
    bitPalette: ['#153251', '#fff2d4'],
    patternPalette: ['#0b4d58', '#f4b756'],
    patternAxisColor: '#58a6a6'
  });
}

const engineCommit = execFileSync('git', ['rev-parse', '--verify', '--end-of-options', args.engine + '^{commit}'], {cwd: root, encoding: 'utf8'}).trim();
const readSource = file => execFileSync('git', ['show', engineCommit + ':' + file],
  {cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024});
function loadModule(file) {
  const module = {exports: {}};
  new Function('module', 'exports', 'require', readSource(file))(
    module, module.exports, createRequire(path.join(root, file)));
  return module.exports;
}

const html = readSource('mayatnik/romb.html');
const engine = readSource('mayatnik/mayatnik-rhomb-pendulum.js');
const cornerCapture = 'if(options.cornerPhases && !job.skipCornerPhases && !assemblyOnly) cornerSource=output.slice();';
let renderEngine = engine;
if (pairedOutput) {
  if (!engine.includes(cornerCapture)) throw new Error('Cannot locate the original raster before phases.');
  renderEngine = engine.replace(cornerCapture,
    'if(options.cornerPhases && !job.skipCornerPhases && !assemblyOnly) { cornerSource=output.slice(); job.baseRaster=cornerSource; }');
}
const sheetColors = Object.fromEntries(Array.from(html.matchAll(/(--romb-[\w-]+):\s*(#[0-9a-f]{6})/gi),
  ([, key, value]) => [key, value]));
const dom = new JSDOM(html, {
  url: 'https://1001100.online/mayatnik/romb.html',
  virtualConsole: new VirtualConsole()
});
const {window} = dom;
const {document} = window;
const backends = new WeakMap();
function surface(element) {
  let canvas = backends.get(element);
  if (!canvas) {
    canvas = createCanvas(element.width, element.height);
    backends.set(element, canvas);
  }
  return canvas;
}
window.HTMLCanvasElement.prototype.getContext = function(kind) {
  return kind === '2d' ? surface(this).getContext(kind) : null;
};

new Function('window', 'document', readSource('_js/zerkalius-watermark.js'))(window, document);
window.MayatnikCellArea = loadModule('mayatnik/mayatnik-cell-area.js');
for (const file of ['mayatnik-rhomb-color-presets.js', 'mayatnik-rhomb-area-fill.js',
  'mayatnik-rhomb-pattern-colors.js', 'mayatnik-rhomb-corner-phases.js',
  'mayatnik-rhomb-triangle-pair.js', 'mayatnik-rhomb-four-pendulums.js']) {
  let script = readSource('mayatnik/' + file);
  if (file === 'mayatnik-rhomb-pattern-colors.js' && args['fast-pattern'] && !args['stock-coloring']) {
    const optimizeDiagonal = require('../romb-orange-xor-4096-2026-12-06/fast-diagonal-runtime.cjs');
    script = optimizeDiagonal(script);
  }
  new Function('window', script)(window);
}
const noop = () => {};
const scope = {
  window, document, scene, stockColoring: Boolean(args['stock-coloring']), ImageData, Path2D, URLSearchParams, URL,
  MAYATNIK: loadModule('mayatnik/mayatnik-core.js'),
  MayatnikEdgeFlow: loadModule('mayatnik/mayatnik-edge-flow.js'),
  location: window.location, localStorage: window.localStorage, sessionStorage: window.sessionStorage,
  getComputedStyle: element => ({
    getPropertyValue: name => element.style.getPropertyValue(name) || sheetColors[name] || ''
  }),
  devicePixelRatio: 1, requestAnimationFrame: () => 0, cancelAnimationFrame: noop,
  addEventListener: noop, ResizeObserver: class {observe() {} disconnect() {}},
  innerWidth: 2048, innerHeight: 1080, scrollY: 0
};

const boundary = renderEngine.indexOf('  const {zoomTo, zoomBy} = bindViewport(canvas');
if (boundary < 0) throw new Error('Cannot locate the start of the interactive viewport.');
const filmModel = String.raw`
  {
    const noop = () => {};
    stop = fit = fitCoin = syncTransport = syncEdgeButtons = announcePosition = redraw = configureCycle = save = noop;
    restore(scene.settings);
    reset({...scene, frame: 0, routes: scene.routes.map(entries => new Map(entries))}, scene.version === 1);
    if (!upperTriangleOnly() || (!isHorizontal() && !fractalActive()) || isVertical() || options.square) {
      throw new Error('The source must be an unrotated horizontal triangle.');
    }
    const center = horizontalCenter();
    const width = 2 * depth - 1;
    const bounds = {left: center - depth + 1, right: center + depth, top: 0, bottom: depth};
    const cornerLayout = fullPhaseLayout() && options.cornerRhombs;
    const rasterWidth = cornerLayout ? 3 * Math.ceil(width / 2) + 4 : width;
    const job = {width: rasterWidth, height: depth, x: -bounds.left, y: 0, scale: 1, bounds,
      flatSamples: createFlatSamples(rasterWidth)};
    const diagonalTriangle = !stockColoring && !fractalActive() && !openFieldWidth && !options.joinLeft && !options.joinRight &&
      patternArea.value === "diagonal" && options.patternColors && !options.patternTransitions &&
      !options.searchAxes && !options.patternSideColumns;
    const fastDiagonal = diagonalTriangle && !patternThirdMode;
    const fastAdjacent = diagonalTriangle && options.adjacentFill && !options.markRepeats &&
      !options.largeAreaFill && !showDiagonalFill && !showContourFill;
    const columns = field.W;
    const markBytes = Math.ceil(columns * depth / 8);
    const marks = fastDiagonal ? new Uint8Array(markBytes) : null;
    const pending = diagonalTriangle ? new Int32Array(columns * depth) : null;
    const adjacentMarks = fastAdjacent ? new Uint8Array(markBytes) : null;
    if (diagonalTriangle && !fastDiagonal) {
      patternPainter = createPatternPainter({...field, H: depth});
      patternPainterWidth = columns;
    }
    function diagonalMarks() {
      marks.fill(0);
      const values = field.val;
      const firstRow = options.patternExcludeTop ? firstPaintedRow + patternSkipRows : firstPaintedRow;
      const {selected} = rowAxisGeometry(field, patternAxisMask);
      for (const axis of selected) {
        const seeds = axis.kind === 1 ? axis.middleBits : [Math.floor(axis.position)];
        for (let y = firstRow; y < depth; y++) {
          for (const x of seeds) {
            const start = y * columns + x;
            const bit = values[start];
            if (bit < 0 || (marks[start >> 3] & (1 << (start & 7)))) continue;
            let end = 0;
            function claim(index) {
              if (values[index] !== bit) return;
              const mask = 1 << (index & 7);
              const slot = index >> 3;
              if (marks[slot] & mask) return;
              marks[slot] |= mask;
              pending[end++] = index;
            }
            claim(start);
            while (end) {
              const i = pending[--end];
              const row = Math.floor(i / columns);
              const col = i - row * columns;
              if (row > firstRow) {
                const above = i - columns;
                if (col > 0) claim(above - 1);
                if (col + 1 < columns) claim(above + 1);
              }
              if (row + 1 < depth) {
                const below = i + columns;
                if (col > 0) claim(below - 1);
                if (col + 1 < columns) claim(below + 1);
              }
            }
          }
        }
      }
      return {area: marks};
    }
    function diagonalNeighbours(painted) {
      const values = field.val;
      const firstRow = options.patternExcludeTop ? firstPaintedRow + patternSkipRows : 0;
      adjacentMarks.fill(0);
      let end = 0;
      function claim(index, bit) {
        if (bit < 0 || values[index] !== bit) return;
        const slot = index >> 3;
        const mask = 1 << (index & 7);
        if ((painted[slot] | adjacentMarks[slot]) & mask) return;
        adjacentMarks[slot] |= mask;
        pending[end++] = index;
      }
      // Seed each unpainted diagonal neighbor of the frozen painted mask. Grow
      // through cells of that seed's bit, exactly as the stock adjacent fill.
      for (let byte = (firstRow * columns) >> 3; byte < markBytes; byte++) {
        for (let occupied = painted[byte]; occupied; occupied &= occupied - 1) {
          const index = byte * 8 + 31 - Math.clz32(occupied & -occupied);
          const row = Math.floor(index / columns);
          const col = index - row * columns;
          if (row > firstRow) {
            const above = index - columns;
            if (col > 0) claim(above - 1, values[above - 1]);
            if (col + 1 < columns) claim(above + 1, values[above + 1]);
          }
          if (row + 1 < depth) {
            const below = index + columns;
            if (col > 0) claim(below - 1, values[below - 1]);
            if (col + 1 < columns) claim(below + 1, values[below + 1]);
          }
        }
      }
      while (end) {
        const index = pending[--end];
        const row = Math.floor(index / columns);
        const col = index - row * columns;
        const bit = values[index];
        if (row > firstRow) {
          const above = index - columns;
          if (col > 0) claim(above - 1, bit);
          if (col + 1 < columns) claim(above + 1, bit);
        }
        if (row + 1 < depth) {
          const below = index + columns;
          if (col > 0) claim(below - 1, bit);
          if (col + 1 < columns) claim(below + 1, bit);
        }
      }
      return {has: index => Boolean(adjacentMarks[index >> 3] & (1 << (index & 7)))};
    }

    function drawFrame() {
      if (diagonalTriangle && (field.W !== columns || endPaintedRow > depth)) {
        throw new Error('Unexpected painted field dimensions.');
      }
      job.marks = fastDiagonal ? diagonalMarks() : livePatternMarks();
      if (!fastAdjacent || !job.marks?.area) return exportFramePixels(job);
      job.marks.adjacent = diagonalNeighbours(job.marks.area);
      options.adjacentFill = false;
      try {
        return exportFramePixels(job);
      } finally {
        options.adjacentFill = true;
      }
    }
    const points = [];
    for (let band = 0; band < 8; band++) {
      for (let row = 0; row < 8; row++) {
        const y = Math.floor((band * 8 + row + 0.5) * depth / 64);
        for (let column = 0; column < 16; column++) {
          const distance = Math.round(((column + 0.5) / 8 - 1) * y);
          const x = center + distance;
          points.push({band, y, x, normalized: (x - bounds.left) / (width - 1), previous: -1});
        }
      }
    }

    const styles = getComputedStyle(root);
    syncPalette(styles);
    return {
      width, rasterWidth, height: depth, bounds, delay, cornerLayout, step: stepCount(), field: [field.W, field.H],
      render(target, draw) {
        while (frame < target) advanceFrame();
        if (frame !== target) throw new Error('Unexpected frame ' + frame + ' instead of ' + target);
        const bands = Array.from({length: 8}, () => ({
          ones: 0, zeros: 0, changed: 0, x: 0, leftChanged: 0, rightChanged: 0
        }));
        for (const point of points) {
          const bit = field.val[point.y * field.W + point.x];
          const band = bands[point.band];
          if (bit !== point.previous) {
            band.changed++;
            band[point.x < center ? 'leftChanged' : 'rightChanged']++;
          }
          if (bit >= 0) {
            band[bit === 1 ? 'ones' : 'zeros']++;
            band.x += point.normalized;
          }
          point.previous = bit;
        }
        const pixels = draw ? drawFrame() : null;
        return {pixels, baseRaster: job.baseRaster, features: {frame, bands}};
      }
    };
  }
`;
const model = new Function(...Object.keys(scope),
  'return (\n' + renderEngine.slice(0, boundary) + filmModel + '\n})());')(...Object.values(scope));
if ((!model.delay && !explicitRate) || !model.step) throw new Error('The source must have a positive playback interval.');

const width = model.rasterWidth + model.rasterWidth % 2;
const height = model.height + 56;
const center = (model.width - 1) / 2;
const delayMilliseconds = model.delay * slowdown;
function gcd(a, b) {
  return b ? gcd(b, a % b) : a;
}
const divisor = gcd(1000, delayMilliseconds);
const fpsRational = explicitFps === null
  ? [1000 / divisor, delayMilliseconds / divisor].join('/') : explicitRate[1] + '/' + (explicitRate[2] || '1');
const millisecondsPerFrame = explicitFps === null ? delayMilliseconds : 1000 / explicitFps;
const axisColor = scene.settings.patternAxisColor;
const axisInk = 0xff000000 | Number.parseInt(axisColor.slice(1, 3), 16)
  | Number.parseInt(axisColor.slice(3, 5), 16) << 8 | Number.parseInt(axisColor.slice(5, 7), 16) << 16;
function blendPixel(bottom, top, alpha) {
  const remainder = 255 - alpha;
  const red = Math.round(((top & 255) * alpha + (bottom & 255) * remainder) / 255);
  const green = Math.round((((top >>> 8) & 255) * alpha + ((bottom >>> 8) & 255) * remainder) / 255);
  const blue = Math.round((((top >>> 16) & 255) * alpha + ((bottom >>> 16) & 255) * remainder) / 255);
  return 0xff000000 | red | green << 8 | blue << 16;
}

function makeCompositor(width, triangular) {
  const background = createCanvas(width, height);
  const context = background.getContext('2d');
  context.save();
  context.scale(width, height);
  const gradient = context.createRadialGradient(0.5, 0.48, 0, 0.5, 0.48, 0.7);
  gradient.addColorStop(0, '#094051');
  gradient.addColorStop(0.9, '#0b1620');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 1, 1);
  context.restore();
  context.fillStyle = '#0b1720';
  context.fillRect(0, model.height, width, 1);
  const signature = document.createElement('div');
  window.ZerkaliusWatermark.mountSignature(signature);
  const stamp = surface(signature.firstElementChild);
  context.drawImage(stamp, Math.round((width - stamp.width) / 2), height - stamp.height);
  const backgroundPixels = new Uint32Array(context.getImageData(0, 0, width, height).data.buffer);
  const outputPixels = new Uint32Array(backgroundPixels.length);
  const rgba = new Uint8ClampedArray(outputPixels.buffer);
  const previewCanvas = createCanvas(width, height);
  const edgePixels = [];
  if (triangular) {
    const outline = createCanvas(model.width, model.height);
    const outlineContext = outline.getContext('2d');
    outlineContext.strokeStyle = '#e1f2ec';
    outlineContext.beginPath();
    outlineContext.moveTo(0, model.height);
    outlineContext.lineTo(center + 0.5, 0);
    outlineContext.lineTo(model.width, model.height);
    outlineContext.stroke();
    const edges = outlineContext.getImageData(0, 0, model.width, model.height).data;
    for (let y = 0; y < model.height; y++) {
      for (let x = 0; x < model.width; x++) {
        const offset = (y * model.width + x) * 4;
        if (edges[offset + 3]) edgePixels.push({x, y, alpha: edges[offset + 3]});
      }
    }
  }

  function compose(pixels) {
    const words = new Uint32Array(pixels.buffer, pixels.byteOffset, pixels.byteLength / 4);
    outputPixels.set(backgroundPixels);
    for (let row = 0; row < model.height; row++) {
      const from = row * model.rasterWidth;
      const dest = row * width;
      for (let x = triangular ? center - row : 0; x < (triangular ? center + row + 1 : model.rasterWidth); x++) {
        const ink = words[from + x];
        const alpha = ink >>> 24;
        if (alpha === 255) outputPixels[dest + x] = ink;
        else if (alpha) outputPixels[dest + x] = blendPixel(outputPixels[dest + x], ink, alpha);
      }
      const axis = dest + center;
      if (triangular && (!args.lossless || !(words[from + center] >>> 24))) {
        outputPixels[axis] = blendPixel(outputPixels[axis], axisInk, 45);
      }
    }
    for (const {x, y, alpha} of edgePixels) {
      if (args.lossless && Math.abs(x - center) <= y && words[y * model.rasterWidth + x] >>> 24) continue;
      const i = y * width + x;
      outputPixels[i] = blendPixel(outputPixels[i], 0xffecf2e1, alpha);
    }
  }

  return {compose, buffer: Buffer.from(outputPixels.buffer), previewCanvas, rgba};
}

let prefixFrames = 0;
let tail = output;
if (args.prefix) {
  const prefix = JSON.parse(execFileSync(args.ffprobe, [
    '-v', 'error', '-show_streams', '-show_format', '-of', 'json', args.prefix
  ], {encoding: 'utf8'}));
  const [stream] = prefix.streams;
  prefixFrames = Number(stream.nb_frames);
  const expectedTitle = 'Zerkalius · Central triangle · ' + args.mode.toUpperCase();
  if (prefix.streams.length !== 1 || stream.codec_name !== 'h264' || stream.width !== width ||
      stream.height !== height || stream.avg_frame_rate !== fpsRational ||
      prefix.format.tags.title !== expectedTitle ||
      !Number.isInteger(prefixFrames) || prefixFrames < 1 || prefixFrames >= count) {
    throw new Error('The partial video does not match the requested output.');
  }
  tail = path.join(folder, 'tail-' + path.basename(output));
  console.log(JSON.stringify({mode: args.mode, prefixFrames, count}));
}

const videoEncoding = args.lossless
  ? ['-c:v', 'png', '-pix_fmt', 'rgb24', '-compression_level', '3', '-threads', '3']
  : ['-vf', 'scale=in_range=full:out_range=limited:out_color_matrix=bt709,format=yuv420p',
    '-colorspace', 'bt709', '-color_trc', 'bt709', '-color_primaries', 'bt709', '-color_range', 'tv',
    '-c:v', 'libx264', '-crf', '14', '-preset', 'veryfast', '-threads', '2'];
function makeEncoder(destination, rasterWidth, triangular) {
  const fileFolder = path.dirname(destination);
  const compositor = makeCompositor(rasterWidth, triangular);
  const ffargs = ['-hide_banner', '-loglevel', 'warning', '-n', '-f', 'rawvideo', '-pixel_format', 'rgba',
    '-video_size', rasterWidth + 'x' + height, '-framerate', fpsRational, '-i', 'pipe:0', '-an',
    ...videoEncoding, '-movflags', '+faststart',
    '-metadata', 'title=Zerkalius · Central triangle · ' + args.mode.toUpperCase(), destination];
  const process = spawn(args.ffmpeg, ffargs, {stdio: ['pipe', 'ignore', 'inherit']});
  const completion = new Promise((resolve, reject) => {
    process.on('error', reject);
    process.stdin.on('error', reject);
    process.on('close', code => code === 0 ? resolve() : reject(new Error('FFmpeg exit ' + code)));
  });
  completion.catch(noop);
  return {process, completion, ...compositor, folder: fileFolder, width: rasterWidth, triangular,
    samples: [], frameHashes: []};
}

const primary = makeEncoder(tail, width, !model.cornerLayout);
const paired = pairedOutput ? makeEncoder(pairedOutput, model.width + model.width % 2, true) : null;
const outputs = paired ? [primary, paired] : [primary];

function encodeFrame(output, pixels, frame, sample, encoding) {
  if (pixels) output.compose(pixels);
  const hash = sample || args.lossless ? crypto.createHash('sha256').update(output.buffer).digest('hex') : null;
  if (args.lossless) output.frameHashes.push(hash);
  if (sample) {
    const {previewCanvas, rgba, width} = output;
    previewCanvas.getContext('2d').putImageData(new ImageData(rgba, width, height), 0, 0);
    const file = 'frame-' + String(frame).padStart(4, '0') + '.png';
    fs.writeFileSync(path.join(output.folder, file), previewCanvas.toBuffer('image/png'));
    output.samples.push({frame, file, rgbaSha256: hash});
  }
  // Do not reuse the RGB buffer until the encoder has consumed it.
  if (encoding) {
    return new Promise((resolve, reject) => output.process.stdin.write(
      output.buffer, error => error ? reject(error) : resolve()));
  }
}

const sampleFrames = new Set([model.step, 2 * model.step, 26, 2048, count * model.step]);
if (args.lossless && scene.frame >= model.step) {
  const before = Math.floor(scene.frame / model.step) * model.step;
  sampleFrames.add(before);
  sampleFrames.add(before + model.step);
}
const featureFrames = [];
const started = Date.now();

(async () => {
  try {
    for (let index = 1; index <= count; index++) {
      const frame = index * model.step;
      const encoding = index > prefixFrames;
      const sample = sampleFrames.has(frame);
      const {pixels, baseRaster, features} = model.render(frame, encoding || sample);
      featureFrames.push(features);
      const writes = [encodeFrame(primary, pixels, frame, sample, encoding)];
      if (paired) writes.push(encodeFrame(paired, baseRaster, frame, sample, encoding));
      await Promise.all(writes);
      if (index <= 2 || index % Math.min(128, Math.max(16, count / 16)) === 0 || index === count) {
        console.log(JSON.stringify({mode: args.mode, index, frame, count, elapsed: Math.round((Date.now() - started) / 1000)}));
      }
    }
    for (const output of outputs) output.process.stdin.end();
    await Promise.all(outputs.map(output => output.completion));
    if (args.prefix) {
      const concat = path.join(folder, 'prefix-and-tail.ffconcat');
      const entries = [path.resolve(args.prefix), tail].map(file => "file '" + file.replaceAll("'", "'\\''") + "'");
      fs.writeFileSync(concat, entries.join('\n') + '\n');
      execFileSync(args.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-n', '-f', 'concat', '-safe', '0',
        '-i', concat, '-c', 'copy', '-movflags', '+faststart', output], {stdio: 'inherit'});
    }
    const features = JSON.stringify({fpsRational, frames: featureFrames}) + '\n';
    for (const stream of outputs) {
      const main = stream === primary;
      const video = main ? output : pairedOutput;
      const work = stream.folder;
      fs.writeFileSync(path.join(work, 'score-features.json'), features);
      if (args.lossless) fs.writeFileSync(path.join(work, 'raster-sha256.txt'), stream.frameHashes.join('\n') + '\n');
      const manifest = {
        mode: args.mode, engineCommit, engineSha256: crypto.createHash('sha256').update(engine).digest('hex'),
        firstFrame: model.step, lastFrame: count * model.step, step: model.step, frames: count,
        fpsRational, millisecondsPerFrame, seconds: (count * millisecondsPerFrame) / 1000,
        source: path.basename(main ? args.scene : args['paired-scene']), slowdown,
        native: [stream.triangular ? model.width : model.rasterWidth, model.height],
        output: [stream.width, height], crop: model.bounds, field: model.field,
        bitPalette: scene.settings.bitPalette, patternPalette: scene.settings.patternPalette, axisColor,
        mask: stream.triangular ? 'For row y keep columns center-y through center+y at 1:1'
          : 'Native three-column mosaic from the initial central rectangle',
        sampling: '1024 fixed points inside the native triangle, in eight height bands',
        codec: args.lossless ? 'PNG RGB24 in MOV' : 'H.264 yuv420p BT.709',
        samples: stream.samples, sizeBytes: fs.statSync(video).size,
        secondsElapsed: (Date.now() - started) / 1000, resumedPrefixFrames: main ? prefixFrames : 0,
      };
      fs.writeFileSync(path.join(work, 'render-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
      console.log(JSON.stringify({phase: 'complete', mode: args.mode, count, output: video}));
    }
  } catch (error) {
    for (const output of outputs) output.process.kill();
    console.error(error.stack);
    process.exitCode = 1;
  } finally {
    dom.window.close();
  }
})();
