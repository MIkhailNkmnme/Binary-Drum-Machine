"use strict";

const fs = require("node:fs");
const path = require("node:path");
const {spawnSync} = require("node:child_process");
const {createRequire} = require("node:module");

const root = path.resolve(__dirname, "../../..");
const revision = "838f35d86c3817947e01157e1a1fb5b1cd8fdb6c";
const defaultRuntime = path.join(process.env.LOCALAPPDATA || __dirname, "Zerkalius", "video-runtime-20261207");
const sources = new Map();

function source(file) {
  if (!sources.has(file)) {
    const result = spawnSync("git", ["show", revision + ":" + file], {
      cwd:root, encoding:"utf8", maxBuffer:24 * 1024 * 1024
    });
    if (result.error) throw result.error;
    if (result.status !== 0) throw Error(result.stderr);
    sources.set(file, result.stdout);
  }
  return sources.get(file);
}

function moduleAt(file) {
  const mod = {exports:{}};
  new Function("module", "exports", "require", source(file))(mod, mod.exports, createRequire(path.join(root, file)));
  return mod.exports;
}

// The native engine owns the field, passes, pattern marks and palette. Expose them
// before the browser-only event wiring, using the same entry point as the phase-cycle release.
const adapter = `
  {
    const idle = () => {};
    stop = fit = fitCoin = syncTransport = syncEdgeButtons = announcePosition = redraw = configureCycle = save = updateCheckpointBudget = idle;
    restore({...scene.settings, lowerLeftTurn:turned});
    reset({...scene, frame:0, routes:scene.routes.map(entries => new Map(entries))});
    checkpointLimit = 0;
    if (turned && !canTurnLowerLeft()) throw Error("The source scene cannot use the planar XOR turn.");
    syncPalette(getComputedStyle(root));
    let bitmap, palette;
    function image() {
      if (bitmap) return bitmap;
      const width = field.W, height = field.H;
      const tile = {dx:0, dy:0, words:new Uint32Array(width * height)};
      const oldStrobe = strobeRendering, oldDifference = screenDifference;
      try {
        screenDifference = currentFrameDifference();
        strobeRendering = strobeActive() && strobe.inverted;
        palette = paintSampledTiles([tile], {factor:1, left:0, top:0, width, height}, livePatternMarks());
        bitmap = {width, height, data:new Uint8ClampedArray(tile.words.buffer)};
        return bitmap;
      } finally {
        strobeRendering = oldStrobe;
        screenDifference = oldDifference;
      }
    }
    return {
      image,
      palette() { image(); return palette; },
      origin() { return {x:fieldColumns().origin, y:fieldRowOrigin()}; },
      field() { return field; },
      seek(target) {
        if (!Number.isSafeInteger(target) || target < frame) throw RangeError("Source frames must advance monotonically.");
        if (target !== frame) {
          while (frame < target) advanceFrame();
          bitmap = palette = patternMarks = null;
        }
        return frame;
      }
    };
  }`;

