'use strict';

// The unjoined fixed-width raster has four side neighbours. Keep the stock
// claim order and bit predicates, using cell indices in place of objects.
function spreadSides(values, W, H, firstRow, claim, forward) {
  const pending = [], xDirection = forward?.dx ?? 0, yDirection = forward?.dy ?? 0;
  return (column,row,bit) => {
    const seed = row*W+column;
    if (values[seed] !== bit || !claim(column,row)) return;
    pending.push(seed);
    while (pending.length) {
      const at = pending.pop(), x = at%W, y = (at-x)/W;
      if (x > 0 && xDirection <= 0 && values[at-1] === bit && claim(x-1,y)) pending.push(at-1);
      if (x+1 < W && xDirection >= 0 && values[at+1] === bit && claim(x+1,y)) pending.push(at+1);
      if (y > firstRow && yDirection <= 0 && values[at-W] === bit && claim(x,y-1)) pending.push(at-W);
      if (y+1 < H && yDirection >= 0 && values[at+W] === bit && claim(x,y+1)) pending.push(at+W);
    }
  };
}
function adjacentSides(values, W, H, firstRow, paintedAt) {
  const cells = new Uint8Array(values.length), begin = firstRow*W, end = H*W;
  let anyPainted = false;
  for (let row=firstRow; row<H; row++) for (let col=0, at=row*W; col<W; col++,at++) {
    const bit = values[at];
    if (bit >= 0 && paintedAt(col,row,bit)) { cells[at] = 1; anyPainted = true; }
  }
  if (!anyPainted) return {has:() => false};
  // A painted neighbour seeds the flood regardless of bit. The unpainted
  // component thereafter continues only through the bit of the seed.
  const stack = [];
  for (let seed=begin; seed<end; seed++) {
    const bit = values[seed];
    if (bit < 0 || cells[seed]) continue;
    const x = seed%W;
    if (!(x > 0 && cells[seed-1] === 1) &&
        !(x+1 < W && cells[seed+1] === 1) &&
        !(seed >= begin+W && cells[seed-W] === 1) &&
        !(seed+W < end && cells[seed+W] === 1)) continue;
    cells[seed] = 2;
    stack.push(seed);
    while (stack.length) {
      const at = stack.pop(), col = at%W;
      if (col > 0 && !cells[at-1] && values[at-1] === bit) { cells[at-1]=2; stack.push(at-1); }
      if (col+1 < W && !cells[at+1] && values[at+1] === bit) { cells[at+1]=2; stack.push(at+1); }
      if (at >= begin+W && !cells[at-W] && values[at-W] === bit) { cells[at-W]=2; stack.push(at-W); }
      if (at+W < end && !cells[at+W] && values[at+W] === bit) { cells[at+W]=2; stack.push(at+W); }
    }
  }
  return {has:at => cells[at] === 2};
}
module.exports = function fastSides(source) {
  const flood = '    function regionPainter(values, mode, firstRow, claim, followCopies = false, forward = null) {';
  const adjacent = '    function unpaintedNeighbours(values, mode, firstRow, paintedAt) {';
  if (source.split(flood).length !== 2 || source.split(adjacent).length !== 2)
    throw Error('The pinned pattern painter changed.');
  const condition = '\n      if (mode === "sides" && start === 0 && W === sourceWidth) return (';
  return source.replace(flood, flood+condition+spreadSides.toString()+')(values,W,H,firstRow,claim,forward);')
    .replace(adjacent, adjacent+condition+adjacentSides.toString()+')(values,W,H,firstRow,paintedAt);');
};
