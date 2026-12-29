const test = require('node:test');
const assert = require('node:assert/strict');
const { calculate, parseLengths } = require('./bit-combinations.js');

test('Группы строк, пределы ввода и разные длины', () => {
  assert.deepEqual(parseLengths('2 × 10, 1x7  2х5\n3'), [10,10,7,5,5,3]);
  for (const invalid of ['0','-1','257×2','5.2','1×','']) assert.throws(()=>parseLengths(invalid));
  const p = { lengths: [2,10,15,20,30,50,70], minParts:7, maxParts:7, minLen:10,
    maxLen:15, target:72, reuse:true };
  assert.equal(calculate(p).total, 7n*130n*141n**6n+21n*135n**2n*141n**5n);
  assert.equal(calculate({...p,reuse:false}).total,0n);
  assert.equal(calculate({...p,target:0}).total,766n**7n);
  assert.throws(()=>calculate({...p,target:257}));
  assert.throws(()=>calculate({...p,minParts:8}));
});

test('256 символов без округления, одна строка, неподходящая длина',()=>{
  const p={lengths:[10],minParts:256,maxParts:256,minLen:1,maxLen:1,target:256,reuse:true};
  assert.equal(calculate(p).total,10n**256n);
  assert.equal(calculate({...p,target:255}).total,0n);
  assert.equal(calculate({...p,reuse:false}).total,0n);
});

test('Шесть строк по 10, пять частей от 1 до 2', () => {
  const p = { lengths: Array(6).fill(10), minParts: 5, maxParts: 5,
    minLen: 1, maxLen: 2, target: 7, special: null, anyOrder: true, reuse: true };
  // Семь символов требуют двух двойных частей. Их места выбираются 10 способами.
  assert.equal(calculate(p).total, 6_298_560_000n);
  assert.equal(calculate({ ...p, reuse: false }).total, 583_200_000n);
  assert.equal(calculate({ ...p, target: 0 }).total, 114n ** 5n);
  assert.equal(calculate({ ...p, target: 0, minParts: 10, maxParts: 10 }).total, 114n ** 10n);
});

// Перебираем каждую строку и каждое начало и окончание вырезки.
// Условия длин проверяем только после сборки, независимо от алгоритма страницы.
function brute(p, parts = [], used = new Set()) {
  const { special, minLen, maxLen, target } = p;
  const fits = i => parts.every((len, j) => j === i
    ? special.min <= len && len <= special.max
    : minLen <= len && len <= maxLen);
  let count = 0n;
  if (parts.length >= p.minParts && (!target || parts.reduce((a, b) => a + b, 0) === target)) {
    // Даже если особую часть можно назначить несколькими способами, сборка одна.
    const valid = !special ? fits(-1) : p.anyOrder
      ? parts.some((_, i) => fits(i)) : fits(special.position - 1);
    if (valid) count++;
  }
  if (parts.length === p.maxParts) return count;
  for (const [row, length] of p.lengths.entries()) {
    if (!p.reuse && used.has(row)) continue;
    const next = new Set(used).add(row);
    for (let start = 0; start < length; start++)
      for (let end = start + 1; end <= length; end++)
        count += brute(p, [...parts, end - start], next);
  }
  return count;
}

test('Прямой перебор сдвигов, повторов строк и пересечений диапазонов', () => {
  for (const special of [null, { position: 2, min: 2, max: 3 }, { position: 1, min: 3, max: 3 }])
    for (const anyOrder of [false, true])
      for (const reuse of [false, true])
        for (const target of [0, 4, 5]) {
          const p = { lengths: [1, 2, 3], minParts: 2, maxParts: 3,
            minLen: 1, maxLen: 2, target, special, anyOrder, reuse };
          assert.equal(calculate(p).total, brute(p), JSON.stringify(p));
        }
});
