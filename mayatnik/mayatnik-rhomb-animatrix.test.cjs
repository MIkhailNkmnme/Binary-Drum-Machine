const test = require("node:test");
const assert = require("node:assert/strict");
const {nextValue} = require("./mayatnik-rhomb-animatrix.js");

test("Code wave keeps blanks distinct from recorded zeros in both rules", () => {
  for (const rule of ["xor", "xnor"]) {
    for (const value of [-1, 0, 1]) {
      assert.equal(nextValue(-1, value, rule), value);
      assert.equal(nextValue(value, -1, rule), value);
    }
  }
});

test("XOR preserves the original wave and XNOR reverses collision cancellation", () => {
  const sweep = rule => [[0,0], [0,1], [1,0], [1,1]].map(([a,b]) => nextValue(a,b,rule));
  assert.deepEqual(sweep("xor"), [-1, 0, 1, -1]);
  assert.deepEqual(sweep(undefined), sweep("xor"));
  assert.deepEqual(sweep("xnor"), [0, -1, -1, 1]);
});
