/* Native 1:1 Animatrix cycle GIF, pinned Rhomb Pendulum 0.399.
   node render.cjs RUNTIME OUTPUT.gif --first PASS --count COUNT [--fps 12]
     [--difference on|off] [--background #rrggbb]
   This requested render/decoded-pixel comparison does not run the application UI. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {createRequire} = require('node:module');
const {spawn, execFileSync} = require('node:child_process');
const revision = '2134a03ac1543e5355c57633b27a13b549782efa';
const root = path.resolve(__dirname, '../../..');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

function argumentsOf(args) {
  const [runtime, destination, ...flags] = args, options = {fps:12};
  if (!runtime || !destination || flags.length % 2) throw Error('Usage: node render.cjs RUNTIME OUTPUT.gif --first PASS --count COUNT [--fps 12]');
  for (let i = 0; i < flags.length; i += 2) {
    if (!['--first', '--count', '--fps', '--difference', '--background'].includes(flags[i])) throw Error('Unknown option ' + flags[i]);
    options[flags[i].slice(2)] = ['--difference', '--background'].includes(flags[i]) ? flags[i + 1] : Number(flags[i + 1]);
  }
  if (!Number.isSafeInteger(options.first) || options.first < 0 || !Number.isSafeInteger(options.count) || options.count < 1 ||
      !Number.isFinite(options.fps) || options.fps <= 0 || options.fps > 100) throw Error('Invalid pass range/FPS.');
  if (options.difference !== undefined && !['on', 'off'].includes(options.difference)) throw Error('Invalid difference option.');
  if (options.background !== undefined && !/^#[0-9a-f]{6}$/i.test(options.background)) throw Error('Invalid background color.');
  return {runtime:path.resolve(runtime), destination:path.resolve(destination), ...options};
}

function encoderAtPinnedRevision() {
  const name = 'mayatnik/mayatnik-gif.js';
  const bytes = execFileSync('git', ['show', revision + ':' + name], {cwd:root, maxBuffer:16 * 1024 * 1024, windowsHide:true});
  const module = {exports:{}};
  new Function('module', 'exports', bytes.toString('utf8'))(module, module.exports);
  return {encoder:module.exports.encoder, source:{path:name, revision, sha256:hash(bytes)}};
}

function opaquePixels(input, background) {
  const pixels = Buffer.from(input);
  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3];
    if (alpha !== 255) for (let channel = 0; channel < 3; channel++)
      pixels[i + channel] = Math.round((pixels[i + channel] * alpha + background[channel] * (255 - alpha)) / 255);
    pixels[i + 3] = 255;
  }
  return pixels;
}

function paletteOf(pixels) {
  const colors = new Set();
  for (let i = 0; i < pixels.length; i += 4) {
    colors.add((pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2]);
    if (colors.size > 256) throw Object.assign(Error('Exact GIF palette exceeds 256 colors; quantization is forbidden.'), {code:'GIF_PALETTE_OVERFLOW'});
  }
  return [...colors].sort((a, b) => a - b).map(value => '#' + value.toString(16).padStart(6, '0'));
}

function inspectGif(filename) {
  const bytes = fs.readFileSync(filename), word = offset => bytes.readUInt16LE(offset);
  if (bytes.subarray(0, 6).toString() !== 'GIF89a') throw Error('GIF signature mismatch.');
  const width = word(6), height = word(8), frames = [];
  let at = 13 + ((bytes[10] & 128) ? 3 * (1 << ((bytes[10] & 7) + 1)) : 0), control = null, loop = null, trailer = false;
  function blocks() {
    const chunks = [];
    while (at < bytes.length && bytes[at]) { const size = bytes[at++]; chunks.push(bytes.subarray(at, at + size)); at += size; }
    if (at >= bytes.length) throw Error('Truncated GIF sub-blocks.');
    at++; return Buffer.concat(chunks);
  }
  while (at < bytes.length) {
    const type = bytes[at++];
    if (type === 59) { trailer = true; break; }
    if (type === 33) {
      const label = bytes[at++];
      if (label === 249) {
        if (bytes[at++] !== 4) throw Error('Invalid GIF control size.');
        control = {delay:word(at + 1), disposal:(bytes[at] >>> 2) & 7, transparent:!!(bytes[at] & 1)}; at += 5;
      } else if (label === 255) {
        const size = bytes[at++], name = bytes.subarray(at, at + size).toString(); at += size;
        const data = blocks(); if (name === 'NETSCAPE2.0' && data[0] === 1) loop = data.readUInt16LE(1);
      } else blocks();
    } else if (type === 44) {
      const frame = {...control, x:word(at), y:word(at + 2), width:word(at + 4), height:word(at + 6)};
      const flags = bytes[at + 8]; at += 9;
      if (flags & 128) at += 3 * (1 << ((flags & 7) + 1));
      at++; blocks(); frames.push(frame);
    } else throw Error('Unexpected GIF block ' + type);
  }
  if (!trailer || at !== bytes.length) throw Error('Missing GIF trailer or trailing data.');
  return {width, height, frames, loop};
}

async function verifyDecoded(filename, expected, width, height) {
  const meta = inspectGif(filename);
  if (meta.width !== width || meta.height !== height || meta.frames.length !== expected.length || meta.loop !== 0)
    throw Error('GIF dimensions, count or loop mismatch.');
  for (let i = 0; i < expected.length; i++) {
    const frame = meta.frames[i];
    if (frame.delay !== expected[i].delayCentiseconds || frame.x || frame.y || frame.width !== width || frame.height !== height || frame.transparent)
      throw Error('GIF descriptor/delay mismatch at frame ' + i);
  }
  const size = width * height * 4, frame = Buffer.allocUnsafe(size);
  let at = 0, count = 0, errorText = '';
  const child = spawn('ffmpeg', ['-v', 'error', '-ignore_loop', '1', '-i', filename, '-map', '0:v:0',
    '-fps_mode', 'passthrough', '-pix_fmt', 'rgba', '-f', 'rawvideo', 'pipe:1'], {windowsHide:true, stdio:['ignore', 'pipe', 'pipe']});
  child.stderr.on('data', chunk => { errorText += chunk.toString(); });
  const done = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', code => code === 0 ? resolve() : reject(Error(errorText || 'ffmpeg exit ' + code)));
  });
  // Attach a handler immediately, including failures before stdout iteration ends.
  done.catch(() => {});
  try {
    for await (const chunk of child.stdout) for (let position = 0; position < chunk.length;) {
      const length = Math.min(size - at, chunk.length - position);
      chunk.copy(frame, at, position, position + length); at += length; position += length;
      if (at === size) {
        if (count >= expected.length || hash(frame) !== expected[count].rgbaSha256)
          throw Error('Decoded GIF differs from native RGB at frame ' + count);
        count++; at = 0;
      }
    }
    await done;
  } catch (error) { child.kill(); await done.catch(() => {}); throw error; }
  if (at || count !== expected.length) throw Error('Decoded GIF frame count mismatch.');
  return {decoder:'ffmpeg', decodedFrames:count, exactRgba:true, exactDelays:true, loop:'infinite'};
}

async function main() {
  const options = argumentsOf(process.argv.slice(2));
  const {runtime, destination, first, count, fps} = options;
  if (fs.existsSync(destination)) throw Error('Destination already exists: ' + destination);
  const scenePath = path.join(root, 'issledovanie/animatrix-letters/scene.json');
  const sceneBytes = fs.readFileSync(scenePath), scene = JSON.parse(sceneBytes);
  const {createModel} = require('./cycle.cjs');
  const model = await createModel(runtime, scene);
  const local = createRequire(path.join(runtime, 'package.json'));
  const {createCanvas, ImageData, loadImage} = local('@napi-rs/canvas');
  const {encoder, source:gifSource} = encoderAtPinnedRevision();
  const width = model.W, height = model.H, gif = encoder(width, height, {mergeEqual:false});
  const background = options.background ? options.background.slice(1).match(/../g).map(value => parseInt(value, 16))
    : scene.settings.fieldBackground === 'white' ? [255, 255, 255] : [0, 0, 0];
  const difference = options.difference === undefined ? scene.settings.showFrameDifference : options.difference === 'on';
  const frames = [], witnesses = [], palettes = new Map();
  const temporary = destination + '.partial-' + process.pid;
  const basename = path.basename(destination, path.extname(destination));
  fs.mkdirSync(path.dirname(destination), {recursive:true});
  fs.mkdirSync(path.join(__dirname, 'results'), {recursive:true});
  const output = await fs.promises.open(temporary, 'wx'), started = Date.now();
  let closed = false;
  try {
    for (let index = 0; index < count; index++) {
      const pass = first + index;
      const input = await model.renderWave(pass, {difference});
      if (input.length !== width * height * 4) throw Error('Native frame dimensions mismatch.');
      const rgba = opaquePixels(input, background), palette = paletteOf(rgba), key = palette.join(',');
      if (!palettes.has(key)) palettes.set(key, {id:palettes.size, colors:palette});
      const delayCentiseconds = Math.round((index + 1) * 100 / fps) - Math.round(index * 100 / fps);
      frames.push({index, pass, delayCentiseconds, rgbaSha256:hash(rgba), palette:palettes.get(key).id});
      gif.add(rgba, delayCentiseconds);
      await output.writeFile(Buffer.from(await gif.drain().arrayBuffer()));
      if (index === 0 || index === count - 1 || pass === scene.animatrix.pass) {
        const canvas = createCanvas(width, height), context = canvas.getContext('2d');
        context.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
        const bytes = canvas.toBuffer('image/png'), filename = basename + '-pass-' + pass + '.png';
        const decoded = await loadImage(bytes), check = createCanvas(width, height).getContext('2d');
        check.drawImage(decoded, 0, 0);
        if (hash(check.getImageData(0, 0, width, height).data) !== hash(rgba)) throw Error('PNG witness changed native pixels.');
        fs.writeFileSync(path.join(path.dirname(destination), filename), bytes, {flag:'wx'});
        witnesses.push({file:filename, pass, sha256:hash(bytes), rgbaSha256:hash(rgba), width, height, decodedExactRgba:true});
      }
      if (!index || (index + 1) % 32 === 0 || index === count - 1)
        console.log(JSON.stringify({phase:'render', pass, completed:index + 1, count, seconds:Math.round((Date.now() - started) / 1000)}));
    }
    await output.writeFile(Buffer.from(await gif.finish().arrayBuffer()));
    await output.close(); closed = true;
    const loopPixels = opaquePixels(await model.renderWave(first + count, {difference}), background);
    if (hash(loopPixels) !== frames[0].rgbaSha256) throw Error('Requested range does not close a native rendered cycle.');
    const cycleClosure = {nextPass:first + count, equalsFirstPass:first, exactNativeRgba:true,
      rgbaSha256:hash(loopPixels), endpointIncluded:false};
    console.log(JSON.stringify({phase:'decode-verify', count}));
    const verification = await verifyDecoded(temporary, frames, width, height);
    await fs.promises.rename(temporary, destination);
    const proof = {version:1, status:'rendered-and-decoded-exact', file:path.basename(destination), revision,
      sourceScene:{path:path.relative(root, scenePath).replaceAll('\\', '/'), sha256:hash(sceneBytes)}, gifSource,
      width, height, scale:1, firstPass:first, lastPass:first + count - 1, frameCount:count, fpsRequested:fps,
      durationSeconds:frames.reduce((sum, frame) => sum + frame.delayCentiseconds, 0) / 100,
      duplicatedFinalFrame:false, background, alpha:'opaque', audio:false, palette:'exact-per-frame',
      renderSettings:{showFrameDifference:difference, originalShowFrameDifference:scene.settings.showFrameDifference,
        backgroundOverride:options.background ?? null},
      bytes:fs.statSync(destination).size, sha256:hash(fs.readFileSync(destination)), verification, cycleClosure,
      palettes:[...palettes.values()], frames, witnesses,
      harness:['render.cjs', 'cycle.cjs'].map(file => ({file, sha256:hash(fs.readFileSync(path.join(__dirname, file)))})),
      runtime:JSON.parse(fs.readFileSync(path.join(runtime, 'package.json'), 'utf8')).dependencies};
    fs.writeFileSync(path.join(__dirname, 'results', 'render-' + basename + '.json'), JSON.stringify(proof, null, 2) + '\n');
    console.log(JSON.stringify({phase:'complete', file:destination, width, height, frames:count, sha256:proof.sha256, bytes:proof.bytes}));
  } finally { if (!closed) await output.close(); model.close?.(); }
}

if (require.main === module) main().catch(error => { console.error(error.stack); process.exitCode = 1; });
module.exports = {inspectGif, verifyDecoded, opaquePixels, paletteOf};
