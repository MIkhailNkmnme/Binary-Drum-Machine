// A stream advances one cell at a time, even when the player skips frames.
// Phase identities survive reflection, colour changes and diagonal travel.
window.SalutWaves = (() => {
  "use strict";
  const HISTORY = 320;
  let current;

  function create(solo, interval, collision, centered, levels, everyStep = false) {
    const split = collision === "split";
    const { W, H } = solo[0];
    const period = solo.length - 1;
    const size = W * H;
    // Use the full triangle, including the holes between its edge bits.
    // The currently lit rows shrink and expand independently of this wall.
    const bounds = Array.from({ length: H }, (_, y) => {
      const row = solo[0].val.subarray(y * W, (y + 1) * W);
      return [row.findIndex((b) => b >= 0), row.findLastIndex((b) => b >= 0)];
    });
    function inside(x, y) {
      return y >= 0 && y < H && x >= bounds[y][0] && x <= bounds[y][1];
    }
    // A written zero is occupied. Only a true gap may receive a lateral bit.
    const masks = solo.slice(0, H + 1).map(({ val }) => val.map((b) => (b < 0 ? -1 : 0)));
    const cells = solo.map(({ val }) => {
      const one = [];
      val.forEach((b, i) => {
        if (b === 1) one.push(i);
      });
      return one;
    });
    const history = new Map();
    let tick, launches, waves, rays, previous;
    function reset() {
      tick = launches = 0;
      waves = [];
      rays = [];
      history.clear();
      previous = levels ? MayatnikRhombAreaFill.voidLevels(solo[0]) : null;
      history.set(0, { ...solo[0], levels: previous, stream: true, rising: 0, meetings: [], bounces: [], rayCount: 0, launches });
    }
    reset();

    function advance() {
      tick++;
      waves = waves.filter((w) => tick - w.start < period);
      if (everyStep || tick === 1 || (tick > H && (tick - H - 1) % interval === 0)) {
        waves.push({ id: launches++, start: tick, lost: new Uint8Array(W) });
      }
      const sources = waves.map((w) => solo[tick - w.start + 1]);
      const rows = sources.map((f) => f.rows[0]);
      const rising = sources.reduce((n, f) => n + Number(f.at <= H), 0);
      const val = masks[H - Math.min(...rows)].slice();
      const waveOf = new Uint8Array(size);
      const meetings = [], bounces = [];
      const slots = new Map();
      const exits = [];
      const hits = sources.map(f => collision ? 0 : f.hits[0]);
      function remove(bit) {
        // In the compact centred construction the next row creates new
        // bits. In the column construction the same bit moves or waits.
        if (bit.owner && !centered) bit.owner.lost[bit.i % W] = 1;
      }
      function enter(bit) {
        const { i } = bit;
        val[i] = 0;
        const other = slots.get(i);
        // Without a collision rule, overlaid bits survive independently.
        // The most recent launch determines the colour of a shared cell.
        if (!other || !collision) {
          slots.set(i, bit);
        } else if (other.id !== bit.id) {
          slots.delete(i);
          remove(other);
          remove(bit);
          meetings.push(i);
          if (split) exits.push({ i, left: other.id, right: bit.id });
        }
      }

      for (let k = 0; k < waves.length; k++) {
        const owner = waves[k],
          source = sources[k];
        for (const i of cells[source.at]) {
          if (owner.lost[i % W]) continue;
          enter({ i, owner, id: owner.id, k });
        }
      }
      for (const bit of rays) {
        const x = bit.i % W,
          y = Math.floor(bit.i / W);
        // Bounce off the base first. At a sloping side an incoming
        // diagonal reverses back into the triangle on this same tick.
        const dx = bit.dx, dy = bit.dy;
        if (y + bit.dy >= H) bit.dy = -1;
        if (!inside(x + bit.dx, y + bit.dy)) {
          bit.dx *= -1;
          if (y < H - 1) bit.dy = 1;
        }
        // A corner can turn both axes but is still one impact.
        if (dx !== bit.dx || dy !== bit.dy) bounces.push(bit.i);
        bit.i += bit.dy * W + bit.dx;
        enter(bit);
      }
      // Resolve a whole batch before checking the next one. Two newborn
      // bits targeting the same hole meet on this step. Every new batch
      // consumes previously empty cells, so a chain always terminates.
      let begin = 0;
      while (begin < exits.length) {
        const newborn = [];
        const end = exits.length;
        while (begin < end) {
          const { i, left, right } = exits[begin++];
          const x = i % W, y = Math.floor(i / W);
          if (inside(x - 1, y) && val[i - 1] === -1) newborn.push({ i: i - 1, id: left, dx: -1, dy: -1 });
          if (inside(x + 1, y) && val[i + 1] === -1) newborn.push({ i: i + 1, id: right, dx: 1, dy: 1 });
        }
        for (const bit of newborn) enter(bit);
      }
      rays = [];
      const centers = [];
      for (const [i, bit] of slots) {
        val[i] = 1;
        waveOf[i] = bit.id % 2;
        if (!bit.owner) {
          rays.push(bit);
          continue;
        }
        const source = sources[bit.k];
        if (collision && Math.floor(i / W) === rows[bit.k]) hits[bit.k]++;
        if (source.center?.index === i) centers.push(source.center);
      }
      const f = {
        W,
        H,
        at: tick,
        val,
        rows,
        hits,
        waveOf,
        centers,
        stream: true,
        everyStep,
        rising,
        meetings,
        bounces,
        launches,
        rayCount: rays.length,
      };
      if (levels) f.levels = previous = MayatnikRhombAreaFill.voidLevels(f, previous);
      history.set(tick, f);
      history.delete(tick - HISTORY);
    }
    return {
      solo,
      interval,
      collision,
      everyStep,
      levels,
      frame(n) {
        if (n <= tick && !history.has(n)) reset();
        while (tick < n) advance();
        return history.get(n);
      },
    };
  }

  function frame(n, state, solo) {
    const interval = Math.max(1, Math.min(64, Math.round(state.interval) || 16));
    const everyStep = !!state.everyStep;
    if (
      current?.solo !== solo ||
      current.interval !== interval ||
      current.collision !== state.collision ||
      current.everyStep !== everyStep ||
      current.levels !== state.levels
    ) {
      current = create(solo, interval, state.collision, state.centered, state.levels, everyStep);
    }
    return current.frame(n);
  }
  // The mixer can audition real events without rewinding the live stream.
  function examples(solo) {
    const sample = create(solo, 16, "split", false, false);
    const frames = { waves: solo[1] };
    for (let at = solo[0].H + 1; at <= solo.length; at++) {
      const f = sample.frame(at);
      if (f.meetings.length) frames.meetings ??= f;
      if (f.bounces.length) frames.bounces ??= f;
      if (frames.bounces && frames.meetings) break;
    }
    return frames;
  }
  return { frame, examples };
})();
