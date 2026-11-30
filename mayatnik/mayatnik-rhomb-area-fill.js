/* Ромб · области одинаковых битов v0.002 */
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
    let parents = new Int32Array(0), shades = new Uint8Array(0), open = new Uint8Array(0), previous, result;
    function update(field, frame, bounds, threshold, colours) {
      const {start, end, origin} = bounds, {W, H, val} = field;
      const stride = end - start, count = stride * H;
      const key = [frame,start,end,origin,W,H,threshold,colours].join('/');
      if (previous?.field === field && previous.val === val && previous.key === key) return result;
      if (!Number.isSafeInteger(count) || count < 0 || count > 0x7fffffff) throw new RangeError('Область слишком велика для разметки.');
      previous = null;
      if (parents.length < count) {
        const nextParents = new Int32Array(count), nextShades = new Uint8Array(count), nextOpen = new Uint8Array(count);
        parents = nextParents; shades = nextShades; open = nextOpen;
      }
      parents.fill(0,0,count); shades.fill(0,0,count); open.fill(0,0,count);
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
      let regions = 0;
      for (let index=0; index<count; index++) {
        if (!parents[index]) continue;
        const root = find(index);
        if (open[root] || -parents[root] <= threshold) continue;
        if (!shades[root]) shades[root] = regions++ % colours + 1;
        shades[index] = shades[root];
      }
      previous = {field,val,key};
      result = {regions, at(row,col) {
        return row >= 0 && row < H && col >= start && col < end ? shades[row * stride + col - start] : 0;
      }};
      return result;
    }
    return {update};
  }
  window.MayatnikRhombAreaFill = {create, inks, palettes};
})();
