/* Слой треугольников для Ромба v0.001 */
(() => {
  'use strict';
  const frame = document.getElementById('hubRhombSceneFrame');
  const source = document.getElementById('hubXorBackground');
  const layer = document.createElement('canvas');
  const context = layer.getContext('2d');
  let active = false, busy = false, requested = false, generation = 0;
  const targetOrigin = location.origin === 'null' ? '*' : location.origin;

  // Read the same canvases and layout as the triangle scene, including its
  // selected fields, palette, zoom, XOR/AND result and inverted middle pane.
  async function update() {
    requested = true;
    if (!active || busy) return;
    busy = true;
    requested = false;
    const ticket = generation;
    try {
      const ratio = devicePixelRatio || 1;
      layer.width = Math.max(1, Math.round(innerWidth * ratio));
      layer.height = Math.max(1, Math.round(innerHeight * ratio));
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.imageSmoothingEnabled = false;
      context.globalAlpha = .55;
      const split = source.dataset.mode === 'split';
      const ids = split ? ['hubCones', 'hubPair', 'hubXor'] : ['hubBlend'];
      for (let i = 0; i < ids.length; i++) {
        if (split && document.querySelector('[data-hub-field="' + (i + 1) + '"]')?.getAttribute('aria-pressed') === 'false') continue;
        const canvas = document.getElementById(ids[i]);
        const pane = canvas.parentElement.getBoundingClientRect();
        const box = canvas.getBoundingClientRect();
        if (!box.width || !box.height) continue;
        const scale = Math.min(box.width / canvas.width, box.height / canvas.height);
        const width = canvas.width * scale, height = canvas.height * scale;
        const x = box.left + (box.width - width) / 2, y = box.top + (box.height - height) / 2;
        context.save();
        context.beginPath();
        if (split) {
          const down = ids[i] === 'hubPair';
          context.moveTo(pane.left, down ? pane.top : pane.bottom);
          context.lineTo(pane.left + pane.width / 2, down ? pane.bottom : pane.top);
          context.lineTo(pane.right, down ? pane.top : pane.bottom);
          context.closePath();
        } else context.rect(pane.left, pane.top, pane.width, pane.height);
        context.clip();
        if (ids[i] === 'hubPair') {
          context.translate(x, y + height); context.scale(1, -1);
          context.drawImage(canvas, 0, 0, width, height);
        } else context.drawImage(canvas, x, y, width, height);
        context.restore();
      }
      const bitmap = await createImageBitmap(layer);
      if (active && ticket === generation) frame.contentWindow?.postMessage({type: 'zerk-hub-triangle-frame', bitmap}, targetOrigin, [bitmap]);
      else bitmap.close();
    } catch (error) {
      if (active) frame.contentWindow?.postMessage({type: 'zerk-hub-triangle-error', message: error.message || String(error)}, targetOrigin);
    } finally {
      busy = false;
      if (active && requested) requestAnimationFrame(update);
    }
  }
  window.HubRhombTriangles = {
    setActive(value, playing) {
      const changed = active !== value;
      active = value;
      if (changed) generation++;
      document.body.classList.toggle('hub-rhomb-triangles', active);
      if (active) {
        window.HubTrianglePlayback?.setPlaying(playing);
        if (changed) update();
      } else if (changed) window.HubTrianglePlayback?.setPlaying(false);
    },
    update
  };
  document.addEventListener('hubTriangleFrame', () => { if (active) update(); });
  window.addEventListener('resize', () => { if (active) update(); });
})();
