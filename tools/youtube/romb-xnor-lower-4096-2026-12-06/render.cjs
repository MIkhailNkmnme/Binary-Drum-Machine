'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {execFileSync, spawn} = require('node:child_process');
const {createHash} = require('node:crypto');
const {createRequire} = require('node:module');
const {pipeline} = require('node:stream/promises');

const [, , runtime, output, mode = "preview", ffmpeg = "ffmpeg", end = "4096"] = process.argv;
const lastFrame = Number(end);
if (!runtime || !output || !["preview", "film", "scan", "law"].includes(mode) ||
    !Number.isInteger(lastFrame) || lastFrame < 1 || lastFrame > 4096) {
  throw new Error("Use node render.cjs RUNTIME OUTPUT preview|film|scan|law [FFMPEG] [LAST_FRAME].");
}
fs.mkdirSync(output, {recursive:true});
const root = path.resolve(__dirname, "../../..");
const scene = JSON.parse(fs.readFileSync(path.join(__dirname, "scene.json"), "utf8"));
const buildMode = scene.settings.buildMode;
const deps = createRequire(path.resolve(runtime, 'package.json'));
const {JSDOM, VirtualConsole} = deps('jsdom');
const {createCanvas, ImageData, Path2D} = deps('@napi-rs/canvas');
const engineCommit = execFileSync('git', ['rev-parse', 'af12a835'], {cwd: root, encoding: 'utf8'}).trim();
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
  'mayatnik-rhomb-corner-phases.js', 'mayatnik-rhomb-triangle-pair.js', 'mayatnik-rhomb-four-pendulums.js']) {
  new Function('window', mayatnikSource(file))(window);
}

const noop = () => {};
const scope = {
  window, document, scene, buildMode, ImageData, Path2D, URLSearchParams, URL,
  MAYATNIK: moduleExports('mayatnik-core.js'), MayatnikEdgeFlow: moduleExports('mayatnik-edge-flow.js'),
  location: window.location, localStorage: window.localStorage, sessionStorage: window.sessionStorage,
  getComputedStyle: element => ({getPropertyValue: name => element.style.getPropertyValue(name) || cssColors[name] || ''}),
  devicePixelRatio: 1, requestAnimationFrame: () => 0, cancelAnimationFrame: noop, addEventListener: noop,
  ResizeObserver: class {observe() {} disconnect() {}}, innerWidth: 2048, innerHeight: 1080, scrollY: 0,
};
const engine = mayatnikSource('mayatnik-rhomb-pendulum.js');
const bind = engine.indexOf('  const {zoomTo, zoomBy} = bindViewport(canvas');
if (bind < 0) throw new Error('Cannot locate viewport setup in the pinned engine.');

const movieModel = `
{
  stop = fit = fitCoin = syncTransport = syncEdgeButtons = announcePosition = redraw = configureCycle = save = () => {};
  restore(scene.settings);
  reset({...scene, frame: 0, routes: scene.routes.map(entries => new Map(entries))}, scene.version === 1);
  if (field.W !== 3072 || field.H !== 2047 || depth !== 1024 || horizontalCenter() !== 1535 ||
      !upperTriangleOnly() || isHorizontal() || isVertical() || !usesVertexSides() || !options.fillBetween ||
      options.vertexRoute !== "lower" || options.vertexAntistep || triangleSide() !== "both" ||
      options.fillHoles || options.fillBetweenFour || options.square || options.cornerPhases ||
      options.markRepeats || options.patternColors || options.largeAreaFill || options.adjacentFill ||
      showDiagonalFill || showContourFill || showBitContours || showCellContours || alternateRowColors ||
      options.buildMode !== buildMode) {
    throw new Error("The supplied scene no longer matches the fixed native video bounds.");
  }
  const center = horizontalCenter();
  const bounds = {left:center-depth, right:center+depth+1, top:0, bottom:depth};
  const width = bounds.right - bounds.left, height = depth;
  syncPalette(getComputedStyle(root));
  const job = {width, height, bounds, x:-bounds.left, y:0, scale:1, flatSamples:createFlatSamples(width)};
  const displayBits = field.val.subarray(0, field.W * height);
  const stride = field.W;
  const nativeWords = new Uint32Array(width * height);

  function matchingBit(a, b) {
    return a >= 0 && a === b ? a : -1;
  }
  function advanceTo(target) {
    while (frame < target) advanceFrame();
    if (frame !== target) throw new Error("The renderer advances in chronological order.");
  }
  return {
    bounds, width, height, stride:field.W,
    state(target) {
      advanceTo(target);
      return {bits:displayBits, phase:routePhase()};
    },
    at(target) {
      advanceTo(target);
      const pixels = exportFramePixels(job);
      return new Uint32Array(pixels.buffer, pixels.byteOffset, pixels.byteLength / 4);
    },
    native(target) {
      advanceTo(target);
      // The two stationary cones have the same parity and overlap from row 1.
      // Hence every bounded horizontal or vertical gap is one cell wide.
      nativeWords.fill(0);
      for (let row = 0; row < height; row++) {
        const start = row * stride + bounds.left;
        const first = height - 1 - row, last = width - first;
        for (let x = first; x < last; x++) {
          const cell = start + x;
          let bit = displayBits[cell];
          if (bit < 0) {
            const horizontal = matchingBit(displayBits[cell - 1], displayBits[cell + 1]);
            const vertical = row > 0 && row + 1 < height
              ? matchingBit(displayBits[cell - stride], displayBits[cell + stride]) : -1;
            if (horizontal >= 0 && vertical >= 0 && horizontal !== vertical) continue;
            bit = Math.max(horizontal, vertical);
          }
          if (bit >= 0) nativeWords[row * width + x] = colorWords[bit];
        }
      }
      return nativeWords;
    }
  };
}`;
const fieldMovie = new Function(...Object.keys(scope),
  'return (\n' + engine.slice(0, bind) + movieModel + '\n})());')(...Object.values(scope));

