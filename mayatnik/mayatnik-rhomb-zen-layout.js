(() => {
  "use strict";

  function gridGeometry(grid, rect = grid.getBoundingClientRect()) {
    const style = getComputedStyle(grid);
    const number = name => parseFloat(style.getPropertyValue(name)) || 0;
    const left = rect.left + number("padding-left");
    const top = rect.top + number("padding-top");
    const gap = parseFloat(style.getPropertyValue("--romb-placement-gap") || "2");
    const cellWidth = number("--gz-w");
    const cellHeight = number("--gz-h");
    return {left, top, originLeft: rect.left, originTop: rect.top,
      width: Math.max(0, rect.right - number("padding-right") - left),
      height: Math.max(0, rect.bottom - number("padding-bottom") - top),
      cellWidth, cellHeight, column: cellWidth + gap, row: cellHeight + gap};
  }

  function gridCell(col, row, box, rect) {
    const limit = (value, space, step) => Math.max(0, Math.min(value, Math.floor(space / step + 1e-7)));
    return [limit(col, box.width - rect.width, box.column), limit(row, box.height - rect.height, box.row)];
  }

  function mountDraftPanels(grid) {
    const controls = grid.querySelector("#romb-controls");
    const title = grid.querySelector(":scope > .romb-draft-name");
    const entries = [];
    let frame = 0;

    function queue() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    function update() {
      frame = 0;
      if (grid.hidden) return;
      if (grid.hasAttribute("data-romb-draft-flow")) {
        for (const {group, panel} of entries) {
          group.removeAttribute("data-romb-draft-open-up");
          group.removeAttribute("data-romb-draft-dimmed");
          group.removeAttribute("data-romb-draft-overlap");
          panel.removeAttribute("data-romb-draft-scroll-panel");
        }
        return;
      }
      const box = gridGeometry(grid);
      const viewport = {left:box.left, right:box.left + box.width, top:box.top, bottom:box.top + box.height};
      const scrollport = controls.getBoundingClientRect();
      const reserved = title?.getBoundingClientRect();
      const groups = entries.map(({group, head, panel}) => {
        let clip = group.classList.contains("romb-draft-positioned") ? viewport : scrollport;
        const header = head.getBoundingClientRect();
        if (reserved && header.left < reserved.right && header.right > reserved.left) {
          clip = {...clip, top:Math.max(clip.top, reserved.bottom + 2)};
        }
        const panelHeight = panel.hidden ? 0 : panel.scrollHeight;
        return {group, panel, header, clip, panelHeight};
      });
      for (const {group, panel, header, clip, panelHeight} of groups) {
        if (!panelHeight || header.bottom <= clip.top || header.top >= clip.bottom) continue;
        const below = Math.max(0, Math.floor(clip.bottom - header.bottom));
        const above = Math.max(0, Math.floor(header.top - clip.top));
        const up = panelHeight > below && above > below;
        const available = up ? above : below;
        group.toggleAttribute("data-romb-draft-open-up", up);
        panel.toggleAttribute("data-romb-draft-scroll-panel", panelHeight > available);
        panel.style.setProperty("--romb-draft-panel-height", available + "px");
      }

      const visible = groups.flatMap(({group, panel, header, clip, panelHeight}) => {
        if (!header.width || !header.height) return [];
        const body = panelHeight ? panel.getBoundingClientRect() : header;
        const left = Math.max(clip.left, Math.min(header.left, body.left));
        const right = Math.min(clip.right, Math.max(header.right, body.right));
        const top = Math.max(clip.top, Math.min(header.top, body.top));
        const bottom = Math.min(clip.bottom, Math.max(header.bottom, body.bottom));
        const size = Math.max(header.width, body.width) * (header.height + panelHeight);
        return right > left && bottom > top ? [{group, left, right, top, bottom, size}] : [];
      });
      const overlapped = new Set();
      const dimmed = new Set();
      for (const [index, first] of visible.entries()) {
        for (const second of visible.slice(index + 1)) {
          if (first.size === second.size || first.left >= second.right || second.left >= first.right ||
              first.top >= second.bottom || second.top >= first.bottom) continue;
          overlapped.add(first);
          overlapped.add(second);
          dimmed.add(first.size > second.size ? first.group : second.group);
        }
      }
      // Larger panels stay behind the smaller panels they intersect.
      const layers = new Map([...overlapped].sort((a, b) => b.size - a.size)
        .map(({group}, index) => [group, 20 + index]));
      for (const {group} of entries) {
        const layer = layers.get(group);
        group.toggleAttribute("data-romb-draft-dimmed", dimmed.has(group));
        group.toggleAttribute("data-romb-draft-overlap", layer !== undefined);
        if (layer === undefined) group.style.removeProperty("--romb-draft-overlap-layer");
        else group.style.setProperty("--romb-draft-overlap-layer", String(layer));
      }
    }

    const observer = new ResizeObserver(queue);
    observer.observe(controls);
    controls.addEventListener("scroll", queue, {passive:true});
    controls.addEventListener("romb-tab-layout", queue);
    return {
      observe(group, head) {
        const panel = group.querySelector(":scope > .romb-group-panel");
        if (!head || !panel) return;
        entries.push({group, head, panel});
        observer.observe(head);
        observer.observe(panel.firstElementChild);
      },
      queue
    };
  }

  function mount(grid, timeline, {groupsOnly = false} = {}) {
    const key = groupsOnly ? "romb-groups-draft-two-positions" : "romb-zen-button-positions";
    const prefix = groupsOnly ? "romb-draft" : "romb-zen";
    const positioned = prefix + "-positioned";
    const handles = new WeakMap();
    const items = new Map();
    const draftPanels = groupsOnly ? mountDraftPanels(grid) : null;
    const reservesTitle = groupsOnly && grid.querySelector(":scope > .romb-draft-name");
    let positions = {};
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (saved && !Array.isArray(saved) && typeof saved === "object") positions = saved;
    } catch { /* Optional preferences. */ }
    let drag, suppressClick = false, layer = 2;

    const inFlow = () => groupsOnly && grid.hasAttribute("data-romb-draft-flow");
    function syncLayout() {
      if (grid.hidden || drag?.active) return;
      const box = geometry();
      for (const [id, element] of items) {
        if (inFlow()) element.classList.remove(positioned);
        else restore(element, id, box);
      }
      draftPanels?.queue();
    }
    const observer = new ResizeObserver(syncLayout);
    if (groupsOnly) {
      const layoutMode = new MutationObserver(() => {
        finish();
        syncLayout();
      });
      layoutMode.observe(grid, {attributes:true, attributeFilter:["data-romb-draft-flow"]});
    }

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
      draftPanels?.observe(group, head);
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
      const box = gridGeometry(grid);
      if (!groupsOnly) return box;
      const spread = (space, cell, step) => {
        const last = Math.floor((space - cell) / step);
        return last > 0 ? (space - cell) / last : step;
      };
      return {...box, column:spread(box.width, box.cellWidth, box.column), row:spread(box.height, box.cellHeight, box.row)};
    }

    function cellPoint(box, [col, row]) {
      return {
        left: box.left + col * box.column - (groupsOnly ? box.originLeft : 0),
        top: box.top + row * box.row - (groupsOnly ? box.originTop : 0)
      };
    }

    function itemRect(element) {
      return (groupsOnly ? element.querySelector(":scope > .zgh-head") : element).getBoundingClientRect();
    }

    function position(element, col, row, box, rect = itemRect(element)) {
      const size = groupsOnly ? {width:box.cellWidth, height:rect.height} : rect;
      let cells = gridCell(col, row, box, size);
      if (reservesTitle && cells[0] === 0 && cells[1] === 0) {
        const nextColumn = gridCell(1, 0, box, size);
        cells = nextColumn[0] ? nextColumn : [0,1];
      }
      const {left, top} = cellPoint(box, cells);
      element.style.setProperty(groupsOnly ? "--romb-draft-position-left" : "--romb-position-left", left + "px");
      element.style.setProperty(groupsOnly ? "--romb-draft-position-top" : "--romb-position-top", top + "px");
      element.classList.add(positioned);
      draftPanels?.queue();
      return cells;
    }

    function restore(element, id, box) {
      const cells = positions[id];
      if (!Array.isArray(cells) || cells.length !== 2 || !cells.every(Number.isInteger)) return;
      const rect = itemRect(element);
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
      draftPanels?.queue();
      return true;
    }

    grid.addEventListener("pointerdown", event => {
      suppressClick = false;
      if (inFlow() || event.button !== 0 || !event.isPrimary || drag) return;
      const item = findHandle(event.target);
      if (!item) return;
      const rect = itemRect(item.element);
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
      grid.style.setProperty("--romb-drop-column", box.column + "px");
      grid.style.setProperty("--romb-drop-row", box.row + "px");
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
      if (inFlow() || !event.altKey) return;
      const item = findHandle(event.target);
      if (!item) return;
      const {element, id} = item;
      if (event.key === "Home") {
        delete positions[id];
        element.classList.remove(positioned);
        observer.unobserve(element);
        draftPanels?.queue();
      } else {
        const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
        const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
        if (!dx && !dy) return;
        const box = geometry(), rect = itemRect(element);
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

  function mountFloating(board, element, grip, key, adjustPoint) {
    const placement = placementGrid(board);
    const {grid, highlight} = placement;
    let saved, frame, drag;
    try {
      // A floating panel without a key remembers its position only while open.
      const item = key ? JSON.parse(localStorage.getItem(key)) : null;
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
      const anchor = item.cell ? cellPoint(item.cell, box, rect) : cornerPoint(item.corner, box, rect);
      const point = adjustPoint ? adjustPoint(anchor, box, rect) : anchor;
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
      if (!key) return;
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

    return {
      update(rect) {
        frame = rect;
        if (saved && !drag) position(saved, geometry(), element.getBoundingClientRect());
      },
      cancel() { finish(false); },
      reset() {
        finish(false);
        save(null);
        delete element.dataset.positioned;
      }
    };
  }

  window.MayatnikRhombZenLayout = {mount, mountFloating};
})();
