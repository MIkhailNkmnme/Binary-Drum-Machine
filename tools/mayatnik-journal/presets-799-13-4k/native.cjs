"use strict";

const path = require("node:path");
const fs = require("node:fs");
const {execFileSync} = require("node:child_process");
const {createRequire} = require("node:module");

const revision = "f05c68c654f48cad4b72cc6304466188d5a8c131";
const root = path.resolve(__dirname, "../../..");
const files = new Map();

function source(file) {
  if (!files.has(file)) {
    files.set(file, execFileSync("git", ["show", revision + ":" + file], {
      cwd:root, encoding:"utf8", maxBuffer:24 * 1024 * 1024
    }));
  }
  return files.get(file);
}

function moduleAt(file) {
  const mod = {exports:{}};
  new Function("module", "exports", "require", source(file))(mod, mod.exports, createRequire(path.join(root, file)));
  return mod.exports;
}

// Capture a native 1:1 canvas after the field and row guides have been
// painted. The floating four corner copies sample the underlying bit colours
// before those guides. Their alpha determines which base pixels stay visible.
const adapter = `
  {
    const idle = () => {};
    stop = fit = fitCoin = syncTransport = syncEdgeButtons = announcePosition =
      redraw = configureCycle = save = updateCheckpointBudget = idle;
    restore(scene.settings);
    reset({...scene, frame:0, routes:scene.routes.map(entries => new Map(entries))});
    checkpointLimit = 0;
    const job = videoGeometry(false, fullFieldBounds());
    const {width:fieldWidth, height:fieldHeight, x, y, scale, bounds} = job;
    if (!options.cornerPhases || (!mirroredGrid && fullPhaseLayout()) || liveTriangleCorners() || frameSequenceActive() ||
        rhombCopiesActive() || field.W !== fieldWidth || field.H !== fieldHeight)
      throw Error("Expected the full native field and four parity phases.");
    const width = mirroredGrid ? 2 * Math.ceil(fieldWidth / 2) : fieldWidth;
    const height = mirroredGrid ? 2 * Math.ceil(fieldHeight / 2) : fieldHeight;
    const raw = new ImageData(fieldWidth, fieldHeight), rawWords = new Uint32Array(raw.data.buffer);
    const raster = fieldRaster(x, y, scale, bounds), samples = createFlatSamples(fieldWidth);
    const target = document.createElement("canvas");
    target.width = width;
    target.height = height;
    const ctx = target.getContext("2d");
    const styles = getComputedStyle(root);
    syncPalette(styles);
    let background = fieldBackground;
    if (background === "default") {
      // CSS: radial-gradient(ellipse at center, #094051, #0b1620 90%).
      ctx.save();
      ctx.scale(width / 2, height / 2);
      background = ctx.createRadialGradient(1, 1, 0, 1, 1, Math.SQRT2);
      background.addColorStop(0, "#094051");
      background.addColorStop(.9, "#0b1620");
      background.addColorStop(1, "#0b1620");
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, 2, 2);
      ctx.restore();
    } else {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, width, height);
    }
    const backgroundPixels = ctx.getImageData(0, 0, width, height);
    const backdrop = new Uint32Array(backgroundPixels.data.buffer);
    let previousFrame, previousImage;
    function render(targetFrame) {
      if (!Number.isSafeInteger(targetFrame) || targetFrame < frame) throw RangeError("Expected a nondecreasing source frame.");
      if (targetFrame === previousFrame) return previousImage;
      while (frame < targetFrame) advanceFrame();
      renderRhombs = sourceRhombs();
      const marks = livePatternMarks();
      strobeRendering = strobeActive() && strobe.inverted;
      paintFieldColors(raster, scale, fieldWidth, fieldHeight, marks, rawWords, samples);
      paintScopedStrobe(raster, x, y, scale, fieldWidth, fieldHeight, marks, rawWords);
      let image;
      if (mirroredGrid) {
        image = new ImageData(width, height);
      } else {
        ctx.putImageData(raw, 0, 0);
        paintFieldGuides(ctx, raster.x, raster.y, scale, 1, styles, patternPainter, true);
        paintBitCenterGrid(ctx, raster, scale);
        image = ctx.getImageData(0, 0, width, height);
      }
      const words = new Uint32Array(image.data.buffer);
      if (mirroredGrid) {
        window.MayatnikRhombCornerPhases.compose(words, width, height, rawWords, fieldWidth, fieldHeight,
          bounds.left, bounds.top, layout);
      } else {
        composeCornerPhases(words, job, marks, rawWords);
      }
      // Only the remaining transparent or antialiased pixels reveal the backdrop.
      for (let i = 0; !transparent && i < words.length; i++) {
        const color = words[i], alpha = color >>> 24;
        if (alpha === 255) continue;
        const bg = backdrop[i];
        if (!alpha) { words[i] = bg; continue; }
        const inverse = 255 - alpha;
        const blend = shift => Math.round((((color >>> shift) & 255) * alpha + ((bg >>> shift) & 255) * inverse) / 255);
        words[i] = 0xff000000 | (blend(16) << 16) | (blend(8) << 8) | blend(0);
      }
      previousFrame = frame;
      previousImage = {width, height, data:image.data};
      return previousImage;
    }
    return {render, width, height, fieldWidth, fieldHeight};
  }`;

