'use strict';

// Sample the central window on a fixed lattice. Paired columns retain both
// parities of the checkerboard, including at the left and right crop edges.
module.exports = function makeFeatures(width, depth) {
  function sampler(first, last) {
    const windowWidth = width - 2 * depth;
    const points = Array.from({length:8}, () => []);
    for (let row = first; row < last; row += 5) {
      const band = Math.floor((row - first) * points.length / (last - first));
      for (let x = 0; x < windowWidth; x += 9) {
        points[band].push({index:row * width + depth + x, x});
        if (x + 1 < windowWidth) points[band].push({index:row * width + depth + x + 1, x:x + 1});
      }
    }
    const previous = points.map(band => new Int8Array(band.length).fill(-1));
    return bits => ({bands:points.map((band, b) => {
      const stats = {ones:0, zeros:0, changed:0, x:0, leftChanged:0, rightChanged:0};
      band.forEach(({index, x}, p) => {
        const bit = bits[index];
        if (bit >= 0) {
          if (bit) stats.ones++;
          else stats.zeros++;
          stats.x += x / (windowWidth - 1);
        }
        if (bit !== previous[b][p]) {
          stats.changed++;
          if (x < windowWidth / 2) stats.leftChanged++;
          else stats.rightChanged++;
          previous[b][p] = bit;
        }
      });
      return stats;
    })});
  }
  return {lower:sampler(depth, 2 * depth - 1), upper:sampler(0, depth)};
};
