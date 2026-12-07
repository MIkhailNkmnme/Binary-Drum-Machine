/* v0.001 · Exact-palette GIF, separate items or periodic touching strip, native pixels. */
'use strict';
importScripts('source.js?v=3', '../mayatnik-gif.js');
const {colourAt, touching} = MayatnikScaleAtlasSource;
const MAX_BYTES = 128 * 1024 * 1024;

// Reuse the existing fixed-canvas encoder. Its drain() contains exactly one
// image; set that image's Graphic Control disposal to 2 (clear), without
// changing its exact local palette or compressed pixel stream.
function clearDisposal(bytes, first) {
  let at = 0;
  if (first) {
    if (String.fromCharCode(...bytes.subarray(0, 6)) !== 'GIF89a') throw Error('Неожиданный заголовок GIF.');
    at = 13 + ((bytes[10] & 128) ? 3 * (1 << ((bytes[10] & 7) + 1)) : 0);
  }
  while (bytes[at] === 33) {
    if (bytes[at + 1] === 249) {
      if (bytes[at + 2] !== 4) break;
      bytes[at + 3] = (bytes[at + 3] & ~28) | 8;
      return bytes;
    }
    at += 2;
    while (bytes[at]) at += 1 + bytes[at];
    at++;
  }
  throw Error('Не найден контроль очистки кадра GIF.');
}

self.onmessage = async ({data}) => {
  try {
    const {items, fps, strip} = data;
    if (!Array.isArray(items) || !items.length || items.length > 1024 || !Number.isInteger(fps) || fps < 1 || fps > 100) throw Error('Недопустимые параметры GIF.');
    const packed = strip ? touching(items, true) : null;
    const width = strip ? data.width : Math.max(...items.map(item => item.width));
    const height = packed?.height || Math.max(...items.map(item => item.height));
    const count = packed?.period || items.length;
    const area = width * height;
    if (!Number.isInteger(width) || width < 1 || width > 8192 || height > 8192 || area > 4_000_000 || count > 16_384 || area * count > 2_000_000_000 ||
        (packed && packed.period * height > 16_000_000) || items.reduce((sum, item) => sum + item.raster.byteLength, 0) > 64 * 1024 * 1024) throw Error('Превышен предел GIF. Уменьшите размер, число элементов или ширину окна.');
    const gif = MayatnikGif.encoder(width, height, {trim: false, mergeEqual: false});
    const chunks = [];
    let bytes = 1;
    // Fold the packed outer-envelope period once. Each source pixel is read
    // once, even when rasters have large transparent margins or window > period.
    let stripPixels = null;
    if (packed) {
      stripPixels = new Uint32Array(packed.period * height).fill(0xff000000);
      for (const item of packed.items) for (let y = 0; y < item.height; y++) for (let x = 0; x < item.width; x++) {
        const colour = colourAt(item, x, y);
        if (colour >>> 24) stripPixels[(y + item.y) * packed.period + (x + item.x) % packed.period] = colour;
      }
    }
    function paint(pixels, item, left, top) {
      const x0 = Math.max(0, -left), x1 = Math.min(item.width, width - left);
      const y0 = Math.max(0, -top), y1 = Math.min(item.height, height - top);
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
        const colour = colourAt(item, x, y);
        if (colour >>> 24) pixels[(y + top) * width + x + left] = colour;
      }
    }
    for (let index = 0; index < count; index++) {
      const pixels = new Uint32Array(area).fill(0xff000000);
      if (packed) {
        for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) pixels[y * width + x] = stripPixels[y * packed.period + (x + index) % packed.period];
      } else {
        const item = items[index];
        paint(pixels, item, Math.floor((width - item.width) / 2), Math.floor((height - item.height) / 2));
      }
      const delay = Math.round((index + 1) * 100 / fps) - Math.round(index * 100 / fps);
      gif.add(new Uint8ClampedArray(pixels.buffer), delay);
      const chunk = clearDisposal(new Uint8Array(await gif.drain().arrayBuffer()), index === 0);
      bytes += chunk.byteLength;
      if (bytes > MAX_BYTES) throw Error('GIF превысил 128 МиБ. Незавершённый файл не сохранён.');
      chunks.push(chunk);
      self.postMessage({progress: index + 1, count, bytes});
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    chunks.push(Uint8Array.of(59));
    self.postMessage({blob: new Blob(chunks, {type: 'image/gif'}), width, height, count, fps, strip, doubled: packed?.doubled || false});
  } catch (error) { self.postMessage({error: error.message || String(error)}); }
};
