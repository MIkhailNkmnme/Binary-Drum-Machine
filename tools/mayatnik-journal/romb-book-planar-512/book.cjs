"use strict";

const path = require("node:path");
const {createRequire} = require("node:module");
const {source, defaultRuntime} = require("./model.cjs");

const size = 512;
const frameCount = 1024;
const groups = [
  {mode:"quarters", name:"Четверти", count:8},
  {mode:"halves", name:"Половины", count:4},
  {mode:"planes", name:"Целые плоскости", count:2}
];
const movements = [
  {motion:"page", name:"лист"},
  {motion:"down", name:"скрутка сверху"},
  {motion:"up", name:"скрутка снизу"}
];

// Each outbound movement is followed by the inverse from its final pose.
// A complete native button sequence advances the pendulum by one source frame.
function choreography(mode, count, motion) {
  const chapters = [];
  const normal = Array.from({length:count}, (_, id) => id);
  for (let quarterTurns = 1; quarterTurns <= 4; quarterTurns++) {
    const angle = quarterTurns * 90;
    for (const returning of [false, true]) {
      const together = (quarterTurns % 2 === 0) !== returning;
      const direction = (quarterTurns <= 2 ? 1 : -1) * (returning ? -1 : 1);
      const order = returning ? normal.slice().reverse() : normal.slice();
      const parts = normal.map(() => ({angle, direction, motion}));
      const settings = {mode, together, overhead:false, xor:true, layouts:{[mode]:{order, parts}}};
      const nativeSteps = 12 * quarterTurns * (together ? 1 : count);
      chapters.push({sourceFrame:262 + chapters.length, angle, direction, together, settings,
        turn:returning ? 3 : 0, nativeSteps});
    }
  }
  // Split the fixed output budget in proportion to the native slot counts,
  // keeping both endpoints of each movement on the same source drawing.
  const weight = chapters.reduce((sum, chapter) => sum + chapter.nativeSteps + 1, 0);
  let used = 0;
  for (const chapter of chapters) {
    chapter.first = Math.round(frameCount * used / weight);
    used += chapter.nativeSteps + 1;
    chapter.end = Math.round(frameCount * used / weight);
  }
  return chapters;
}

const bookVariants = groups.flatMap(({mode, name:groupName, count}) =>
  movements.map(({motion, name:motionName}) => ({
    id:"book-" + mode + "-" + motion, title:groupName + " · " + motionName,
    kind:"book", mode, motion, sceneName:262, turned:false, chapters:choreography(mode, count, motion)
  })));

function loadControls(chapters, runtime) {
  const local = createRequire(path.resolve(runtime || defaultRuntime, "package.json"));
  const {JSDOM} = local("jsdom");
  const dom = new JSDOM();
  try {
    const {window} = dom, {document} = window;
    new Function("window", "document", "Option", source("mayatnik/mayatnik-rhomb-book-controls.js"))(
      window, document, window.Option);
    const controls = window.MayatnikRhombBookControls.create(document.createElement("div"), () => {});
    return chapters.map(chapter => {
      controls.restore(chapter.settings);
      const poses = Array.from({length:controls.lastSlot + 1}, (_, slot) => controls.angles(slot, chapter.turn));
      return {chapter, poses};
    });
  } finally {
    dom.window.close();
  }
}

function createBookRenderer(variant, model, runtime) {
  const {createCanvas, Path2D} = model.canvasRuntime;
  const canvas = createCanvas(size, size), context = canvas.getContext("2d");
  const api = {};
  const document = {createElement:() => createCanvas(1, 1)};
  new Function("window", "document", "Path2D", source("mayatnik/mayatnik-rhomb-book.js"))(api, document, Path2D);
  const book = api.MayatnikRhombBook;
  const chapters = loadControls(variant.chapters, runtime);
  let active, field, pixels, palette, viewport, lastSlot, output;
  return function render(index) {
    if (!Number.isInteger(index) || index < 0 || index >= frameCount) throw RangeError("Номер выходного кадра вне диапазона 0…1023");
    if (!active || index < active.chapter.first || index >= active.chapter.end) {
      active = chapters.find(({chapter}) => index < chapter.end);
      model.seek(active.chapter.sourceFrame);
      field = model.field();
      const image = model.image();
      pixels = new Uint32Array(image.data.buffer, image.data.byteOffset, image.data.byteLength / 4);
      palette = model.palette();
      const {left, top, right, bottom} = book.bounds(field, active.chapter.settings.overhead);
      const scale = Math.min(1, 0.94 * size / Math.max(right - left, bottom - top));
      viewport = {x:size / 2, y:size / 2, scale};
      lastSlot = -1;
    }
    const {chapter, poses} = active;
    const slot = Math.round((poses.length - 1) * (index - chapter.first) / (chapter.end - chapter.first - 1));
    if (slot !== lastSlot) {
      const {overhead, xor} = chapter.settings;
      book.draw(context, {field, viewport, angles:poses[slot], overhead, xor, palette, colorAt:id => pixels[id]});
      context.save();
      context.globalCompositeOperation = "destination-over";
      context.fillStyle = "#0b1620";
      context.fillRect(0, 0, size, size);
      context.restore();
      const rgba = context.getImageData(0, 0, size, size).data;
      output = Buffer.from(rgba.buffer, rgba.byteOffset, rgba.byteLength);
      lastSlot = slot;
    }
    return output;
  };
}

module.exports = {bookVariants, createBookRenderer};
