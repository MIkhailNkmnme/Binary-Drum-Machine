'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {createRequire} = require('node:module');
const [, , runtime, folder, variant, releaseTitle] = process.argv;
if (!runtime || !folder) throw Error('Usage: node intro.cjs RUNTIME RENDER_DIRECTORY');
const {createCanvas, loadImage} = createRequire(path.resolve(runtime, 'package.json'))('@napi-rs/canvas');
const wide = variant === 'wide';
const colored = variant === 'color';
const singleSeam = colored || wide || variant === 'single';
const width = 2048, height = 1024;
const canvas = createCanvas(width, height), ctx = canvas.getContext('2d');
const native = colored ? createCanvas(width / 2, height / 2) : canvas;
const nativeContext = native.getContext('2d');
const sourceHeight = colored ? height / 2 : height;
const sourceWidth = (colored ? width / 2 : width) + Number(singleSeam);
const sampleFrame = colored ? 512 : 1024;
const finalFrame = colored ? 1569 : 1024;
const paper = '#eef7fa', muted = '#a1c1d4', blue = '#79bcd9';

function background() {
  const light = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, width * .65);
  light.addColorStop(0, '#162f45');
  light.addColorStop(1, '#04080e');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, width, height);
}
function write(name) {
  if (colored) nativeContext.drawImage(canvas, 0, 0, native.width, native.height);
  fs.writeFileSync(path.join(folder, name), native.toBuffer('image/png'));
}
function text(message, x, y, size, color = paper) {
  ctx.fillStyle = color;
  ctx.font = (size >= 68 ? '600 ' : '400 ') + size + 'px DejaVu Sans';
  ctx.fillText(message, x, y);
}
function center(message, x, y, size, color) {
  ctx.textAlign = 'center';
  text(message, x, y, size, color);
  ctx.textAlign = 'left';
}
function heading(title, caption) {
  background();
  text(title, 90, 126, 80);
  text(caption, 94, 198, 40, muted);
}
function line(x1, y1, x2, y2, color = blue, thickness = 4) {
  ctx.beginPath();
  ctx.moveTo(x1,y1);
  ctx.lineTo(x2,y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = thickness;
  ctx.stroke();
}
function bit(value, x, y, size = 66) {
  ctx.fillStyle = value ? '#000' : '#fff';
  ctx.fillRect(x - size/2, y - size/2, size, size);
  ctx.strokeStyle = '#769bad';
  ctx.lineWidth = 2;
  ctx.strokeRect(x - size/2, y - size/2, size, size);
  center(String(value), x, y + 14, 38, value ? paper : '#0a1015');
}
function capsule(title, x, y, size = 42) {
  ctx.font = size + 'px DejaVu Sans';
  const rectWidth = ctx.measureText(title).width + 52;
  ctx.fillStyle = '#070e17';
  ctx.fillRect(x, y - size - 12, rectWidth, size + 31);
  text(title, x + 26, y, size);
}

async function overview(frame, name) {
  const source = await loadImage(path.join(folder, 'full-' + frame + '.png'));
  const fieldStart = Math.floor((source.width - sourceWidth) / 2);
  ctx.drawImage(source, fieldStart, 0, sourceWidth, sourceHeight, 0, 0, width, height);
  if (frame === 1) {
    capsule(releaseTitle || (colored ? 'Цветной XOR-бинокль' : 'XOR-бинокль ЧБ'), 52, 914, releaseTitle ? 55 : 72);
    text(wide ? '2N · стык в один ряд · кадр 1' : singleSeam ? 'Стык в один ряд · кадр 1' : 'Кадр 1', 79, 978, 36, muted);
  } else {
    capsule('Всё поле · кадр ' + frame, 52, 965);
  }
  write(name);
}

async function labeledField() {
  background();
  text('Верх и низ вместе', 72, 105, 71);
  ctx.textAlign = 'right';
  text('Кадр ' + finalFrame, 1952, 101, 40, muted);
  ctx.textAlign = 'left';

  const image = await loadImage(path.join(folder, 'full-' + finalFrame + '.png'));
  const x = 72, y = 145, pictureWidth = 1504, pictureHeight = 752;
  const right = x + pictureWidth, seam = y + pictureHeight / 2;
  const fieldStart = Math.floor((image.width - sourceWidth) / 2);
  ctx.drawImage(image, fieldStart, 0, sourceWidth, sourceHeight, x, y, pictureWidth, pictureHeight);
  ctx.strokeStyle = '#40617b';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, pictureWidth, pictureHeight);

  const labelX = 1636;
  line(right, 319, labelX - 14, 319);
  text('Верхняя часть', labelX, 324, 39);
  text(colored ? 'Строки 0–511' : 'Строки 0–1023', labelX, 379, 31, muted);
  text('Врата битпространства', labelX, 439, 27, muted);

  line(right, seam, labelX - 14, seam);
  text(colored ? 'Стык · строка 511' : singleSeam ? 'Стык · строка 1023' : 'Стык · 1023 / 1024', labelX, seam + 9, 28, blue);

  line(right, 698, labelX - 14, 698);
  text('Нижняя часть', labelX, 703, 39);
  text(colored ? 'Строки 512–1022' : singleSeam ? 'Строки 1024–2046' : 'Строки 1024–2047', labelX, 758, 31, muted);

  const leftWindow = x + pictureWidth / 4, rightWindow = right - pictureWidth / 4;
  ctx.setLineDash([10, 9]);
  for (const column of [leftWindow, rightWindow]) {
    line(column, y, column, y + pictureHeight, '#84b8d6', 2);
  }
  ctx.setLineDash([]);
  center('Пунктир отмечает центральное окно ролика', x + pictureWidth / 2, 964, 35, muted);
  write('together-' + finalFrame + '.png');
}

