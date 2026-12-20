// Render the existing labels in place. No replacement text, icons or event targets.
(() => {
  "use strict";
  if (!document.documentElement.matches("html.romb-draft-two:not(.romb-hub-four,.romb-hub-scene)")) return;

  const controls = 'button, summary, .gz-half, .gz-hx:not(.gz-pair), .zgh-title, .romb-size-track output';
  const skip = 'svg, .gz-ic, .zgh-icon, .zgh-pin, .zgh-arrow, .romb-draft-reload, [contenteditable], .hubPresetName';
  const main = '16px "Zerk Serp"';
  const mini = '16px "Zerk Serp Mini"';
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx || !document.fonts || !window.ResizeObserver) return;

  function start() {
    ctx.font = main;
    const pending = new Set();
    let frame = 0;
    function schedule(control) {
      pending.add(control);
      if (!frame) frame = requestAnimationFrame(update);
    }

    // Measure against the container, never against a caption that shrinks
    // to its own text. Switching faces must not change the size decision.
    function measure(control, changes) {
      if (!control.isConnected || !control.clientWidth) return;
      const style = getComputedStyle(control);
      const inner = control.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const horizontal = style.display.includes("flex") && style.flexDirection.startsWith("row");
      const gap = parseFloat(style.columnGap) || 0;
      const parts = [control, ...control.querySelectorAll("span, strong, b, output")];
      for (const part of parts) {
        if (part.closest(controls) !== control || part.closest(skip)) continue;
        const text = Array.from(part.childNodes)
          .filter(node => node.nodeType === Node.TEXT_NODE)
          .map(node => node.data).join("").replace(/\s+/g," ").trim();
        // Transport arrows, symbol-only controls and icon fonts keep their own metrics.
        if (!/[0-9A-Za-zА-Яа-яЁё]/.test(text)) {
          if (part.hasAttribute("data-serp-face")) changes.push([part, ""]);
          continue;
        }
        let space = inner;
        if (horizontal) {
          for (const sibling of control.children) {
            if (sibling.contains(part) || !sibling.offsetWidth) continue;
            const css = getComputedStyle(sibling);
            if (css.position === "absolute" || css.position === "fixed") continue;
            space -= sibling.offsetWidth + parseFloat(css.marginLeft) + parseFloat(css.marginRight) + gap;
          }
        }
        // Keep ink away from the sloping tips on the small diamond and hexagon.
        if (control.matches(".gz-half, .romb-size-track output, #romb-level-groups button")) {
          space = Math.min(space, control.clientWidth - 12);
        }
        const type = getComputedStyle(part);
        if (type.fontSize === "0px") continue;
        const label = type.textTransform === "uppercase" ? text.toUpperCase() : text;
        const face = ctx.measureText(label).width <= space && control.clientHeight >= 16 ? "normal" : "mini";
        if (part.dataset.serpFace !== face) changes.push([part, face]);
      }
    }
    function update() {
      frame = 0;
      const changes = [];
      for (const control of pending) measure(control, changes);
      pending.clear();
      for (const [part, face] of changes) {
        if (face) part.dataset.serpFace = face;
        else part.removeAttribute("data-serp-face");
      }
    }

    const sizes = new ResizeObserver(entries => {
      for (const entry of entries) if (entry.contentRect.width) schedule(entry.target);
    });
    function discover(root) {
      if (root.nodeType !== Node.ELEMENT_NODE) return;
      if (root.matches(controls)) sizes.observe(root);
      for (const control of root.querySelectorAll(controls)) sizes.observe(control);
    }
    discover(document.body);
    // Captions, cloned controls and palette buttons can change after startup.
    new MutationObserver(records => {
      for (const record of records) {
        const target = record.type === "characterData" ? record.target.parentElement : record.target;
        const control = target?.closest(controls);
        if (control) schedule(control);
        for (const node of record.addedNodes) if (node.nodeType === Node.ELEMENT_NODE) discover(node);
        for (const node of record.removedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE || node.isConnected) continue;
          sizes.unobserve(node);
          for (const child of node.querySelectorAll(controls)) sizes.unobserve(child);
        }
      }
    }).observe(document.body, {subtree:true, childList:true, characterData:true});
  }

  // If either resource is unavailable, retain the original readable UI.
  Promise.all([document.fonts.load(main), document.fonts.load(mini)])
    .then(faces => { if (faces.every(list => list.length)) start(); })
    .catch(() => {});
})();
