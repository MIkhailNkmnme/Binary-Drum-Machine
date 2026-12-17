// View operations never mutate a source frame. Index maps carry the original
// coordinates so attached colours and the preceding frame survive projection.
window.SalutView = (() => {
  "use strict";
  const colors = MayatnikRhombAreaFill;
  const ink = (hex) => parseInt("ff" + hex.slice(5, 7) + hex.slice(3, 5) + hex.slice(1, 3), 16) >>> 0;
  const inverse = (value) => (value ? (value ^ 0xffffff) >>> 0 : 0);
  const rainbow = colors.inks("rainbow");
  function project(f, old, s, levels, strobe) {
    const { W, H } = f,
      size = W * H,
      mid = Math.floor(W / 2);
    // For pairs a zero still needs its complementary one after projection.
    const hideZero = s.blend && !(s.centered && s.pairs);
    const base = [hideZero ? 0 : ink(s.zeroColor), ink(s.one), ink(s.other)];
    if (strobe.bits) [base[0], base[1]] = [base[1], base[0]];
    const even = (x) => (x % 2 === 0 ? "even" : "odd");
    const rows = [],
      columns = new Int16Array(W).fill(-1);
    for (let r = 0; r < H; r++) {
      if (s[even(r + 1) + "Row"]) rows.push(r);
      else if (!s.pack) rows.push(s.fill === "down" && r > 0 ? r - 1 : s.fill === "previous" ? r + H : -1);
    }
    const cut = s.trim ? s.trimCount : 0;
    if (W % 2) columns[mid] = mid;
    for (const dir of [-1, 1]) {
      const start = dir < 0 ? mid - 1 : Math.ceil(W / 2);
      let dest = start;
      for (let d = 1; d <= mid - cut; d++) {
        const x = start + dir * (d - 1 + cut);
        const hidden =
          s.columns === even(d) ||
          (s.columns === "leftEven" && even(d) === (dir < 0 ? "even" : "odd")) ||
          (s.columns === "leftOdd" && even(d) === (dir < 0 ? "odd" : "even"));
        if (hidden && s.columnAction === "pack") continue;
        columns[dest] = !hidden
          ? x
          : s.columnAction === "previous"
            ? x + W
            : s.columnAction === "copy"
              ? x + (d === 1 ? dir : -dir)
              : -1;
        dest += dir;
      }
    }
    const bits = new Int8Array(size).fill(-1),
      words = new Uint32Array(size);
    function color(b, i, source = f) {
      if (b === 0 && hideZero) return 0;
      if (b < 1 && levels) return rainbow[(levels[i] & 7 || 1) - 1];
      if (b < 0) return 0;
      const wave = source.center?.index === i ? source.center.wave : (source.waveOf?.[i] ?? (i % W) % 2);
      return b === 1 && (source.stream || source.rows.length === 2) && wave ? base[2] : base[b];
    }
    for (let y = 0; y < rows.length; y++)
      for (let x = 0; x < W; x++) {
        const r = rows[y],
          c = columns[x];
        if (r < 0 || c < 0 || c >= W * 2) continue;
        const masked = !s[even(x + y) + "Board"];
        if (masked && !s.boardPrev) continue;
        const source = masked || r >= H || c >= W ? old : f;
        const j = (r % H) * W + (c % W),
          i = y * W + x,
          b = source.val[j];
        if ((b === 0 && s.hide0) || (b === 1 && s.hide1)) {
          if (
            !(
              (c % W > 0 && source.val[j - 1] === b) ||
              (c % W < W - 1 && source.val[j + 1] === b) ||
              source.val[j - W] === b ||
              source.val[j + W] === b
            )
          )
            continue;
        }
        bits[i] = b;
        words[i] = color(b, j, source);
      }
    if (s.unfold) {
      const src = bits.slice(),
        tones = words.slice();
      const vertical = ["up", "down", "triangleUp"].includes(s.direction);
      const towardsEnd = ["down", "right"].includes(s.direction);
      const length = vertical ? H : W;
      const lift =
        s.direction === "triangleUp"
          ? colors.triangleLiftRows({ source: { W, val: src }, firstRow: 0, endRow: H }, false)
          : null;
      bits.fill(-1);
      words.fill(0);
      for (let line = 0; line < (vertical ? W : H); line++) {
        const index = (p) => (vertical ? p * W + line : line * W + p);
        let gap = 0;
        if (!lift) while (gap < length && src[index(towardsEnd ? length - 1 - gap : gap)] < 0) gap++;
        for (let p = 0; p < length; p++) {
          const q = lift ? lift(p, line) : p + (towardsEnd ? -gap : gap);
          const dst = index(p);
          const i = index(q);
          const x = dst % W,
            y = Math.floor(dst / W);
          const out = (s.turned ? H - 1 - y : y) * W + (s.mirrored !== s.turned ? W - 1 - x : x);
          let b = q < 0 || q >= length ? -1 : src[i];
          if (s.xor && (b >= 0 || src[out] >= 0)) b = Number(b === 1) ^ Number(src[out] === 1);
          bits[out] = b;
          words[out] = s.recolor || s.xor ? color(b, out) : q >= 0 && q < length ? tones[i] : 0;
        }
      }
    }
    if (strobe.paint) {
      for (let i = 0; i < size; i++) words[i] = inverse(words[i]);
      for (let i = 0; i < base.length; i++) base[i] = inverse(base[i]);
    }
    return { W, H, bits, words, base };
  }
  function layout(image, s, sub) {
    const { W, H, words, bits, base } = image;
    if (!s.layout) return image;
    if (s.layout === "cycle" || s.layout === "sample") {
      // Two checkerboard phases can be entirely empty on a native cone.
      const stride = s.layout === "sample" ? s.stride : 2;
      const phases = new Set();
      for (let i = 0; i < words.length; i++)
        if (words[i]) {
          phases.add(((i % W) % stride) + (Math.floor(i / W) % stride) * stride);
        }
      const choices = [...phases].sort((a, b) => a - b);
      const phase = choices[sub % choices.length] ?? 0;
      const px = phase % stride,
        py = Math.floor(phase / stride);
      const w = Math.ceil((W - px) / stride),
        h = Math.ceil((H - py) / stride);
      const out = new Uint32Array(w * h),
        values = new Int8Array(w * h);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = (y * stride + py) * W + x * stride + px;
          out[y * w + x] = words[i];
          values[y * w + x] = bits[i];
        }
      return { W: w, H: h, words: out, bits: values, phases: choices.length || 1 };
    }
    const rhomb = ["rhombs", "xor", "xnor"].includes(s.layout);
    // Pass the bit in the alpha byte through the native compositor. This
    // distinguishes its opaque backdrop from any user colour, even identical RGB.
    const tag = (v, b) => (v ? ((v & 0xffffff) | ((253 + b) << 24)) >>> 0 : 0);
    const tagged = words.map((v, i) => tag(v, bits[i]));
    const blend = rhomb && s.layout !== "rhombs" ? { bits, mode: s.layout, palette: base.map(tag) } : null;
    function unpack(data, height) {
      const values = new Int8Array(data.length).fill(-1);
      for (let i = 0; i < data.length; i++) {
        const alpha = data[i] >>> 24;
        if (alpha >= 252 && alpha <= 254) {
          values[i] = alpha - 253;
          data[i] |= 0xff000000;
        } else data[i] = 0;
      }
      return { W: w, H: height, words: data, bits: values };
    }
    const w = rhomb ? (blend ? Math.ceil(W / 2) : Math.ceil(W / 2) * 2 + 2) : W + (W % 2);
    const h = H;
    const out = new Uint32Array(w * h);
    const mode = rhomb ? "rhombs" : s.layout === "grid" ? true : s.down ? "corners-down-study" : false;
    MayatnikRhombCornerPhases.compose(out, w, h, tagged, W, H, 0, 0, mode, blend);
    if (s.copy && s.layout === "rhombs") {
      const all = new Uint32Array(w * h * 2);
      all.set(out, (w * h) / 2);
      for (let y = 0; y < h; y++) {
        const half = (w - 2) / 2;
        const start = y * w + Math.floor((w - half) / 2);
        const top = out.subarray(y * w, y * w + half);
        const bottom = out.subarray(y * w + half + 2, (y + 1) * w);
        for (let x = 0; x < half; x++) {
          if (top[x] && top[x] !== 0xff16110e) all[start + x] = top[x];
          if (bottom[x] && bottom[x] !== 0xff16110e) all[start + x + w * h] = bottom[x];
        }
      }
      return unpack(all, h * 2);
    }
    return unpack(out, h);
  }
  function rotate(image, t) {
    if (!t) return image;
    const { W, H, words, bits } = image;
    const out = new Uint32Array(words.length),
      values = bits && new Int8Array(words.length);
    for (let i = 0; i < words.length; i++) {
      const x = i % W,
        y = Math.floor(i / W);
      const j = t === 1 ? x * H + H - 1 - y : t === 2 ? words.length - 1 - i : (W - 1 - x) * H + y;
      out[j] = words[i];
      if (bits) values[j] = bits[i];
    }
    return { W: t % 2 ? H : W, H: t % 2 ? W : H, words: out, bits: values };
  }
  // Expand after rotation so each pair always reads left to right.
  function halves({ words, bits }, palette, blend) {
    const out = new Uint32Array(words.length * 2);
    for (let i = 0; i < words.length; i++) {
      const bit = bits[i];
      if (bit < 0) {
        // Optional void-level colouring is uniform across the empty cell.
        out[2 * i] = out[2 * i + 1] = words[i];
      } else {
        out[2 * i] = blend && !bit ? 0 : words[i];
        out[2 * i + 1] = blend && bit ? 0 : palette[1 - bit];
      }
    }
    return out;
  }
  return { project, layout, rotate, halves };
})();
