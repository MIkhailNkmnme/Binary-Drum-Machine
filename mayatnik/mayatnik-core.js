/* XOR-маятник: общее ядро страницы и зеркал. v2: + пара вершин одним проходом (conePair, tintPair).
   v3: необязательные lastAt, stamp у cone / conePair — в lastAt[i] пишется stamp, когда значение клетки i изменилось (карта застывания);
   без них расчёт прежний, бит в бит. */
const MAYATNIK = (() => {
  // val: Int8Array W*H, -1 пусто, 0, 1. v0.006: цвет не хранится — он считается по формуле (tint ниже)
  // v4: bg 'chess' — «1 шахматкой»: 1 на решётке якоря (c − anchor − r чётное), 0 на соседней.
  function field(W, H, bg, anchor = 0) {
    const val = new Int8Array(W * H).fill(bg === '1' ? 1 : bg === '0' ? 0 : -1);
    if (bg === 'chess') for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) val[r * W + c] = (c - anchor - r) & 1 ? 0 : 1;
    return { W, H, val };
  }
  const seedGapDirection = value => ['above', 'left', 'right', 'below'].includes(value) ? value : 'off';
  function fillSeedGaps({W, val}, anchor, rows, halfWidth, direction, lastAt) {
    if (rows < 1 || seedGapDirection(direction) === 'off') return;
    const rowStep = direction === 'above' ? -1 : 1;
    const columnStep = direction === 'left' ? -1 : 1;
    const offset = {above: -W, left: -1, right: 1, below: W}[direction];
    const firstRow = direction === 'above' ? rows - 1 : 0;
    const endRow = direction === 'above' ? 0 : direction === 'below' ? rows - 1 : rows;
    // Visit each cell before its source neighbour so only the original seed is read.
    for (let r = firstRow; r !== endRow; r += rowStep) {
      const half = halfWidth(r);
      const left = Math.max(0, anchor - half) + 1;
      const right = Math.min(W - 1, anchor + half) - 1;
      for (let c = columnStep < 0 ? right : left; c >= left && c <= right; c += columnStep) {
        const q = r * W + c, neighbour = val[q + offset];
        if (val[q] !== -1 || neighbour < 0) continue;
        val[q] = 1 - neighbour;
        if (lastAt) lastAt[q] = 0;
      }
    }
  }
  // В конусе одной вершины XOR даёт нечётность коэффициента C(row, column).
  const seedConeBit = (row, column) => Number((row & column) === column);
  // «Салют», кадр 0. Две отдельные клетки на каждый бит треугольника.
  // По бокам остаются пустоты. Ось идёт между половинами вершины.
  function seedSalut({W,H,val}, rows=H, top=0) {
    if (2*rows>W || top<0 || top+rows>H) throw new RangeError("Не помещается треугольник Салюта");
    for (let y=0;y<rows;y++) {
      let i=(top+y)*W+Math.floor(W/2)-1-y;
      for (let x=0;x<=y;x++) {
        const bit=seedConeBit(y,x);
        val[i++]=bit;
        val[i++]=1-bit;
      }
    }
  }
  // Вклад в x переносит ноль из x−dx. Проверка выполняется по снимку до хода,
  // чтобы записанная раньше в этой же строке единица не подтолкнула следующий ноль.
  function zeroGate(val, W, dx, lowerDx=dx, split=val.length, wrap=false, rear=true, front=false) {
    if (!dx && !lowerDx) return null;
    const before=val.slice();
    return i=>{
      const step=i<split?dx:lowerDx;
      if (!step) return false;
      const x=i%W, source=x-step, back=source-step;
      if (!wrap && (source<0 || source>=W)) return false;
      const row=i-x;
      if (before[row+(source+W)%W]!==0) return false;
      if (front && before[i]!==1) return true;
      return rear && ((!wrap && (back<0 || back>=W)) || before[row+(back+2*W)%W]!==1);
    };
  }
  function accumulateBit(old, contribution, mode = false, zeroPairEmpty = false, blocked = null, i = 0, zeroVoidEmpty = false, zeroPairOne = false) {
    if (contribution === 0 && blocked && blocked(i)) return old;
    // Сравниваем именно записанный бит с поступившим вкладом. Пустота имеет значение −1.
    if (zeroPairOne && old === 0 && contribution === 0) return 1;
    if (contribution === 0 && ((zeroPairEmpty && old === 0) || (zeroVoidEmpty && old === -1))) return -1;
    if (!mode || mode === "xor") return Number(old === 1) ^ contribution;
    if (mode === "xnor") return old < 0 ? contribution : 1 ^ old ^ contribution;
    if (mode === "or") return Number(old === 1) | contribution;
    return (old < 0 ? 1 : old) & contribution;
  }
  // CoreBuilder(startCell, buildDown=True, buildUp=False) — вершина в строке 0, глубина D строк
  function cone(f, a, D, lastAt, stamp, mark, markValue, mode = false, zeroPairEmpty = false, blocked = null, zeroVoidEmpty = false, zeroPairOne = false, counts = null) {
    for (const row of coneRows(f, a, D, lastAt, stamp, mark, markValue, mode, zeroPairEmpty, blocked, zeroVoidEmpty, zeroPairOne, counts)) { /* полный проход */ }
  }
  // Тот же проход можно остановить после каждой строки. Между шагами
  // временная единица родительской вершины не остаётся в видимом поле.
  function* coneRows(f, a, D, lastAt, stamp, mark, markValue, mode = false, zeroPairEmpty = false, blocked = null, zeroVoidEmpty = false, zeroPairOne = false, counts = null) {
    const { W, H, val } = f;
    if (a < 0 || a >= W) return;
    if (val[a] === -1) { val[a] = 1; if (counts) counts[a]++; if (lastAt) lastAt[a] = stamp; }
    if (mark) mark[a] = markValue;
    const apex = val[a]; val[a] = 1;             // родитель-вершина всегда 1 (в Excel: parentCell = startCell)
    const last = Math.min(D, H);
    if (last > 1) val[a] = apex;
    yield 0;
    for (let r = 1; r < last; r++) {             // r = step − 1; клетки конуса a−r … a+r через одну
      if (r === 1) val[a] = 1;
      const row = r * W, up = row - W, end = a + r;
      let c = a - r;
      if (c < 0) c += ((-c + 1) >> 1) << 1;
      for (; c <= end && c < W; c += 2) {
        const L = c > 0 ? val[up + c - 1] : 0, R = c + 1 < W ? val[up + c + 1] : 0;
        const i = row + c, old = val[i];
        const incoming = (L === 1) ^ (R === 1);
        if (counts && incoming) counts[i]++;
        const nv = accumulateBit(old, incoming, mode, zeroPairEmpty, blocked, i, zeroVoidEmpty, zeroPairOne);
        if (lastAt && nv !== old) lastAt[i] = stamp;
        if (mark) mark[i] = markValue;
        val[i] = nv;
      }
      if (r === 1) val[a] = apex;
      yield r;
    }
  }
  // v2 (2026-10-13, Маятник v0.012): пара вершин a1, a2 (одной чётности) ОДНИМ проходом — «шаг влево и вправо сразу».
  // Строка за строкой пересчитываются клетки обоих конусов; клетка, попавшая в оба, — один раз: старое ⊕ левый ⊕ правый.
  // По очереди (cone, затем cone) выходит другое: левый конус пишет середину, пока правой вершины ещё нет.
  function conePair(f, a1, a2, D, lastAt, stamp, mark, markValue, and = false) {
    for (const row of conePairRows(f, a1, a2, D, lastAt, stamp, mark, markValue, and)) { /* полный проход */ }
  }
  function* conePairRows(f, a1, a2, D, lastAt, stamp, mark, markValue, and = false) {
    if (a1 === a2) {
      yield* coneRows(f, a1, D, lastAt, stamp, mark, markValue, and);
      return;
    }
    const { W, H, val } = f;
    if (a1 > a2) { const t = a1; a1 = a2; a2 = t; }
    const ap = [];
    for (const a of [a1, a2]) { if (a < 0 || a >= W) continue; if (val[a] === -1) { val[a] = 1; if (lastAt) lastAt[a] = stamp; } if (mark) mark[a] = markValue; ap.push([a, val[a]]); val[a] = 1; }
    const pass = (row, up, from, to) => {
      let c = from;
      if (c < 0) c += ((-c + 1) >> 1) << 1;
      for (; c <= to && c < W; c += 2) {
        const L = c > 0 ? val[up + c - 1] : 0, R = c + 1 < W ? val[up + c + 1] : 0, i = row + c, old = val[i];
        val[i] = accumulateBit(old, (L === 1) ^ (R === 1), and);
        if (lastAt && val[i] !== old) lastAt[i] = stamp;
        if (mark) mark[i] = markValue;
      }
    };
    const last = Math.min(D, H);
    if (last > 1) for (const [a, v] of ap) val[a] = v;
    yield 0;
    for (let r = 1; r < last; r++) {
      if (r === 1) for (const [a] of ap) val[a] = 1;
      const row = r * W, up = row - W;
      if (a2 - r <= a1 + r + 2) pass(row, up, a1 - r, a2 + r);   // конусы сошлись — один отрезок через одну
      else { pass(row, up, a1 - r, a1 + r); pass(row, up, a2 - r, a2 + r); }
      if (r === 1) for (const [a, v] of ap) val[a] = v;
      yield r;
    }
  }
  // Цвет при «паре сразу»: k пар после якоря. Записей в клетку = конус якоря + пары m ≤ k, чей конус −m или +m её
  // накрывает (накрыта обоими — всё равно одна запись). m той же чётности, что c + r; −m накрывает при m ∈ [−c−r, −c+r],
  // +m — при m ∈ [c−r, c+r], оба — при m ∈ [|c|−r, r−|c|]. Ответ как у tint: 0 — чёрный, 1 — синий, 2 — красный.
  function tintPair(r, c, v, k, filled) {
    if (r === 0) return 0;
    const p = ((c + r) % 2 + 2) % 2, ac = c < 0 ? -c : c;
    const cnt = (lo, hi) => { if (lo < 1) lo = 1; if (hi > k) hi = k; if (lo > hi) return 0;
      const first = lo + ((p - lo) % 2 + 2) % 2; return first > hi ? 0 : ((hi - first) >> 1) + 1; };
    let n = ac <= r && p === 0 ? 1 : 0;                  // конус якоря
    n += cnt(-c - r, -c + r) + cnt(c - r, c + r) - (ac <= r ? cnt(ac - r, r - ac) : 0);
    if (filled) n++;
    return n % 2 ? 0 : (v ? 1 : 2);
  }
  // Сдвиг k-й вершины от якоря
  function offset(mode, k) {
    if (mode === 'pend') return k === 0 ? 0 : (k % 2 ? -((k + 1) >> 1) : (k >> 1));
    if (mode === 'pendR') return k === 0 ? 0 : (k % 2 ? ((k + 1) >> 1) : -(k >> 1));   // 20.10: маятник с другой стороны — первая вершина после якоря вправо
    if (mode === 'right') return k;
    if (mode === 'left') return -k;
    return 0;
  }
  // Ширина поля, чтобы все конусы влезли целиком, и столбец якоря
  function geometry(mode, S, D) {
    let lo = 0, hi = 0;
    for (let k = 0; k < S; k++) { const o = offset(mode, k); if (o < lo) lo = o; if (o > hi) hi = o; }
    const pad = D - 1;
    return { W: hi - lo + 2 * pad + 1, anchor: pad - lo };
  }
  // v0.006: цвет «мерцания» из Excel — это чётность числа конусов над клеткой: первая запись чёрная, каждая следующая
  // переключает «чёрный ↔ цветной», а цветной показывает бит на момент записи (он с тех пор не менялся).
  // Вершины всех ходов идут подряд, поэтому конусы над клеткой (r, c) — вершины a из [lo, hi] (относительно якоря)
  // с |c − a| ≤ r и той же чётностью, что c + r: их число считается сразу, без хранения.
  // Возвращает 0 — чёрный, 1 — синий (стал 1), 2 — красный (стал 0); v — бит клетки, filled — фон «все 1 / все 0».
  function tint(r, c, v, lo, hi, filled) {
    if (r === 0) return 0;                                 // строку вершин конусы не переписывают
    const a0 = Math.max(lo, c - r), a1 = Math.min(hi, c + r);
    let n = 0;
    if (a0 <= a1) { const first = a0 + (((c + r - a0) % 2) + 2) % 2; if (first <= a1) n = ((a1 - first) >> 1) + 1; }
    if (filled) n++;                                       // на заполненном фоне первая же запись — «перекрытие»
    return n % 2 ? 0 : (v ? 1 : 2);
  }
  // Крайние вершины после k конусов
  function span(mode, k) {
    let lo = 0, hi = 0;
    for (let j = 0; j < k; j++) { const o = offset(mode, j); if (o < lo) lo = o; if (o > hi) hi = o; }
    return [lo, hi];
  }
  return { field, seedGapDirection, fillSeedGaps, seedConeBit, seedSalut, zeroGate, accumulateBit, cone, conePair, coneRows, conePairRows, offset, geometry, tint, tintPair, span };
})();
if (typeof module !== 'undefined') module.exports = MAYATNIK;
