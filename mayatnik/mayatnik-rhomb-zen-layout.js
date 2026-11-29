(() => {
  "use strict";

  function mount(grid, timeline) {
    const key = "romb-zen-button-positions";
    const handles = new WeakMap();
    const items = new Map();
    let positions = {};
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (saved && !Array.isArray(saved) && typeof saved === "object") positions = saved;
    } catch { /* Optional preferences. */ }
    let drag, suppressClick = false, layer = 2;

    const observer = new ResizeObserver(() => {
      if (grid.hidden || drag?.active) return;
      const box = geometry();
      for (const [id, element] of items) restore(element, id, box);
    });

    function register(handle, element, id) {
      if (!handle || !id) return;
      items.set(id, element);
      handles.set(handle, {element, id});
      handle.classList.add("romb-zen-grab");
    }

    for (const group of grid.querySelectorAll("[data-romb-group]")) {
      register(group.querySelector(".zgh-head"), group, "group-" + group.dataset.rombGroup);
    }
    for (const button of grid.querySelectorAll("button[id]")) {
      if (button.closest(".romb-route-options")) continue;
      const control = button.closest(".gz-pair, .romb-step-count") || button;
      const id = control.id || control.querySelector("button[id]")?.id;
      register(button, control, id);
    }
    for (const summary of grid.querySelectorAll(".romb-route-picker > summary")) {
      const picker = summary.parentElement;
      const control = summary.closest(".gz-pair, .romb-setting") || picker;
      register(summary, control, control.classList.contains("romb-color-pair") ? "pattern-palette" : picker.dataset.rombPicker);
    }
    const timelineGrip = document.createElement("button");
    timelineGrip.type = "button";
    timelineGrip.className = "romb-zen-timeline-grip";
    timelineGrip.textContent = "✥";
    timelineGrip.title = "Переместить ползунок кадров";
    timelineGrip.setAttribute("aria-label", timelineGrip.title);
    timeline.prepend(timelineGrip);
    register(timelineGrip, timeline, "timeline");

    const highlight = document.createElement("div");
    highlight.className = "romb-zen-drop-cell";
    highlight.setAttribute("aria-hidden", "true");
    grid.prepend(highlight);

    function geometry() {
      const rect = grid.getBoundingClientRect();
      const style = getComputedStyle(grid);
      const number = name => parseFloat(style.getPropertyValue(name)) || 0;
      const left = rect.left + number("padding-left");
      const top = rect.top + number("padding-top");
      return {
        left, top,
        width: rect.right - number("padding-right") - left,
        height: rect.bottom - number("padding-bottom") - top,
        column: number("--gz-w") + 2,
        row: number("--gz-h") + 2
      };
    }

    function position(element, col, row, box, rect = element.getBoundingClientRect()) {
      const limit = (value, space, step) => Math.max(0, Math.min(value, Math.floor(space / step)));
      const x = limit(col, box.width - rect.width, box.column);
      const y = limit(row, box.height - rect.height, box.row);
      element.style.setProperty("--romb-position-left", box.left + x * box.column + "px");
      element.style.setProperty("--romb-position-top", box.top + y * box.row + "px");
      element.classList.add("romb-zen-positioned");
      return [x, y];
    }

    function restore(element, id, box) {
      const cells = positions[id];
      if (!Array.isArray(cells) || cells.length !== 2 || !cells.every(Number.isInteger)) return;
      const rect = element.getBoundingClientRect();
      if (rect.width && rect.height) position(element, ...cells, box, rect);
    }

    function findHandle(target) {
      const handle = target.closest?.(".romb-zen-grab");
      return handle && !target.closest(".zgh-pin") ? handles.get(handle) : null;
    }

    function lift(element) {
      element.style.setProperty("--romb-zen-layer", String(++layer));
    }

    function save() {
      try { localStorage.setItem(key, JSON.stringify(positions)); } catch { /* Optional preferences. */ }
    }

    function finish(commit = false) {
      if (!drag) return false;
      const {element, id, pointer, active, cells} = drag;
      drag = null;
      if (!active) return false;
      suppressClick = true;
      delete grid.dataset.dragging;
      if (grid.hasPointerCapture(pointer)) grid.releasePointerCapture(pointer);
      if (commit) {
        positions[id] = cells;
        observer.observe(element);
        save();
      } else if (positions[id]) restore(element, id, geometry());
      else element.classList.remove("romb-zen-positioned");
      return true;
    }

    grid.addEventListener("pointerdown", event => {
      suppressClick = false;
      if (event.button !== 0 || !event.isPrimary || drag) return;
      const item = findHandle(event.target);
      if (!item) return;
      const rect = item.element.getBoundingClientRect();
      drag = {...item, rect, box: geometry(), pointer: event.pointerId, x: event.clientX, y: event.clientY, active: false};
    });

    window.addEventListener("pointermove", event => {
      if (event.pointerId !== drag?.pointer) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!drag.active) {
        if (Math.hypot(dx, dy) < 5) return;
        grid.setPointerCapture(event.pointerId);
        grid.dataset.dragging = "";
        drag.active = true;
        lift(drag.element);
      }
      const {box, rect, element} = drag;
      drag.cells = position(element, Math.round((rect.left + dx - box.left) / box.column),
        Math.round((rect.top + dy - box.top) / box.row), box, rect);
      highlight.style.left = box.left + drag.cells[0] * box.column + "px";
      highlight.style.top = box.top + drag.cells[1] * box.row + "px";
      event.preventDefault();
    }, {passive: false});
    window.addEventListener("pointerup", event => {
      if (event.pointerId === drag?.pointer) finish(true);
    });
    window.addEventListener("pointercancel", event => {
      if (event.pointerId === drag?.pointer) finish();
    });
    grid.addEventListener("lostpointercapture", event => {
      if (event.target === grid && event.pointerId === drag?.pointer) finish();
    });
    grid.addEventListener("dragstart", event => {
      if (findHandle(event.target)) event.preventDefault();
    });
    grid.addEventListener("click", event => {
      if (!event.detail || !suppressClick) return;
      suppressClick = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);

    grid.addEventListener("keydown", event => {
      if (!event.altKey) return;
      const item = findHandle(event.target);
      if (!item) return;
      const {element, id} = item;
      if (event.key === "Home") {
        delete positions[id];
        element.classList.remove("romb-zen-positioned");
        observer.unobserve(element);
      } else {
        const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
        const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
        if (!dx && !dy) return;
        const box = geometry(), rect = element.getBoundingClientRect();
        const col = Math.round((rect.left - box.left) / box.column);
        const row = Math.round((rect.top - box.top) / box.row);
        lift(element);
        positions[id] = position(element, col + dx, row + dy, box, rect);
        observer.observe(element);
      }
      event.preventDefault();
      save();
    });
    for (const id of Object.keys(positions)) {
      const element = items.get(id);
      if (element) observer.observe(element);
    }
    observer.observe(grid);
    return {cancel: () => finish()};
  }

  window.MayatnikRhombZenLayout = {mount};
})();
