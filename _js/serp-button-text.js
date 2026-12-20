// Render the existing labels in place. No replacement text, icons or event targets.
(() => {
  "use strict";
  if (!document.documentElement.matches("html.romb-draft-two:not(.romb-hub-four,.romb-hub-scene)")) return;

  const controls = 'button, summary, .gz-half, .gz-hx:not(.gz-pair), .zgh-title, .romb-size-track output, .romb-checker-pair > .gz-pm, #romb-level-groups .level-parity output';
  const skip = 'svg, .gz-ic, .zgh-icon, .zgh-pin, .zgh-arrow, .romb-draft-reload, [contenteditable], .hubPresetName';
  const main = '16px "Zerk Serp"';
  const mini = '16px "Zerk Serp Mini"';
  const micro = '16px "Zerk Serp Micro"';
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx || !document.fonts || !window.ResizeObserver) return;

  // Paint above overflow-clipped panels. The original 15px row remains the
  // sole pointer target, so moving directly to either neighbour always works.
  const zoomable = 'button, summary, .gz-half, .gz-hx:not(.gz-pair), .zgh-head, .romb-size-track output';
  const preview = document.createElement("div");
  preview.id = "romb-serp-preview";
  preview.setAttribute("aria-hidden", "true");
  let source = null;

  function closePreview() {
    source = null;
    preview.remove();
  }

  function showPreview(control) {
    if (!control?.isConnected || control.offsetHeight !== 15 ||
        control.closest(".romb-frame-speed, .zgh-pin, [contenteditable]") ||
        control.querySelector("input:not([type=hidden]),select,textarea")) return closePreview();
    const box = control.getBoundingClientRect();
    const caption = control.querySelector(".gz-nm, .zgh-title") || control;
    const label = caption.innerText.trim().replace(/\s+/g, " ");
    const sample = control.querySelector(".romb-color-swatch");
    const icon = control.querySelector(".gz-ic svg, .zgh-icon svg, :scope > svg");
    if (!box.width || !(label || icon || sample)) return closePreview();

    source = control;
    const css = getComputedStyle(control);
    const edge = css.getPropertyValue("--c") || css.getPropertyValue("--cyan") || "#82dcff";
    const tip = box.width >= 95 ? 15.5 : 7.5;
    const selected = control.matches('[aria-pressed=true],[aria-expanded=true],[aria-selected=true],.gz-on');
    preview.style.setProperty("--edge", edge);
    preview.style.setProperty("--rim", selected ? "2px" : "1px");
    preview.style.setProperty("--tip", tip + "px");
    preview.style.left = box.left + "px";
    preview.style.top = Math.max(0, Math.min(innerHeight - 31, box.top + (box.height - 31) / 2)) + "px";
    preview.style.width = box.width + "px";
    preview.style.color = control.matches(":disabled") ? "#99a9b1" : selected ? edge : "#e3f5ff";
    preview.replaceChildren();
    const space = box.width - 2 * tip;
    const showIcon = !label || space >= 80;
    if (sample && showIcon) {
      const swatch = document.createElement("i");
      swatch.style.background = getComputedStyle(sample).background;
      preview.append(swatch);
    } else if (icon && showIcon) {
      const glyph = icon.cloneNode(true);
      glyph.removeAttribute("id");
      for (const item of glyph.querySelectorAll("[id]")) item.removeAttribute("id");
      preview.append(glyph);
    }
    if (label) {
      const span = document.createElement("span");
      span.textContent = label;
      if (/[0-9A-Za-zА-Яа-яЁё]/.test(label)) {
        span.dataset.serpFace = ctx.measureText(label).width <= space - (preview.childElementCount ? 18 : 0)
          ? "normal" : "mini";
      }
      preview.append(span);
    }
    if (!preview.isConnected) {
      (document.fullscreenElement || document.body).append(preview);
    }
  }

  function bindPreview() {
    document.addEventListener("pointerover", event => {
      if (event.pointerType === "touch" || event.buttons) return;
      const control = event.target.closest(zoomable);
      if (control !== source) showPreview(control);
    }, true);
    document.addEventListener("pointerout", event => {
      if (source && !source.contains(event.relatedTarget)) closePreview();
    }, true);
    document.addEventListener("focusin", event => {
      if (event.target.matches(":focus-visible")) showPreview(event.target.closest(zoomable));
    });
    document.addEventListener("focusout", closePreview);
    document.addEventListener("pointerdown", closePreview, true);
    document.addEventListener("click", event => {
      const control = event.target.closest(zoomable);
      if (!control || event.pointerType === "touch") return;
      requestAnimationFrame(() => {
        if (control.matches(":hover,:focus-visible")) showPreview(control);
      });
    }, true);
    document.addEventListener("keydown", event => { if (event.key === "Escape") closePreview(); });
    window.addEventListener("scroll", closePreview, true);
    window.addEventListener("resize", closePreview);
    window.addEventListener("blur", closePreview);
  }

  function start() {
    bindPreview();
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
      const compact = control.offsetHeight === 15 || control.matches("#romb-level-groups .level-parity output, .romb-checker-pair > .gz-pm");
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
        const face = compact ? "micro" : ctx.measureText(label).width <= space && control.clientHeight >= 16 ? "normal" : "mini";
        if (part.dataset.serpFace !== face) changes.push([part, face]);
      }
    }
    function update() {
      frame = 0;
      const changes = [];
      for (const control of pending) measure(control, changes);
      if (source && (!source.isConnected || pending.has(source))) showPreview(source);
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
      if (source && !source.isConnected) closePreview();
      for (const record of records) {
        if (preview.contains(record.target)) continue;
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

  // If a font is unavailable, retain the original readable UI.
  Promise.all([document.fonts.load(main), document.fonts.load(mini), document.fonts.load(micro)])
    .then(faces => { if (faces.every(list => list.length)) start(); })
    .catch(() => {});
})();
