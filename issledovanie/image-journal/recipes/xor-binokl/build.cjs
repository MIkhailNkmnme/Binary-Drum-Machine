'use strict';

const {execFileSync} = require('node:child_process');
const {createRequire} = require('node:module');
const fs = require('node:fs');
const path = require('node:path');

const [, , runtime, destination, ffmpeg = 'ffmpeg'] = process.argv;
if (!runtime || !destination) throw Error('Usage: node build.cjs RUNTIME OUTPUT [FFMPEG]');
const {createCanvas, loadImage} = createRequire(path.resolve(runtime, 'package.json'))('@napi-rs/canvas');
const output = path.resolve(destination);
const source = path.resolve(__dirname, '../../../bitnokol');
const frames = JSON.parse(fs.readFileSync(path.join(__dirname, 'frames.json'), 'utf8'));
fs.mkdirSync(output, {recursive:true});

async function build() {
  const width = 1080, height = 628, pictureHeight = 524;
  const canvas = createCanvas(width, height), ctx = canvas.getContext('2d');
  for (const [i, frame] of frames.entries()) {
    const image = await loadImage(path.join(source, frame.path));
    const [x, y, w, h] = frame.crop ?? [0, 0, image.width, image.height];
    const scale = Math.min(width / w, pictureHeight / h);
    const dw = Math.round(w * scale), dh = Math.round(h * scale);

    ctx.fillStyle = '#071019';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(image, x, y, w, h, (width - dw) / 2, 86 + (pictureHeight - dh) / 2, dw, dh);
    ctx.fillStyle = '#eef5fa';
    ctx.font = '600 26px DejaVu Sans';
    ctx.fillText(frame.version, 25, 35);
    ctx.textAlign = 'right';
    ctx.fillText('Кадр ' + frame.frame, width - 25, 35);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#a7c9da';
    ctx.font = '20px DejaVu Sans';
    ctx.fillText(frame.view, 25, 64);
    fs.writeFileSync(path.join(output, 'frame-' + String(i + 1).padStart(2, '0') + '.png'), canvas.toBuffer('image/png'));
  }
  execFileSync(ffmpeg, ['-v','error','-y','-framerate','2/3','-i',path.join(output,'frame-%02d.png'),
    '-filter_complex','[0:v]split[frames][palette];[palette]palettegen=stats_mode=single:max_colors=256[colors];[frames][colors]paletteuse=new=1:dither=none',
    '-loop','0',path.join(output,'xor-binokl-keyframes.gif')], {stdio:'inherit'});
}

build().catch(error => { console.error(error); process.exitCode = 1; });
