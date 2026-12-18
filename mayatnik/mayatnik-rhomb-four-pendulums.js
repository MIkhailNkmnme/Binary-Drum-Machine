/* Четыре маятника v0.006 */
(() => {
  "use strict";

  // Each pass grows outward along (x, y) and moves along the tangent (y, -x).
  const directions = [{x: 0, y: -1}, {x: 1, y: 0}, {x: 0, y: 1}, {x: -1, y: 0}];
  const passFields = new WeakMap();

  function dimensions(rows) {
    const length = 4 * Math.floor(rows / 4) + 1;
    return {rows, columns: length, height: length, openWidth: false, openHeight: false,
      widthError: "", heightError: "", error: ""};
  }

  function radiusOf(field) {
    return (field.W - 1) / 4;
  }

  function layout(field, separated) {
    const radius = radiusOf(field);
    const offset = radius + (separated ? Math.max(2, Math.ceil(radius / 8)) : 0);
    const center = offset + radius;
    return {radius, offset, center, span: 2 * center + 1};
  }

  function bounds(field, separated) {
    const {span} = layout(field, separated);
    return {left: 0, top: 0, right: span, bottom: span};
  }

  function phase(field, frame) {
    // The empty field and the four seeds each have their own phase.
    return frame < 2 ? frame - 2 : (frame - 2) % (4 * radiusOf(field));
  }

  function rowAddress(width, direction, depth, column) {
    const {x, y} = direction;
    const center = (width - 1) / 2;
    return (center + y * depth - x * column) * width + center + x * depth + y * column;
  }

  function seed({W, val}, radius) {
    for (const direction of directions) {
      const stride = direction.y - direction.x * W;
      for (let row = 0; row <= radius; row++) {
        let index = rowAddress(W, direction, row, -row);
        // The two seeds meeting on a seam both give its edge cell the same bit.
        for (let col = 0; col <= row; col++, index += 2 * stride) {
          val[index] = MAYATNIK.seedConeBit(row, col);
        }
      }
    }
  }

  function advance(field, frame, draw, counts=null) {
    const radius = radiusOf(field);
    if (frame === 0) {
      seed(field, radius);
      return;
    }
    const stamp = Math.floor(radius / 2);
    const advancePhase = phase(field, frame + 1);
    const column = radius - Math.abs((advancePhase + radius) % (4 * radius) - 2 * radius);
    const top = radius - stamp;
    const firstColumn = column - stamp - 1;
    const {W, val} = field;
    let passes = passFields.get(val);
    if (!passes) {
      passes = directions.map(() => MAYATNIK.field(2 * stamp + 3, 2 * stamp + 1, "empty"));
      passFields.set(val, passes);
    }

    // Load every rotated pass from the same field state before any pass writes back.
    for (const [i, direction] of directions.entries()) {
      const pass = passes[i];
      const stride = direction.y - direction.x * W;
      pass.val.fill(-1);
      for (let row = 0; row < pass.H; row++) {
        const along = top + row;
        const limit = 2 * radius - along;
        const left = Math.max(firstColumn, -limit);
        const right = Math.min(firstColumn + pass.W - 1, limit);
        let index = rowAddress(W, direction, along, left);
        let target = row * pass.W + left - firstColumn;
        for (let col = left; col <= right; col++, index += stride, target++) pass.val[target] = val[index];
      }
      pass.counts = counts && new Uint32Array(pass.val.length);
      draw(pass, stamp + 1, pass.counts);
    }

    // A pass may cross an internal seam. Only the outside edges of the whole field clip it.
    for (const [i, direction] of directions.entries()) {
      const pass = passes[i];
      const stride = direction.y - direction.x * W;
      for (let row = 0; row < pass.H; row++) {
        const along = top + row;
        const limit = 2 * radius - along;
        const reach = stamp - Math.abs(stamp - row);
        const first = column - reach;
        const left = Math.max(first, -limit);
        const right = Math.min(column + reach, limit);
        const start = left + ((left - first) & 1);
        let index = rowAddress(W, direction, along, start);
        let source = row * pass.W + start - firstColumn;
        for (let col = start; col <= right; col += 2, index += 2 * stride, source += 2) {
          val[index] = pass.val[source];
          if (counts) counts[index] += pass.counts[source];
        }
      }
    }
  }

  function paint(output, field, geometry, palette, separated, visibleParity = -1, hidesCell = null, ink = null) {
    const {width, height, x, y, scale} = geometry;
    const {radius, offset, center, span} = layout(field, separated);
    const fieldCenter = 2 * radius;
    const gap = offset - radius;
    const startX = Math.max(0, Math.ceil(x - 0.5));
    const endX = Math.min(width, Math.ceil(x + span * scale - 0.5));
    const startY = Math.max(0, Math.ceil(y - 0.5));
    const endY = Math.min(height, Math.ceil(y + span * scale - 0.5));
    for (let py = startY; py < endY; py++) {
      let sample = Math.floor((py + 0.5 - y) / scale);
      if (visibleParity >= 0 && (sample & 1) !== visibleParity) {
        if (scale >= 1) continue;
        sample += sample + 1 < span ? 1 : -1;
        if (sample < 0) continue;
      }
      const row = sample - center;
      const yt = Math.abs(row);
      for (let px = startX; px < endX; px++) {
        const col = Math.floor((px + 0.5 - x) / scale) - center;
        const horizontal = Math.abs(col) > yt;
        const dx = horizontal ? Math.sign(col) : 0;
        const dy = horizontal ? 0 : row < 0 ? -1 : 1;
        if (Math.abs(col - dx * offset) + Math.abs(row - dy * offset) > radius) continue;
        const sourceRow = fieldCenter + row - dy * gap, sourceColumn = fieldCenter + col - dx * gap;
        const bit = field.val[sourceRow * field.W + sourceColumn];
        if (hidesCell?.(sourceRow, sourceColumn, bit, field)) continue;
        output[py * width + px] = bit < 0 ? 0xff000000 : ink ? ink(field,sourceRow * field.W + sourceColumn) : palette[bit];
      }
    }
  }

  function outline(context, field, {x, y, scale}, ratio, separated, stroke) {
    const {radius, offset, center} = layout(field, separated);
    context.save();
    context.strokeStyle = "#7895a5";
    context.lineWidth = ratio;
    for (const tile of directions) {
      const cx = x + (center + tile.x * offset + 0.5) * scale;
      const cy = y + (center + tile.y * offset + 0.5) * scale;
      const distance = radius * scale;
      const points = [[cx,cy-distance],[cx+distance,cy],[cx,cy+distance],[cx-distance,cy]];
      context.beginPath();
      context.moveTo(cx, cy - distance);
      context.lineTo(cx + distance, cy);
      context.lineTo(cx, cy + distance);
      context.lineTo(cx - distance, cy);
      context.closePath();
      if (tile.x) {
        context.moveTo(cx, cy - distance);
        context.lineTo(cx, cy + distance);
      } else {
        context.moveTo(cx - distance, cy);
        context.lineTo(cx + distance, cy);
      }
      if (stroke) {
        stroke(context, points, true);
        const axis = tile.x ? [[cx,cy-distance],[cx,cy+distance]] : [[cx-distance,cy],[cx+distance,cy]];
        stroke(context, axis, false);
      }
      else context.stroke();
    }
    context.restore();
  }

  window.MayatnikFourPendulums = {dimensions, bounds, advance, phase, paint, outline};
})();
