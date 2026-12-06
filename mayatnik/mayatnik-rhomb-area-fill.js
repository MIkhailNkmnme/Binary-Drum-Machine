/* Ромб · области одинаковых битов и пустоты v0.007 */
(() => {
  'use strict';
  const palettes = {
    rainbow:['#ff4040','#ff9400','#ffe900','#58dc58','#37c9ff','#7c7cff','#dc6cff'],
    warm:['#ff3838','#ff8b28','#ffdf4d','#e978af'],
    cold:['#39d8e5','#518cff','#9c7dff','#65e3ad'],
    mono:['#ffffff','#111111']
  };
  function inks(name) {
    const tones = palettes[name] || palettes.rainbow;
    const bytes = new Uint8Array(tones.length * 4);
    tones.forEach((tone,index) => bytes.set([parseInt(tone.slice(1,3),16),parseInt(tone.slice(3,5),16),parseInt(tone.slice(5,7),16),255],index*4));
    return new Uint32Array(bytes.buffer);
  }
  function create() {
    let parents = new Int32Array(0), partners = new Int32Array(0), shades = new Uint8Array(0), open = new Uint8Array(0), previous, result;
    let histories = new WeakMap();
    function clear() { histories = new WeakMap(); previous = null; }
    function inherit(source, target) {
      const history = histories.get(source);
      if (history) { histories.set(target, history); histories.delete(source); }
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
    return {update,clear,inherit};
  }
  function emptyCellPainter(ArrayType, mark) {
    let labels = new ArrayType(0), columns = new Int32Array(0), previous, result;
    function clear() { previous = result = null; }
    function update(field, frame, bounds, lap = 0, fourSides = false) {
      const {start, end, origin} = bounds, {W, H, val} = field;
      const stride = end - start, count = stride * H;
      const key = [frame, lap, start, end, origin, bounds.rowOrigin ?? 0, W, H, fourSides].join('/');
      if (previous?.field === field && previous.val === val && previous.key === key) return result;
      if (!Number.isSafeInteger(count) || count < 0 || count > 0x7fffffff) throw new RangeError('Область слишком велика для разметки пустот.');
      clear();
      if (labels.length < count) labels = new ArrayType(count);
      else labels.fill(0, 0, count);
      if (columns.length < stride) columns = new Int32Array(stride);
      for (let col = 0; col < stride; col++) columns[col] = ((start + col + origin) % W + W) % W;
      const bitAt = index => {
        const row = Math.floor(index / stride);
        return val[row * W + columns[index - row * stride]];
      };
      mark(labels, stride, H, bitAt, fourSides);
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
    const count = stride * height;
    // While exploring a component, each entry points to the next queued cell.
    // Afterward the same entries hold its fill (1/2) or rejection (-1).
    let tail, boundary;
    function visit(index) {
      if (labels[index]) return;
      const bit = bitAt(index);
      if (bit >= 0) {
        boundary |= bit + 1;
      } else {
        labels[tail] = index + 1;
        labels[index] = -1;
        tail = index;
      }
    }
    for (let head = 0; head < count; head++) {
      if (labels[head] || bitAt(head) >= 0) continue;
      labels[head] = -1;
      tail = head;
      boundary = 0;
      for (let index = head; index >= 0; index = labels[index] - 1) {
        const col = index % stride;
        if (col > 0) visit(index - 1); else boundary |= 4;
        if (col + 1 < stride) visit(index + 1); else boundary |= 4;
        if (index >= stride) visit(index - stride); else boundary |= 4;
        if (index + stride < count) visit(index + stride); else boundary |= 4;
      }
      const shade = boundary === 1 || boundary === 2 ? boundary : -1;
      for (let index = head; index >= 0;) {
        const next = labels[index] - 1;
        labels[index] = shade;
        index = next;
      }
    }
  }

  function markSideGaps(labels, stride, height, bitAt, fourSides) {
    // In four-sided mode a horizontal match is provisional (negative);
    // only a matching vertical gap can turn it into a visible shade.
    const markRow = fourSides ? (_, shade) => -shade : (_, shade) => shade;
    const markColumn = fourSides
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
    for (let row = 0; row < height; row++) scan(row * stride, 1, stride, markRow);
    for (let col = 0; col < stride; col++) scan(col, stride, height, markColumn);
  }

  const createHoles = () => emptyCellPainter(Int32Array, markHoles);
  const createSideGaps = () => emptyCellPainter(Int8Array, markSideGaps);
  window.MayatnikRhombAreaFill = {create, createHoles, createSideGaps, inks, palettes};
})();