async function render() {
  const scenes = [];
  for (const [frame, count] of [[1,36],[32,18],[sampleFrame / 2,18],[sampleFrame,24]]) {
    const name = 'intro-field-' + frame + '.png';
    await overview(frame, name);
    scenes.push({name, count});
  }

  heading('Две вершины идут навстречу', 'За один кадр обе ветви сдвигаются на один столбец.');
  const axes = [[280,1768], [530,1518], [841,1207], wide ? [1005,1043] : [1024,1024]];
  const positions = colored
    ? [[1, '511 и 1535'], [256, '766 и 1280'], [512, '1022 и 1024'], [513, '1023']]
    : wide
    ? [[1, '1023 и 3072'], [512, '1534 и 2561'], [1024, '2046 и 2049'], [1025, '2047 и 2048']]
    : [[1, '1023 и 3071'], [512, '1534 и 2560'], [1024, '2046 и 2048'], [1025, '2047']];
  positions.forEach(([frame, columns], i) => {
    const y = 335 + i*167;
    line(245, y, 1803, y, '#395973');
    line(1024, y - 36, 1024, y + 36, '#395973');
    for (const x of new Set(axes[i])) {
      ctx.fillStyle = blue;
      ctx.fillRect(x - 9, y - 9, 18, 18);
    }
    text('Кадр ' + frame, 245, y - 23, 37);
    center('x = ' + columns, 1024, y + 62, 35, muted);
  });
  write('01-motion.png');
  scenes.push({name:'01-motion.png', count:72});

  heading('Верх растёт от единицы', 'Каждая новая клетка читает двух соседей из строки выше.');
  const rows = [[1],[1,1],[1,0,1],[1,1,1,1],[1,0,0,0,1]];
  rows.forEach((values, row) => values.forEach((value, column) =>
    bit(value, 548 + (2 * column - row) * 57, 324 + row * 124)));
  text('1 ⊕ 1 = 0', 1130, 457, 79);
  text('1 ⊕ 0 = 1', 1130, 602, 79);
  text('Биты записываются на общей решётке.', 1130, 747, 37, muted);
  write('02-upper.png');
  scenes.push({name:'02-upper.png', count:72});

  heading(singleSeam ? 'Стык в один ряд' : 'Низ сужается от основания',
    singleSeam ? 'Первый узкий ряд сразу вычисляется из общей строки.' :
      'Широкая строка копируется через середину. Дальше пары снова дают XOR.');
  const seam = [1,1,1,1,1];
  seam.forEach((value, i) => bit(value, 525 + i*245, 342));
  if (!singleSeam) line(110, 412, 1090, 412);
  text(singleSeam ? 'Общий ряд' : 'Основание верха', 114, 366, 31, muted);
  if (!singleSeam) {
    text('Копия внизу', 114, 529, 31, muted);
    seam.forEach((value, i) => bit(value, 525 + i*245, 512));
  } else {
    text('Первый узкий ряд', 114, 699, 31, muted);
  }
  const start = singleSeam ? 383 : 553;
  [0,0,0,0].forEach((value, i) => {
    const x = 647.5 + i*245;
    line(x - 122.5, start, x, 650, '#4a7894');
    line(x + 122.5, start, x, 650, '#4a7894');
    bit(value, x, 685);
  });
  [0,0,0].forEach((value, i) => {
    const x = 770 + i * 245;
    if (singleSeam) {
      line(x - 122.5, 725, x, 821, '#4a7894');
      line(x + 122.5, 725, x, 821, '#4a7894');
    }
    bit(value, x, 856);
  });

  write('03-lower.png');
  scenes.push({name:'03-lower.png', count:72});

  heading('Кадр ' + sampleFrame + ' · центральное окно',
    colored ? 'Золото и синеву задаёт палитра сцены. Оттенки областей зависят от дырок.' :
      wide ? 'Вершины ещё по разные стороны оси. В самом низу остались две клетки.' :
      singleSeam ? 'Две ветви почти заполнили окно. Внизу осталась одна пустая клетка.' :
      '1024 = 2¹⁰. XOR по соседям создаёт рисунок на двоичных масштабах.');
  const tile = await loadImage(path.join(folder, 'lower-center-' + sampleFrame + '.png'));
  const plateWidth = 1366;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(tile, 90, 259, plateWidth, 683);
  const cropSize = colored ? '1023 × 511' : `${wide ? 2048 : 2047} × ${singleSeam ? 1023 : 1024}`;
  text(cropSize, 1500, 413, 65);
  text('Биты в окне', 1505, 469, 36, muted);
  text(colored ? 'Общий столбец' : wide ? 'Нижние клетки' : singleSeam ? 'Не записана клетка' : 'Слева и справа', 1505, 615, 36, muted);
  text(colored ? 'x = 1023' : wide ? 'x = 2047 и 2048' : singleSeam ? '(2047, 2046)' : 'дальше не показываем', 1505, 670, 36, muted);
  text(colored ? 'Встреча на кадре 513' : wide ? 'Смена сторон · кадр 1026' : 'Встреча на кадре 1025', 1505, 805, 34, blue);
  write('04-window.png');
  scenes.push({name:'04-window.png', count:84});
  fs.writeFileSync(path.join(folder, 'intro.json'), JSON.stringify(scenes, null, 2) + '\n');

  heading('Врата битпространства', 'Часть 2 · верхняя половина · кадры 1024–2048');
  const upper = await loadImage(path.join(folder, 'upper-center-1024.png'));
  ctx.drawImage(upper, 360, 264, 1328, 664);
  write('part-two.png');
  await labeledField();
}

render().catch(error => { console.error(error); process.exitCode = 1; });
