'use strict';

// Keep the page engine pinned. Specialize only the two corner-connected passes
// used by this fixed, unjoined field. Other scenes still use the stock code.
module.exports = function fastCorners(source, packedAdjacent) {
  const regionAnchor = '      const pending = [];\n      const move = (cell, dx, dy) => {';
  const adjacentAnchor = '    function unpaintedNeighbours(values, mode, firstRow, paintedAt) {';
  if (source.split(regionAnchor).length !== 2 || source.split(adjacentAnchor).length !== 2) {
    throw Error('The pinned corner flood anchors changed.');
  }
  return source.replace(regionAnchor, `      const pending = [];
      if (mode === "corners" && W === sourceWidth) {
        const steps = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]]
          .filter(([x,y]) => !forward || x * forward.dx + y * forward.dy >= 0)
          .map(([x,y]) => ({x,y,offset:y*W+x}));
        return (column, row, bit) => {
          const seed = row * W + column;
          if (values[seed] !== bit || !claim(column, row)) return;
          pending.push(seed);
          while (pending.length) {
            const at = pending.pop(), c = at % W, r = Math.floor(at / W);
            for (const {x,y,offset} of steps) {
              const next = at + offset, nc = c + x, nr = r + y;
              if (nc >= 0 && nc < W && nr >= firstRow && nr < H &&
                  values[next] === bit && claim(nc, nr)) pending.push(next);
            }
          }
        };
      }
      const move = (cell, dx, dy) => {`)
    .replace(adjacentAnchor, adjacentAnchor + `
      if (mode === "corners" && W === sourceWidth) {
        const painted = new Uint8Array(marks.length);
        const filled = new Uint8Array(marks.length);
        const from = firstRow * W;
        if (${packedAdjacent} && firstRow === 0) {
          for (let i=0; i<painted.length; i++) painted[i] = marks[i] | contactMarks[i];
        } else for (let row=firstRow; row<H; row++) {
          const base = row * W;
          for (let c=0; c<W; c++) {
            const at=base+c, bit=values[at];
            if (bit>=0 && paintedAt(c,row,bit)) painted[at>>3] |= 1 << (at&7);
          }
        }
        const spread = regionPainter(values, "corners", firstRow, (c,row) => {
          const at=row*W+c, word=at>>3, mask=1<<(at&7);
          if ((painted[word] | filled[word]) & mask) return false;
          filled[word] |= mask;
          return true;
        });
        // The stock pass fills each unpainted same-bit component that touches
        // the frozen paint mask. Starting at that mask visits the same components.
        for (let i=from>>3; i<painted.length; i++) {
          let bits=painted[i];
          while (bits) {
            const next=bits & -bits;
            bits ^= next;
            const at=(i<<3)+31-Math.clz32(next), c=at%W, row=Math.floor(at/W);
            for (let r=Math.max(firstRow,row-1); r<=Math.min(H-1,row+1); r++) {
              for (let x=Math.max(0,c-1); x<=Math.min(W-1,c+1); x++) {
                const cell=r*W+x, bit=values[cell], word=cell>>3, mask=1<<(cell&7);
                if (bit>=0 && !((painted[word] | filled[word]) & mask)) spread(x,r,bit);
              }
            }
          }
        }
        return {packedMask:filled, has: index => hasMark(filled,index)};
      }`)
    .replace('const contactBits = {size: 0, has:', 'const contactBits = {size: 0, packedMask:contactMarks, has:');
};
