(() => {
  "use strict";

  const height = 1024, limit = 4096;
  const defaults = Object.freeze({gap: 0, reach: 128, inward: true});

  function normalize(settings) {
    const bits = (value, fallback) => Number.isSafeInteger(value) && value >= 0 && value <= limit ? value : fallback;
    return {
      gap: bits(settings?.gap, defaults.gap),
      reach: bits(settings?.reach, defaults.reach),
      inward: settings?.inward !== false
    };
  }

  function geometry({gap, reach}, length = "2") {
    const base = 2 * height - 1;
    const minimum = 2 * base + gap + 2 * reach;
    const requested = length === "1.5" ? 3 * height : 2 * height * Number(length) - 1;
    const width = Number.isFinite(requested) ? Math.max(minimum, requested) : minimum;
    const left = Math.floor((width - minimum) / 2) + reach + height - 1;
    return {width, height, left, right: left + base + gap};
  }

  window.MayatnikRhombTrianglePair = {height, limit, defaults, normalize, geometry};
})();
