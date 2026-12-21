// One 127 × 63 raster for both the web specimen and the printable comparison.
// The existing font source stores each glyph as [width, ...rowMasks].
function serpSpecimen(rows, opacity, narrow = false) {
  const width = 127, height = 63;
  const rgba = new Uint8ClampedArray(width * height * 4);
  const surface = [19, 37, 50], ink = [227, 236, 242];
  const light = surface.map((v, i) => v + (ink[i] - v) * opacity / 100);
  const put = (x, y, color) => {
    const at = (y * width + x) * 4;
    rgba[at] = color[0];
    rgba[at + 1] = color[1];
    rgba[at + 2] = color[2];
    rgba[at + 3] = 255;
  };
  const edge = [69, 83, 95], gap = [10, 36, 47];
  for (let y = 0; y < height; ++y) {
    for (let x = 0; x < width; ++x) {
      const outline = x === 0 || x === 126 || y % 16 === 0 || y % 16 === 14;
      put(x, y, y % 16 === 15 ? gap : outline ? edge : surface);
    }
  }

  const step = narrow ? 1 : 2;
  const names = ["+ кадр", "фазы кадров", "все группы", "в заготовки"];
  names.forEach((name, line) => {
    const glyphs = Array.from(name, ch => rows[ch]);
    const advance = glyphs.reduce((sum, [w]) => sum + (w + 1) * step, 0);
    // Use the alternating left and right alignment of the four source buttons.
    let x = (line % 2 ? width - 2 - advance : 2) + step - 1;
    const masks = glyphs.map(([, ...bits]) => bits);
    const top = Math.min(...masks.map(bits => bits.findIndex(Boolean)).filter(n => n >= 0));
    const bottom = Math.max(...masks.map(bits => bits.findLastIndex(Boolean)));
    // ф occupies eight rows. Its top pixel uses the gap above this button.
    const y = line * 16 + Math.floor((15 - 2 * (bottom - top + 1)) / 2) - top * 2;
    for (const [w, ...bits] of glyphs) {
      bits.forEach((mask, row) => {
        for (let col = 0; col < w; ++col) {
          if (!(mask & (1 << (w - col - 1)))) continue;
          const left = x + col * step, up = y + row * 2;
          put(left, up, ink);
          put(left + step - 1, up + 1, ink);
          if (!narrow) {
            put(left + 1, up, light);
            put(left, up + 1, light);
          }
        }
      });
      x += (w + 1) * step;
    }
  });
  return {width, height, rgba};
}

if (typeof module !== "undefined") module.exports = serpSpecimen;
