/* Ромб · области одинаковых битов и уровни треугольников и пустот v0.020 */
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
      for (let col=0; col<stride; col++) columns[col] = bounds.band ? bounds.band.source(start + col + origin) : ((start + col + origin) % W + W) % W;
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
      const {start, end, origin, selection} = bounds, {W, val} = field;
      const H = selection?.height ?? field.H;
      const stride = end - start, count = stride * H;
      const key = [frame, lap, start, end, origin, bounds.rowOrigin ?? 0, W, H, fourSides, vertical, horizontal, selection?.key].join('/');
      if (previous?.field === field && previous.val === val && previous.key === key &&
          previous.rows === selection?.rows && previous.before === selection?.before &&
          previous.rowSource === selection?.rowSource) return result;
      if (!Number.isSafeInteger(count) || count < 0 || count > 0x7fffffff) throw new RangeError('Область слишком велика для разметки пустот.');
      clear();
      if (labels.length < count) labels = new Int8Array(count);
      else labels.fill(0, 0, count);
      if (columns.length < stride) columns = new Int32Array(stride);
      for (let col = 0; col < stride; col++) columns[col] = bounds.band ? bounds.band.source(start + col + origin) : ((start + col + origin) % W + W) % W;
      // Source and display coordinates diverge after thinning, packing or unfolding.
      // Read the projected cells without storing a second full-size bit field.
      const bitAt = selection ? index => {
        const row = Math.floor(index / stride);
        return selection.read(row, start + index - row * stride);
      } : index => {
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
      previous = {field, val, key, rows:selection?.rows, before:selection?.before, rowSource:selection?.rowSource};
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
      for (let x = 1; x < stride - 1; x++) columns[x] = bounds.band ? bounds.band.source(start + x - 1 + origin) : ((start + x - 1 + origin) % W + W) % W;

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

  // Each cell remembers the colour it had before a bit occupied it. A one
  // hides that colour. Checkpoints share these immutable byte planes.
  function voidLevels({W,val}, previous) {
    const occupied=8, pending=16, mask=7;
    previous ??= new Uint8Array(val.length).fill(1);
    let changed=false;
    for (let i=0; i<val.length; i++) {
      if ((val[i]>=0) !== !!(previous[i]&occupied)) { changed=true; break; }
    }
    if (!changed) return previous;
    const next=new Uint8Array(val.length), stack=[];
    // Flood horizontal runs, linking only across shared sides.
    function flood(start, open, ink) {
      stack.push(start);
      while (stack.length) {
        const seed=stack.pop();
        if (!open(seed)) continue;
        const begin=seed-seed%W, end=begin+W;
        let left=seed, right=seed+1;
        while (left>begin && open(left-1)) left--;
        while (right<end && open(right)) right++;
        next.fill(ink,left,right);
        for (let offset=-W; offset<=W; offset+=2*W) {
          if (begin+offset<0 || begin+offset>=val.length) continue;
          let inside=false;
          for (let j=left+offset; j<right+offset; j++) {
            const empty=open(j);
            if (empty && !inside) stack.push(j);
            inside=empty;
          }
        }
      }
    }
    const oldGap=i=>!(previous[i]&occupied) && !next[i];
    const newGap=i=>next[i]&pending;
    // Tag the old region through any newly written bits. Its first surviving
    // cell anchors the original shade. Disconnected pieces advance one level.
    for (let i=0; i<val.length; i++) {
      if (val[i]<0 && oldGap(i)) {
        flood(i,oldGap,pending | (previous[i]%palettes.rainbow.length+1));
        next[i]=pending | previous[i];
      }
    }
    for (let i=0; i<val.length; i++) {
      const ink=previous[i]&mask;
      if (val[i]>=0) next[i]=occupied | ink;
      else if (!next[i]) next[i]=pending | ink;
    }
    for (let i=0; i<val.length; i++) if (newGap(i)) flood(i,newGap,next[i]&mask);
    return next;
  }

  // The cone writes either every cell or every second cell. In both cases
  // a side of a triangle moves one column per row. Trace the two sides from
  // a solid base towards the tip. Only write colours after validation.
  function triangleLevels({W,H,val}, buffer) {
    const levels = buffer?.length===val.length ? buffer : new Uint8Array(val.length);
    levels.fill(0);
    const byApex = new Uint8Array(H);
    function triangle(row,left,right,step,direction,paint) {
      const depth = (right-left)/2-step+1;
      const base = row-direction, tip = row+direction*depth;
      if (depth<1 || !Number.isInteger(depth) || base<0 || base>=H || tip<0 || tip>=H) return false;
      const middle=(left+right)/2;
      if (val[tip*W+middle-step+1]!==1 || val[tip*W+middle+step-1]!==1) return false;
      for (let x=left+1; x<right; x+=step) if (val[base*W+x]!==1) return false;
      // The last interior cell is the coloured apex, just before the closing
      // ones. Different base rows can lead to exactly the same apex height.
      const apex = tip-direction;
      for (let k=0; k<depth; k++) {
        const line=(row+k*direction)*W, a=left+k, b=right-k;
        if (val[line+a]!==1 || val[line+b]!==1) return false;
        for (let x=a+step; x<=b-step; x+=step) if (val[line+x]!==0) return false;
      }
      if (!paint) byApex[apex]=1;
      else {
        const ink = byApex[apex];
        // Shared contour ones keep the first triangle in scan order.
        for (let x=left+1; x<right; x+=step) levels[base*W+x] ||= ink;
        levels[tip*W+middle-step+1] ||= ink;
        levels[tip*W+middle+step-1] ||= ink;
        for (let k=0; k<depth; k++) {
          const line=(row+k*direction)*W, a=line+left+k, b=line+right-k;
          levels[a] ||= ink;
          levels[b] ||= ink;
          // Keep the gaps between zeros, skipping unrelated ones on the other lattice.
          for (let i=a+step; i<=b-step; i++) if (val[i]!==1) levels[i]=ink;
        }
      }
      return true;
    }
    // Visit each pair of adjacent boundary ones once per sweep. Rank only
    // occupied levels, so unrelated blank lines do not advance the palette.
    function scan(paint) {
      for (let row=1; row<H-1; row++) {
        let left=-1, zero=false;
        const line=row*W;
        for (let x=0; x<W; x++) {
          const bit=val[line+x];
          if (bit===0) zero=true;
          if (bit!==1) continue;
          if (left>=0 && zero) {
            const step=val[line+left+1]<0 && val[line+x-1]<0 ? 2 : 1;
            if (!triangle(row,left,x,step,1,paint)) triangle(row,left,x,step,-1,paint);
          }
          left=x; zero=false;
        }
      }
    }
    scan(false);
    let colour=0;
    for (let row=0; row<H; row++) {
      if (byApex[row]) byApex[row]=colour++%palettes.rainbow.length+1;
    }
    if (colour) scan(true);
    return levels;
  }

  // Both lifting and the construction magnet follow the same downward zero runs.
  function scanDownTriangles(W, height, bitAt, report) {
    // Index each black run by twice its centre. Its sides must close at the
    // same rate, including on fields where several rows repeat each step.
    const centres = 2 * W + 1;
    const latest = new Int32Array(centres).fill(-1), leftEdge = new Int32Array(centres);
    const base = new Int32Array(centres), band = new Int32Array(centres), step = new Int32Array(centres);
    function finish(centre) {
      const last = latest[centre], top = base[centre], left = leftEdge[centre], right = centre - left;
      const size = step[centre];
      if (!size) {
        // A single row has no slopes of its own. Only take the smallest
        // enclosed tip, with pattern on both sides and above and below it.
        if (last !== top || right - left > 2 || !top || last + 1 >= height) return;
        const spacing = left > 0 && bitAt(left - 1, top) < 0 ? 2 : 1;
        if (left < spacing || right - 1 + spacing >= W ||
            bitAt(left - spacing, top) !== 1 || bitAt(right - 1 + spacing, top) !== 1) return;
        for (let x = left; x < right; x++) {
          if (spacing === 1 && (bitAt(x, top - 1) !== 1 || bitAt(x, top + 1) !== 1)) return;
          if (spacing === 2 && (bitAt(x - 1, top - 1) !== 1 || bitAt(x + 1, top - 1) !== 1 ||
              bitAt(x - 1, top + 1) !== 1 || bitAt(x + 1, top + 1) !== 1)) return;
        }
        report(left, right, top, last, 0);
        return;
      }
      if (right - left > 2 * size || last - band[centre] + 1 > size) return;
      const baseLeft = left - (band[centre] - top), baseRight = centre - baseLeft;
      report(baseLeft, baseRight, top, last, size);
    }
    for (let row = 0; row < height; row++) {
      for (let x = 0; x < W;) {
        if (bitAt(x, row) !== 0) { x++; continue; }
        const left = x++;
        while (x < W) {
          if (bitAt(x, row) === 0) x++;
          else if (bitAt(x, row) < 0 && x + 1 < W && bitAt(x + 1, row) === 0) x += 2;
          else break;
        }
        const centre = left + x, delta = left - leftEdge[centre];
        const adjacent = latest[centre] >= 0 && latest[centre] === row - 1;
        if (adjacent && delta > 0 && delta === row - band[centre] && (!step[centre] || step[centre] === delta)) {
          step[centre] = delta;
          band[centre] = row;
        } else if (!adjacent || delta !== 0) {
          if (latest[centre] >= 0) finish(centre);
          base[centre] = band[centre] = row;
          step[centre] = 0;
        }
        leftEdge[centre] = left;
        latest[centre] = row;
      }
    }
    for (let centre = 1; centre < centres; centre++) if (latest[centre] >= 0) finish(centre);
  }

  // Bucket vertices so a pointer move queries only the part of the lattice
  // close to each moving anchor, even at the finest fractal level.
  function triangleVertexIndex({W, H, val, bitAt = (x, y) => val[y * W + x]}) {
    const size = 32, columns = Math.ceil(W / size), bins = new Map();
    function insert(x, y) {
      const key = Math.floor(y / size) * columns + Math.floor(x / size);
      let bin = bins.get(key);
      if (!bin) bins.set(key, bin = []);
      bin.push(x, y);
    }
    scanDownTriangles(W, H, bitAt, (left, right, top, tip) => {
      insert(left, top);
      if (right > left + 1) insert(right - 1, top);
      if (tip !== top) insert((left + right - 1) / 2, tip);
    });
    return function nearest(x, y, reach) {
      let limit = reach * reach, best;
      const firstCol = Math.max(0, Math.floor((x - reach) / size));
      const lastCol = Math.min(columns - 1, Math.floor((x + reach) / size));
      const firstRow = Math.max(0, Math.floor((y - reach) / size));
      const lastRow = Math.min(Math.ceil(H / size) - 1, Math.floor((y + reach) / size));
      for (let row = firstRow; row <= lastRow; row++) for (let col = firstCol; col <= lastCol; col++) {
        const bin = bins.get(row * columns + col);
        if (!bin) continue;
        for (let i = 0; i < bin.length; i += 2) {
          const distance = (bin[i] - x) ** 2 + (bin[i + 1] - y) ** 2;
          if (distance > limit || best && distance === limit) continue;
          limit = distance;
          best = [bin[i], bin[i + 1]];
        }
      }
      return best;
    };
  }

  // Map a displayed row back to its original row after closing downward zero
  // triangles. All outlines are found in the same, unmodified frame.
  function triangleLiftRows({source:{W, val}, firstRow, endRow}, reverseRows) {
    const height = endRow - firstRow;
    const words = Math.ceil(height / 32);
    let cuts;
    function cutColumn(x, top, bottom) {
      if (!cuts) cuts = new Uint32Array(W * words);
      const last = bottom - 1, column = x * words;
      for (let word = top >>> 5; word <= (last >>> 5); word++) {
        const from = Math.max(0, top - word * 32), to = Math.min(31, last - word * 32);
        cuts[column + word] |= (-1 << from) & (0xffffffff >>> (31 - to));
      }
    }

    const rowOffset = row => (reverseRows ? endRow - 1 - row : firstRow + row) * W;
    scanDownTriangles(W, height, (x, y) => val[rowOffset(y) + x], (left, right, top, last, size) => {
      for (let x = left; x < right; x++) {
        const inset = Math.min(x - left, right - 1 - x);
        const bottom = size ? Math.min(last + 1, top + size * (1 + Math.floor(inset / size))) : top + 1;
        cutColumn(x, top, bottom);
      }
    });
    if (!cuts) return row => row;

    // Store one count per 32 rows. Selecting a surviving row never requires
    // a full-sized second copy of the frame or a scan from its top.
    function bitCount(bits) {
      bits -= (bits >>> 1) & 0x55555555;
      bits = (bits & 0x33333333) + ((bits >>> 2) & 0x33333333);
      return (((bits + (bits >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
    }
    const kept = new Uint32Array(cuts.length);
    for (let x = 0; x < W; x++) {
      let removed = 0;
      for (let word = 0; word < words; word++) {
        const index = x * words + word;
        removed += bitCount(cuts[index]);
        kept[index] = Math.min(height, (word + 1) * 32) - removed;
      }
    }
    return (row, x) => {
      const start = x * words, count = kept[start + words - 1];
      if (row >= count) return -1;
      if (count === height) return row;
      let low = 0, high = words - 1;
      while (low < high) {
        const mid = (low + high) >>> 1;
        if (kept[start + mid] <= row) low = mid + 1;
        else high = mid;
      }
      const rank = row - (low ? kept[start + low - 1] : 0);
      let bits = ~cuts[start + low];
      if (bits === -1) return low * 32 + rank;
      for (let i = 0; i < rank; i++) bits &= bits - 1;
      return low * 32 + 31 - Math.clz32(bits & -bits);
    };
  }

  const createHoles = () => emptyCellPainter(markHoles);
  const createSideGaps = () => emptyCellPainter(markSideGaps);
  window.MayatnikRhombAreaFill = {
    create, createHoles, createSideGaps, createHoleCounts, holeCountInks, holeCountPaletteSize, maxHoleColors, inks, palettes,
    voidLevels, triangleLevels, triangleLiftRows, triangleVertexIndex
  };
})();
