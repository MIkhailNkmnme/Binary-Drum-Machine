/* v0.003 · Shared pixel access and outer-envelope packing, no source-index edits. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.MayatnikScaleAtlasSource = api;
})(globalThis, function () {
  'use strict';

  const nativeColours = [0, 0xff8b0000, 0xff69e9ff];
  const LARGE_ROWS = 2048;
  const PAGE_BYTES = 16 * 1024 * 1024;

  function create(core, construction, recording, coneBits) {
    let current, saved;

    function read(rows, number) {
      if (rows === 512) {
        if (saved?.number === number) return saved;
        const {size: [width, height], bank} = recording();
        const label = String(number).padStart(3, '0');
        const part = bank.shape('axis-512:frame:' + label)?.parts[0];
        if (!part) throw new Error(`Кадр ${number} отсутствует в записи 512`);
        const pixels = new Uint32Array(width * height);
        const x = Math.round(part.center + (width - part.width) / 2);
        const data = part.data;
        for (let row = 0; row < part.height; row++) {
          const offset = (row + part.y) * width + x;
          for (let col = 0; col < part.width; col++) pixels[offset + col] = data[row * part.width + col];
        }
        saved = {number, width, height, pixels};
        return saved;
      }

      if (current?.settings.rows !== rows) {
        const settings = {rows, steps: rows, mode: 'pend', bg: 'empty'};
        const geometry = construction.geometry(settings);
        current = {number: 0, settings, geometry, field: core.field(geometry.W, rows, settings.bg, geometry.anchor)};
        if (rows >= LARGE_ROWS) current.cones = coneBits.create(geometry.W, rows);
      }
      if (current.number > number) {
        current.field.val.fill(-1);
        if (current.cones) current.cones = coneBits.create(current.geometry.W, rows);
        current.number = 0;
      }
      const {field, cones, geometry, settings} = current;
      if (cones && current.number < number) {
        while (current.number < number) {
          cones.step(geometry.anchor + core.offset(settings.mode, current.number++));
        }
        cones.read(field.val);
      } else {
        while (current.number < number) construction.step(field, geometry, settings, current.number++);
      }
      return {width: field.W, height: field.H, pixels: field.val, palette: nativeColours};
    }

    return {read};
  }

  function pageSize(source, factor, compact) {
    const pixels = Math.ceil(source.width / factor) * Math.ceil(source.height / factor);
    const bytes = pixels * (compact ? 1 : 4);
    return Math.max(1, Math.min(32, Math.floor(PAGE_BYTES / bytes)));
  }

  function sample(source, phase, sourceIndex, compact = false) {
    const {width, height, factor, validHeight, validWidth} = phase;
    const {pixels, palette} = source;
    const raster = compact ? new Uint8Array(width * height) : new Uint32Array(width * height);
    let occupied = 0;
    for (let y = 0; y < validHeight; y++) {
      let index = sourceIndex(phase, 0, y);
      const row = y * width;
      for (let x = 0; x < validWidth; x++, index += factor) {
        const pixel = pixels[index];
        const colour = compact ? pixel + 1 : palette ? palette[pixel + 1] : pixel;
        if (colour) {
          raster[row + x] = colour;
          occupied++;
        }
      }
    }
    return {...phase, occupied, raster, ...(compact ? {palette} : {})};
  }

  const envelopes = new WeakMap();
  function colourAt(item, x, y) {
    const index = item.rotate180 ? (item.height - 1 - y) * item.width + item.width - 1 - x : y * item.width + x;
    const value = item.raster[index];
    return item.palette ? item.palette[value] : value;
  }

  function envelope(item) {
    let cached = envelopes.get(item.raster);
    if (!cached) { cached = {}; envelopes.set(item.raster, cached); }
    const key = item.rotate180 ? 'turned' : 'normal';
    if (cached[key]) return cached[key];
    const left = new Int32Array(item.height).fill(item.width);
    const right = new Int32Array(item.height).fill(-1);
    let occupied = false;
    for (let y = 0; y < item.height; y++) {
      let first = 0;
      while (first < item.width && (colourAt(item, first, y) >>> 24) === 0) first++;
      if (first === item.width) continue;
      let last = item.width - 1;
      while (last > first && (colourAt(item, last, y) >>> 24) === 0) last--;
      left[y] = first; right[y] = last; occupied = true;
    }
    return cached[key] = {left, right, occupied};
  }

  function touching(items, loop = false) {
    if (!items.length) throw Error('Сначала добавьте фазы.');
    const order = loop && items.length % 2 ? [...items, ...items] : items;
    const height = Math.max(...order.map(item => item.height));
    const emptyRow = -0x80000000;
    const frontier = new Int32Array(height).fill(emptyRow);
    const outerLeft = new Int32Array(height).fill(0x7fffffff);
    const placed = [];
    let width = 0;
    for (let index = 0; index < order.length; index++) {
      const item = {...order[index], rotate180: index % 2 === 1};
      const edge = envelope(item);
      if (!edge.occupied) throw Error('Пустую фазу нельзя прислонить по силуэту. Уберите её из сборки или выберите другое расположение.');
      item.y = Math.floor((height - item.height) / 2);
      item.x = placed.length ? -Infinity : 0;
      let sharesRow = false;
      for (let y = 0; y < item.height; y++) {
        if (edge.right[y] < 0 || frontier[y + item.y] === emptyRow) continue;
        sharesRow = true;
        item.x = Math.max(item.x, frontier[y + item.y] + 1 - edge.left[y]);
      }
      if (placed.length && !sharesRow) throw Error('Силуэты не имеют общей занятой строки: плотное горизонтальное примыкание невозможно.');
      for (let y = 0; y < item.height; y++) {
        if (edge.right[y] < 0) continue;
        frontier[y + item.y] = Math.max(frontier[y + item.y], item.x + edge.right[y]);
        outerLeft[y + item.y] = Math.min(outerLeft[y + item.y], item.x + edge.left[y]);
      }
      width = Math.max(width, item.x + item.width);
      placed.push(item);
    }
    const left = Math.min(0, ...placed.map(item => item.x));
    if (left) {
      for (const item of placed) item.x -= left;
      width -= left;
    }
    // Whole row envelopes, not internal holes, constrain the periodic seam too.
    let period = 1;
    for (let y = 0; y < height; y++) if (frontier[y] !== emptyRow) period = Math.max(period, frontier[y] + 1 - outerLeft[y]);
    return {items: placed, width, height, period, left: 0, top: 0, doubled: order.length !== items.length};
  }

  return {create, sample, pageSize, LARGE_ROWS, colourAt, touching};
});
