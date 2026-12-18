// A frame is a MAYATNIK field. Empty (-1) is never a written zero.
window.SalutField = (() => {
  "use strict";
  let N = 64, period = 2 * (N - 1);
  const heights = [8, 16, 32, 64, 128],
    cache = new Map();
  const isStream = state => !!(state.collision || state.everyStep);
  function lastFrame(state, at = 0) {
    if (isStream(state)) return Math.max(1, Math.ceil(at / 256)) * 256;
    return period + (state.duet ? N - 1 : 0);
  }
  function wrap(at, state) {
    if (isStream(state)) return at;
    const start = state.duet ? N : 1;
    return at > lastFrame(state) ? start + ((at - start) % period) : at;
  }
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
    // The full preview includes the seed at the tip. The lattice has
    // no bit below it to carry up the axis during a wave.
    const source = lattice ? seed.val.slice() : seed.val;
    if (lattice) source[N - 1] = -1;
    // In two-wave mode the reflected half follows the opposite clock.
    // Keep the apex on each wave's own parity on the compact field.
    const paths = [];
    const pos = new Int16Array(W).fill(-1);
    for (let r = N - 1; r >= 0; r--) {
      const shift = duet && !lattice && r % 2 === 0 ? firstCol(r) & 1 : 0;

      for (let c = 0; c < W; c++) {
        if (source[r * W + c] === 1) {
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
          if (src >= shift && source[r * W + src - shift] >= 0) field.val[r * W + c] = 0;
        }
        if (y !== -1) field.val[y * W + c] = 1;
        if (y === row) hits[wave]++;
      }
      result.push({ ...field, rows, hits, at });
    }
    return result;
  }
  // Only the compact layouts carry the apex down the middle.
  // In the native cone the axis follows the same paths as every column.
  function descendCompact(f, state) {
    const wave = f.at > period ? 1 : 0;
    const row = f.rows[wave];
    const x = N / 2 - 1 + Number(!state.centered && state.duet && !wave);
    const index = row * f.W + x;
    if (!state.centered) {
      for (let i = x; i < f.val.length; i += f.W) {
        if (i !== index && f.val[i] === 1) f.val[i] = 0;
      }
    }
    const added = f.val[index] !== 1;
    if (added) f.hits[wave]++;
    f.val[index] = 1;
    if (f.waveOf) f.waveOf[index] = wave;
    f.center = { index, row, x, wave, seam: state.centered && row % 2 === 1 };
  }
  function sequence(state) {
    const centered = state.centered && !state.lattice;
    const key = (centered ? 4 : state.lattice ? 2 : 0) + Number(state.duet);
    if (!cache.has(key)) {
      const frames = build(state.lattice, state.duet, centered);
      if (state.duet) {
        const solo = sequence({ ...state, duet: false });
        for (let i = 1; i < N; i++) {
          // Store the second half of the steady loop before replacing
          // the initial ascent. Keep the history of void levels independent.
          frames.push({ ...frames[i], at: period + i });
          const { W, H, val, rows, hits } = solo[i];
          frames[i] = { W, H, val, rows, hits, at: i };
        }
      }
      if (!state.lattice) {
        for (let i = N; i < frames.length; i++) descendCompact(frames[i], state);
      }
      cache.set(key, frames);
    }
    return cache.get(key);
  }
  function frame(at, state) {
    if (isStream(state)) return SalutWaves.frame(at, state, sequence({ ...state, duet: false }));
    return sequence(state)[at];
  }
  function levels(at, state) {
    if (state.rhomb) {
      const f = display(at, state);
      return f.mirrorLevels ??= reflect(levels(at, { ...state, rhomb: false }), f.W);
    }
    if (isStream(state)) return frame(at, state).levels;
    for (let i = 0; i <= at; i++) {
      const f = frame(i, state);
      f.levels ??= MayatnikRhombAreaFill.voidLevels(f, i ? frame(i - 1, state).levels : undefined);
    }
    return frame(at, state).levels;
  }
  // A rhomb consists of two synchronized passes sharing their widest row.
  // Project before view filters, so a filter or rotation can address either half.
  function reflect(values, W) {
    const out = new values.constructor(2 * values.length - W);
    out.set(values);
    for (let i = 0; i < values.length - W; i += W)
      out.set(values.subarray(i, i + W), out.length - W - i);
    return out;
  }
  const mirrored = new WeakMap();
  function display(at, state) {
    const f = frame(at, state);
    if (!state.rhomb) return f;
    if (mirrored.has(f)) return mirrored.get(f);
    const { W, H } = f;
    const opposite = (row) => 2 * (H - 1) - row;
    const otherIndex = (i) => opposite(Math.floor(i / W)) * W + (i % W);
    const both = (events) => events?.flatMap(i => i < (H - 1) * W ? [i, otherIndex(i)] : [i]);
    const centers = f.centers || (f.center ? [f.center] : []);
    const result = {
      ...f, H: 2 * H - 1, val: reflect(f.val, W),
      waveOf: f.waveOf && reflect(f.waveOf, W),
      meetings: both(f.meetings), bounces: both(f.bounces),
      centers: centers.concat(centers.filter(c => c.row < H - 1).map(c =>
        ({ ...c, row: opposite(c.row), index: otherIndex(c.index) }))),
    };
    if (f.center && result.waveOf) result.waveOf[otherIndex(f.center.index)] = f.center.wave;
    mirrored.set(f, result);
    return result;
  }
  function configure(rows) {
    if (!heights.includes(rows)) rows = 64;
    if (N !== rows) {
      N = rows;
      period = 2 * (N - 1);
      cache.clear();
    }
    return N;
  }
  return { get N() { return N; }, get period() { return period; }, heights, configure,
    isStream, lastFrame, wrap, frame, display, levels };
})();
