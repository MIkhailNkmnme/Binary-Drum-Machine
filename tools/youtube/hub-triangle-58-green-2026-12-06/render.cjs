'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {execFileSync, spawn} = require('node:child_process');
const {createRequire} = require('node:module');
const {finished} = require('node:stream/promises');

const [, , runtime, output, kind = 'preview', ffmpeg = 'ffmpeg', requestedCount = '3072'] = process.argv;
const count = Number(requestedCount);
if (!runtime || !output || !['preview', 'film'].includes(kind) || !Number.isSafeInteger(count) || count < 1) {
  throw new Error('Use node render.cjs RUNTIME OUTPUT preview|film [FFMPEG] [FRAMES].');
}

const width = 2047;
const height = 1024;
const fps = 12;
const previewFrame = 416;
const engineCommit = '1dbf2989';
const root = path.resolve(__dirname, '../../..');
const requireDependency = createRequire(path.resolve(runtime, 'package.json'));
const {JSDOM} = requireDependency('jsdom');
const {window} = new JSDOM('<!doctype html><canvas id="hubCones"></canvas><canvas id="hubXor"></canvas>',
  {url: 'https://1001100.online/'});
const {document} = window;

function source(file) {
  return execFileSync('git', ['show', engineCommit + ':' + file], {cwd: root, encoding: 'utf8'});
}
const kernel = {exports: {}};
new Function('module', 'exports', source('_js/hub-xor-kernel.js'))(kernel, kernel.exports);
window.HTMLCanvasElement.prototype.getContext = function () {
  return {
    createImageData(w, h) { return {data: new Uint8ClampedArray(w * h * 4)}; },
    putImageData() {}
  };
};
new Function('window', 'document', 'MAYATNIK', 'HubXorKernel', 'localStorage', 'Event',
  source('_js/hub-xor-background.js'))(window, document, {}, kernel.exports, window.localStorage, window.Event);
const hub = window.HubTrianglePlayback;
if (!hub.toggleAlignedField(3, false) || String(hub.alignedFields()) !== '3' ||
    hub.captureSettings().cycleMode !== 'wrap') throw new Error('Unexpected Hub triangle selection or edge motion.');

const rgb = Buffer.alloc(width * height * 3);

async function render(frame) {
  await hub.seekFrame(frame);
  const layer = hub.readLayerCells();
  if (layer.width !== width || layer.height !== height || layer.fields.length !== 1 ||
      layer.fields[0].offset !== 0 || layer.fields[0].flip) throw new Error('Unexpected Hub geometry.');
  const {pixels} = layer.fields[0];
  for (let i = 0, out = 0; i < pixels.length; i++, out += 3) {
    const on = pixels[i] !== 0;
    rgb[out] = on ? 77 : 0;
    rgb[out + 1] = on ? 255 : 0;
  }
  return createHash('sha256').update(rgb).digest('hex');
}

const input = ['-hide_banner', '-loglevel', 'error', '-xerror', '-f', 'rawvideo', '-pixel_format', 'rgb24',
  '-video_size', width + 'x' + height, '-framerate', String(fps), '-i', 'pipe:0'];
fs.mkdirSync(output, {recursive: true});

async function main() {
  if (kind === 'preview') {
    const hash = await render(previewFrame);
    const png = path.join(output, 'frame-0416.png');
    execFileSync(ffmpeg, [...input, '-y', '-frames:v', '1', png], {input: rgb});
    console.log(JSON.stringify({frame: previewFrame, width, height, rgbSha256: hash, png}));
    return;
  }

  const basename = 'hub-triangle-58-green-0001-' + String(count).padStart(4, '0');
  const target = path.join(output, basename + '-rgb-lossless.mov');
  const temporary = path.join(output, basename + '-rgb-lossless.partial.mov');
  if (fs.existsSync(target) || fs.existsSync(temporary)) throw new Error('Video output already exists.');
  const encoder = spawn(ffmpeg, [...input, '-an', '-c:v', 'png', '-pix_fmt', 'rgb24', '-threads', '6',
    '-pred', 'mixed', '-compression_level', '6', '-movflags', '+faststart', temporary],
    {stdio: ['pipe', 'ignore', 'inherit']});
  const encoded = new Promise((resolve, reject) => {
    encoder.once('error', reject);
    encoder.once('close', code => code === 0 ? resolve() : reject(new Error('FFmpeg exited ' + code)));
  });
  // Handle an early process failure while waiting for the current frame to write.
  encoded.catch(() => {});
  const hashes = [];
  try {
    for (let frame = 1; frame <= count; frame++) {
      hashes.push(await render(frame));
      await new Promise((resolve, reject) => encoder.stdin.write(rgb, error => error ? reject(error) : resolve()));
      if (frame % 256 === 0 || frame === count) console.log('Rendered ' + frame + '/' + count);
    }
    encoder.stdin.end();
    await finished(encoder.stdin);
    await encoded;
  } catch (error) {
    encoder.kill();
    throw error;
  }
  fs.renameSync(temporary, target);
  fs.writeFileSync(path.join(output, 'rgb-frame-sha256.txt'), hashes.join('\n') + '\n');
  fs.writeFileSync(path.join(output, 'render.json'), JSON.stringify({engineCommit, width, height, fps,
    frames: count, expectedSeconds: count / fps, file: path.basename(target), foreground: '#4dff00', background: '#000000',
    audio: false, feed: 'HubTrianglePlayback.seekFrame, aligned field 3, wrap'}, null, 2) + '\n');
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => window.close());
