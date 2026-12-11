'use strict';

// 1 и 0 — биты исходного ромба, точка — пустая клетка.
const original = [
  '.......1.......',
  '......1.1......',
  '.....1.0.1.....',
  '....1.1.1.1....',
  '...1.0.0.0.1...',
  '..1.1.0.0.1.1..',
  '.1.0.1.0.1.0.1.',
  '1.1.1.1.1.1.1.1',
  '.0.1.0.1.0.1.0.',
  '..0.0.1.1.0.0..',
  '...0.1.1.1.0...',
  '....0.0.0.0....',
  '.....0.1.0.....',
  '......0.0......',
  '.......0.......',
].map(line => [...line]);
const empty = '.';
const width = original[0].length;

function nextPass(previous) {
  const field = previous.map(row => row.slice());
  for (let row = 1; row < field.length; row++) {
    for (let column = 0; column < width; column++) {
      const above = field[row - 1][column];
      const old = previous[row][column];
      if (above !== empty) {
        field[row][column] = above === old ? empty : above;
      }
    }
  }
  return field;
}

function createCells(grid) {
  const cells = original.flat().map(() => document.createElement('span'));
  grid.append(...cells);
  return cells;
}

function draw(field, cells, target, source = -1) {
  field.flat().forEach((value, index) => {
    const cell = cells[index];
    cell.className = 'cell';
    cell.classList.toggle('one', value === '1');
    cell.classList.toggle('zero', value === '0');
    cell.classList.toggle('target', index === target);
    cell.classList.toggle('source', index === source);
    cell.textContent = value === empty ? '·' : value;
  });
}

function describe(value) {
  return value === empty ? 'пусто' : value;
}

const passInput = document.getElementById('pass');
const rowInput = document.getElementById('row');
const columnInput = document.getElementById('column');
const maxPass = Number(passInput.max);
const passes = [original];
for (let pass = 1; pass <= maxPass; pass++) {
  passes.push(nextPass(passes[pass - 1]));
}

const left = createCells(document.getElementById('before'));
const right = createCells(document.getElementById('after'));
const previousButton = document.getElementById('previous');
const nextButton = document.getElementById('next');
const passLabel = document.getElementById('pass-label');
const beforeCaption = document.getElementById('before-caption');
const afterCaption = document.getElementById('after-caption');
const explanation = document.getElementById('explanation');

function explain(pass, row, column) {
  const value = passes[pass][row][column];
  const address = `Строка ${row + 1}, столбец ${column + 1}.`;
  if (pass === 0) return `${address} В оригинале — ${describe(value)}.`;
  if (row === 0) return `${address} Верхняя строка сохраняется. В клетке — ${describe(value)}.`;

  const old = passes[pass - 1][row][column];
  const above = passes[pass][row - 1][column];
  const comparison = `Было ${describe(old)}, сверху уже ${describe(above)}.`;
  if (above === empty) return `${address} ${comparison} Значение сохраняется.`;
  if (above === old) return `${address} ${comparison} Биты совпали, клетка стала пустой.`;
  return `${address} ${comparison} Верхний бит записан в клетку.`;
}

function render() {
  const pass = passInput.valueAsNumber;
  if (!rowInput.validity.valid || !columnInput.validity.valid) return;
  if (!rowInput.value || !columnInput.value) return;
  const row = rowInput.valueAsNumber - 1;
  const column = columnInput.valueAsNumber - 1;
  const target = row * width + column;
  const before = Math.max(0, pass - 1);

  previousButton.disabled = pass === 0;
  nextButton.disabled = pass === maxPass;
  passLabel.textContent = pass === 0 ? 'Проход 0 · оригинал' : `Проход ${pass} из ${maxPass}`;
  beforeCaption.textContent = before === 0 ? 'Оригинал · проход 0' : `До · проход ${before}`;
  afterCaption.textContent = pass === 0 ? 'Оригинал · проход 0' : `После · проход ${pass}`;
  afterCaption.parentElement.hidden = pass === 0;
  draw(passes[before], left, target);
  draw(passes[pass], right, target, pass > 0 && row > 0 ? target - width : -1);
  explanation.textContent = explain(pass, row, column);
}

previousButton.addEventListener('click', () => {
  passInput.stepDown();
  render();
});
nextButton.addEventListener('click', () => {
  passInput.stepUp();
  render();
});
passInput.addEventListener('input', render);
for (const input of [rowInput, columnInput]) {
  input.addEventListener('input', render);
  input.addEventListener('change', () => {
    input.value = Math.min(Number(input.max), Math.max(Number(input.min), Math.round(input.valueAsNumber || 1)));
    render();
  });
}

render();
document.getElementById('explorer').hidden = false;
