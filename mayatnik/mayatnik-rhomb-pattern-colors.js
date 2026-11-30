/* Раскраска Ромбового Маятника v0.020 */
(() => {
  "use strict";

  // Check neighbours in the full joined field so a shape crossing a search band's
  // boundary cannot be matched in part.
  const reach = 12;
  const maxStride = 2 * reach + 3;

  function hasMark(marks, index) {
    return !!(marks[index >> 3] & (1 << (index & 7)));
  }

  function areaMarked(marks, index, column, width, sourceWidth) {
    return hasMark(marks, index) ||
      (column >= sourceWidth && hasMark(marks, index - sourceWidth)) ||
      (column + sourceWidth < width && hasMark(marks, index + sourceWidth));
  }

  function transitionColor(colors, index) {
    return (colors[index >> 2] >> ((index & 3) * 2)) & 3;
  }

  function create(sourceWidth, H, start = 0, end = sourceWidth,
      {centerThroughCell = false, centerSideColumns = false} = {}) {
    const W = end - start;
    const marks = new Uint8Array(Math.ceil(W * H / 8));
    let transitionColors, contactMarks;
    // Fractional positions pass through a cell. Integer positions lie on a seam.
    const centralAxis = centerThroughCell ? sourceWidth / 2 : Math.floor(sourceWidth / 2);
    const positions = [centralAxis];
    if (start < 0) positions.push(0);
    if (end > sourceWidth) positions.push(sourceWidth);
    const axes = positions.filter(position => position > start && position < end)
      .map(position => {
        const local = position - start;
        const column = Math.floor(local);
        let seeds;
        if (Number.isInteger(local)) seeds = [column - 1, column];
        else if (centerSideColumns && sourceWidth > 2) seeds = [column - 1, column + 1];
        else seeds = [column];
        return {position: local, seeds};
      });
    const seedColumns = axes.flatMap(axis => axis.seeds);
    const columns = Int32Array.from({length: W}, (_, x) => (x + start + sourceWidth) % sourceWidth);
    const labels = new Uint32Array(H * maxStride);
    const queue = new Int32Array(labels.length);
    const valueAt = (values, x, y) => values[y * sourceWidth + columns[x]];

    function mark(index) {
      marks[index >> 3] |= 1 << (index & 7);
    }

    function hasReflection(count, label, origin, stride, axis) {
      for (let i = 0; i < count; i++) {
        const index = queue[i];
        const y = Math.floor(index / stride);
        const x = origin + index % stride;
        const reflected = 2 * axis - 1 - x;
        const local = reflected - origin;
        if (reflected < 0 || reflected >= W || local < 0 || local >= stride ||
            labels[y * stride + local] !== label) return false;
      }
      return true;
    }

    function markSymmetricPatterns(values, {position, seeds}, firstRow) {
      const origin = seeds[0] - reach;
      const stride = 2 * reach + seeds.at(-1) - seeds[0] + 1;
      labels.fill(0);
      let label = 0;
      for (let row = firstRow; row < H; row++) {
        for (const column of seeds) {
          const bit = valueAt(values, column, row);
          if (bit < 0) continue;
          const seed = row * stride + column - origin;
          if (labels[seed]) continue;
          let count = 1;
          let complete = true;
          labels[seed] = ++label;
          queue[0] = seed;

          for (let head = 0; head < count; head++) {
            const point = queue[head];
            const y = Math.floor(point / stride);
            const x = origin + point % stride;

            for (let ny = Math.max(firstRow, y - 1); ny <= Math.min(H - 1, y + 1); ny++) {
              for (let nx = Math.max(0, x - 1); nx <= Math.min(W - 1, x + 1); nx++) {
                const local = nx - origin;
                const next = ny * stride + local;
                const inBand = local >= 0 && local < stride;
                if (inBand && labels[next]) continue;
                if (valueAt(values, nx, ny) !== bit) continue;
                if (!inBand) complete = false;
                else {
                  labels[next] = label;
                  queue[count++] = next;
                }
              }
            }
          }

          if (!complete || count < 4 || !hasReflection(count, label, origin, stride, position)) continue;
          for (let i = 0; i < count; i++) {
            const point = queue[i];
            const y = Math.floor(point / stride);
            mark(y * W + origin + point % stride);
          }
        }
      }
    }

    function regionPainter(values, mode, firstRow, claim, followCopies = false) {
      const pending = [];
      const move = (cell, dx, dy) => {
        const c = cell.c + dx, r = cell.r + dy;
        return c >= 0 && c < W && r >= firstRow && r < H ? {c, r} : null;
      };
      function flood({seed, match, neighbours}) {
        const enqueue = cell => {
          const {c, r} = cell;
          if (!match(cell) || !claim(c, r)) return;
          const index = r * W + c;
          pending.push(index);
          // A colored source cell can also have neighbors at the displayed seams.
          if (followCopies) {
            if (c >= sourceWidth) pending.push(index - sourceWidth);
            if (c + sourceWidth < W) pending.push(index + sourceWidth);
          }
        };
        enqueue(seed);
        while (pending.length) {
          const index = pending.pop();
          neighbours({c: index % W, r: Math.floor(index / W)}, enqueue);
        }
      }
      if (mode === "bit") return claim;
      return (column, r, bit) => window.MayatnikCellArea.select({
        seed: {c: column, r}, bit, mode, topology: "square", move, flood,
        match: cell => valueAt(values, cell.c, cell.r) === bit
      });
    }

    function update(values, mode = "patterns", firstRow = 0) {
      marks.fill(0);
      if (mode === "patterns") {
        for (const axis of axes) markSymmetricPatterns(values, axis, firstRow);
        return marks;
      }
      const spread = regionPainter(values, mode, firstRow, (column, row) => {
        const index = row * W + column;
        if (hasMark(marks, index)) return false;
        mark(index);
        return true;
      });
      for (const column of seedColumns) {
        for (let row = firstRow; row < H; row++) {
          const bit = valueAt(values, column, row);
          if (bit >= 0 && !hasMark(marks, row * W + column)) spread(column, row, bit);
        }
      }
      return marks;
    }

    function axisContactsAfterGaps(values, firstRow = 0, mode = "patterns") {
      contactMarks ??= new Uint8Array(marks.length);
      contactMarks.fill(0);
      // The accent can cover a whole large field; store one bit per cell.
      const contactBits = {size: 0, has: index => hasMark(contactMarks, index)};
      // Accent seeds use exactly the same connectivity as the base paint. Keep
      // propagation inside its marked regions and preserve displayed seam copies.
      const spread = regionPainter(values, mode === "patterns" ? "corners" : mode, firstRow, (column, row) => {
        const index = row * W + column;
        if (contactBits.has(index) || !areaMarked(marks, index, column, W, sourceWidth)) return false;
        for (let copy = column % sourceWidth; copy < W; copy += sourceWidth) {
          const copyIndex = row * W + copy;
          if (!hasMark(contactMarks, copyIndex)) {
            contactMarks[copyIndex >> 3] |= 1 << (copyIndex & 7);
            contactBits.size++;
          }
        }
        return true;
      }, true);
      const contactMode = mode === "patterns" ? "corners" : mode === "bit" ? "sides" : mode;
      const move = (cell, dx, dy) => {
        const c = cell.c + dx, r = cell.r + dy;
        return c >= 0 && c < W && r >= firstRow && r < H ? {c, r} : null;
      };
      const contacts = [];
      for (const {seeds} of axes) {
        const axisColumns = seeds.filter(column => column >= 0 && column < W);
        const onAxis = new Set(axisColumns);
        for (const column of axisColumns) {
          for (const neighbour of [column - 1, column + 1]) {
            if (neighbour < 0 || neighbour >= W || onAxis.has(neighbour)) continue;
            // Each side alternates whole contact runs independently for bits 0/1.
            // Consecutive mismatching rows form one gap, not repeated toggles.
            let afterMismatch = false;
            const alternate = [false, false];
            for (let row = Math.max(0, firstRow); row < H; row++) {
              const bit = valueAt(values, column, row);
              // Empty lattice slots are not bits and must not restart alternation.
              if (bit < 0) continue;
              contacts.length = 0;
              let hasNeighbour = false;
              window.MayatnikCellArea.select({
                seed: {c: column, r: row}, bit, mode: contactMode, topology: "square", move,
                match: cell => valueAt(values, cell.c, cell.r) === bit,
                flood: ({seed, neighbours}) => neighbours(seed, cell => {
                  if (cell.c !== neighbour) return;
                  const next = valueAt(values, cell.c, cell.r);
                  if (next < 0) return;
                  hasNeighbour = true;
                  if (next === bit) contacts.push(cell.r);
                })
              });
              if (!contacts.length) {
                if (hasNeighbour) afterMismatch = true;
                continue;
              }
              if (afterMismatch) {
                alternate[bit] = !alternate[bit];
                afterMismatch = false;
              }
              if (!alternate[bit] ||
                  !areaMarked(marks, row * W + column, column, W, sourceWidth) ||
                  !contacts.some(r => areaMarked(marks, r * W + neighbour, neighbour, W, sourceWidth))) continue;
              // Seed the axis and actual touching cells, including diagonal contacts.
              // The shared flood then continues through the full marked region.
              spread(column, row, bit);
              for (const r of contacts) spread(neighbour, r, bit);
            }
          }
        }
      }
      return contactBits;
    }

    function symmetricTransitions(values, mode, firstRow, repeatMarked, levelLimit = 0) {
      // Two bits per source cell are enough for unpainted and either palette color.
      transitionColors ??= new Uint8Array(Math.ceil(sourceWidth * H / 4));
      transitionColors.fill(0);
      function isUnpainted(column, row) {
        const sourceColumn = columns[column];
        return !transitionColor(transitionColors, row * sourceWidth + sourceColumn) &&
          !areaMarked(marks, row * W + column, column, W, sourceWidth) &&
          !repeatMarked?.(row, sourceColumn);
      }
      let color = 1;
      const spread = regionPainter(values, mode === "patterns" ? "corners" : mode, firstRow, (column, row) => {
        if (!isUnpainted(column, row)) return false;
        const index = row * sourceWidth + columns[column];
        transitionColors[index >> 2] |= color << ((index & 3) * 2);
        return true;
      }, true);

      if (levelLimit > 0) {
        // Pick the nearest available pair in every row before filling this wave.
        // Otherwise a fill in an earlier row could advance later rows to the next level.
        const cursors = axes.map(() => new Uint32Array(H));
        const seeds = [];
        for (let level = 0; level < levelLimit; level++) {
          seeds.length = 0;
          for (let axis = 0; axis < axes.length; axis++) {
            const firstLeft = Math.floor(axes[axis].position) - 1;
            const firstRight = Math.ceil(axes[axis].position);
            for (let row = firstRow; row < H; row++) {
              let offset = cursors[axis][row];
              for (; firstLeft - offset >= 0 && firstRight + offset < W; offset++) {
                const left = firstLeft - offset, right = firstRight + offset;
                const bit = valueAt(values, left, row);
                if (bit < 0 || valueAt(values, right, row) !== bit ||
                    !isUnpainted(left, row) || !isUnpainted(right, row)) continue;
                seeds.push(left, right, row, bit);
                offset++;
                break;
              }
              cursors[axis][row] = offset;
            }
          }
          if (!seeds.length) break;
          color = 1 + level % 2;
          for (let i = 0; i < seeds.length; i += 4) {
            spread(seeds[i], seeds[i + 2], seeds[i + 3]);
            spread(seeds[i + 1], seeds[i + 2], seeds[i + 3]);
          }
        }
        return transitionColors;
      }

      for (const {position} of axes) {
        const firstLeft = Math.floor(position) - 1;
        const firstRight = Math.ceil(position);
        for (let row = firstRow; row < H; row++) {
          color = 1;
          for (let left = firstLeft, right = firstRight; left >= 0 && right < W; left--, right++) {
            const bit = valueAt(values, left, row);
            if (bit < 0 || valueAt(values, right, row) !== bit ||
                !isUnpainted(left, row) || !isUnpainted(right, row)) continue;
            spread(left, row, bit);
            spread(right, row, bit);
            color = 3 - color;
          }
        }
      }
      return transitionColors;
    }

    function unpaintedNeighbours(values, mode, firstRow, paintedAt) {
      const painted = new Uint8Array(marks.length);
      const filled = new Uint8Array(marks.length);
      const contains = (bits, c, r) => areaMarked(bits, r * W + c, c, W, sourceWidth);
      const setCopies = (bits, c, r) => {
        for (let copy = c % sourceWidth; copy < W; copy += sourceWidth) {
          const index = r * W + copy;
          bits[index >> 3] |= 1 << (index & 7);
        }
      };
      // Freeze the source mask: this fill cannot seed a second wave into another bit.
      let anyPainted = false;
      for (let r = firstRow; r < H; r++) for (let c = 0; c < W; c++) {
        const bit = valueAt(values, c, r);
        if (bit >= 0 && paintedAt(c, r, bit)) { setCopies(painted, c, r); anyPainted = true; }
      }
      if (!anyPainted) return {has: () => false};
      const connectivity = mode === "patterns" ? "corners" : mode;
      const spread = regionPainter(values, connectivity, firstRow, (c, r) => {
        if (contains(painted, c, r) || contains(filled, c, r)) return false;
        setCopies(filled, c, r);
        return true;
      }, true);
      const move = (cell, dx, dy) => {
        const c = cell.c + dx, r = cell.r + dy;
        return c >= 0 && c < W && r >= firstRow && r < H ? {c, r} : null;
      };
      for (let r = firstRow; r < H; r++) for (let c = 0; c < W; c++) {
        const bit = valueAt(values, c, r);
        if (bit < 0 || contains(painted, c, r) || contains(filled, c, r)) continue;
        let touching = false;
        window.MayatnikCellArea.select({
          seed: {c, r}, bit, mode: connectivity === "bit" ? "sides" : connectivity,
          topology: "square", move, match: cell => valueAt(values, cell.c, cell.r) === bit,
          flood: ({seed, neighbours}) => neighbours(seed, cell => {
            if (contains(painted, cell.c, cell.r)) touching = true;
          })
        });
        if (touching) spread(c, r, bit);
      }
      return {has: index => hasMark(filled, index)};
    }

    return {update, axisContactsAfterGaps, symmetricTransitions, unpaintedNeighbours, centralAxis};
  }

  window.MayatnikRhombPatternColors = {create, areaMarked, transitionColor};
})();
