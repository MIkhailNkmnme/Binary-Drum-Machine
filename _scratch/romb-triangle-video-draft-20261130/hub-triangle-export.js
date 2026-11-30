/* Точная сборка треугольников v0.001 · отдельные поля и снимок кнопок. */
(() => {
  'use strict';
  const kernel = window.HubXorKernel, W = 2047, H = 1024, CENTER = 1023;
  const colour32 = colour => ((255 << 24) | (colour[2] << 16) | (colour[1] << 8) | colour[0]) >>> 0;
  function shiftCopy(dst, src, bitOffset) {
    const wordOffset = bitOffset >>> 5;
    for (let row = 0; row < src.H; row++) {
      const from = row * src.stride, to = row * dst.stride + wordOffset;
      for (let word = 0; word < src.stride; word++) {
        dst.bits[to + word] = src.bits[from + word]; dst.valid[to + word] = src.valid[from + word];
      }
    }
  }
  // Private export fields never touch the live run. A target is a logical
  // timeline step, not an elapsed-time sample; every intervening sweep runs.
  function createTriangleExport(snapshot) {
    const settings = JSON.parse(JSON.stringify(snapshot.settings));
    const palette = snapshot.palette;
    let width = W, height = H, center = CENTER, expanded = false, calculated = -1;
    let fields = [kernel.create(W, H), kernel.create(W, H), kernel.create(W, H)];
    const surfaces = new Map();
    function reset() { for (const field of fields) kernel.reset(field); calculated = -1; }
    function advance(k) {
      if (settings.cycleMode === 'grow' && !expanded && k >= W) {
        const previous = fields;
        width = 2 * W + 1; height = 2 * H; center = (width - 1) >> 1;
        fields = previous.map(field => { const next = kernel.create(width, height); shiftCopy(next, field, (width - field.W) >> 1); return next; });
        expanded = true;
      }
      const distance = Math.ceil(k / 2);
      let pos = center + (k % 2 ? -distance : distance);
      if (settings.cycleMode === 'wrap' || settings.cycleMode === 'grow') pos = ((pos % width) + width) % width;
      const [cones, pair, grid] = fields;
      kernel.apex(grid, pos);
      const pairStep = k === 0 || k % 2 === 1;
      if (pairStep) {
        kernel.apex(pair, pos);
        let twin = 2 * center - pos;
        if (settings.cycleMode === 'wrap' || settings.cycleMode === 'grow') twin = ((twin % width) + width) % width;
        kernel.apex(pair, twin);
      }
      kernel.cone(cones, pos);
      kernel.sweep(grid, 1, height);
      if (pairStep) kernel.sweep(pair, 1, height);
    }
    function surface(key) {
      let item = surfaces.get(key);
      if (!item || item.canvas.width !== width || item.canvas.height !== height) {
        const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
        const context = canvas.getContext('2d'), image = context.createImageData(width, height);
        item = {canvas, context, image, pixels: new Uint32Array(image.data.buffer)};
        surfaces.set(key, item);
      }
      return item;
    }
    return {settings, async frame(target, cancelled) {
      if (!Number.isSafeInteger(target) || target < 0) throw Error('Некорректный кадр треугольников.');
      let desired = target;
      if (settings.cycleMode === 'cycle') desired %= W;
      if (settings.cycleMode === 'pingpong') {
        const period = 2 * (W - 1), phase = desired % period;
        desired = phase <= W - 1 ? phase : period - phase;
      }
      if (desired < calculated) reset();
      while (calculated < desired) {
        if (cancelled()) throw Error('Сборка треугольников отменена.');
        const deadline = performance.now() + 12;
        do { advance(++calculated); } while (calculated < desired && performance.now() < deadline);
        // Yield between calculation slices, never between missing video frames.
        await new Promise(resolve => setTimeout(resolve, 0));
      }
      if (cancelled()) throw Error('Сборка треугольников отменена.');
      const names = ['hubCones', 'hubPair', 'hubXor'], colours = ['left', 'middle', 'right'];
      const result = new Map();
      if (settings.mode === 'split') {
        for (const id of settings.fields) {
          const item = surface(names[id - 1]);
          kernel.paint(fields[id - 1], item.pixels, colour32(palette[colours[id - 1]]));
          item.context.putImageData(item.image, 0, 0); result.set(names[id - 1], item.canvas);
        }
      } else {
        const item = surface('hubBlend');
        const selected = settings.fields.map(id => ({data: fields[id - 1], mirror: id !== 1}));
        kernel.blend(selected, item.pixels, settings.mode === 'and', settings.mirror,
          settings.fields.map(id => colour32(palette[colours[id - 1]])), colour32(palette.common));
        item.context.putImageData(item.image, 0, 0); result.set('hubBlend', item.canvas);
      }
      return result;
    }};
  }
  function paintSnapshot(context, sources, geometry, session) {
    context.save();
    const factor = geometry.scale / session.viewport.scale;
    const ratio = session.viewport.width / session.screenWidth;
    context.setTransform(factor * ratio, 0, 0, factor * ratio,
      geometry.x - session.viewport.x * factor, geometry.y - session.viewport.y * factor);
    context.imageSmoothingEnabled = false; context.globalAlpha = .55;
    for (const {id, pane, box} of session.layout) {
      const canvas = sources.get(id);
      if (!canvas || !box.width || !box.height) continue;
      const scale = Math.min(box.width / canvas.width, box.height / canvas.height);
      const width = canvas.width * scale, height = canvas.height * scale;
      const x = box.left + (box.width - width) / 2, y = box.top + (box.height - height) / 2;
      context.save(); context.beginPath();
      if (id !== 'hubBlend') {
        const down = id === 'hubPair';
        context.moveTo(pane.left, pane.top + (down ? 0 : pane.height));
        context.lineTo(pane.left + pane.width / 2, pane.top + (down ? pane.height : 0));
        context.lineTo(pane.left + pane.width, pane.top + (down ? 0 : pane.height)); context.closePath();
      } else context.rect(pane.left, pane.top, pane.width, pane.height);
      context.clip();
      if (id === 'hubPair') {
        context.translate(x, y + height); context.scale(1, -1); context.drawImage(canvas, 0, 0, width, height);
      } else context.drawImage(canvas, x, y, width, height);
      context.restore();
    }
    context.restore();
  }
  window.HubTriangleExport = {create:createTriangleExport, paint:paintSnapshot};
})();
