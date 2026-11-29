'use strict';

// Use the Hub's scene and export rasterizer with a local Canvas implementation.
const {readFileSync, openSync, closeSync, fstatSync, readSync, writeSync, writeFileSync} = require('node:fs');
const {resolve} = require('node:path');
const {createCanvas, ImageData} = require('@napi-rs/canvas');
const MAYATNIK = require('../../mayatnik/mayatnik-core.js');
const MayatnikEdgeFlow = require('../../mayatnik/mayatnik-edge-flow.js');

const root = resolve(__dirname, '../..');
const [prefix, mode] = process.argv.slice(2);
const resume = mode === '--resume';
const end = 3968;
const stride = 4;
const width = 2048;
const height = 1024;
const frameBytes = width * height * 4;
const enginePath = resolve(root, 'mayatnik/mayatnik-rhomb-pendulum.js');

if (!prefix || (mode && !resume)) throw Error('Укажите префикс выходных файлов и при необходимости --resume.');
const hub = readFileSync(resolve(root, 'index.html'), 'utf8');
const sceneCode = hub.match(/href="mayatnik\/romb\.html#romb=([A-Za-z0-9_-]+)"[^>]+id="hubRhombSceneLink"/)?.[1];
if (!sceneCode) throw Error('В меню Хаба отсутствует сцена.');
const scene = JSON.parse(Buffer.from(sceneCode, 'base64url'));
scene.settings.patternArea = 'sides';
scene.settings.step = stride;
if (scene.frame !== 1) throw Error('Ожидается сцена с первым кадром.');
const targets = [];
for (let frame = scene.frame; frame < end; frame += stride) targets.push(frame);
targets.push(end);

const capture = String.raw`

  const noop = () => {};
  stop = fit = fitCoin = syncTransport = syncEdgeButtons = announcePosition = redraw = configureCycle = noop;
  restore(scene.settings);
  reset(undefined, scene.version === 1);
  const source = document.createElement("canvas");
  source.width = 2048;
  source.height = 1024;
  const film = source.getContext("2d", {willReadFrequently: true});
  const previous = new Int8Array(2047 * 1024).fill(-1);
  const styles = getComputedStyle(root);

  function features() {
    const bands = Array.from({length: 16}, () => [0, 0, 0]);
    const {W, H, val} = field;
    for (let row = 0; row < H; row++) {
      const strip = Math.floor(row * 8 / H);
      for (let column = row % 4; column < W; column += 4) {
        const index = row * W + column;
        const bit = val[index];
        if (bit === previous[index]) continue;
        previous[index] = bit;
        if (bit < 0) continue;
        const band = bands[strip * 2 + Number(column >= W / 2)];
        band[bit]++;
        band[2] += column;
      }
    }
    return bands;
  }

  return (target, draw) => {
    if (pending || frame < 1 || target < frame) throw Error("Сцена не готова к записи кадра.");
    while (frame < target) {
      const previousFrame = frame;
      advanceFrame();
      if (frame <= previousFrame) throw Error("Достигнут повтор до требуемого кадра.");
    }
    const {W, H} = field;
    if (W !== 2047 || H !== 1024) throw Error("Ожидалось поле 2047 × 1024.");
    const info = {frame, vertices: sourceRhombs(false).map(rhomb => rhomb.center + 1), bands: features()};
    if (!draw) return info;
    syncPalette(styles);
    const marks = livePatternMarks();
    const pixels = exportFramePixels({
      width: W, height: H, x: 0, y: 0, scale: 1, bounds: fullFieldBounds(), marks
    });
    film.clearRect(0, 0, source.width, source.height);
    film.putImageData(new ImageData(pixels, W, H), 0, 0);
    paintFieldGuides(film, 0, 0, 1, 1, styles);
    film.save();
    film.globalCompositeOperation = "destination-over";
    film.scale(source.width, source.height);
    const background = film.createRadialGradient(0.5, 0.5, 0, 0.5, 0.5, Math.SQRT1_2);
    background.addColorStop(0, "#094051");
    background.addColorStop(0.9, "#0b1620");
    film.fillStyle = background;
    film.fillRect(0, 0, 1, 1);
    film.restore();
    const bytes = film.getImageData(0, 0, source.width, source.height).data;
    writeFrame(bytes);
    return info;
  };
`;

