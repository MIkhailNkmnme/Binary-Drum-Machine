// Run with node tools/salut-checks/waves.cjs, without browser dependencies.
const assert = require("node:assert/strict");
global.window = global;
global.MAYATNIK = require("../../mayatnik/mayatnik-core.js");
require("../../issledovanie/salut/waves.js");
require("../../issledovanie/salut/field.js");

const split = { collision: "split", interval: 16, centered: false };
const cancel = { ...split, collision: "cancel" };
const index = (x, y) => 9 * y + x;

// The first phase and the newly launched one reach (4,3) on tick 8.
// They try to move again on tick 9. A cancelled bit must stay cancelled.
function fixture() {
  const frames = Array.from({ length: 13 }, (_, at) => ({
    ...MAYATNIK.field(9, 7, "empty"), rows: [Math.abs(7 - at)], at,
  }));
  for (const age of [1, 8]) frames[age].val[index(4, 3)] = 1;
  for (const age of [2, 9]) frames[age].val[index(4, 4)] = 1;
  return frames;
}
const solo = fixture();
const point = index(4, 3);
const off = SalutWaves.frame(8, cancel, solo);
assert.equal(off.val[point], 0);
assert.deepEqual(off.meetings, [point]);
assert.equal(off.val.includes(1), false);
assert.equal(SalutWaves.frame(9, cancel, solo).val.includes(1), false);
for (const [step, x, y] of [[8, 3, 3], [9, 2, 2], [10, 1, 1], [11, 0, 0], [12, 1, 1]]) {
  const f = SalutWaves.frame(step, split, solo);
  assert.equal(f.rayCount, 2);
  assert.equal(f.val[index(x, y)], 1);
  assert.equal(f.val[index(8 - x, 6 - y)], 1);
  assert.equal(f.val.filter(b => b === 1).length, 2);
  if (step === 8) assert.equal(f.val[point], 0);
}
const blocked = fixture();
blocked[6].val[index(3, 3)] = 0;
const oneSide = SalutWaves.frame(8, split, blocked);
assert.equal(oneSide.val[index(3, 3)], 0);
assert.equal(oneSide.val[index(5, 3)], 1);
assert.equal(oneSide.rayCount, 1);

// An incoming ray meets a bit from a different phase in the next frame.
const crossing = fixture();
crossing[2].val[index(2, 2)] = 1;
const next = SalutWaves.frame(9, split, crossing);
assert.equal(next.val[index(2, 2)], 0);
assert.equal(next.val[index(1, 2)], 1);
assert.equal(next.val[index(3, 2)], 1);

for (const layout of [{ lattice: true }, { lattice: false }, { lattice: false, centered: true }]) {
  const ordinary = { ...layout, duet: false };
  for (const rule of [cancel, split]) {
    const state = { ...rule, ...ordinary };
    for (let at = 0; at <= 64; at++) {
      assert.deepEqual(SalutField.frame(at, state).val, SalutField.frame(at, ordinary).val);
    }
    if (layout.lattice) {
      const apex = SalutField.frame(64, state);
      const x = (apex.W - 1) / 2;
      assert.equal(apex.val[x], 1);
      assert.equal(SalutField.frame(65, state).val[apex.W + x], -1);
      assert.equal(SalutField.frame(66, state).val[2 * apex.W + x], 0);
    }
    const a = SalutField.frame(125, state);
    assert.equal(a.rows.length, 5);
    assert.equal(a.launches, 5);
    assert.equal(a.rayCount > 0, rule === split);
    const far = SalutField.frame(1024, state);
    assert.equal(far.launches, 61);
    assert.ok(far.rows.length > 2);
    assert.deepEqual(SalutField.frame(125, state), a);
    assert.deepEqual(SalutField.frame(1024, state), far);
  }
}
const crowded = SalutField.frame(256, { ...split, lattice: true, interval: 1 });
assert.equal(crowded.rows.length, 126);
assert.equal(crowded.launches, 193);
assert.equal(SalutField.wrap(2048, split), 2048);
console.log("OK: cancellation, free sides, reflections, collisions, replay and 126 concurrent waves");
