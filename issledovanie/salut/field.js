// A frame is a MAYATNIK field. Empty (-1) is never a written zero.
window.SalutField = (() => {
  "use strict";
  const N = 64,
    period = 2 * (N - 1),
    cache = new Map();
  function build(lattice, duet) {
    const W = lattice ? 2 * N - 1 : N;
    const seed = MAYATNIK.field(W, N, "empty");
    if (lattice) MAYATNIK.cone(seed, N - 1, N, null, undefined, null, undefined, "xor");
    else
      for (let r = 0; r < N; r++) {
        const first = Math.floor((N - 1 - r) / 2);
        for (let k = 0; k <= r; k++) seed.val[r * W + first + k] = MAYATNIK.seedConeBit(r, k);
      }
    // In two-wave mode the reflected half follows the opposite clock.
    // Keep the apex on each wave's own parity on the compact field.
    const paths = [];
    const pos = new Int16Array(W).fill(-1);
    for (let r = N - 1; r >= 0; r--) {
      const shift = duet && !lattice && r % 2 === 0 ? Math.floor((N - 1 - r) / 2) & 1 : 0;

      for (let c = 0; c < W; c++) {
        if (seed.val[r * W + c] === 1) {
          pos[c + shift] = r;
        }
      }
      paths[r] = pos.slice();
    }
    const result = [{ ...seed, rows: [], hits: [], at: 0 }];
    for (let at = 1; at <= period; at++) {
      const front = Math.abs(N - at),
        rows = duet ? [front, N - 1 - front] : [front];
      const field = MAYATNIK.field(W, N, "empty");
      const hits = rows.map(() => 0);
      for (let c = 0; c < W; c++) {
        const wave = duet ? c % 2 : 0,
          row = rows[wave];
        const src = wave ? W - 1 - c : c;
        // In the native cone the two parities begin on consecutive rows.
        // A column is empty until it has encountered its first actual one.
        const y = paths[row][src];
        for (let r = row; r < N; r++) {
          const shift = duet && !lattice && r % 2 === 0 ? Math.floor((N - 1 - r) / 2) & 1 : 0;
          if (src >= shift && seed.val[r * W + src - shift] >= 0) field.val[r * W + c] = 0;
        }
        if (y !== -1) field.val[y * W + c] = 1;
        if (y === row) hits[wave]++;
      }
      result.push({ ...field, rows, hits, at });
    }
    return result;
  }
  function frame(at, state) {
    const key = Number(state.lattice) * 2 + Number(state.duet);
    if (!cache.has(key)) cache.set(key, build(state.lattice, state.duet));
    return cache.get(key)[at];
  }
  function levels(at, state) {
    for (let i = 0; i <= at; i++) {
      const f = frame(i, state);
      f.levels ??= MayatnikRhombAreaFill.voidLevels(f, i ? frame(i - 1, state).levels : undefined);
    }
    return frame(at, state).levels;
  }
  return { N, period, frame, levels };
})();