const fields = new Map();
const sourceHTML = readFileSync(resolve(root, 'mayatnik/romb.html'), 'utf8');
const styles = Object.fromEntries(Array.from(sourceHTML.matchAll(/(--romb-[\w-]+):\s*(#[0-9a-f]{6})/gi),
  ([, name, color]) => [name, color]));
const documentRoot = {
  hasAttribute: () => false,
  querySelector(selector) {
    if (selector === '#romb-phase-page') return null;
    if (!fields.has(selector)) {
      fields.set(selector, {value: '', max: 16384, setAttribute() {}, getContext: () => ({})});
    }
    return fields.get(selector);
  },
};
documentRoot.querySelector('#romb-size').options = [{value: String(scene.settings.rows)}];
documentRoot.querySelector('#romb-pattern-area').options = [{value: scene.settings.patternArea}];
Object.defineProperty(documentRoot.querySelector('#romb-speed'), 'valueAsNumber', {
  get() { return Number(this.value); }
});
const window = {MayatnikCellArea: require('../../mayatnik/mayatnik-cell-area.js')};
window.parent = window;
new Function('window', readFileSync(resolve(root, 'mayatnik/mayatnik-rhomb-pattern-colors.js'), 'utf8'))(window);

const file = openSync(prefix + '.rgba', resume ? 'r+' : 'wx');
try {
  let offset = fstatSync(file).size;
  const completed = offset / frameBytes;
  if (!Number.isInteger(completed) || completed > targets.length) throw Error('Невозможно продолжить с неполного кадра.');
  const lastSaved = completed ? Buffer.alloc(frameBytes) : null;
  if (lastSaved) readSync(file, lastSaved, 0, frameBytes, offset - frameBytes);
  let verifySaved = false;
  const script = readFileSync(enginePath, 'utf8');
  const cut = script.indexOf('  const {zoomTo, zoomBy, fitView} = bindViewport(canvas, view, projectedBounds, fit);');
  if (cut === -1) throw Error('Не найдена граница между движком и интерфейсом.');
  const scope = {
    MAYATNIK, MayatnikEdgeFlow, ImageData, URLSearchParams, window, scene,
    document: {getElementById: () => documentRoot, createElement: () => createCanvas(300, 150)},
    location: {search: ''},
    getComputedStyle: () => ({getPropertyValue: name => styles[name]}),
    writeFrame(bytes) {
      if (bytes.length !== frameBytes) throw Error('Неполный кадр.');
      if (verifySaved) {
        const data = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        if (!lastSaved.equals(data)) throw Error('Последний сохранённый кадр отличается от нового расчёта.');
        return;
      }
      if (writeSync(file, bytes, 0, frameBytes, offset) !== frameBytes) throw Error('Неполный кадр.');
      offset += frameBytes;
    },
  };
  const render = new Function(...Object.keys(scope), 'return (\n' + script.slice(0, cut) + capture + '\n})());')(...Object.values(scope));
  const frames = [];
  if (completed) console.log(`Восстанавливаю данные звука для ${completed} сохранённых кадров.`);
  for (const [index, target] of targets.entries()) {
    verifySaved = index === completed - 1;
    frames.push(render(target, index >= completed - 1));
    if (verifySaved) console.log(`Сохранённый кадр ${target} совпал побайтно. Продолжаю с него.`);
    if (index >= completed && (frames.length % 48 === 0 || target === end)) {
      console.log(`Кадр ${target} из ${end} (${frames.length}/${targets.length})`);
    }
    if (frames.length % 16 === 0) global.gc?.();
  }
  const last = frames.at(-1);
  if (last.vertices.join(',') !== '644,1404') throw Error('Позиции вершин в финале отличаются от снимка: ' + last.vertices.join(', '));
  writeFileSync(prefix + '.json', JSON.stringify({width, height, stride, scene, frames}), {flag: 'wx'});
} finally {
  closeSync(file);
}
