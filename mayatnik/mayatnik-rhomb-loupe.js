// Одна клетка поля занимает целое число экранных пикселей при любом масштабе камеры.
(() => {
  "use strict";

  const cellSize = 8;
  const maxCells = 255;
  const pointerGap = 14;

  function mount({stage, fieldCanvas, button, sample}) {
    const lens = document.createElement("div");
    lens.className = "romb-field-loupe";
    lens.hidden = true;
    lens.setAttribute("aria-hidden", "true");
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    lens.append(canvas);
    stage.append(lens);

    let enabled = false;
    let pointer = null;
    let useCenter = false;
    let request = 0;
    button.setAttribute("aria-pressed", "false");

    function visibleField() {
      const field = fieldCanvas.getBoundingClientRect();
      const viewport = window.visualViewport;
      const vx = viewport?.offsetLeft ?? 0, vy = viewport?.offsetTop ?? 0;
      let left = Math.max(vx, field.left), top = Math.max(vy, field.top);
      let right = Math.min(vx + (viewport?.width ?? document.documentElement.clientWidth), field.right);
      let bottom = Math.min(vy + (viewport?.height ?? document.documentElement.clientHeight), field.bottom);
      // In a stacked or fullscreen board a scrolling ancestor can clip the canvas inside the viewport.
      for (let parent = stage; parent && parent !== document.documentElement; parent = parent.parentElement) {
        const style = getComputedStyle(parent);
        if (style.overflowX === "visible" && style.overflowY === "visible") continue;
        const rect = parent.getBoundingClientRect();
        if (style.overflowX !== "visible") {
          left = Math.max(left, rect.left + parent.clientLeft);
          right = Math.min(right, rect.left + parent.clientLeft + parent.clientWidth);
        }
        if (style.overflowY !== "visible") {
          top = Math.max(top, rect.top + parent.clientTop);
          bottom = Math.min(bottom, rect.top + parent.clientTop + parent.clientHeight);
        }
      }
      return {left, top, right, bottom};
    }

    function nearPointer(position, min, max, size) {
      const after = position + pointerGap, before = position - pointerGap - size;
      if (after + size <= max) return after;
      if (before >= min) return before;
      return max - position > position - min ? max - size : min;
    }

    function paint() {
      request = 0;
      if (!enabled || (!pointer && !useCenter) || !context) return;
      const box = visibleField();
      const width = box.right - box.left, height = box.bottom - box.top;
      if (width < cellSize || height < cellSize) { lens.hidden = true; return; }
      let point = pointer;
      if (!point || point.x < box.left || point.x >= box.right || point.y < box.top || point.y >= box.bottom) {
        if (!useCenter) { lens.hidden = true; return; }
        point = {x:(box.left + box.right) / 2, y:(box.top + box.bottom) / 2};
      }
      const side = Math.min(Math.sqrt(width * height) / 2, width, height);
      let cells = Math.min(maxCells, Math.max(1, Math.floor(side / cellSize)));
      if (cells % 2 === 0) cells--; // The pointer always selects the exact centre cell.
      const image = sample({clientX:point.x, clientY:point.y, columns:cells, rows:cells});
      if (!image || image.width !== cells || image.height !== cells) { lens.hidden = true; return; }
      if (canvas.width !== cells || canvas.height !== cells) {
        canvas.width = canvas.height = cells;
        context.imageSmoothingEnabled = false;
      }
      context.putImageData(image instanceof ImageData ? image : new ImageData(image.data, cells, cells), 0, 0);
      const size = cells * cellSize, stageRect = stage.getBoundingClientRect();
      const left = nearPointer(point.x, box.left, box.right, size);
      const top = nearPointer(point.y, box.top, box.bottom, size);
      lens.style.left = Math.round(left - stageRect.left - stage.clientLeft + stage.scrollLeft) + "px";
      lens.style.top = Math.round(top - stageRect.top - stage.clientTop + stage.scrollTop) + "px";
      lens.style.width = lens.style.height = size + "px";
      lens.hidden = false;
    }

    function refresh() {
      if (enabled && (pointer || useCenter) && !request) request = requestAnimationFrame(paint);
    }

    function toggle() {
      enabled = !enabled;
      useCenter = enabled;
      button.setAttribute("aria-pressed", String(enabled));
      if (enabled) refresh();
      else {
        lens.hidden = true;
        cancelAnimationFrame(request);
        request = 0;
      }
    }

    function track(event) {
      if (!event.isPrimary) return;
      pointer = {x:event.clientX, y:event.clientY};
      useCenter = false;
      refresh();
    }

    function leave(event) {
      if (!event.isPrimary || event.pointerType === "touch" && event.type !== "pointercancel") return;
      pointer = null;
      useCenter = false;
      lens.hidden = true;
    }

    button.addEventListener("click", toggle);
    window.addEventListener("keydown", event => {
      const exit = enabled && event.key === "Escape";
      if (!exit && event.code !== "KeyL") return;
      if (event.defaultPrevented || event.isComposing ||
          document.querySelector("dialog[open], [aria-modal=true]:not([hidden])")) return;
      if (!exit && ((!enabled && button.disabled) || event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
          event.target?.isContentEditable || event.target?.closest?.("input, textarea, select, [role=textbox]"))) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      toggle();
    }, true);
    // Passive tracking leaves capture, dragging, wheel zoom and touch gestures to the board.
    const passive = {capture:true, passive:true};
    for (const name of ["pointerenter", "pointerdown", "pointermove"]) stage.addEventListener(name, track, passive);
    stage.addEventListener("pointerleave", event => {
      if (event.target === stage) leave(event);
    }, passive);
    stage.addEventListener("pointercancel", leave, passive);
    window.addEventListener("scroll", refresh, passive);
    window.addEventListener("resize", refresh);
    window.visualViewport?.addEventListener("resize", refresh);
    window.visualViewport?.addEventListener("scroll", refresh);
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(refresh);
      observer.observe(stage);
      observer.observe(fieldCanvas);
    }
    return {refresh};
  }

  window.MayatnikRhombLoupe = {mount};
})();
