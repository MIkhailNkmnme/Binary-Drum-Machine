'use strict';

const {readFileSync} = require('node:fs');
const {resolve} = require('node:path');
const {makeModel, verifyWitness} = require('./search-rhomb-routes.cjs');
const {patterns, scanGrid, steps} = require('./search-rhomb-sequences.cjs');
const directions = ['→', '↓', '↘', '↙'];
const lastShort = 29;
const lastLength = 40;
const reach = 2 * (lastShort - 1);
const initialRows = [...readFileSync(resolve(__dirname, '../../_js/initial-rows.js'), 'utf8')
  .split(']);', 1)[0].matchAll(/"([01]+)"/g)].map(match => match[1]);

function firstSmall(snapshot, word) {
  const {width, values, bounds} = snapshot;
  for (let row = bounds.top; row < bounds.bottom; row++) for (let col = bounds.left; col <= bounds.right; col++) {
    if (values[row * width + col] !== Number(word.at(-1))) continue;
    for (const [direction, [dx, dy]] of steps.entries()) {
      const x = col - dx * (word.length - 1), y = row - dy * (word.length - 1);
      if (x < bounds.left || x > bounds.right || y < bounds.top) continue;
      let index = 0;
      while (index < word.length && values[(y + dy * index) * width + x + dx * index] === Number(word[index])) index++;
      if (index === word.length) return {length: word.length, direction: directions[direction], frame: snapshot.frame,
        row: y + 1, column: x + 1, endRow: row + 1, endColumn: col + 1};
    }
  }
  return null;
}

function compare(file) {
  const saved = JSON.parse(readFileSync(file, 'utf8'));
  const configuration = saved.configuration;
  if (!configuration.wholeHorizontalRhomb || configuration.period !== saved.checked) {
    throw Error('Нужен результат полного периода с границами целого ромба: ' + file);
  }
  const model = makeModel();
  const mask = new Uint8Array(patterns.length);
  mask.fill(1, 0, lastShort - 4);
  const short = new Map();
  const small = new Set([1, 2, 3, 4]);
  model.start(configuration);
  let shortSearchThrough = 0;
  for (let frame = 1; frame <= saved.checked; frame++) {
    const snapshot = model.snapshot();
    shortSearchThrough = frame;
    for (const length of small) {
      const match = firstSmall(snapshot, initialRows[length]);
      if (match) {
        short.set(length, match);
        small.delete(length);
      }
    }
    const {bounds, changedBounds} = snapshot;
    // Every new occurrence of a word of length at most 29 intersects
    // the changed region. The margin retains both ends of its bit sequence.
    const area = {
      left: Math.max(bounds.left, changedBounds.left - reach),
      right: Math.min(bounds.right, changedBounds.right + reach),
      top: Math.max(bounds.top, changedBounds.top - reach),
      bottom: Math.min(bounds.bottom, changedBounds.bottom + reach),
    };
    for (const [length, [[direction, , row, column, endRow, endColumn]]] of
      scanGrid(snapshot.width, snapshot.height, {...snapshot, bounds: area}, mask)) {
      verifyWitness(snapshot, length, direction, row, column);
      short.set(length, {length, direction: directions[direction], frame, row, column, endRow, endColumn});
    }
    if (short.size === lastShort || frame === saved.checked) break;
    model.advance();
  }
  const matches = [...short.values(), ...saved.matches.filter(match => match.length <= lastLength)]
    .sort((a, b) => a.length - b.length);
  const lengths = new Set(matches.map(match => match.length));
  const absent = Array.from({length: lastLength}, (_, index) => index + 1).filter(length => !lengths.has(length));
  return {configuration, shortSearchThrough, fullPeriodThrough: saved.checked, matches, absent};
}

const files = process.argv.slice(2);
if (!files.length) throw Error('Укажите файлы result-*.json из сплошного поиска 30–70.');
const report = {version: 1, lengths: [1, lastLength], coordinates: 'one-based',
  method: 'First hit per word and variant; lengths 1–29 scanned from frame 1 and 30–40 taken from the completed run.',
  variants: files.map(compare)};
console.log(JSON.stringify(report, null, 2));
