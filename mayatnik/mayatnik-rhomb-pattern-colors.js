/* Раскраска Ромбового Маятника v0.024 */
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

  function rowAxes(values, width, firstRow = 0, endRow = values.length / width, mask = null) {
    const axes = [];
    let found = 0;
    for (let row = firstRow; row < endRow; row++) {
      const start = row * width;
      let count = 0;
      for (let col = 0; col < width; col++) if (values[start + col] >= 0) count++;
      if (!count) continue;
      const kind = count % 2 ? 2 : 1;
      if (found & kind) continue;

      const upper = Math.floor(count / 2), lower = Math.floor((count - 1) / 2);
      let occupied = 0, left;
      for (let col = 0; col < width; col++) {
        if (values[start + col] < 0) continue;
        if (occupied === lower) left = col;
        if (occupied === upper) {
          axes.push({kind, position: (left + col + 1) / 2, middleBits: [left, col]});
          break;
        }
        occupied++;
      }

      found |= kind;
      if (mask === null || (found & mask) === mask) break;
    }
    return {primary: axes[0], selected: mask === null ? axes : axes.filter(axis => axis.kind & mask)};
  }

  function create(sourceWidth, H, start = 0, end = sourceWidth, {centerSideColumns = false, band} = {}) {
    const W = end - start, period = band?.width ?? sourceWidth;
    const marks = new Uint8Array(Math.ceil(W * H / 8));
    let transitionColors, contactMarks, foundAxes = [];
    let axes = [], guideAxes = [];
    const seams = [];
    if (start < (band?.left ?? 0)) seams.push({position: band?.left ?? 0, kind: 1});
    if (end > (band?.right ?? sourceWidth)) seams.push({position: band?.right ?? sourceWidth, kind: 1});

    function setAxes({primary, selected}) {
      guideAxes = [...new Set([primary, ...selected].filter(Boolean).map(axis => axis.position))];
      axes = selected.concat(seams).map(({position, kind, middleBits}) => {
        const local = position - start;
        const column = Math.floor(local);
        const betweenCells = Number.isInteger(local);
        const seeds = betweenCells ? [column - 1, column]
          : kind === 1 || (centerSideColumns && sourceWidth > 2) ? [column - 1, column + 1]
          : [column];
        // Pattern matching still examines a narrow strip around each axis. The
        // general fill can also start from the actual pair across a wider gap.
        const inBounds = seed => seed >= 0 && seed < W;
        const paintSeeds = kind === 1 && middleBits ? middleBits.map(seed => seed - start) : seeds;
        return {position: local, seeds:seeds.filter(inBounds), paintSeeds:paintSeeds.filter(inBounds)};
      }).filter(axis => axis.seeds.length);
    }

    const columns = Int32Array.from({length: W}, (_, x) => band ? band.source(x + start) : (x + start + sourceWidth) % sourceWidth);
    const labels = new Uint32Array(H * maxStride);
    const queue = new Int32Array(labels.length);
    const valueAt = (values, x, y) => values[y * sourceWidth + columns[x]];

    function paintAxes(firstRow) {
      return axes.map(axis => ({x:axis.position-.5, y:firstRow, dx:0, dy:1, nx:1, ny:0,
        length:H-firstRow, offsets:axis.paintSeeds.map(c => c-axis.position+.5), gap:Number.isInteger(axis.position) ? .5 : 1}))
        .concat(foundAxes.map(axis => ({...axis, nx:axis.dy, ny:-axis.dx,
          offsets:centerSideColumns ? [-1,1] : [0], gap:1})));
    }
    const inside = (x,y) => Number.isInteger(x) && Number.isInteger(y) && x>=0 && x<W && y>=0 && y<H;
    const read = (values,x,y) => inside(x,y) ? valueAt(values,x,y) : -1;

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

    function regionPainter(values, mode, firstRow, claim, followCopies = false, forward = null) {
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
            if (c >= period) pending.push(index - period);
            if (c + period < W) pending.push(index + period);
          }
        };
        enqueue(seed);
        while (pending.length) {
          const index = pending.pop();
          const cell = {c: index % W, r: Math.floor(index / W)};
          // Keep topology checks intact, but never propagate an accent backwards along its axis.
          neighbours(cell, next => { if (!forward || (next.c-cell.c)*forward.dx + (next.r-cell.r)*forward.dy >= 0) enqueue(next); });
        }
      }
      if (mode === "bit") return claim;
      return (column, r, bit) => window.MayatnikCellArea.select({
        seed: {c: column, r}, bit, mode, topology: "square", move, flood,
        match: cell => valueAt(values, cell.c, cell.r) === bit
      });
    }

    function markFoundPatterns(values, axis, firstRow) {
      const seen = new Set();
      const norm = axis.dx*axis.dx + axis.dy*axis.dy;
      for (let step=0;step<axis.length;step++) for (const side of centerSideColumns ? [-1,1] : [0]) {
        const x=axis.x+step*axis.dx+side*axis.dy, y=axis.y+step*axis.dy-side*axis.dx;
        const bit=read(values,x,y), seed=y*W+x;
        if(bit<0 || y<firstRow || seen.has(seed)) continue;
        const cells=[], members=new Set(); let complete=true;
        const spread=regionPainter(values,"corners",firstRow,(c,r)=>{
          const i=r*W+c;
          if(seen.has(i)) return false;
          const distance=Math.abs((c-axis.x)*axis.dy-(r-axis.y)*axis.dx);
          if(distance>reach*norm) {complete=false;return false;}
          seen.add(i);members.add(i);cells.push(i);return true;
        });
        spread(x,y,bit);
        if(!complete || cells.length<4) continue;
        const symmetric=cells.every(i=>{
          const c=i%W,r=Math.floor(i/W), d=((c-axis.x)*axis.dy-(r-axis.y)*axis.dx)/norm;
          const reflectedX=c-2*d*axis.dy, reflectedY=r+2*d*axis.dx;
          return inside(reflectedX,reflectedY) && members.has(reflectedY*W+reflectedX);
        });
        if(symmetric) for(const i of cells) mark(i);
      }
    }

    function update(values, mode = "patterns", firstRow = 0, search = null, geometry = rowAxes(values, sourceWidth)) {
      setAxes(geometry);
      foundAxes = search?.enabled ? window.MayatnikRhombAxisSearch.find(W,H,
        (c,r)=>r<firstRow ? -1 : valueAt(values,c,r),search) : [];
      marks.fill(0);
      if (mode === "patterns") {
        for (const axis of axes) markSymmetricPatterns(values, axis, firstRow);
        for (const axis of foundAxes) markFoundPatterns(values, axis, firstRow);
        return marks;
      }
      const spread = regionPainter(values, mode, firstRow, (column, row) => {
        const index = row * W + column;
        if (hasMark(marks, index)) return false;
        mark(index);
        return true;
      });
      for (const axis of paintAxes(firstRow)) {
        for(let step=0;step<axis.length;step++) for(const offset of axis.offsets) {
          const column=axis.x+step*axis.dx+offset*axis.nx, row=axis.y+step*axis.dy+offset*axis.ny;
          const bit=read(values,column,row);
          if(row>=firstRow && bit>=0 && !hasMark(marks,row*W+column)) spread(column,row,bit);
        }
      }
      return marks;
    }

    function axisContactsAfterGaps(values, firstRow = 0, mode = "patterns") {
      contactMarks ??= new Uint8Array(marks.length);
      contactMarks.fill(0);
      // The accent can cover a whole large field; store one bit per cell.
      const contactBits = {size: 0, has: index => hasMark(contactMarks, index)};
      const spreads = new Map();
      function spreadAlong(axis) {
        const key=axis.dx+","+axis.dy;
        if(spreads.has(key)) return spreads.get(key);
        const visited=new Uint8Array(marks.length);
        const spread=regionPainter(values,mode==="patterns" ? "corners" : mode,firstRow,(column,row)=>{
          const index=row*W+column;
          if(hasMark(visited,index) || !areaMarked(marks,index,column,W,period)) return false;
          for(let copy=column%period;copy<W;copy+=period) {
            const i=row*W+copy;visited[i>>3]|=1<<(i&7);
            if(!contactBits.has(i)) {contactMarks[i>>3]|=1<<(i&7);contactBits.size++;}
          }
          return true;
        },true,{dx:axis.dx,dy:axis.dy});
        spreads.set(key,spread);return spread;
      }
      for(const axis of paintAxes(firstRow)) {
        const spread=spreadAlong(axis), onAxis=new Set(axis.offsets);
        for(const offset of axis.offsets) for(const side of [-1,1]) {
          if(onAxis.has(offset+side)) continue;
          let afterMismatch=false;const alternate=[false,false];
          for(let step=0;step<axis.length;step++) {
            const c=axis.x+step*axis.dx+offset*axis.nx,r=axis.y+step*axis.dy+offset*axis.ny;
            const nc=c+side*axis.nx,nr=r+side*axis.ny;
            const bit=read(values,c,r),next=read(values,nc,nr);
            if(r<firstRow || nr<firstRow || bit<0 || next<0) continue;
            if(next!==bit) {afterMismatch=true;continue;}
            if(afterMismatch) {alternate[bit]=!alternate[bit];afterMismatch=false;}
            if(!alternate[bit] || !areaMarked(marks,r*W+c,c,W,period) ||
              !areaMarked(marks,nr*W+nc,nc,W,period)) continue;
            spread(c,r,bit);spread(nc,nr,bit);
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
          !areaMarked(marks, row * W + column, column, W, period) &&
          !repeatMarked?.(row, sourceColumn);
      }
      // A dense axis search can paint every occupied cell. Avoid tracing empty
      // transition rays from thousands of axes when there is nothing left to fill.
      if(foundAxes.length) {
        let unpainted=false;
        outer: for(let row=firstRow;row<H;row++) for(let column=0;column<W;column++) {
          if(valueAt(values,column,row)>=0 && isUnpainted(column,row)) {unpainted=true;break outer;}
        }
        if(!unpainted) return transitionColors;
      }
      let color = 1;
      const spread = regionPainter(values, mode === "patterns" ? "corners" : mode, firstRow, (column, row) => {
        if (!isUnpainted(column, row)) return false;
        const index = row * sourceWidth + columns[column];
        transitionColors[index >> 2] |= color << ((index & 3) * 2);
        return true;
      }, true);

      const lines=paintAxes(firstRow);
      function pair(axis,step,distance) {
        const c=axis.x+step*axis.dx,r=axis.y+step*axis.dy;
        return [c-distance*axis.nx,r-distance*axis.ny,c+distance*axis.nx,r+distance*axis.ny];
      }
      function available(a) {
        const [x,y,xx,yy]=a,bit=read(values,x,y);
        return y>=firstRow && yy>=firstRow && bit>=0 && read(values,xx,yy)===bit &&
          isUnpainted(x,y) && isUnpainted(xx,yy);
      }
      function fits(a) {return inside(a[0],a[1]) && inside(a[2],a[3]);}
      if(levelLimit>0) {
        const cursors=lines.map(axis=>new Uint32Array(axis.length));
        for(let level=0;level<levelLimit;level++) {
          const seeds=[];
          for(let n=0;n<lines.length;n++) {
            const axis=lines[n];
            for(let step=0;step<axis.length;step++) {
              let offset=cursors[n][step];
              for(;;offset++) {
                const a=pair(axis,step,axis.gap+offset);
                if(!fits(a)) break;
                if(!available(a)) continue;
                seeds.push(a);offset++;break;
              }
              cursors[n][step]=offset;
            }
          }
          if(!seeds.length) break;
          color=1+level%2;
          for(const [x,y,xx,yy] of seeds) {const bit=read(values,x,y);spread(x,y,bit);spread(xx,yy,bit);}
        }
      } else {
        for(const axis of lines) for(let step=0;step<axis.length;step++) {
          color=1;
          for(let offset=0;;offset++) {
            const a=pair(axis,step,axis.gap+offset);
            if(!fits(a)) break;
            if(!available(a)) continue;
            const [x,y,xx,yy]=a,bit=read(values,x,y);
            spread(x,y,bit);spread(xx,yy,bit);color=3-color;
          }
        }
      }
      return transitionColors;
    }

    function unpaintedNeighbours(values, mode, firstRow, paintedAt) {
      const painted = new Uint8Array(marks.length);
      const filled = new Uint8Array(marks.length);
      const contains = (bits, c, r) => areaMarked(bits, r * W + c, c, W, period);
      const setCopies = (bits, c, r) => {
        for (let copy = c % period; copy < W; copy += period) {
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

    return {period, update, axisContactsAfterGaps, symmetricTransitions, unpaintedNeighbours,
      get guideAxes() {return guideAxes;}, get foundAxes() {return foundAxes;}};
  }

  window.MayatnikRhombPatternColors = {create, rowAxes, areaMarked, transitionColor};
})();
