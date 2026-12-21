// Лупа Ромба‑2. Увеличиваем пиксели страницы целыми блоками.
(() => {
  "use strict";

  const scales = [2, 4, 6, 8, 10, 12, 16, 20, 24, 32];

  // Each destination pixel reads exactly one source pixel from the composited
  // page. The lookup image holds offsets only, never a screenshot of the page.
  function pageFilter(lens) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("width", 0);
    svg.setAttribute("height", 0);
    svg.style.position = "absolute";
    svg.innerHTML = '<filter id="romb-pixel-lens" filterUnits="userSpaceOnUse" x="0" y="0" color-interpolation-filters="sRGB">' +
      '<feImage x="0" y="0" result="offsets" preserveAspectRatio="none"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="offsets" xChannelSelector="R" yChannelSelector="G"/></filter>';
    const filter = svg.firstElementChild;
    const image = filter.firstElementChild;
    const displace = filter.lastElementChild;
    lens.append(svg);
    lens.style.backdropFilter = 'url("#romb-pixel-lens")';
    lens.setAttribute("data-page-loupe", "");
    let last = "";
    return function configure(zoom, ratio) {
      const key = zoom + "/" + ratio;
      if (last === key) return;
      last = key;
      // An odd number of full blocks, with every offset within ±127 pixels.
      const radius = Math.floor((254 / zoom - 1) / 2);
      const size = (2 * radius + 1) * zoom;
      const map = document.createElement("canvas");
      map.width = map.height = size;
      const context = map.getContext("2d");
      const pixels = context.createImageData(size, size);
      const channel = new Uint8Array(size);
      for (let i = 0; i < size; i++) {
        const offset = size / 2 + Math.floor(i / zoom) - radius - i;
        // Invert scale * (channel / 255 - 0.5). Scale 254 keeps each
        // displacement strictly within half a pixel of its integer target.
        channel[i] = Math.round(127.5 + offset * 255 / 254);
      }
      for (let y = 0, p = 0; y < size; y++) for (let x = 0; x < size; x++, p += 4) {
        pixels.data[p] = channel[x];
        pixels.data[p + 1] = channel[y];
        pixels.data[p + 3] = 255;
      }
      context.putImageData(pixels, 0, 0);
      const css = size / ratio;
      for (const node of [filter, image]) {
        node.setAttribute("width", css);
        node.setAttribute("height", css);
      }
      displace.setAttribute("scale", 254 / ratio);
      image.setAttribute("href", map.toDataURL());
      lens.style.width = lens.style.height = css + "px";
      lens.style.setProperty("--loupe-cell", zoom / ratio + "px");
    };
  }
  const maxCells = 255;

  function mount({stage, fieldCanvas, button, sample, orientation}) {
    const lens = document.createElement("div");
    lens.className = "romb-field-loupe";
    lens.hidden = true;
    lens.setAttribute("aria-hidden", "true");
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    const crosshair = document.createElement("span");
    crosshair.className = "romb-loupe-crosshair";
    crosshair.hidden = true;
    crosshair.setAttribute("aria-hidden", "true");
    lens.append(canvas, crosshair);
    const screen = CSS.supports("backdrop-filter", 'url("#romb-pixel-lens")') ? pageFilter(lens) : null;
    const scaleBar = document.getElementById("romb-loupe-scale");
    const [minus, plus] = scaleBar.querySelectorAll("button");
    const label = scaleBar.querySelector("output");
    let cellSize = 8;
    let scaleIndex = scales.indexOf(cellSize);
    function attach() {
      (screen ? document.fullscreenElement || document.body : stage).append(lens);
    }
    attach();
    document.addEventListener("fullscreenchange", attach);

    let enabled = false;
    let pointer = null;
    let useCenter = false;
    let request = 0;
    button.setAttribute("aria-pressed", "false");

    function visibleField() {
      const field = orientation?.physicalRect() ?? fieldCanvas.getBoundingClientRect();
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

    function hide() {
      lens.hidden = crosshair.hidden = true;
      fieldCanvas.removeAttribute("data-romb-loupe-pointer");
      document.documentElement.removeAttribute("data-page-loupe");
    }

    function paint() {
      request = 0;
      if (!enabled || (!pointer && !useCenter) || !context) return;
      if (screen) {
        const point = pointer || {x:innerWidth / 2, y:innerHeight / 2};
        screen(cellSize, window.devicePixelRatio || 1);
        lens.style.left = point.x + "px";
        lens.style.top = point.y + "px";
        lens.hidden = false;
        crosshair.hidden = !pointer;
        document.documentElement.toggleAttribute("data-page-loupe", !!pointer);
        return;
      }
      // Canvas fallback for engines without a backdrop filter.
      const box = visibleField();
      const width = box.right - box.left, height = box.bottom - box.top;
      if (width < cellSize || height < cellSize) { hide(); return; }
      let point = pointer;
      if (!point || point.x < box.left || point.x >= box.right || point.y < box.top || point.y >= box.bottom) {
        if (!useCenter) { hide(); return; }
        point = {x:(box.left + box.right) / 2, y:(box.top + box.bottom) / 2};
      }
      const side = Math.min(Math.sqrt(width * height) / 2, width, height) / 2;
      let cells = Math.min(maxCells, Math.max(1, Math.floor(side / cellSize)));
      if (cells % 2 === 0) cells--; // The pointer always selects the exact centre cell.
      const source = orientation?.logicalPoint(point) ?? point;
      const sampled = sample({clientX:source.x,clientY:source.y,columns:cells,rows:cells});
      const image = orientation ? orientation.rotateImage(sampled) : sampled;
      if (!image || image.width !== cells || image.height !== cells) { hide(); return; }
      if (canvas.width !== cells || canvas.height !== cells) {
        canvas.width = canvas.height = cells;
        context.imageSmoothingEnabled = false;
      }
      context.putImageData(image instanceof ImageData ? image : new ImageData(image.data, cells, cells), 0, 0);
      // One odd row and column count puts the selected cell exactly at the
      // pointer. Never flip the lens to the other side near a viewport edge.
      const size = cells * cellSize;
      lens.style.setProperty("--loupe-cell", cellSize + "px");
      lens.style.left = (point.x - size / 2) + "px";
      lens.style.top = (point.y - size / 2) + "px";
      lens.style.width = lens.style.height = size + "px";
      lens.hidden = false;
      crosshair.hidden = point !== pointer;
      fieldCanvas.toggleAttribute("data-romb-loupe-pointer", !crosshair.hidden);
    }

    function refresh() {
      if (enabled && (pointer || useCenter) && !request) request = requestAnimationFrame(paint);
    }

    function setScale(delta) {
      scaleIndex = Math.max(0, Math.min(scales.length - 1, scaleIndex + delta));
      cellSize = scales[scaleIndex];
      label.textContent = "×" + cellSize;
      minus.disabled = scaleIndex === 0;
      plus.disabled = scaleIndex === scales.length - 1;
      refresh();
    }
    minus.addEventListener("click", () => setScale(-1));
    plus.addEventListener("click", () => setScale(1));
    window.addEventListener("wheel", event => {
      if (!enabled || !event.deltaY || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setScale(event.deltaY < 0 ? 1 : -1);
    }, {passive:false, capture:true});
    function toggle() {
      enabled = !enabled;
      useCenter = enabled;
      scaleBar.hidden = !enabled;
      if (enabled) setScale(0);
      button.setAttribute("aria-pressed", String(enabled));
      if (enabled) refresh();
      else {
        hide();
        cancelAnimationFrame(request);
        request = 0;
      }
    }

    function track(event) {
      if (!event.isPrimary) return;
      pointer = orientation?.physicalPoint(event) ?? {x:event.clientX, y:event.clientY};
      useCenter = false;
      refresh();
    }

    function leave(event) {
      if (!event.isPrimary || event.pointerType === "touch" && event.type !== "pointercancel") return;
      pointer = null;
      useCenter = false;
      hide();
    }

    button.addEventListener("click", toggle);
    window.addEventListener("keydown", event => {
      const exit = enabled && event.key === "Escape";
      if (!exit && event.code !== "KeyL" && !/^[lд]$/i.test(event.key)) return;
      if (!exit && event.target?.closest?.("#romb-find-panel")) return;
      if (event.defaultPrevented || event.isComposing ||
          document.querySelector("dialog[open], [aria-modal=true]:not([hidden])")) return;
      if (!exit && ((!enabled && button.disabled) || event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
          event.target?.isContentEditable || event.target?.closest?.("input, textarea, select, [role=textbox]"))) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      toggle();
    }, true);
    const passive = {capture:true, passive:true};
    const surface = screen ? document.documentElement : stage;
    // Some field tools act on press, others on release or on a subsequent
    // click. Intercept all three before they reach the page, keeping motion
    // available to the lens and the loupe controls themselves interactive.
    function inspectOnly(event) {
      if (!enabled || button.contains(event.target) || scaleBar.contains(event.target) ||
          event.target.closest?.('dialog[open], [aria-modal="true"]')) return;
      if (event.type === "pointerdown" && surface.contains(event.target)) track(event);
      if (event.cancelable) event.preventDefault();
      event.stopImmediatePropagation();
    }
    for (const name of ["pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchend",
                        "click", "dblclick", "auxclick", "contextmenu"]) {
      window.addEventListener(name, inspectOnly, {capture:true, passive:false});
    }
    for (const name of ["pointerdown", "pointermove"]) surface.addEventListener(name, track, passive);
    surface.addEventListener("pointerleave", event => {
      if (event.target === surface) leave(event);
    }, passive);
    surface.addEventListener("pointercancel", leave, passive);
    window.addEventListener("blur", () => { pointer = null; useCenter = false; hide(); });
    window.addEventListener("scroll", refresh, passive);
    window.addEventListener("resize", refresh);
    window.visualViewport?.addEventListener("resize", refresh);
    window.visualViewport?.addEventListener("scroll", refresh);
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(refresh);
      observer.observe(stage);
      observer.observe(fieldCanvas);
    }
    return {refresh:screen ? () => {} : refresh, needsField:!screen};
  }

  window.MayatnikRhombLoupe = {mount};
})();
