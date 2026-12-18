/* Состояние каждого слоя хранится до смешивания и раскраски. */
'use strict';
importScripts('../mayatnik/mayatnik-core.js?v=1111');

let spec, W, H, cursor, fields, masks, planes;
const checkpoints = new Map();
const frames = new Map();

function configure(project) {
  spec = project;
  H = spec.n;
  W = 2 * H - Number(!spec.layers.some(l=>l.salut));
  cursor = 0;
  fields = spec.layers.map(l=>{
    const f=H>=128 ? packed() : MAYATNIK.field(W,H,'empty');
    if (!l.salut) return f;
    if (!f.pitch) MAYATNIK.seedSalut(f);
    else {
      const seed=MAYATNIK.field(W,H,'empty');
      MAYATNIK.seedSalut(seed);
      for (let i=0;i<seed.val.length;i++) {
        if (seed.val[i]<0) continue;
        const j=i>>5, mask=1<<(i&31); // W = 2N кратна 32 при N >= 128.
        f.val[j+f.val.length/2]|=mask;
        if (seed.val[i]) f.val[j]|=mask;
      }
    }
    return f;
  });
  planes = [new Uint32Array(Math.ceil(W/32)),new Uint32Array(Math.ceil(W/32))];
  masks = [new Uint8Array(W), new Uint8Array(W)];
  checkpoints.clear();
  frames.clear();
  remember();
}

function remember() {
  // Сохраняем нулевое состояние и последние границы проходов.
  if (checkpoints.size>=65) {
    for (const key of checkpoints.keys()) if (key!==0) { checkpoints.delete(key); break; }
  }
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


// Для больших полей считаем по 32 соседние клетки одновременно.
// Две плоскости хранят единицы и занятые клетки (нули не равны пустоте).
function packed() {
  const pitch = Math.ceil(W/32), count = H*pitch;
  return {pitch,val:new Uint32Array(count*2)};
}
function buildPacked(f,l,anchor,depth) {
  const {pitch,val} = f, occupied = val.length/2;
  const {seed,rule,mode} = l;
  // Как в coneRows, занятый ноль вершины подменяем единицей лишь на время хода.
  const keepZero=l.salut && seed==='1' && rule===90 && depth>1 &&
    (val[occupied+(anchor>>5)] & ~val[anchor>>5] & (1<<(anchor&31)));
  const edge = 0xffffffff >>> (pitch*32-W);
  let [prev,next] = planes;
  prev.fill(0);
  for (let i=0;i<seed.length;i++) {
    if (seed[i]==='.') continue;
    const x = (anchor+i-Math.floor(seed.length/2)+W)%W;
    const j = x>>5, m = 1<<(x&31);
    prev[j] |= m;
    val[occupied+j] |= m;
    if (seed[i]==='1') val[j] |= m;
    else val[j] &= ~m;
  }
  for (let y=1;y<depth;y++) {
    for (let j=0;j<pitch;j++) {
      const u = (y-1)*pitch+j, i = u+pitch;
      const left = (prev[j]<<1) | (j ? prev[j-1]>>>31 : 0);
      const right = (prev[j]>>>1) | (j+1<pitch ? prev[j+1]<<31 : 0);
      let m = left | right | (rule===90 ? 0 : prev[j]);
      if (j===pitch-1) m &= edge;
      next[j] = m;
      if (!m) continue;
      const c = val[u], a = (c<<1) | (j ? val[u-1]>>>31 : 0);
      const b = (c>>>1) | (j+1<pitch ? val[u+1]<<31 : 0);
      // Те же таблицы истинности, что и в build().
      let bit;
      switch(rule) {
        case 90: bit = a^b; break;
        case 30: bit = a^(c|b); break;
        case 60: bit = a^c; break;
        case 110: bit = (c|b)&~(a&c&b); break;
        case 126: bit = (a^c)|(c^b); break;
        case 150: bit = a^c^b; break;
      }
      const old = val[i], used = val[occupied+i];
      if (mode==='xor') bit ^= old;
      if (mode==='or') bit |= old;
      if (mode==='and') bit &= old|~used;
      if (mode==='xnor') bit ^= old^used;
      val[i] = (old&~m)|(bit&m);
      val[occupied+i] = used|m;
    }
    [prev,next] = [next,prev];
  }
  if (keepZero) val[anchor>>5]&=~keepZero;
}
function raster(f) {
  if (!f.pitch) return f.val.slice();
  const out = new Int8Array(W*H), {pitch,val} = f;
  for (let y=0,i=0;y<H;y++) for (let x=0;x<W;x++,i++) {
    const j = y*pitch+(x>>5), mask = 1<<(x&31);
    out[i] = val[j+val.length/2]&mask ? Number(Boolean(val[j]&mask)) : -1;
  }
  return out;
}

function advance(keep=true) {
  for (let i = 0; i < fields.length; i++) {
    const layer = spec.layers[i];
    const k = Math.floor(cursor / layer.hold) % W;
    const a = layer.path === 'right' ? k : layer.path === 'left' ? W-1-k :
      H-1 + MAYATNIK.offset(layer.path, k);
    const depth = layer.growth ? Math.min(H, (cursor + 1) * layer.growth) : H;
    (fields[i].pitch ? buildPacked : build)(fields[i], layer, (a + layer.shift + W) % W, depth);
  }
  cursor++;
  if (keep && cursor % W === 0 && !checkpoints.has(cursor)) remember();
}

// Дальний переход выполняется порциями. Новое положение ползунка
// заменяет очередь миниатюр, а не ждёт завершения старого запроса.
let queue = [], running = false;
function pump() {
  const until = performance.now()+20;
  while (queue.length) {
    const t = queue[0];
    if (!frames.has(t)) {
      let start = 0;
      for (const k of checkpoints.keys()) if (k>start && k<=t) start=k;
      if (cursor>t || cursor<start) {
        cursor=start;
        checkpoints.get(start).forEach((v,i)=>fields[i].val.set(v));
      }
      while (cursor<t) {
        advance();
        if (cursor%16===0 && performance.now()>until) return setTimeout(pump,0);
      }
      frames.set(t,fields.map(raster));
      if (frames.size>(H>=128 ? 16 : 48)) frames.delete(frames.keys().next().value);
    }
    queue.shift();
    postMessage({t,frames:frames.get(t)});
    if (performance.now()>until) return setTimeout(pump,0);
  }
  running=false;
}
onmessage = ({data}) => {
  if (data.project) configure(data.project);
  queue=data.times;
  if (!running && queue.length) { running=true; pump(); }
};
