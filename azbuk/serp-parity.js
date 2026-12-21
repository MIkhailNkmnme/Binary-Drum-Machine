// Independent sample. Read the Serp master without touching Azbuk editor state.
(() => {
  "use strict";
  const panel = document.getElementById("serp");
  let glyphs, gridHeight;
  const find = selector => panel.querySelector(selector);
  const demo = find("#serp-demo");
  const input = find("#serp-word");
  const secondary = find("#serp-secondary");
  const fold = find("#serp-fold");
  const native = find("#serp-native");
  const large = find("#serp-large canvas");
  const scale = find("#serp-scale");
  let hovering = false;
  let pinned = false;

  function prepare(canvas, width, height, ratio) {
    canvas.width = width;
    canvas.height = height;
    canvas.style.width = width / ratio + "px";
    canvas.style.height = height / ratio + "px";
    return canvas.getContext("2d");
  }

  function draw() {
    if (!panel.open || panel.hidden || !large.parentElement.clientWidth) return;
    const ratio = window.devicePixelRatio || 1;
    const word = input.value.normalize("NFC").toLowerCase().trim() || input.defaultValue;
    const letters = Array.from(word, ch => glyphs[ch] || glyphs["?"] || [3,7,5,7]);
    const width = letters.reduce((size, [cols]) => size + 2 * (cols + 1), 0);
    const odd = pinned || hovering;
    const folded = fold.checked && !odd;
    const weak = secondary.checked ? 0.5 : 0;
    const theme = getComputedStyle(panel);
    const ink = theme.getPropertyValue("--ink").trim();
    const dim = theme.getPropertyValue("--line").trim();
    const paper = theme.getPropertyValue("--btn").trim();

    // Keep a 31-pixel slot for both states. Integer runs form the two 45° ends.
    const w = Math.max(127, width + 33);
    const ctx = prepare(native, w, 31, ratio);
    const half = folded ? 7 : 15;
    for (let dy = -half; dy <= half; dy++) {
      const x = Math.abs(dy);
      ctx.fillStyle = odd ? ink : dim;
      ctx.fillRect(x, 15 + dy, w - 2 * x, 1);
      if (x < half) {
        ctx.fillStyle = paper;
        ctx.fillRect(x + 1, 15 + dy, w - 2 * x - 2, 1);
      }
    }

    // The magnifier stays unfolded so parity alone changes under the pointer.
    const zoom = Math.max(1, Math.min(Math.floor(10 * ratio),
      Math.floor(large.parentElement.clientWidth * ratio / width)));
    const big = prepare(large, width * zoom, gridHeight * zoom, ratio);
    const gap = zoom >= 5 ? 1 : 0;
    const side = zoom - gap;
    big.fillStyle = dim;
    big.globalAlpha = 0.12;
    for (let y = 0; y < gridHeight; y++) {
      for (let x = 0; x < width; x++) big.fillRect(x * zoom, y * zoom, side, side);
    }
    ctx.fillStyle = "#e3f5ff";
    big.fillStyle = ink;
    const start = (w - 1 - width) / 2;
    let origin = 1;
    for (const [cols, ...rows] of letters) {
      rows.forEach((bits, row) => {
        for (let col = 0; col < cols; col++) {
          if (!(bits & (1 << (cols - 1 - col)))) continue;
          const x = origin + 2 * col;
          if (folded) ctx.fillRect(start + x, 15 - Math.floor(gridHeight/4) + row, 2, 1);
          for (let dy = 0; dy < 2; dy++) {
            for (let dx = 0; dx < 2; dx++) {
              const alpha = (dx ^ dy) === Number(odd) ? 1 : weak;
              const y = 2 * row + dy;
              big.globalAlpha = alpha;
              big.fillRect((x + dx) * zoom, y * zoom, side, side);
              if (!folded) {
                ctx.globalAlpha = alpha;
                ctx.fillRect(start + x + dx, 15 - gridHeight/2 + y, 1, 1);
              }
            }
          }
        }
      });
      origin += 2 * (cols + 1);
    }
    scale.textContent = "сетка ×" + zoom + " · " + (odd ? "нечётная" : "чётная");
    panel.style.setProperty("--weak", weak);
    find("#serp-even").toggleAttribute("data-active", !odd);
    find("#serp-odd").toggleAttribute("data-active", odd);
    demo.setAttribute("aria-label", word + " · закрепить нечётную фазу");
  }

  function pin(value) {
    pinned = value;
    demo.setAttribute("aria-pressed", String(pinned));
    find("#serp-fixed").textContent = pinned ? "нечётная закреплена" : "";
    draw();
  }
  demo.addEventListener("pointerenter", event => {
    if (event.pointerType === "touch") return;
    hovering = true;
    draw();
  });
  demo.addEventListener("pointerleave", () => { hovering = false; draw(); });
  demo.addEventListener("click", () => pin(!pinned));
  demo.addEventListener("keydown", event => {
    if (event.key === "Escape" && pinned) pin(false);
  });
  input.addEventListener("input", draw);
  secondary.addEventListener("change", draw);
  fold.addEventListener("change", draw);
  onSerpFace(face => {
    glyphs = face.data;
    gridHeight = face.gridHeight;
    draw();
  });
  panel.addEventListener("toggle", draw);
  window.addEventListener("resize", draw);
  new ResizeObserver(draw).observe(large.parentElement);
  function openLinkedSample() {
    if (location.hash !== "#serp") return;
    panel.open = true;
    draw();
    panel.scrollIntoView({block:"start"});
  }
  window.addEventListener("hashchange", openLinkedSample);
  openLinkedSample();
})();
