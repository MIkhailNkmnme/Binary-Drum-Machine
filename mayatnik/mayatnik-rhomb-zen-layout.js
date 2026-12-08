(() => {
  "use strict";

  function gridGeometry(grid, rect = grid.getBoundingClientRect()) {
    const style = getComputedStyle(grid);
    const number = name => parseFloat(style.getPropertyValue(name)) || 0;
    const left = rect.left + number("padding-left");
    const top = rect.top + number("padding-top");
    return {left, top, originLeft: rect.left, originTop: rect.top,
      width: Math.max(0, rect.right - number("padding-right") - left),
      height: Math.max(0, rect.bottom - number("padding-bottom") - top),
      column: number("--gz-w") + 2, row: number("--gz-h") + 2};
  }

  function gridCell(col, row, box, rect) {
    const limit = (value, space, step) => Math.max(0, Math.min(value, Math.floor(space / step)));
    return [limit(col, box.width - rect.width, box.column), limit(row, box.height - rect.height, box.row)];
  }

  function mount(grid, timeline, {groupsOnly = false} = {}) {
    const key = groupsOnly ? "romb-groups-draft-two-positions" : "romb-zen-button-positions";
    const prefix = groupsOnly ? "romb-draft" : "romb-zen";
    const positioned = prefix + "-positioned";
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
      const group = handle.closest("[data-romb-zen-move-together]");
      if (group && element !== group) return;
      items.set(id, element);
      handles.set(handle, {element, id});
      handle.classList.add("romb-zen-grab");
    }

    for (const group of grid.querySelectorAll("[data-romb-group]")) {
      const head = group.querySelector(".zgh-head");
      register(head, group, "group-" + group.dataset.rombGroup);
      if (groupsOnly && head) {
        head.setAttribute("aria-keyshortcuts", "Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown Alt+Home");
      }
    }
    if (!groupsOnly) {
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
    }
    if (timeline) {
      const timelineGrip = document.createElement("button");
      timelineGrip.type = "button";
      timelineGrip.className = "romb-zen-timeline-grip";
      timelineGrip.textContent = "✥";
      timelineGrip.title = "Переместить ползунок кадров";
      timelineGrip.setAttribute("aria-label", timelineGrip.title);
      timeline.prepend(timelineGrip);
      register(timelineGrip, timeline, "timeline");
    }

    const highlight = document.createElement("div");
    highlight.className = "romb-zen-drop-cell";
    highlight.setAttribute("aria-hidden", "true");
    grid.prepend(highlight);

    function geometry() {
      return gridGeometry(grid);
    }

    function cellPoint(box, [col, row]) {
      return {
        left: box.left + col * box.column - (groupsOnly ? box.originLeft : 0),
        top: box.top + row * box.row - (groupsOnly ? box.originTop : 0)
      };
    }

    function position(element, col, row, box, rect = element.getBoundingClientRect()) {
      const cells = gridCell(col, row, box, rect);
      const {left, top} = cellPoint(box, cells);
      element.style.setProperty(groupsOnly ? "--romb-draft-position-left" : "--romb-position-left", left + "px");
      element.style.setProperty(groupsOnly ? "--romb-draft-position-top" : "--romb-position-top", top + "px");
      element.classList.add(positioned);
      return cells;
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
      element.style.setProperty("--" + prefix + "-layer", String(++layer));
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
      else element.classList.remove(positioned);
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
      const {rect, element} = drag;
      const box = groupsOnly ? geometry() : drag.box;
      drag.cells = position(element, Math.round((rect.left + dx - box.left) / box.column),
        Math.round((rect.top + dy - box.top) / box.row), box, rect);
      const {left, top} = cellPoint(box, drag.cells);
      highlight.style.left = left + "px";
      highlight.style.top = top + "px";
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

    if (groupsOnly) {
      document.addEventListener("keydown", event => {
        if (event.key !== "Escape" || !drag?.active) return;
        finish(false);
        event.preventDefault();
        event.stopPropagation();
      }, true);
    }

    grid.addEventListener("keydown", event => {
      if (!event.altKey) return;
      const item = findHandle(event.target);
      if (!item) return;
      const {element, id} = item;
      if (event.key === "Home") {
        delete positions[id];
        element.classList.remove(positioned);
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

  const placementGrids = new WeakMap();

  function placementGrid(board) {
    if (placementGrids.has(board)) return placementGrids.get(board);
    const grid = document.createElement("div");
    grid.className = "romb-zen-grid romb-placement-grid";
    grid.hidden = true;
    grid.setAttribute("aria-hidden", "true");
    const highlight = document.createElement("div");
    highlight.className = "romb-zen-drop-cell";
    grid.append(highlight);
    board.append(grid);
    const placement = {grid, highlight, active: null};
    placementGrids.set(board, placement);
    return placement;
  }

  function mountFloating(board, element, grip, key) {
    const placement = placementGrid(board);
    const {grid, highlight} = placement;
    let saved, frame, drag;
    try {
      const item = JSON.parse(localStorage.getItem(key));
      if ((Number.isInteger(item?.corner) && item.corner >= 0 && item.corner < 4) ||
          (Array.isArray(item?.cell) && item.cell.length === 2 && item.cell.every(Number.isInteger))) saved = item;
    } catch { /* Optional preferences. */ }

    function geometry() {
      const {clientWidth: right, clientHeight: bottom} = document.documentElement;
      return gridGeometry(grid, {left: 0, top: 0, right, bottom});
    }

    function cornerPoint(corner, box, rect) {
      const left = corner % 2 ? frame.right - rect.width : frame.left;
      const top = corner >= 2 ? frame.bottom - rect.height : frame.top;
      return {left: Math.max(box.left, Math.min(left, box.left + box.width - rect.width)),
        top: Math.max(box.top, Math.min(top, box.top + box.height - rect.height))};
    }

    function position(item, box, rect) {
      if (!item || (!item.cell && !frame)) {
        delete element.dataset.positioned;
        return null;
      }
      const point = item.cell ? cellPoint(item.cell, box, rect) : cornerPoint(item.corner, box, rect);
      element.style.setProperty("--romb-placement-left", point.left + "px");
      element.style.setProperty("--romb-placement-top", point.top + "px");
      element.dataset.positioned = "";
      return point;
    }

    function cellPoint(cell, box, rect) {
      const [col, row] = gridCell(...cell, box, rect);
      return {left: box.left + col * box.column, top: box.top + row * box.row};
    }

    function save(item) {
      saved = item;
      try {
        if (saved) localStorage.setItem(key, JSON.stringify(saved));
        else localStorage.removeItem(key);
      } catch { /* Optional preferences. */ }
    }

    function finish(commit) {
      if (!drag) return false;
      const {pointer, target, rect} = drag;
      drag = null;
      placement.active = null;
      if (grip.hasPointerCapture(pointer)) grip.releasePointerCapture(pointer);
      if (!target) return false;
      grid.hidden = true;
      delete grid.dataset.dragging;
      delete element.dataset.moving;
      if (commit) save(target);
      position(saved, geometry(), rect);
      return true;
    }

    grip.addEventListener("pointerdown", event => {
      if (event.button !== 0 || !event.isPrimary || placement.active) return;
      placement.active = element;
      drag = {pointer: event.pointerId, x: event.clientX, y: event.clientY, rect: element.getBoundingClientRect(), box: geometry()};
      grip.setPointerCapture(event.pointerId);
    });
    grip.addEventListener("pointermove", event => {
      if (event.pointerId !== drag?.pointer) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (!drag.target && Math.hypot(dx, dy) < 5) return;
      const {box, rect} = drag, left = rect.left + dx, top = rect.top + dy;
      let corner, distance = 24;
      if (frame) {
        for (let i = 0; i < 4; i++) {
          const point = cornerPoint(i, box, rect);
          const delta = Math.hypot(point.left - left, point.top - top);
          if (delta >= distance) continue;
          distance = delta;
          corner = i;
        }
      }
      const cell = [Math.round((left - box.left) / box.column), Math.round((top - box.top) / box.row)];
      drag.target = corner === undefined ? {cell: gridCell(...cell, box, rect)} : {corner};
      const point = position(drag.target, box, rect);
      grid.hidden = false;
      grid.dataset.dragging = "";
      grid.dataset.corner = String(corner !== undefined);
      element.dataset.moving = "";
      highlight.style.left = point.left + "px";
      highlight.style.top = point.top + "px";
      highlight.style.width = corner === undefined ? "" : rect.width + "px";
      highlight.style.height = corner === undefined ? "" : rect.height + "px";
    });
    grip.addEventListener("pointerup", event => { if (event.pointerId === drag?.pointer) finish(true); });
    for (const type of ["pointercancel", "lostpointercapture"]) {
      grip.addEventListener(type, event => { if (event.pointerId === drag?.pointer) finish(false); });
    }
    document.addEventListener("keydown", event => {
      if (event.key !== "Escape" || !finish(false)) return;
      event.preventDefault();
      event.stopPropagation();
    }, true);
    grip.addEventListener("keydown", event => {
      if (!event.altKey || placement.active) return;
      const box = geometry(), rect = element.getBoundingClientRect();
      if (event.key === "Home") save(null);
      else {
        const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
        const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
        if (!dx && !dy) return;
        const col = Math.round((rect.left - box.left) / box.column);
        const row = Math.round((rect.top - box.top) / box.row);
        save({cell: gridCell(col + dx, row + dy, box, rect)});
      }
      event.preventDefault();
      position(saved, box, rect);
    });

    return {update(rect) {
      frame = rect;
      if (saved && !drag) position(saved, geometry(), element.getBoundingClientRect());
    }, cancel() { finish(false); }};
  }

  window.MayatnikRhombZenLayout = {mount, mountFloating};
})();
