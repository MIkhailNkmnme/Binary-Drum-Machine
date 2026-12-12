// This entry is bundled locally. Search workers only need the language and URL polyfills.
require("core-js/stable");
if (typeof document !== "undefined") {
  window.JSBI = require("jsbi");
  window.Sizzle = require("sizzle");
  if (!window.ResizeObserver) window.ResizeObserver = require("resize-observer-polyfill");
  require("intersection-observer");
  require("pepjs");
  require("wicg-inert");
  window.dialogPolyfill = require("dialog-polyfill");
}
