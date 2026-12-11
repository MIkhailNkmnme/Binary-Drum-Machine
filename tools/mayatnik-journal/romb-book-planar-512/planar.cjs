"use strict";

const size = 512;
const frameCount = 1024;
const phaseOrder = Object.freeze([1, 2, 3, 4]);
const background = Uint8Array.of(11, 22, 32, 255);
const backgroundWord = new Uint32Array(background.buffer)[0];

const planarVariants = [
  {id: "planar-ordinary", title: "Кадр 262 и далее · обычное построение",
    sceneName: 262, turned: false, kind: "field"},
  {id: "planar-left-xor", title: "Кадр 262 и далее · левый край вниз, XOR влево",
    sceneName: 262, turned: true, kind: "field"}
];

for (const factor of [2, 4, 8]) {
  const phaseCount = factor * factor;
  const phases = phaseCount === 4 ? "4 фазы" : phaseCount === 16 ? "16 фаз" : "64 фазы";
  for (const kind of ["current", "sequence"]) {
    const subject = kind === "current" ? "Кадр 308" : "Кадры с 308-го";
    planarVariants.push({
      id: `phase-${phaseCount}-${kind}`,
      title: `${subject} · ${phases} по порядку`,
      sceneName: 308, turned: false, kind, factor, phaseCount, phaseOrder
    });
  }
}

// Each parent presents all its children before the next parent starts.
// The outermost phase supplies the least significant bit on each axis.
function nestedPhaseId(slot, factor, order) {
  let x = 0, y = 0;
  for (let stride = 1, divisor = factor * factor / 4; stride < factor; stride *= 2, divisor /= 4) {
    const child = order[Math.floor(slot / divisor) % 4] - 1;
    x += (child % 2) * stride;
    y += Math.floor(child / 2) * stride;
  }
  return y * factor + x;
}

// Use one integer sampling stride or one integer replication factor on both axes.
// Sample the middle source pixel of each interval, including a partial final interval.
function fit(width, height) {
  const longest = Math.max(width, height);
  const stride = Math.max(1, Math.ceil(longest / size));
  const repeat = Math.max(1, Math.floor(size / longest));
  function axis(sourceSize) {
    const samples = Math.ceil(sourceSize / stride);
    const indices = new Uint32Array(samples * repeat);
    for (let i = 0; i < samples; i++) {
      const start = i * stride;
      const span = Math.min(stride, sourceSize - start);
      indices.fill(start + Math.floor((span - 1) / 2), i * repeat, (i + 1) * repeat);
    }
    return indices;
  }
  const xs = axis(width), ys = axis(height);
  return {width, height, xs, ys, left: Math.floor((size - xs.length) / 2), top: Math.floor((size - ys.length) / 2)};
}

function compositePixel(bytes, pixel, output, position) {
  const from = pixel * 4, to = position * 4, alpha = bytes[from + 3];
  for (let c = 0; c < 3; c++) {
    output[to + c] = Math.round((bytes[from + c] * alpha + background[c] * (255 - alpha)) / 255);
  }
}

function placeImage(image, layout) {
  const output = Buffer.allocUnsafe(size * size * 4);
  const target = new Uint32Array(output.buffer, output.byteOffset, size * size);
  target.fill(backgroundWord);
  const source = new Uint32Array(image.data.buffer, image.data.byteOffset, image.width * image.height);
  const {xs, ys, left, top} = layout;
  for (let row = 0; row < ys.length; row++) {
    const dest = (top + row) * size + left;
    if (row && ys[row] === ys[row - 1]) {
      target.copyWithin(dest, dest - size, dest - size + xs.length);
      continue;
    }
    const sourceRow = ys[row] * image.width;
    for (let column = 0; column < xs.length; column++) {
      const pixel = sourceRow + xs[column], alpha = image.data[4 * pixel + 3];
      if (alpha === 255) target[dest + column] = source[pixel];
      else if (alpha) compositePixel(image.data, pixel, output, dest + column);
    }
  }
  return output;
}

function createPlanarRenderer(variant, model) {
  const {kind, sceneName, phaseCount, factor} = variant;
  const fixed = kind === "current" ? new Map() : null;
  let frame = null, layout = null;
  return function render(index) {
    if (!Number.isInteger(index) || index < 0 || index >= frameCount) throw new RangeError("Номер выходного кадра вне диапазона 0…1023");
    const group = kind === "field" ? index : Math.floor(index / phaseCount);
    const nextFrame = sceneName + (fixed ? 0 : group);
    if (frame !== nextFrame) {
      model.seek(nextFrame);
      frame = nextFrame;
    }
    const phase = kind === "field" ? null : nestedPhaseId(index % phaseCount, factor, variant.phaseOrder);
    if (fixed?.has(phase)) return fixed.get(phase);
    const image = phase === null ? model.image() : model.phase(factor, phase);
    if (!layout || layout.width !== image.width || layout.height !== image.height) layout = fit(image.width, image.height);
    const output = placeImage(image, layout);
    if (fixed) fixed.set(phase, output);
    return output;
  };
}

module.exports = {planarVariants, createPlanarRenderer};
