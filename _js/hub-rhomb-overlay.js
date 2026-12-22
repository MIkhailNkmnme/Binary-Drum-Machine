/* Слой треугольников для Ромба v0.006 */
(() => {
  'use strict';
  const layer = document.createElement('canvas');
  const context = layer.getContext('2d');
  let active = false, calculating = false;
  let image = null, pixels = null;

  // All scene layers use the Rhomb camera, never the independent panel CSS zoom.
  function update() {
    if(active && !calculating) document.dispatchEvent(new Event('hubLayerViewChanged'));
  }
  async function captureFrame(step, grid, current) {
    calculating = true;
    try {
      await window.HubTrianglePlayback.seekFrame(step, current);
      if (!current()) return null;
      const cells = window.HubTrianglePlayback.readLayerCells();
      const {width, height} = grid;
      const {scale, x, y, center, square} = grid.fullAligned ? {
        scale:1, square:false, center:(cells.width - 1) / 2,
        x:Math.floor(width/2) - Math.floor(cells.width/2),
        y:Math.floor((height-1)/2) - Math.floor((cells.height-1)/2)
      } : grid;
      if (!image || layer.width !== width || layer.height !== height) {
        layer.width = width; layer.height = height;
        image = context.createImageData(width, height); pixels = new Uint32Array(image.data.buffer);
      }
      pixels.fill(0);
      const nativeCenter = (cells.width - 1) / 2;
      const diagonalStep = Math.SQRT1_2 / scale;
      for (let py = 0; py < height; py++) {
        const v = square ? (py + .5 - y) * diagonalStep : (py + .5 - y) / scale;
        for (let px = 0; px < width; px++) {
          const u = square ? (px + .5 - x) * diagonalStep : (px + .5 - x) / scale;
          const row = Math.floor(square ? u + v : v);
          if (row < 0 || row >= cells.height) continue;
          const col = Math.floor(square ? u - v : u) - center + nativeCenter;
          let ink = 0;
          for (const field of cells.fields) {
            const c = col - field.offset, r = field.flip ? cells.height - 1 - row : row;
            if (c < 0 || c >= cells.width || (cells.split && Math.abs(c - nativeCenter) > r)) continue;
            const colour = field.pixels[r * cells.width + c];
            if (colour) ink = colour;
          }
          pixels[py * width + px] = ink;
        }
      }
      context.putImageData(image, 0, 0);
      return await createImageBitmap(layer);
    } finally {
      calculating = false;
    }
  }
  window.HubRhombTriangles = {
    setActive(value) {
      const changed = active !== value;
      active = value;
      document.body.classList.toggle('hub-rhomb-triangles', active);
      window.HubTrianglePlayback?.setPlaying(false);
      if (changed) update();
    },
    update, captureFrame
  };
  document.addEventListener('hubTriangleFrame', () => { if (active) update(); });
  window.addEventListener('resize', () => { if (active) update(); });
})();