const {width:sourceWidth, height, bounds} = fieldMovie;
const gap = 3, mainLeft = gap + 1;
const width = sourceWidth + 2 * mainLeft;
const apex = mainLeft + Math.floor(sourceWidth / 2);
const phases = [[1, 0], [0, 1]].map(([phaseX, phaseY], side) => {
  const dx = ((phaseX - bounds.left) % 2 + 2) % 2;
  const dy = ((phaseY - bounds.top) % 2 + 2) % 2;
  const width = Math.ceil((sourceWidth - dx) / 2), rows = Math.ceil((height - dy) / 2);
  const left = side === 0 ? apex - gap - width : apex + gap + 1;
  return {phase:[phaseX, phaseY], left, top:0, width, height:rows, dx, dy, rotation:180};
});
const canvas = createCanvas(width, height), context = canvas.getContext("2d");
context.save();
context.translate(width / 2, height / 2);
context.scale(width / 2, height / 2);
const gradient = context.createRadialGradient(0, 0, 0, 0, 0, Math.SQRT2);
gradient.addColorStop(0, "#094051");
gradient.addColorStop(.9, "#0b1620");
context.fillStyle = gradient;
context.fillRect(-1, -1, 2, 2);
context.restore();
const background = context.getImageData(0, 0, width, height).data;
const backdrop = Buffer.alloc(width * height * 3);
for (let i = 0; i < width * height; i++) {
  backdrop[i * 3] = background[i * 4];
  backdrop[i * 3 + 1] = background[i * 4 + 1];
  backdrop[i * 3 + 2] = background[i * 4 + 2];
}

function rgbFrame(target, verifySource = false) {
  const field = fieldMovie.native(target), rgb = Buffer.from(backdrop);
  if (verifySource) {
    const reference = fieldMovie.at(target);
    if (!Buffer.from(field.buffer).equals(Buffer.from(reference.buffer))) {
      throw new Error("The native crop differs from the stock render at frame " + target);
    }
  }
  function put(at, ink) {
    if (!(ink >>> 24)) return;
    rgb[at * 3] = ink & 255;
    rgb[at * 3 + 1] = (ink >>> 8) & 255;
    rgb[at * 3 + 2] = (ink >>> 16) & 255;
  }
  for (const phase of phases) {
    for (let y = 0; y < phase.height; y++) {
      const input = (phase.dy + 2 * (phase.height - y - 1)) * sourceWidth + phase.dx;
      const dest = y * width + phase.left;
      for (let x = 0; x < phase.width; x++) put(dest + x, field[input + 2 * (phase.width - x - 1)]);
    }
  }
  for (let row = 0; row < height; row++) {
    for (let x = 0; x < sourceWidth; x++) put(row * width + mainLeft + x, field[row * sourceWidth + x]);
  }
  return rgb;
}

