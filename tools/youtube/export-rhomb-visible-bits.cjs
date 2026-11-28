'use strict';

const {closeSync, openSync, writeSync} = require('node:fs');
const {makeModel} = require('../mayatnik-journal/search-rhomb-routes.cjs');

const [output, lastArgument = '2049'] = process.argv.slice(2);
const end = Number(lastArgument);
if (!output || !Number.isSafeInteger(end) || end < 2) {
  throw Error('Укажите выходной файл и номер последнего кадра от 2.');
}

global.window = {MayatnikCellArea: require('../../mayatnik/mayatnik-cell-area.js')};
require('../../mayatnik/mayatnik-rhomb-pattern-colors.js');

const model = makeModel();
model.start({
  n: 1024, width: 2, height: 2, x: 'pendulum', y: 'off', route: 'cw',
  halfX: 'apart', halfY: 'together', rule: 'XOR', edge: 'contact',
  wholeHorizontalRhomb: true,
});
const {width, height, values} = model.snapshot();
const painter = window.MayatnikRhombPatternColors.create(width, height);
const left = 510, right = 1528, bottom = 510;
const cropWidth = right - left;
const cells = Buffer.alloc(cropWidth * bottom);
const fd = openSync(output, 'wx');
try {
  writeSync(fd, cells); // The GIF starts with the empty field.
  let current = model.snapshot().frame;
  for (let frame = 2; ; frame = Math.min(end, frame + 2)) {
    while (current < frame) {
      model.advance();
      current++;
    }
    const marks = painter.update(values, 'sides');
    for (let row = 0; row < bottom; row++) {
      const start = row * width + left;
      const outputStart = row * cropWidth;
      for (let column = 0; column < cropWidth; column++) {
        const index = start + column;
        cells[outputStart + column] = (marks[index >> 3] & (1 << (index & 7))) ? values[index] + 1 : 0;
      }
    }
    writeSync(fd, cells);
    if (frame % 128 === 0 || frame === end) console.error(`Кадр ${frame} из ${end}`);
    if (frame === end) break;
  }
} finally {
  closeSync(fd);
}
