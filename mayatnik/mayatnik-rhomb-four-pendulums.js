(() => {
  "use strict";

  const directions = [
    {dx: 0, dy: -1, vertical: false, mirror: 1, direction: -1},
    {dx: 0, dy: 1, vertical: false, mirror: -1, direction: 1},
    {dx: -1, dy: 0, vertical: true, mirror: 1, direction: 1},
    {dx: 1, dy: 0, vertical: true, mirror: -1, direction: -1}
  ];
  const localFields = new WeakMap();
  const outside = -2;

  function dimensions(rows) {
    const length = 4 * Math.floor(rows / 4) + 2;
    return {rows, columns: length, height: length, openWidth: false, openHeight: false,
      widthError: "", heightError: "", error: ""};
  }

  function radiusOf(field) {
    return (field.W - 2) / 4;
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

  function parts(field) {
    let tiles = localFields.get(field.val);
    if (!tiles) {
      const side = field.W / 2;
      const cells = side * side;
      // Each tile has its own bit history. Packing allows the transport and
      // frame library to snapshot all four with their existing field buffer.
      tiles = directions.map((tile, index) => ({...tile, W: side, H: side,
        val: field.val.subarray(index * cells, (index + 1) * cells)}));
      localFields.set(field.val, tiles);
    }
    return tiles;
  }

  function movement(field, frame) {
    const radius = radiusOf(field);
    const stamp = Math.max(1, Math.floor(radius / 2));
    const travel = 2 * (radius - stamp);
    const phase = frame % (2 * travel || 1);
    return {radius, stamp, travel, phase};
  }

  function phase(field, frame) {
    return movement(field, frame).phase;
  }

  function advance(field, frame, draw) {
    const {radius, stamp, travel, phase} = movement(field, frame);
    const offset = Math.min(phase, 2 * travel - phase);
    for (const tile of parts(field)) {
      const column = stamp + (tile.direction > 0 ? offset : travel - offset);
      draw(tile, stamp + 1, column, radius - stamp);
    }
  }

  function sample(tile, x, y, radius, offset) {
    const dx = x - tile.dx * offset, dy = y - tile.dy * offset;
    if (Math.abs(dx) + Math.abs(dy) > radius) return outside;
    const along = tile.vertical ? dy : dx;
    const across = tile.vertical ? dx : dy;
    return tile.val[(radius + across * tile.mirror) * tile.W + radius + along];
  }

  function intersect(a, b) {
    return a < 0 || b < 0 ? Math.max(a, b) : a ^ b;
  }

  function paint(output, field, geometry, palette, separated) {
    const {width, height, x, y, scale} = geometry;
    const {radius, offset, center, span} = layout(field, separated);
    const [top, bottom, left, right] = parts(field);
    const startX = Math.max(0, Math.ceil(x - 0.5));
    const endX = Math.min(width, Math.ceil(x + span * scale - 0.5));
    const startY = Math.max(0, Math.ceil(y - 0.5));
    const endY = Math.min(height, Math.ceil(y + span * scale - 0.5));
    for (let py = startY; py < endY; py++) {
      const row = Math.floor((py + 0.5 - y) / scale) - center;
      const yt = Math.abs(row), vertical = row < 0 ? top : bottom;
      for (let px = startX; px < endX; px++) {
        const col = Math.floor((px + 0.5 - x) / scale) - center;
        const xt = Math.abs(col), horizontal = col < 0 ? left : right;
        let bit = xt > yt ? sample(horizontal, col, row, radius, offset) : sample(vertical, col, row, radius, offset);
        if (xt === yt) bit = intersect(bit, sample(horizontal, col, row, radius, offset));
        if (!xt && !yt) bit = intersect(bit, intersect(sample(top, col, row, radius, offset), sample(left, col, row, radius, offset)));
        if (bit !== outside) output[py * width + px] = bit < 0 ? 0xff000000 : palette[bit];
      }
    }
  }

  function outline(context, field, {x, y, scale}, ratio, separated) {
    const {radius, offset, center} = layout(field, separated);
    context.save();
    context.strokeStyle = "#7895a5";
    context.lineWidth = ratio;
    context.beginPath();
    for (const tile of directions) {
      const cx = x + (center + tile.dx * offset + 0.5) * scale;
      const cy = y + (center + tile.dy * offset + 0.5) * scale;
      const distance = radius * scale;
      context.moveTo(cx, cy - distance);
      context.lineTo(cx + distance, cy);
      context.lineTo(cx, cy + distance);
      context.lineTo(cx - distance, cy);
      context.closePath();
      if (tile.vertical) {
        context.moveTo(cx, cy - distance);
        context.lineTo(cx, cy + distance);
      } else {
        context.moveTo(cx - distance, cy);
        context.lineTo(cx + distance, cy);
      }
    }
    context.stroke();
    context.restore();
  }

  window.MayatnikFourPendulums = {dimensions, bounds, advance, phase, paint, outline};
})();
