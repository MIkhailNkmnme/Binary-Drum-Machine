/* Состояние каждого слоя хранится до смешивания и раскраски. */
'use strict';
importScripts('../mayatnik/mayatnik-core.js?v=1107');

let spec, W, H, cursor, fields, masks;
const checkpoints = new Map();
const frames = new Map();

function configure(project) {
  spec = project;
  H = spec.n;
  W = 2 * H - 1;
  cursor = 0;
  fields = spec.layers.map(() => MAYATNIK.field(W, H, 'empty'));
  masks = [new Uint8Array(W), new Uint8Array(W)];
  checkpoints.clear();
  frames.clear();
  remember();
}

function remember() {
  checkpoints.set(cursor, fields.map(f => f.val.slice()));
}

// Вершины образуют одну строку. Пересечение областей влияния пишется один раз.
// Для правила 90 активны диагонали, для остальных правил также центральный сосед.
function build(f, layer, anchor, depth) {
  const {seed, rule, mode} = layer;
  if (seed === '1' && rule === 90) {
    MAYATNIK.cone(f, anchor, depth, null, 0, null, 0, mode);
    return;
  }
  const v = f.val;
  let [prev, next] = masks;
  prev.fill(0);
  for (let i = 0; i < seed.length; i++) {
    if (seed[i] === '.') continue;
    const x = (anchor + i - Math.floor(seed.length / 2) + W) % W;
    v[x] = Number(seed[i]);
    prev[x] = 1;
  }
  for (let y = 1; y < depth; y++) {
    const up = (y - 1) * W;
    for (let x = 0; x < W; x++) {
      next[x] = prev[x - 1] || prev[x + 1] || (rule !== 90 && prev[x]) || 0;
      if (!next[x]) continue;
      const l = x > 0 && v[up + x - 1] === 1;
      const c = v[up + x] === 1;
      const r = x + 1 < W && v[up + x + 1] === 1;
      const bit = (rule >> (4*l + 2*c + Number(r))) & 1;
      const p = up + W + x;
      v[p] = MAYATNIK.accumulateBit(v[p], bit, mode);
    }
    [prev, next] = [next, prev];
  }
}

function advance() {
  for (let i = 0; i < fields.length; i++) {
    const layer = spec.layers[i];
    const k = Math.floor(cursor / layer.hold) % W;
    const a = layer.path === 'right' ? k : layer.path === 'left' ? W-1-k :
      H-1 + MAYATNIK.offset(layer.path, k);
    const depth = layer.growth ? Math.min(H, (cursor + 1) * layer.growth) : H;
    build(fields[i], layer, (a + layer.shift + W) % W, depth);
  }
  cursor++;
  if (cursor % W === 0 && !checkpoints.has(cursor)) remember();
}

function compose() {
  const bits = new Int8Array(W * H).fill(-1);
  for (let i = 0; i < fields.length; i++) {
    const {flip, blend} = spec.layers[i];
    const v = fields[i].val;
    for (let y = 0; y < H; y++) {
      const src = (flip ? H - y - 1 : y) * W;
      for (let x = 0; x < W; x++) {
        const b = v[src + x], p = y * W + x;
        if (b < 0) continue;
        bits[p] = bits[p] < 0 || blend === 'over' ? b : MAYATNIK.accumulateBit(bits[p], b, blend);
      }
    }
  }
  return bits;
}

function frame(t) {
  if (frames.has(t)) return frames.get(t);
  let start = Math.floor(t / W) * W;
  while (!checkpoints.has(start)) start -= W;
  if (cursor > t || cursor < start) {
    cursor = start;
    checkpoints.get(start).forEach((v, i) => fields[i].val.set(v));
  }
  while (cursor < t) advance();
  const result = compose();
  frames.set(t, result);
  if (frames.size > 48) frames.delete(frames.keys().next().value);
  return result;
}

onmessage = ({data}) => {
  if (data.project) configure(data.project);
  for (const t of data.times) postMessage({t, bits: frame(t)});
};
