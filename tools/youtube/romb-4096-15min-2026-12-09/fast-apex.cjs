'use strict';

// The offline renderer never seeks or expands its pinned field. Compact the
// current wave in place and use a byte mask for the same membership test.
const steps = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];
function advanceFixedApex({W, H, val}, wave, previous) {
  if (!wave.cells.size) return wave;
  const {bit, color} = wave;
  let state = wave.state;
  if (!state) {
    const mask = new Uint8Array(val.length);
    const indices = new Int32Array(val.length);
    const front = new Int32Array(val.length);
    let size = 0, frontSize = 0;
    for (const i of wave.cells) {
      mask[i] = 1;
      indices[size++] = i;
    }
    for (const i of wave.front) front[frontSize++] = i;
    state = {mask, indices, front, nextFront: new Int32Array(val.length), size, frontSize};
  }

  const {mask, indices, front, nextFront} = state;
  let size = 0, frontSize = 0;
  for (let n = 0; n < state.size; n++) {
    const i = indices[n];
    if (val[i] === bit) indices[size++] = i;
    else mask[i] = 0;
  }
  for (let n = 0; n < state.frontSize; n++) {
    const i = front[n];
    if (!previous && val[i] !== bit) continue;
    const x = i % W, y = Math.floor(i / W);
    for (const [dx, dy] of steps) {
      const col = x + dx, row = y + dy;
      if (col < 0 || col >= W || row < 0 || row >= H) continue;
      const next = row * W + col;
      if (val[next] !== bit || mask[next]) continue;
      mask[next] = 1;
      indices[size++] = next;
      nextFront[frontSize++] = next;
    }
  }
  Object.assign(state, {size, frontSize, front: nextFront, nextFront: front});
  return {bit, color, state, cells: {size, has: i => mask[i] !== 0}, front: {size: frontSize}};
}

module.exports = advanceFixedApex;
