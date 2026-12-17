// A frame is a MAYATNIK field. Empty (-1) is never a written zero.
window.SalutField = (() => {
  "use strict";
  const N = 64,
    period = 2 * (N - 1),
    cache = new Map();
  const firstCol = (r) => Math.floor((N - 1 - r) / 2);

  function centeredFrames(seed, duet) {
    const { W, H } = seed;
    const result = [{ ...seed, rows: [], hits: [], at: 0 }];
    const pass = [];
    const values = MAYATNIK.field(W, H, "empty").val;
    // Use the index within a row, not the screen column. Upper k sits
    // halfway between k and k+1 below, regardless of row parity.
    for (let r = H - 1; r >= 0; r--) {
      const start = r * W + firstCol(r);
      const below = (r + 1) * W + firstCol(r + 1);
      let hits = 0;
      for (let k = 0; k <= r; k++) {
        values[start + k] = seed.val[start + k];
        if (values[start + k] !== 1) continue;
        hits++;
        if (r + 1 < H) {
          values[below + k] = 0;
          values[below + k + 1] = 0;
        }
      }
      // Reuse the exact snapshots on descent so both children return.
      pass[r] = { val: values.slice(), hits };
    }
    for (let at = 1; at <= period; at++) {
      const front = Math.abs(N - at);
      const rows = duet ? [front, H - 1 - front] : [front];
      const val = pass[front].val.slice();
      const waveOf = duet ? new Uint8Array(val.length) : null;
      if (duet) {
        // Combine independent passes only after both have displaced their
        // own children. A written zero must not erase the other wave.
        const other = pass[rows[1]].val;
        for (let i = 0; i < val.length; i++) {
          if (other[i] === 1) waveOf[i] = 1;
          val[i] = Math.max(val[i], other[i]);
        }
      }
      result.push({ W, H, val, waveOf, rows, hits: rows.map((r) => pass[r].hits), at });
    }
    return result;
  }
  function build(lattice, duet, centered) {
    const W = lattice ? 2 * N - 1 : N;
    const seed = MAYATNIK.field(W, N, "empty");
    if (lattice) MAYATNIK.cone(seed, N - 1, N, null, undefined, null, undefined, "xor");
    else
      for (let r = 0; r < N; r++) {
        const first = firstCol(r);
        for (let k = 0; k <= r; k++) seed.val[r * W + first + k] = MAYATNIK.seedConeBit(r, k);
      }
    if (centered) return centeredFrames(seed, duet);
    // In two-wave mode the reflected half follows the opposite clock.
    // Keep the apex on each wave's own parity on the compact field.
    const paths = [];
    const pos = new Int16Array(W).fill(-1);
    for (let r = N - 1; r >= 0; r--) {
      const shift = duet && !lattice && r % 2 === 0 ? firstCol(r) & 1 : 0;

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
          const shift = duet && !lattice && r % 2 === 0 ? firstCol(r) & 1 : 0;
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
    const centered = state.centered && !state.lattice;
    const key = (centered ? 4 : state.lattice ? 2 : 0) + Number(state.duet);
    if (!cache.has(key)) cache.set(key, build(state.lattice, state.duet, centered));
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