function createNative(scene, runtime = process.env.ROMB_RUNTIME ||
  path.join(process.env.LOCALAPPDATA || process.cwd(), "Zerkalius", "video-runtime-20261207"),
    {transparent = false, layout = scene.settings.cornerGridMirrorBottom && scene.settings.cornerGridBottomFirst ? "grid-mirror-bottom-first"
      : scene.settings.cornerGridMirrorBottom ? "grid-mirror-bottom" : "corners"} = {}) {
  if (!["corners", "grid-mirror-bottom", "grid-mirror-bottom-first"].includes(layout))
    throw RangeError("Unknown native phase layout " + layout);
  const mirroredGrid = layout !== "corners";
  const deps = createRequire(path.resolve(runtime, "package.json"));
  const {JSDOM, VirtualConsole} = deps("jsdom");
  const {createCanvas, ImageData, Path2D} = deps("@napi-rs/canvas");
  const html = source("mayatnik/romb-2.html");
  const dom = new JSDOM(html, {url:"https://1001100.online/mayatnik/romb-2.html", virtualConsole:new VirtualConsole()});
  const {window} = dom, {document} = window;
  document.documentElement.classList.add("romb-draft-two");
  const canvases = new WeakMap();
  window.HTMLCanvasElement.prototype.getContext = function(kind) {
    if (kind !== "2d") return null;
    if (!canvases.has(this)) canvases.set(this, createCanvas(this.width, this.height));
    const canvas = canvases.get(this);
    if (canvas.width !== this.width) canvas.width = this.width;
    if (canvas.height !== this.height) canvas.height = this.height;
    return canvas.getContext("2d");
  };
  new Function("window", "document", source("_js/zerkalius-watermark.js"))(window, document);
  window.MayatnikCellArea = moduleAt("mayatnik/mayatnik-cell-area.js");
  window.MayatnikFillPalette = moduleAt("mayatnik/mayatnik-fill-palette.js");
  for (const name of ["rhomb-color-presets","rhomb-area-fill","rhomb-axis-search","rhomb-pattern-colors","rhomb-corner-phases","rhomb-triangle-pair","rhomb-four-pendulums"]) {
    const file = "mayatnik/mayatnik-" + name + ".js";
    const script = mirroredGrid && name === "rhomb-corner-phases" ? fs.readFileSync(path.join(root, file), "utf8") : source(file);
    new Function("window", script)(window);
  }
  const css = Object.fromEntries(Array.from(html.matchAll(/(--romb-[\w-]+):\s*(#[0-9a-f]{6})/gi),
    ([, key, color]) => [key, color]));
  const idle = () => {};
  const scope = {
    window, document, scene, transparent, layout, mirroredGrid, ImageData, Path2D, URLSearchParams, URL,
    MAYATNIK:moduleAt("mayatnik/mayatnik-core.js"), MayatnikEdgeFlow:moduleAt("mayatnik/mayatnik-edge-flow.js"),
    location:window.location, localStorage:window.localStorage, sessionStorage:window.sessionStorage,
    getComputedStyle:element => ({getPropertyValue:name => element.style.getPropertyValue(name) || css[name] || ""}),
    devicePixelRatio:1, requestAnimationFrame:() => 0, cancelAnimationFrame:idle,
    addEventListener:idle, ResizeObserver:class { observe() {} disconnect() {} }, innerWidth:1600, innerHeight:900, scrollY:0
  };
  const engine = source("mayatnik/mayatnik-rhomb-pendulum.js");
  const boundary = engine.indexOf("  const {zoomTo, zoomBy} = bindViewport(canvas");
  if (boundary < 0) throw Error("Missing pinned native raster entry point.");
  const model = new Function(...Object.keys(scope), "return (\n" + engine.slice(0, boundary) + adapter + "\n})());")(...Object.values(scope));
  return {...model, close:() => window.close()};
}

module.exports = {createNative, revision};
