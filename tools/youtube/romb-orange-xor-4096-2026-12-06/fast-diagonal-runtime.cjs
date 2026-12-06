'use strict';

// This patch is applied to the pinned pattern painter inside the film renderer.
// It keeps color selection and seed generation in the project's original code.
const floodAnchor =
  '    function regionPainter(values, mode, firstRow, claim, followCopies = false, forward = null) {';

const diagonalFlood = String.raw`
    const plainDiagonalGrid = start === 0 && W === sourceWidth && W * H <= 0x7fffffff;
    let diagonalStack;
    function fastDiagonalPainter(values, firstRow, claim, forward) {
      diagonalStack ??= new Int32Array(W * H);
      const northwest = !forward || -forward.dx - forward.dy >= 0;
      const southwest = !forward || -forward.dx + forward.dy >= 0;
      const northeast = !forward || forward.dx - forward.dy >= 0;
      const southeast = !forward || forward.dx + forward.dy >= 0;

      return (column, row, bit) => {
        let pending = 0;
        function enqueue(c, r) {
          const index = r * W + c;
          if (values[index] === bit && claim(c, r)) diagonalStack[pending++] = index;
        }

        enqueue(column, row);
        while (pending) {
          const index = diagonalStack[--pending];
          const r = Math.floor(index / W);
          const c = index - r * W;
          if (c > 0) {
            if (northwest && r > firstRow) enqueue(c - 1, r - 1);
            if (southwest && r + 1 < H) enqueue(c - 1, r + 1);
          }
          if (c + 1 < W) {
            if (northeast && r > firstRow) enqueue(c + 1, r - 1);
            if (southeast && r + 1 < H) enqueue(c + 1, r + 1);
          }
        }
      };
    }
`;

const neighbourAnchor = String.raw`        let touching = false;
        window.MayatnikCellArea.select({
          seed: {c, r}, bit, mode: connectivity === "bit" ? "sides" : connectivity,
          topology: "square", move, match: cell => valueAt(values, cell.c, cell.r) === bit,
          flood: ({seed, neighbours}) => neighbours(seed, cell => {
            if (contains(painted, cell.c, cell.r)) touching = true;
          })
        });`;

const diagonalNeighbours = String.raw`        let touching = false;
        if (plainDiagonalGrid && connectivity === "diagonal") {
          const at = r * W + c;
          if (r > firstRow) {
            touching = (c > 0 && hasMark(painted, at - W - 1))
              || (c + 1 < W && hasMark(painted, at - W + 1));
          }
          if (!touching && r + 1 < H) {
            touching = (c > 0 && hasMark(painted, at + W - 1))
              || (c + 1 < W && hasMark(painted, at + W + 1));
          }
        } else {
          window.MayatnikCellArea.select({
            seed: {c, r}, bit, mode: connectivity === "bit" ? "sides" : connectivity,
            topology: "square", move, match: cell => valueAt(values, cell.c, cell.r) === bit,
            flood: ({seed, neighbours}) => neighbours(seed, cell => {
              if (contains(painted, cell.c, cell.r)) touching = true;
            })
          });
        }`;

function replaceOnce(source, anchor, replacement) {
  const index = source.indexOf(anchor);
  if (index < 0 || source.indexOf(anchor, index + anchor.length) >= 0)
    throw new Error('The pinned diagonal painter does not match the expected implementation.');
  return source.slice(0, index) + replacement + source.slice(index + anchor.length);
}

module.exports = function optimizeDiagonalPatternColors(source) {
  const specialized = diagonalFlood + '\n' + floodAnchor + '\n'
    + '      if (plainDiagonalGrid && mode === "diagonal") return fastDiagonalPainter(values, firstRow, claim, forward);';
  return replaceOnce(replaceOnce(source, floodAnchor, specialized), neighbourAnchor, diagonalNeighbours);
};
