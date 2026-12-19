(() => {
  "use strict";

  // Angle zero is +X, a positive quarter turn is +Z. Rows run downward.
  // Camera right and depth both rotate around the shared vertical spine.
  const azimuth = Math.PI / 8;
  const elevation = 24 * Math.PI / 180;
  const sides = [
    {id:"front", label:"Спереди", yaw:0}, {id:"right", label:"Справа", yaw:-Math.PI / 2},
    {id:"back", label:"Сзади", yaw:Math.PI}, {id:"left", label:"Слева", yaw:Math.PI / 2}
  ];
  const maxPixels = 1536 * 1024;
  const maxEdge = 2048;
  const cacheSize = 65536;
  const colorIndices = new Int32Array(cacheSize);
  const colors = new Uint32Array(cacheSize);
  const surfaces = new Map();

  function projectionName(projection) {
    if (projection === true) return "top";
    if (projection === false) return "angle";
    return projection || "all";
  }

  function grid(field) {
    const radius = Math.ceil(field.W / 2);
    const gap = Math.max(4, Math.min(radius, field.H) * .08);
    const caption = Math.max(4, Math.max(radius, field.H / 2) * .13);
    return {width:2 * radius + 4 + gap, height:field.H + 4 + gap + caption, caption};
  }

  function bounds(field, projection = "all") {
    const name = projectionName(projection);
    if (name === "all") {
      const {width, height} = grid(field);
      return {left:-width, top:-height, right:width, bottom:height};
    }
    const radius = Math.ceil(field.W / 2);
    const y = name === "top" ? radius : name === "angle"
      ? field.H / 2 * Math.cos(elevation) + radius * Math.sin(elevation) : field.H / 2;
    const right = radius + 2, bottom = Math.ceil(y) + 2;
    return {left:-right, top:-bottom, right, bottom};
  }

  function fitViewport(field, projection, width, height) {
    const box = bounds(field, projection);
    return {x:width / 2, y:height / 2, scale:.94 * Math.min(width / (box.right - box.left), height / (box.bottom - box.top))};
  }

  function getSurface(width, height) {
    const key = width + "/" + height;
    if (surfaces.has(key)) return surfaces.get(key);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    const image = context.createImageData(width, height);
    const size = width * height;
    const surface = {width, height, canvas, context, image, words:new Uint32Array(image.data.buffer),
      depth:new Float32Array(size), winner:new Int32Array(size), coverage:new Uint8Array(size)};
    if (surfaces.size >= 4) surfaces.delete(surfaces.keys().next().value);
    surfaces.set(key, surface);
    return surface;
  }

  // Scan half-open spans at pixel centres. Adjacent triangles share the same
  // edge rule so their diagonal is counted exactly once by XOR.
  function triangle(a, b, c, buffer, field, sourceColumn, direction, sample, rowParity, topRow) {
    if (a.y > b.y) [a, b] = [b, a];
    if (a.y > c.y) [a, c] = [c, a];
    if (b.y > c.y) [b, c] = [c, b];
    const abX = b.x - a.x, abY = b.y - a.y, acX = c.x - a.x, acY = c.y - a.y;
    const area = abX * acY - abY * acX;
    if (Math.abs(area) < 1e-8 || c.y <= 0 || a.y >= buffer.height ||
        Math.max(a.x, b.x, c.x) <= 0 || Math.min(a.x, b.x, c.x) >= buffer.width) return;

    const du = ((b.u-a.u)*acY - (c.u-a.u)*abY) / area;
    const dv = ((b.v-a.v)*acY - (c.v-a.v)*abY) / area;
    const dz = ((b.z-a.z)*acY - (c.z-a.z)*abY) / area;
    const rowU = (abX*(c.u-a.u) - acX*(b.u-a.u)) / area;
    const rowV = (abX*(c.v-a.v) - acX*(b.v-a.v)) / area;
    const rowZ = (abX*(c.z-a.z) - acX*(b.z-a.z)) / area;
    const longSlope = acX / acY;
    const radius = Math.ceil(field.W / 2);

    function spans(lo, hi) {
      const start = Math.max(0, Math.ceil(lo.y - 0.5)), end = Math.min(buffer.height, Math.ceil(hi.y - 0.5));
      if (start >= end) return;
      const shortSlope = (hi.x - lo.x) / (hi.y - lo.y);
      for (let y = start; y < end; y++) {
        const ry = y + 0.5 - a.y;
        const x1 = a.x + ry * longSlope, x2 = lo.x + (y + 0.5 - lo.y) * shortSlope;
        const left = Math.max(0, Math.ceil(Math.min(x1, x2) - 0.5));
        const right = Math.min(buffer.width, Math.ceil(Math.max(x1, x2) - 0.5));
        const rx = left + 0.5 - a.x;
        let u = a.u + rx * du + ry * rowU, v = a.v + rx * dv + ry * rowV;
        let z = a.z + rx * dz + ry * rowZ, pixel = y * buffer.width + left;
        for (let x = left; x < right; x++, pixel++, u += du, v += dv, z += dz) {
          const radial = Math.min(radius - 1, Math.max(0, Math.floor(u)));
          const column = sourceColumn + direction * radial;
          // From above the spine collapses to one point. The row varies
          // by angle around that point, independently of distance from it.
          const sourceV = topRow === undefined ? v : topRow + (v - topRow) * radius / Math.max(1e-9, u);
          const row = Math.min(field.H - 1, Math.max(0, Math.floor(sourceV)));
          if (rowParity >= 0 && (row & 1) !== rowParity) continue;
          const index = row * field.W + column, bit = field.val[index];
          if (bit >= 0) sample(pixel, index, bit, topRow === undefined ? z : field.H / 2 - sourceV);
        }
      }
    }
    spans(a, b);
    spans(b, c);
  }

  function drawSide(context, {field, colorAt, palette, angles, xor, rowParity = -1, hidesCell}, projection, viewport) {
    const {width, height} = context.canvas;
    const {x, y, scale} = viewport;
    const overhead = projection === "top";
    const tilt = overhead ? Math.PI / 2 : projection === "angle" ? elevation : 0;
    const radius = Math.ceil(field.W / 2), halfHeight = field.H / 2;
    const sinE = Math.sin(tilt), cosE = overhead ? 0 : Math.cos(tilt);
    const halfScreenHeight = halfHeight * cosE + radius * sinE;
    context.save();
    try {
      context.setTransform(1, 0, 0, 1, 0, 0);
      if (!(scale > 0) || !Number.isFinite(x + y + scale)) return;
      const left = Math.max(0, Math.floor(x - scale * radius) - 2);
      const right = Math.min(width, Math.ceil(x + scale * radius) + 2);
      const top = Math.max(0, Math.floor(y - scale * halfScreenHeight) - 2);
      const bottom = Math.min(height, Math.ceil(y + scale * halfScreenHeight) + 2);
      const clipW = right - left, clipH = bottom - top;
      if (clipW <= 0 || clipH <= 0) return;

      // Raster cost follows the visible viewport, irrespective of field size.
      const reduction = Math.min(1, maxEdge / Math.max(clipW, clipH), Math.sqrt(maxPixels / (clipW * clipH)));
      const buffer = getSurface(Math.max(1, Math.floor(clipW * reduction)), Math.max(1, Math.floor(clipH * reduction)));
      const sx = buffer.width / clipW, sy = buffer.height / clipH;
      const cx = (x - left) * sx, cy = (y - top) * sy;
      const unitX = scale * sx, unitY = scale * sy;
      buffer.words.fill(0);
      if (xor) buffer.coverage.fill(0);
      else buffer.depth.fill(-Infinity);
      colorIndices.fill(-1);

      function ink(index) {
        const slot = index & (cacheSize - 1);
        if (colorIndices[slot] !== index) {
          colorIndices[slot] = index;
          colors[slot] = colorAt(index);
        }
        return colors[slot];
      }

      function nearest(pixel, index, bit, z) {
        const depth = Math.fround(z), previous = buffer.depth[pixel];
        if (depth < previous || (depth === previous && index >= buffer.winner[pixel])) return;
        const color = ink(index);
        if (!(color >>> 24)) return;
        buffer.depth[pixel] = depth;
        buffer.winner[pixel] = index;
        buffer.words[pixel] = color;
      }

      function exclusiveOr(pixel, index, bit) {
        const previous = buffer.coverage[pixel];
        const parity = (previous ^ bit) & 1;
        buffer.coverage[pixel] = 2 | parity;
        buffer.words[pixel] = previous ? palette[parity] : ink(index);
      }

      const paint = xor ? exclusiveOr : nearest;
      const sample = hidesCell ? (pixel, index, bit, z) => {
        if (!hidesCell(Math.floor(index / field.W), index % field.W, bit, field)) paint(pixel, index, bit, z);
      } : paint;
      const outlines = new Path2D();
      const yaw = overhead ? 0 : projection === "angle" ? azimuth : sides.find(side => side.id === projection).yaw;

      function ring(leaf, band, fraction) {
        const angle = angles(leaf, band, fraction), row = fraction * field.H;
        const v = row - halfHeight, across = radius * Math.cos(angle - yaw), toward = radius * Math.sin(angle - yaw);
        const spine = {x:cx, y:cy + v * cosE * unitY, z:-v * sinE, u:0, v:row};
        const edge = {x:cx + across * unitX, y:spine.y + toward * sinE * unitY,
          z:spine.z + toward * cosE, u:radius, v:row};
        return {angle, fraction, spine, edge};
      }

      function outlineRow(row) {
        outlines.moveTo(row.spine.x, row.spine.y);
        outlines.lineTo(row.edge.x, row.edge.y);
      }

      // A rigid half is a single quad. Only curved parts are subdivided,
      // with a fixed upper bound even at extreme zoom.
      const angleTolerance = Math.max(0.014, Math.min(0.12, 4 / Math.max(1, radius * Math.max(unitX, unitY))));
      for (let leaf = 0; leaf < 4; leaf++) {
        const direction = leaf < 2 ? 1 : -1;
        const sourceColumn = direction > 0 ? Math.floor(field.W / 2) : Math.ceil(field.W / 2) - 1;
        let upperEdge;
        for (let band = 0; band < 2; band++) {
          const head = ring(leaf, band, band / 2), foot = ring(leaf, band, (band + 1) / 2);
          if (band === 0) {
            outlineRow(head);
            upperEdge = foot;
          } else {
            outlineRow(foot);
            if (Math.hypot(head.edge.x - upperEdge.edge.x, head.edge.y - upperEdge.edge.y) > 0.5) {
              outlineRow(upperEdge);
              outlineRow(head);
            }
          }
          outlines.moveTo(head.edge.x, head.edge.y);
          function strip(first, last, level) {
            const mid = ring(leaf, band, (first.fraction + last.fraction) / 2);
            if (level < 9 && (Math.abs(first.angle - mid.angle) > angleTolerance ||
                Math.abs(last.angle - mid.angle) > angleTolerance)) {
              strip(first, mid, level + 1);
              strip(mid, last, level + 1);
              return;
            }
            triangle(first.spine, first.edge, last.edge, buffer, field, sourceColumn, direction, sample, rowParity,
              overhead ? first.spine.v : undefined);
            if (!overhead) triangle(first.spine, last.edge, last.spine, buffer, field, sourceColumn, direction, sample, rowParity);
            outlines.lineTo(last.edge.x, last.edge.y);
          }
          strip(head, foot, 0);
        }
      }

      if (buffer.width === clipW && buffer.height === clipH) context.putImageData(buffer.image, left, top);
      else {
        buffer.context.putImageData(buffer.image, 0, 0);
        context.imageSmoothingEnabled = false;
        context.drawImage(buffer.canvas, left, top, clipW, clipH);
      }
      context.setTransform(1 / sx, 0, 0, 1 / sy, left, top);
      context.lineWidth = Math.min(sx, sy);
      context.strokeStyle = "rgba(153, 206, 218, .55)";
      context.stroke(outlines);
      context.strokeStyle = "rgba(208, 241, 247, .8)";
      context.fillStyle = context.strokeStyle;
      context.beginPath();
      if (overhead) {
        context.arc(cx, cy, 1.7 * Math.min(sx, sy), 0, 2 * Math.PI);
        context.fill();
      } else {
        context.moveTo(cx, cy - halfHeight * cosE * unitY);
        context.lineTo(cx, cy + halfHeight * cosE * unitY);
        context.stroke();
      }
    } finally {
      context.restore();
    }
  }

  function draw(context, options) {
    const {field} = options, {width, height} = context.canvas;
    const projection = projectionName(options.projection ?? options.overhead);
    const viewport = options.viewport ?? fitViewport(field, projection, width, height);
    context.save();
    try {
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, width, height);
      if (!(viewport.scale > 0) || !Number.isFinite(viewport.x + viewport.y + viewport.scale)) return;
      if (projection !== "all") {
        drawSide(context, options, projection, viewport);
        return;
      }

      const cell = grid(field), scale = viewport.scale;
      const centers = sides.map((side, i) => ({
        x:viewport.x + (i % 2 - .5) * cell.width * scale,
        y:viewport.y + (Math.floor(i / 2) - .5) * cell.height * scale
      }));
      for (const [i, side] of sides.entries()) {
        const {x, y} = centers[i];
        drawSide(context, options, side.id, {x, y:y + cell.caption * scale / 2, scale});
      }
      const fontSize = Math.min(20, .78 * cell.caption * scale, .13 * cell.width * scale);
      if (fontSize < 1) return;
      context.font = fontSize + (document.documentElement.classList.contains("romb-draft-two") ? "px 'Zerk Teletype',monospace" : "px sans-serif");
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillStyle = "#b2d3d9";
      for (const [i, side] of sides.entries()) {
        const {x, y} = centers[i];
        context.fillText(side.label, x, y - (cell.height - cell.caption) * scale / 2);
      }
    } finally {
      context.restore();
    }
  }

  window.MayatnikRhombBook = {draw, bounds, fitViewport};
})();