function writePreview() {
  const rgb = rgbFrame(scene.frame, true), image = new ImageData(width, height);
  for (let i = 0; i < width * height; i++) {
    image.data[i * 4] = rgb[i * 3];
    image.data[i * 4 + 1] = rgb[i * 3 + 1];
    image.data[i * 4 + 2] = rgb[i * 3 + 2];
    image.data[i * 4 + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  fs.writeFileSync(path.join(output, "frame-0015.png"), canvas.toBuffer("image/png"));
  console.error("Preview: " + width + " × " + height + ", frame " + scene.frame);
}

async function writeFilm() {
  const target = path.join(output, "romb-xnor-0001-" + String(lastFrame).padStart(4,"0") + "-rgb-lossless.mov");
  if (fs.existsSync(target)) throw new Error("The film already exists. Choose a new output directory.");
  const partial = target.replace(".mov", ".partial.mov");
  const encoder = spawn(ffmpeg, ["-hide_banner", "-loglevel", "error", "-nostdin", "-n",
    "-f", "rawvideo", "-pixel_format", "rgb24", "-video_size", width + "x" + height,
    "-framerate", "12", "-i", "pipe:0", "-c:v", "png", "-pix_fmt", "rgb24", "-compression_level", "3",
    "-threads:v", "3", "-f", "mov", partial], {stdio:["pipe", "inherit", "inherit"]});
  const done = new Promise((resolve, reject) => {
    encoder.once("error", reject);
    encoder.once("close", code => code === 0 ? resolve() : reject(new Error("FFmpeg exited with " + code)));
  });
  const hashes = fs.openSync(path.join(output, "source-frame-sha256.txt"), "wx");
  const referenceFrames = new Set([1, 15, 512, 1500, 2048, 3072, lastFrame].filter(at => at <= lastFrame));
  async function* frames() {
    for (let at = 1; at <= lastFrame; at++) {
      const rgb = rgbFrame(at, referenceFrames.has(at));
      fs.writeSync(hashes, createHash("sha256").update(rgb).digest("hex") + "\n");
      if (at === 1 || at % 128 === 0) console.error("Field " + at + "/" + lastFrame);
      yield rgb;
    }
  }
  try {
    await Promise.all([pipeline(frames(), encoder.stdin), done]);
  } finally {
    fs.closeSync(hashes);
  }
  fs.renameSync(partial, target);
  fs.writeFileSync(path.join(output, "render.json"), JSON.stringify({
    engineCommit, firstFrame:1, lastFrame, fps:12, width, height, bounds:fieldMovie.bounds, mainLeft,
    phases:phases.map(({dx,dy,...phase}) => phase), stockReferenceFrames:[...referenceFrames],
    pixelFormat:"rgb24", codec:"png", background:"radial-gradient(ellipse at center, #094051, #0b1620 90%)"
  }, null, 2) + "\n");
}

function scanRepeats() {
  const images = new Map(), states = new Map();
  const identicalFrames = [], repeatedStates = [];
  for (let at = 0; at <= 4096; at++) {
    const {bits, phase} = fieldMovie.state(at);
    const hash = createHash("sha256").update(bits).digest("hex");
    const key = hash + "/" + phase;
    const earlierImage = images.get(hash), earlierState = states.get(key);
    if (earlierImage === undefined) images.set(hash, at);
    else {
      if (!identicalFrames.length) console.error("First identical field: " + earlierImage + " → " + at);
      identicalFrames.push({first:earlierImage, repeated:at});
    }
    if (earlierState === undefined) states.set(key, at);
    else {
      if (!repeatedStates.length) console.error("First identical state: " + earlierState + " → " + at);
      repeatedStates.push({first:earlierState, repeated:at, period:at-earlierState});
    }
    if (at % 256 === 0 || at === 4096) {
      fs.writeFileSync(path.join(output, "repeat-progress.json"), JSON.stringify({
        checkedThrough:at, distinctFields:images.size, distinctStates:states.size,
        firstIdentical:identicalFrames[0] ?? null, firstRepeat:repeatedStates[0] ?? null
      }, null, 2) + "\n");
      console.error("Repeat scan " + at + "/4096");
    }
  }
  fs.writeFileSync(path.join(output, "repeat-scan.json"), JSON.stringify({
    engineCommit, buildMode, firstFrame:0, lastFrame:4096, distinctFields:images.size, distinctStates:states.size,
    identicalFrames, repeatedStates
  }, null, 2) + "\n");
  console.error("Repeat scan complete: " + images.size + " different fields; " +
    repeatedStates.length + " exact state repeats.");
}

function checkLaw() {
  const reference = JSON.parse(fs.readFileSync(path.join(__dirname, "repeat-scan.json"), "utf8"));
  const first = reference.repeatedStates[0];
  if (reference.engineCommit !== engineCommit || first.first !== 1 || first.period !== 3072) {
    throw new Error("The cycle report and model do not agree.");
  }
  const period = first.period / 2, factorPower = period / 3;
  const initial = fieldMovie.state(1);
  const initialHash = createHash("sha256").update(initial.bits).digest("hex");
  const positions = [];
  for (let index = 0; index < initial.bits.length; index++) {
    if (initial.bits[index] >= 0) positions.push(index);
  }
  // One last bit equal to 1 turns the affine field operator into a linear one.
  const words = Math.ceil((positions.length + 1) / 32);
  const orbit = new Uint32Array(period * words);
  for (let step = 0; step < period; step++) {
    const {bits, phase} = fieldMovie.state(1 + 2 * step);
    if (phase !== initial.phase) throw new Error("The next vertex has changed.");
    let cell = 0;
    for (let index = 0; index < bits.length; index++) {
      const bit = bits[index];
      if (bit < 0) continue;
      if (positions[cell] !== index) throw new Error("The occupied lattice changed.");
      if (bit === 1) orbit[step * words + (cell >>> 5)] |= 1 << (cell & 31);
      cell++;
    }
    if (cell !== positions.length) throw new Error("The occupied lattice changed.");
    orbit[step * words + (cell >>> 5)] |= 1 << (cell & 31);
    if (step % 256 === 0) console.error("Operator states " + step + "/" + period);
  }
  const closed = fieldMovie.state(first.repeated);
  if (closed.phase !== initial.phase || createHash("sha256").update(closed.bits).digest("hex") !== initialHash) {
    throw new Error("The orbit failed to return to its first state.");
  }

  function annihilates(linearPower, quadraticPower) {
    let coefficients = 1n;
    // In GF(2), squaring only doubles the positions of nonzero terms.
    for (let power = 1n; linearPower; power *= 2n, linearPower >>>= 1) {
      if (linearPower & 1) coefficients ^= coefficients << power;
    }
    for (let power = 1n; quadraticPower; power *= 2n, quadraticPower >>>= 1) {
      if (quadraticPower & 1) coefficients = coefficients ^ (coefficients << power) ^ (coefficients << (2n * power));
    }
    const remainder = new Uint32Array(words);
    for (let exponent = 0; coefficients; exponent++, coefficients >>= 1n) {
      if (!(coefficients & 1n)) continue;
      const offset = (exponent % period) * words;
      for (let word = 0; word < words; word++) remainder[word] ^= orbit[offset + word];
    }
    return remainder.every(word => word === 0);
  }

  function firstZero(test) {
    let left = 0, right = factorPower;
    while (left < right) {
      const middle = Math.floor((left + right) / 2);
      if (test(middle)) right = middle;
      else left = middle + 1;
    }
    return left;
  }

  if (!annihilates(factorPower, factorPower)) throw new Error("The period polynomial failed.");
  const linearPower = firstZero(power => annihilates(power, factorPower));
  const quadraticPower = firstZero(power => annihilates(factorPower, power));
  if (!annihilates(linearPower, quadraticPower) ||
      (linearPower > 0 && annihilates(linearPower - 1, quadraticPower)) ||
      (quadraticPower > 0 && annihilates(linearPower, quadraticPower - 1))) {
    throw new Error("The proposed minimal polynomial failed.");
  }
  const report = {engineCommit, initialFrame:1, passPeriod:first.period, twoPassPeriod:period,
    occupiedCells:positions.length, linearPower, quadraticPower};
  fs.writeFileSync(path.join(output, "operator-law.json"), JSON.stringify(report, null, 2) + "\n");
  console.error(JSON.stringify(report));
}

if (mode === "scan") scanRepeats();
else if (mode === "law") checkLaw();
else if (mode === "preview") writePreview();
else writeFilm().catch(error => { console.error(error); process.exitCode = 1; });