function createModel(runtime = defaultRuntime, sceneName = 262, turned = false) {
  const name = /^(?:scene-)?(262|308)(?:\.json)?$/.exec(String(sceneName));
  if (!name) throw RangeError("Expected source scene 262 or 308");
  const scene = JSON.parse(fs.readFileSync(path.join(__dirname, "scene-" + name[1] + ".json"), "utf8"));
  const local = createRequire(path.resolve(runtime, "package.json"));
  const {JSDOM, VirtualConsole} = local("jsdom");
  const canvasRuntime = local("@napi-rs/canvas");
  const html = source("mayatnik/romb-2.html");
  const dom = new JSDOM(html, {url:"https://1001100.online/mayatnik/romb-2.html", virtualConsole:new VirtualConsole()});
  const {window} = dom, {document} = window;
  document.documentElement.classList.add("romb-draft-two");
  const backends = new WeakMap();
  window.HTMLCanvasElement.prototype.getContext = function(kind) {
    if (kind !== "2d") return null;
    if (!backends.has(this)) backends.set(this, canvasRuntime.createCanvas(this.width, this.height));
    const target = backends.get(this);
    if (target.width !== this.width) target.width = this.width;
    if (target.height !== this.height) target.height = this.height;
    return target.getContext("2d");
  };
  new Function("window", "document", source("_js/zerkalius-watermark.js"))(window, document);
  window.MayatnikCellArea = moduleAt("mayatnik/mayatnik-cell-area.js");
  window.MayatnikFillPalette = moduleAt("mayatnik/mayatnik-fill-palette.js");
  for (const name of ["rhomb-color-presets", "rhomb-area-fill", "rhomb-pattern-colors", "rhomb-corner-phases", "rhomb-triangle-pair", "rhomb-four-pendulums"]) {
    new Function("window", source("mayatnik/mayatnik-" + name + ".js"))(window);
  }
  const cssColors = Object.fromEntries(Array.from(html.matchAll(/(--romb-[\w-]+):\s*(#[0-9a-f]{6})/gi), ([, key, value]) => [key, value]));
  const idle = () => {};
  const scope = {
    window, document, scene, turned, ImageData:canvasRuntime.ImageData, Path2D:canvasRuntime.Path2D, URLSearchParams, URL,
    MAYATNIK:moduleAt("mayatnik/mayatnik-core.js"), MayatnikEdgeFlow:moduleAt("mayatnik/mayatnik-edge-flow.js"),
    location:window.location, localStorage:window.localStorage, sessionStorage:window.sessionStorage,
    getComputedStyle:element => ({getPropertyValue:name => element.style.getPropertyValue(name) || cssColors[name] || ""}),
    devicePixelRatio:1, requestAnimationFrame:() => 0, cancelAnimationFrame:idle,
    addEventListener:idle, ResizeObserver:class { observe() {} disconnect() {} }, innerWidth:1600, innerHeight:900, scrollY:0
  };
  const engine = source("mayatnik/mayatnik-rhomb-pendulum.js");
  const boundary = engine.indexOf("  const {zoomTo, zoomBy} = bindViewport(canvas");
  if (boundary < 0) throw Error("Native renderer entry point missing in revision " + revision);
  const native = new Function(...Object.keys(scope), "return (\n" + engine.slice(0, boundary) + adapter + "\n})());")(...Object.values(scope));
  const phases = new Map();
  let at = 0;
  function seek(target) {
    const frame = native.seek(target);
    if (frame !== at) phases.clear();
    at = frame;
    return frame;
  }
  function phase(factor, id) {
    if (!Number.isSafeInteger(factor) || factor <= 0 || !Number.isSafeInteger(id) || id < 0 || id >= factor * factor)
      throw RangeError("Invalid phase or factor.");
    if (factor === 1) return native.image();
    const key = factor + "/" + id;
    if (phases.has(key)) return phases.get(key);
    const input = native.image(), origin = native.origin();
    const width = Math.ceil(input.width / factor), height = Math.ceil(input.height / factor);
    const words = new Uint32Array(width * height);
    const rgba = new Uint32Array(input.data.buffer, input.data.byteOffset, input.data.byteLength / 4);
    const firstX = (id % factor + origin.x % factor) % factor;
    const firstY = (Math.floor(id / factor) + origin.y % factor) % factor;
    for (let y = firstY, row = 0; y < input.height; y += factor, row++) {
      for (let x = firstX, col = 0; x < input.width; x += factor, col++) words[row * width + col] = rgba[y * input.width + x];
    }
    const result = {width, height, data:new Uint8ClampedArray(words.buffer)};
    phases.set(key, result);
    return result;
  }
  return {...native, seek, phase, canvasRuntime, scene, revision, close:() => window.close()};
}

module.exports = {createModel, revision, source, defaultRuntime};
