/* Ромб · области одинаковых битов и пустоты v0.014 */
(() => {
  'use strict';
  const palettes = {
    rainbow:['#ff4040','#ff9400','#ffe900','#58dc58','#37c9ff','#7c7cff','#dc6cff'],
    warm:['#ff3838','#ff8b28','#ffdf4d','#e978af'],
    cold:['#39d8e5','#518cff','#9c7dff','#65e3ad'],
    mono:['#ffffff','#111111']
  };
  function inks(name) {
    return rgbaInks(palettes[name] || palettes.rainbow);
  }

  function rgbaInks(tones) {
    const bytes = new Uint8Array(tones.length * 4);
    tones.forEach((tone,index) => bytes.set([parseInt(tone.slice(1,3),16),parseInt(tone.slice(3,5),16),parseInt(tone.slice(5,7),16),255],index*4));
    return new Uint32Array(bytes.buffer);
  }
  function create() {
    let parents = new Int32Array(0), partners = new Int32Array(0), shades = new Uint8Array(0), open = new Uint8Array(0), previous, result;
    let histories = new WeakMap();
    function clear() { histories = new WeakMap(); previous = null; }
    function inherit(source, target, retain = false) {
      const history = histories.get(source);
      if (history) {
        histories.set(target, retain ? {...history, labels:history.labels.slice(), areas:new Map(history.areas)} : history);
        if (!retain) histories.delete(source);
      }
    }
    function update(field, frame, bounds, threshold, colours, palette = colours) {
      const {start, end, origin} = bounds, {W, H, val} = field;
      const axis = bounds.axis ?? (start + end - 1) / 2;
      const rowOrigin = bounds.rowOrigin ?? 0;
      const stride = end - start, count = stride * H;
      const key = [frame,start,end,origin,axis,rowOrigin,W,H,threshold,colours,palette].join('/');
      if (previous?.field === field && previous.val === val && previous.key === key) return result;
      if (!Number.isSafeInteger(count) || count < 0 || count > 0x7fffffff) throw new RangeError('Область слишком велика для разметки.');
      previous = null;
      if (parents.length < count) {
        const nextParents = new Int32Array(count), nextPartners = new Int32Array(count), nextShades = new Uint8Array(count), nextOpen = new Uint8Array(count);
        parents = nextParents; partners = nextPartners; shades = nextShades; open = nextOpen;
      }
      parents.fill(0,0,count); partners.fill(-1,0,count); shades.fill(0,0,count); open.fill(0,0,count);
      function find(index) {
        let root = index;
        while (parents[root] > 0) root = parents[root] - 1;
        while (index !== root) { const next = parents[index] - 1; parents[index] = root + 1; index = next; }
        return root;
      }
      function join(a,b) {
        a = find(a); b = find(b);
        if (a === b) return;
        if (parents[a] > parents[b]) [a,b] = [b,a];
        open[a] |= open[b];
        parents[a] += parents[b]; parents[b] = a + 1;
      }
      const columns = new Int32Array(stride);
      for (let col=0; col<stride; col++) columns[col] = ((start + col + origin) % W + W) % W;
      for (let row=0,index=0; row<H; row++) {
        let leftBit = -1;
        for (let col=0; col<stride; col++,index++) {
          const source = row * W + columns[col], bit = val[source];
          if (bit >= 0) {
            parents[index] = -1;
            // A component touching empty space or the field boundary is not
            // completely surrounded by the opposite bit, regardless of size.
            open[index] = Number(!row || row === H-1 || !col || col === stride-1 ||
              val[source-W] < 0 || val[source+W] < 0 ||
              val[row*W+columns[col-1]] < 0 || val[row*W+columns[col+1]] < 0);
            if (col && leftBit === bit) join(index,index-1);
            if (row && val[source-W] === bit) join(index,index-stride);
          }
          leftBit = bit;
        }
      }
      // Reflection must map every cell onto one complete component of the same
      // bit, with the same size. A matching centre or bounding box is not enough.
      const mirrorSum = 2 * (axis - start);
      for (let row=0,index=0; row<H; row++) {
        for (let col=0; col<stride; col++,index++) {
          if (!parents[index]) continue;
          const root = find(index);
          if (open[root] || -parents[root] <= threshold) continue;
          const mirror = mirrorSum - col;
          if (!Number.isInteger(mirror) || mirror < 0 || mirror >= stride ||
              val[row*W+columns[col]] !== val[row*W+columns[mirror]]) {
            open[root] = 2; continue;
          }
          const partner = find(row*stride+mirror);
          if (open[partner] || parents[root] !== parents[partner] ||
              (partners[root] !== -1 && partners[root] !== partner)) {
            open[root] = 2; continue;
          }
          partners[root] = partner;
        }
      }
      const last = histories.get(field);
      const history = last && last.axis === axis && last.palette === palette && last.colours === colours ? last : null;
      const retained = new Map();
      if (history) {
        const overlaps = new Map();
        for (let row=0,index=0; row<H; row++) {
          const oldRow = row - rowOrigin + history.rowOrigin;
          for (let col=0; col<stride; col++,index++) {
            if (!parents[index]) continue;
            const root = find(index);
            if (open[root] || partners[root] < 0) continue;
            const oldCol = col + start - history.start;
            const id = Number.isInteger(oldRow) && oldRow >= 0 && oldRow < history.height && oldCol >= 0 && oldCol < history.stride
              ? history.labels[oldRow*history.stride+oldCol] : 0;
            const area = history.areas.get(id);
            if (!area || area.bit !== val[row*W+columns[col]]) continue;
            let counts = overlaps.get(root);
            if (!counts) overlaps.set(root, counts = new Map());
            counts.set(id, (counts.get(id) || 0) + 1);
          }
        }
        // A strict majority of this component must come from one coloured
        // predecessor. Splits may independently inherit the same old colour.
        // New/uncoloured cells still count towards the component's full size.
        for (const [root, counts] of overlaps) {
          for (const [id, count] of counts) {
            if (count > -parents[root] / 2) { retained.set(root, id); break; }
          }
        }
      }
      // Choose one colour per mirrored pair, working from the field axis out.
      // A component crossing the axis is allowed only when it mirrors itself.
      let regions = 0, pairs = 0;
      function colourColumn(col) {
        if (col < 0 || col >= stride) return;
        for (let row=0; row<H; row++) {
          const index = row*stride+col;
          if (!parents[index]) continue;
          const root = find(index), partner = partners[root];
          if (shades[root] || open[root] || partner < 0 || open[partner] || partners[partner] !== root) continue;
          const oldLeft = history?.areas.get(retained.get(root)), oldRight = history?.areas.get(retained.get(partner));
          const fresh = pairs++ % colours + 1;
          shades[root] = shades[partner] = oldLeft && oldRight && oldLeft.shade === oldRight.shade ? oldLeft.shade : fresh;
          regions += root === partner ? 1 : 2;
        }
      }
      let left = Math.min(stride-1, Math.floor(axis-start)), right = Math.max(0, left+1);
      while (left >= 0 || right < stride) {
        if (left >= 0 && (right >= stride || axis-start-left <= right-(axis-start))) colourColumn(left--);
        else colourColumn(right++);
      }
      // All comparisons are finished, so reuse the previous label buffer.
      const labels = last?.labels.length >= count ? last.labels : new Int32Array(count);
      const areas = new Map();
      for (let index=0; index<count; index++) {
        const root = parents[index] ? find(index) : -1;
        const shade = root < 0 ? 0 : shades[root];
        shades[index] = shade;
        labels[index] = shade ? root + 1 : 0;
        if (shade && !areas.has(root + 1)) {
          const row = Math.floor(index / stride), col = index % stride;
          areas.set(root + 1, {size:-parents[root], bit:val[row*W+columns[col]], shade});
        }
      }
      histories.set(field, {frame,axis,rowOrigin,start,stride,height:H,palette,colours,labels,areas});
      previous = {field,val,key};
      result = {regions, at(row,col) {
        return row >= 0 && row < H && col >= start && col < end ? shades[row * stride + col - start] : 0;
      }};
      return result;
    }
    function memoryBytes(fields = []) {
      let bytes = parents.byteLength + partners.byteLength + shades.byteLength + open.byteLength;
      const seen = new Set();
      for (const field of fields) {
        const history = histories.get(field);
        if (!history || seen.has(history)) continue;
        seen.add(history);
        bytes += history.labels.byteLength + history.areas.size * 64;
      }
      return bytes;
    }
    return {update,clear,inherit,memoryBytes};
  }
  function emptyCellPainter(mark) {
    let labels = new Int8Array(0), columns = new Int32Array(0), previous, result;
    function clear() { previous = result = null; }
    function update(field, frame, bounds, lap = 0, fourSides = false, vertical = true, horizontal = true) {
      const {start, end, origin} = bounds, {W, H, val} = field;
      const stride = end - start, count = stride * H;
      const key = [frame, lap, start, end, origin, bounds.rowOrigin ?? 0, W, H, fourSides, vertical, horizontal].join('/');
      if (previous?.field === field && previous.val === val && previous.key === key) return result;
      if (!Number.isSafeInteger(count) || count < 0 || count > 0x7fffffff) throw new RangeError('Область слишком велика для разметки пустот.');
      clear();
      if (labels.length < count) labels = new Int8Array(count);
      else labels.fill(0, 0, count);
      if (columns.length < stride) columns = new Int32Array(stride);
      for (let col = 0; col < stride; col++) columns[col] = ((start + col + origin) % W + W) % W;
      const bitAt = index => {
        const row = Math.floor(index / stride);
        return val[row * W + columns[index - row * stride]];
      };
      mark(labels, stride, H, bitAt, fourSides, vertical, horizontal);
      const plane = labels;
      result = {at(row, col) {
        if (row < 0 || row >= H || col < start || col >= end) return -1;
        const shade = plane[row * stride + col - start];
        return shade === 1 || shade === 2 ? shade - 1 : -1;
      }};
      previous = {field, val, key};
      return result;
    }
    return {update, clear};
  }

  function markHoles(labels, stride, height, bitAt) {
    for (let row = 1; row + 1 < height; row++) {
      for (let col = 1; col + 1 < stride; col++) {
        const cell = row * stride + col;
        if (bitAt(cell) >= 0) continue;
        const above = cell - stride, below = cell + stride;
        const bit = bitAt(above);
        if (bit !== 0 && bit !== 1) continue;
        if (bitAt(above - 1) !== bit || bitAt(above + 1) !== bit ||
            bitAt(cell - 1) !== bit || bitAt(cell + 1) !== bit ||
            bitAt(below - 1) !== bit || bitAt(below) !== bit || bitAt(below + 1) !== bit) continue;
        labels[cell] = bit + 1;
      }
    }
  }

  function markSideGaps(labels, stride, height, bitAt, fourSides, vertical = true, horizontal = true) {
    // Intersect the two axes only when both are selected. A single selected
    // axis requires its two opposite sides; with neither axis the layer is empty.
    const requireBoth = fourSides && vertical && horizontal;
    const markRow = requireBoth ? (_, shade) => -shade : (_, shade) => shade;
    const markColumn = requireBoth
      ? (row, shade) => row === -shade ? shade : 0
      : (row, shade) => row && row !== shade ? -1 : shade;

    function scan(first, step, length, match) {
      let previousBit = -1, gap = -1;
      for (let offset = 0; offset < length; offset++) {
        const index = first + offset * step, bit = bitAt(index);
        if (bit < 0) {
          if (gap < 0) gap = index;
          continue;
        }
        if (gap >= 0 && bit === previousBit) {
          const shade = bit + 1;
          for (let cell = gap; cell < index; cell += step) {
            labels[cell] = match(labels[cell], shade);
          }
        }
        previousBit = bit;
        gap = -1;
      }
    }
    if (horizontal) for (let row = 0; row < height; row++) scan(row * stride, 1, stride, markRow);
    if (vertical) for (let col = 0; col < stride; col++) scan(col, stride, height, markColumn);
  }

  const maxHoleColors = 255;
  function holeCountPaletteSize(count, name) {
    return Object.hasOwn(palettes, name) ? palettes[name].length : Math.max(3, count);
  }

  function holeCountInks(count, name = 'classic', shift = 0) {
    const size = holeCountPaletteSize(count, name);
    const rotate = (colours, offset = 0) =>
      Uint32Array.from({length:count}, (_, index) => colours[(index + shift + offset) % size]);
    if (Object.hasOwn(palettes, name)) {
      const colours = inks(name);
      return [rotate(colours), rotate(colours, Math.ceil(size / 2))];
    }
    const {hsvToHex} = window.MayatnikFillPalette;
    function palette(baseHue, hueRange, seeds) {
      const tones = new Set(seeds);
      for (let i = 0; tones.size < size; i++) {
        const hue = baseHue + ((i * 137.508) % 360) / 360 * hueRange;
        tones.add(hsvToHex(hue, 55 + 10 * (i % 5), 65 + 10 * (i % 4)));
      }
      return rotate(rgbaInks([...tones]));
    }
    // A warm color has red > blue, a cool color has blue > red.
    return [
      palette(0, 58, ['#ff4040', '#ff9400', '#ffe900']),
      palette(168, 110, ['#37c9ff', '#6f7cff', '#b875dc'])
    ];
  }

  function createHoleCounts() {
    let labels = new Int32Array(0), holes = new Uint16Array(0), columns = new Int32Array(0);
    let previous = null;
    const seen = 0x8000;
    function clear() { previous = null; }

    function update(field, frame, bounds, maximum, lap = 0) {
      const {start, end, origin, top, bottom} = bounds;
      const {W, val} = field;
      const stride = end - start + 2;
      const length = stride * (bottom - top + 2);
      const key = [frame, lap, start, end, origin, top, bottom, maximum].join('/');
      if (previous?.field === field && previous.val === val && previous.key === key) return previous.get;
      if (bottom <= top || end <= start) return () => 0;
      if (!Number.isSafeInteger(length) || length > 16 * 1024 * 1024) {
        throw new RangeError('Поле слишком велико для подсчёта дырок.');
      }
      if (labels.length < length) labels = new Int32Array(length);
      if (holes.length < length) holes = new Uint16Array(length);
      if (columns.length < stride) columns = new Int32Array(stride);
      labels.fill(0, 0, length);
      holes.fill(0, 0, length);
      for (let x = 1; x < stride - 1; x++) columns[x] = ((start + x - 1 + origin) % W + W) % W;

      function root(cell) {
        let parent = cell;
        while (labels[parent] > 0) parent = labels[parent];
        while (cell !== parent) {
          const next = labels[cell];
          labels[cell] = parent;
          cell = next;
        }
        return parent;
      }

      function join(a, b) {
        a = root(a);
        b = root(b);
        if (a === b) return;
        if (labels[a] > labels[b]) [a, b] = [b, a];
        labels[a] += labels[b];
        labels[b] = a;
      }

      for (let row = top; row < bottom; row++) {
        const offset = (row - top + 1) * stride;
        const source = row * W;
        let leftBit = -1;
        for (let x = 1; x < stride - 1; x++) {
          const bit = val[source + columns[x]];
          if (bit >= 0) {
            const cell = offset + x;
            labels[cell] = -1;
            if (bit === leftBit) join(cell, cell - 1);
            if (row > top && bit === val[source - W + columns[x]]) join(cell, cell - stride);
          }
          leftBit = bit;
        }
      }
      for (let cell = stride + 1; cell < length - stride; cell++) {
        if (labels[cell] > 0) labels[cell] = root(cell);
      }
      for (let cell = stride + 1; cell < length - stride; cell++) {
        if (labels[cell] < 0) labels[cell] = cell;
      }

      const offsets = [-stride, 1, stride, -1];
      function enclosed(seed, region, outer) {
        let cell = seed, side = 0;
        do {
          if (labels[cell + offsets[side]] !== outer) return false;
          const forward = cell + offsets[(side + 1) & 3];
          // Follow the outside boundary clockwise, with the region on the right.
          if (labels[forward] !== region) side = (side + 1) & 3;
          else if (labels[forward + offsets[side]] === region) {
            cell = forward + offsets[side];
            side = (side + 3) & 3;
          } else cell = forward;
        } while (cell !== seed || side !== 0);
        return true;
      }

      for (let cell = stride + 1; cell < length - stride; cell++) {
        const region = labels[cell];
        if (!region || (holes[region] & seen)) continue;
        holes[region] |= seen;
        // The first cell is on the outer contour, above all rows of this component.
        const outer = labels[cell - stride];
        if (!outer || (holes[outer] & ~seen) > maximum) continue;
        if (enclosed(cell, region, outer)) holes[outer]++;
      }

      function get(row, col) {
        if (row < top || row >= bottom || col < start || col >= end) return 0;
        const region = labels[(row - top + 1) * stride + col - start + 1];
        const count = holes[region] & ~seen;
        return count <= maximum ? count : 0;
      }
      previous = {field, val, key, get};
      return get;
    }
    return {update, clear};
  }

  // Low six bits are a palette index. Keep the previous plane immutable for
  // rewind. The two flags distinguish a bit from a gap and mark the next wave.
  const occupied = 128, fresh = 64, colour = 63;
  function advanceVoidPaint({W,H,val}, previous, mode) {
    const shades = new Uint8Array(val.length);
    let needsColour = false;
    for (let i=0; i<val.length; i++) {
      if (val[i]<0) continue;
      const old = previous[i];
      if (!(old & colour)) { needsColour = true; continue; }
      shades[i] = occupied | (old & colour) | (old & occupied ? 0 : fresh);
    }
    // A direct hit keeps its own colour even when its bit flips. Propagate one
    // step per frame only to bits without an inherited colour (e.g. new space).
    if (needsColour && mode!=="bit") {
      const move = ({c,r},dx,dy) => {
        c+=dx; r+=dy;
        return c>=0 && c<W && r>=0 && r<H ? {c,r} : null;
      };
      for (let i=0; i<val.length; i++) {
        if (!(previous[i]&fresh) || val[i]<0) continue;
        const bit = val[i], match = ({c,r}) => val[r*W+c]===bit;
        window.MayatnikCellArea.select({
          seed:{c:i%W,r:Math.floor(i/W)}, topology:"square", bit, move, match,
          mode:mode==="patterns" ? "corners" : mode,
          flood:({seed,neighbours})=>neighbours(seed,cell=>{
            const j=cell.r*W+cell.c;
            if (!shades[j] && match(cell)) shades[j]=occupied|fresh|(previous[i]&colour);
          })
        });
      }
    }
    // Scanline flood fill of strictly empty cells. A diagonal touch across
    // two occupied neighbours cannot reconnect the regions. Use runs instead
    // of storing every cell of the large exterior region in a queue.
    const stack = [];
    for (let start=0; start<val.length; start++) {
      if (val[start]>=0 || shades[start]) continue;
      const c = start%W, r = Math.floor(start/W);
      // Stable for a stationary region, independent of splits in earlier rows.
      const shade = 1 + ((Math.imul(c,2654435761) ^ Math.imul(r,2246822519)) >>> 0) % 56;
      stack.push(start);
      while (stack.length) {
        const seed=stack.pop();
        if (shades[seed]) continue;
        const begin=seed-seed%W, end=begin+W;
        let left=seed, right=seed+1;
        while (left>begin && val[left-1]<0 && !shades[left-1]) left--;
        while (right<end && val[right]<0 && !shades[right]) right++;
        shades.fill(shade,left,right);
        for (let offset=-W; offset<=W; offset+=2*W) {
          if (begin+offset<0 || begin+offset>=val.length) continue;
          let inside=false;
          for (let j=left+offset; j<right+offset; j++) {
            const empty=val[j]<0 && !shades[j];
            if (empty && !inside) stack.push(j);
            inside=empty;
          }
        }
      }
    }
    return shades;
  }

  const createHoles = () => emptyCellPainter(markHoles);
  const createSideGaps = () => emptyCellPainter(markSideGaps);
  window.MayatnikRhombAreaFill = {
    create, createHoles, createSideGaps, createHoleCounts, holeCountInks, holeCountPaletteSize, maxHoleColors, inks, palettes,
    advanceVoidPaint, voidColour: value => value & colour
  };
})();
