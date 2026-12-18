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
  for (let y = 0; y < 7; y++) {
    const radius = Math.min(y, 4);
    frames[0].val[index(4 - radius, y)] = frames[0].val[index(4 + radius, y)] = 1;
  }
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
// The left ray hits the slope. The right ray reaches the bottom corner.
for (const [step, x, y, rx, ry] of [
  [8, 3, 3, 5, 3], [9, 2, 2, 6, 4], [10, 3, 3, 7, 5],
  [11, 4, 4, 8, 6], [12, 5, 5, 7, 5],
]) {
  const f = SalutWaves.frame(step, split, solo);
  assert.equal(f.rayCount, 2);
  assert.deepEqual(f.bounces, step === 10 ? [index(2, 2)] : step === 12 ? [index(8, 6)] : []);
  assert.equal(f.val[index(x, y)], 1);
  assert.equal(f.val[index(rx, ry)], 1);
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
assert.equal(next.val[index(1, 2)], -1); // beyond the left edge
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
      assert.equal(apex.val[x], -1);
      assert.deepEqual(apex.hits, [0]);
      assert.equal(SalutField.frame(65, state).val[apex.W + x], -1);
      assert.equal(SalutField.frame(66, state).val[2 * apex.W + x], 0);
    }
    const a = SalutField.frame(125, state);
    assert.equal(a.rows.length, 5);
    assert.equal(a.launches, 5);
    // Compact rows are occupied up to both edges. The background beyond
    // them used to be treated as a free slot for a new diagonal.
    assert.equal(a.rayCount > 0, rule === split && layout.lattice);
    const far = SalutField.frame(1024, state);
    assert.equal(far.launches, 61);
    assert.ok(far.rows.length > 2);
    assert.deepEqual(SalutField.frame(125, state), a);
    assert.deepEqual(SalutField.frame(1024, state), far);
  }
}
// Check every written cell (including zeros left by collisions) against
// the exact 127 by 64 triangle, even with overlapping launches.
for (const interval of [1, 16, 64]) {
  const state = { ...split, lattice: true, interval };
  for (let at = 1; at <= 1024; at++) {
    const { val, W } = SalutField.frame(at, state);
    for (let i = 0; i < val.length; i++) {
      if (val[i] >= 0 && Math.abs(i % W - 63) > Math.floor(i / W))
        assert.fail("outside triangle at " + [interval, at, i]);
    }
  }
}
// Each step launches a front at the base, including during the first ascent.
// A full pass includes the two turning rows once, hence 64 up and 62 back.
for (const layout of [{ lattice: true }, { lattice: false }, { lattice: false, centered: true }]) {
  for (const collision of ["", "cancel", "split"]) {
    const state = { ...layout, everyStep: true, collision, interval: 32 };
    const zero = SalutField.frame(0, state);
    assert.equal(zero.launches, 0);
    assert.equal(zero.val.filter(b => b === 1).length, 729);
    let bounced = false;
    for (let at = 1; at <= 320; at++) {
      const f = SalutField.frame(at, state);
      assert.equal(f.launches, at);
      assert.equal(f.rows.length, Math.min(at, 126));
      assert.equal(f.rising, Math.min(at, 64));
      assert.equal(f.rows.at(-1), 63);
      f.rows.forEach((row, k) => assert.equal(row, Math.abs(64 - (f.rows.length - k))));
      if (!collision) {
        assert.equal(f.meetings.length, 0);
        assert.equal(f.rayCount, 0);
        assert.equal(f.hits.at(-1), 64);
      }
      if (layout.lattice) {
        if (at === 2 && collision) assert.ok(f.meetings.length);
        if (f.bounces.length) bounced = true;
        for (let i = 0; i < f.val.length; i++) {
          if (f.val[i] >= 0 && Math.abs(i % f.W - 63) > Math.floor(i / f.W))
            assert.fail("outside triangle on continuous launch at " + [collision, at, i]);
        }
      }
    }
    if (layout.lattice) assert.equal(bounced, collision === "split");
    const rewind = SalutField.frame(65, state);
    assert.equal(SalutField.frame(512, state).launches, 512);
    assert.deepEqual(SalutField.frame(65, state), rewind);
    assert.equal(SalutField.frame(1, state).rows.length, 1);
  }
}
const crowded = SalutField.frame(256, { ...split, lattice: true, interval: 1 });
assert.equal(crowded.rows.length, 126);
assert.equal(crowded.launches, 193);
assert.equal(SalutField.wrap(2048, split), 2048);
console.log("OK: cancellation, free sides, reflections, collisions, replay and 126 concurrent waves");
