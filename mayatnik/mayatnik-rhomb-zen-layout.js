(() => {
  "use strict";

  // CSS axis [0, length], centre length/2. Count only whole slots. Opposite
  // indices have mirrored starts, with a unique middle slot for odd counts.
  function edgeAxis(length, step) {
    const count = Math.max(1, Math.floor(length / step));
    const remainder = Math.max(0, length - count * step);
    const middle = (count - 1) / 2;
    const start = i => i * step + (i < middle ? 0 : i > middle ? remainder : remainder / 2);
    function nearest(value) {
      let lo = 0, hi = count - 1;
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (2 * value < start(mid) + start(mid + 1)) hi = mid;
        else lo = mid + 1;
      }
      return lo;
    }
    function limit(index, size) {
      let last = Math.min(count - 1, Math.floor((length - size) / step));
      while (last > 0 && start(last) + size > length) last--;
      return Math.max(0, Math.min(index, last));
    }
    function lines(direction) {
      // The centre interval is the only unequal one. A shared edge is drawn once.
      const marks = new Set([0, length]);
      for (let i = 1; 2 * i * step <= length; i++) {
        marks.add(i * step);
        marks.add(length - i * step);
      }
      const stops = [...marks].sort((a,b) => a-b).map(x => {
        const p = Math.max(0, Math.min(length - 1, x));
        return `transparent ${p}px,#73deec4d ${p}px ${p+1}px,transparent ${p+1}px`;
      });
      return `linear-gradient(to ${direction},${stops.join(",")})`;
    }
    return {count, start, nearest, limit, lines};
  }

  function drawGrid(grid, box) {
    if (!box.xAxis) return;
    const key = [box.width, box.height, box.column, box.row].join("/");
    if (grid.dataset.edgeGrid === key) return;
    grid.dataset.edgeGrid = key;
    grid.style.setProperty("--romb-drop-lines", box.xAxis.lines("right") + "," + box.yAxis.lines("bottom"));
  }

  function nearestCell(box, left, top) {
    return box.xAxis
      ? [box.xAxis.nearest(left - box.left), box.yAxis.nearest(top - box.top)]
      : [Math.round((left - box.left) / box.column), Math.round((top - box.top) / box.row)];
  }

  function pointAt(box, col, row) {
    return {
      left: box.left + (box.xAxis ? box.xAxis.start(col) : col * box.column),
      top: box.top + (box.yAxis ? box.yAxis.start(row) : row * box.row)
    };
  }

  function gridGeometry(grid, rect = grid.getBoundingClientRect()) {
    const style = getComputedStyle(grid);
    const number = name => parseFloat(style.getPropertyValue(name)) || 0;
    const left = rect.left + number("padding-left");
    const top = rect.top + number("padding-top");
    const gap = parseFloat(style.getPropertyValue("--romb-placement-gap") || "2");
    const cellWidth = number("--romb-grid-column") || number("--gz-w");
    const cellHeight = number("--romb-grid-row") || number("--gz-h");
    const width = Math.max(0, rect.right - number("padding-right") - left);
    const height = Math.max(0, rect.bottom - number("padding-bottom") - top);
    const edges = !gap && cellWidth > 0 && cellHeight > 0 && document.documentElement.classList.contains("romb-draft-two");
    return {left, top, originLeft: rect.left, originTop: rect.top, width, height,
      xAxis: edges && edgeAxis(width,cellWidth), yAxis: edges && edgeAxis(height,cellHeight),
      cellWidth, cellHeight, column: cellWidth + gap, row: cellHeight + gap};
  }

  function gridCell(col, row, box, rect) {
    if (box.xAxis) return [box.xAxis.limit(col,rect.width),box.yAxis.limit(row,rect.height)];
    const limit = (value, space, step) => Math.max(0, Math.min(value, Math.floor(space / step + 1e-7)));
    return [limit(col, box.width - rect.width, box.column), limit(row, box.height - rect.height, box.row)];
  }

  function mount(grid, timeline, {groupsOnly = false} = {}) {
    const key = groupsOnly ? "romb-groups-draft-two-positions" : "romb-zen-button-positions";
    const prefix = groupsOnly ? "romb-draft" : "romb-zen";
    const positioned = prefix + "-positioned";
    const handles = new WeakMap();
    const items = new Map();
    const zenDocks = !groupsOnly && document.documentElement.classList.contains("romb-draft-two")
      ? [...grid.querySelectorAll(".romb-zen-top, .romb-zen-motion, .romb-zen-display")] : [];
    const draftControls = groupsOnly ? grid.querySelector("#romb-controls") : null;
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
      // Старые координаты заданы от левого верхнего угла обычного окна.
      // Привязываем крайние группы к ближайшему краю до первого входа в Дзен.
      if (groupsOnly && !inFlow() && !positions.edgeAnchors && box.width && box.height) {
        for (const [id,cells] of Object.entries(positions)) {
          if (id.startsWith("group-") && Array.isArray(cells) && cells.length===2 && cells.every(Number.isInteger))
            positions[id]=anchored(cells,box);
        }
        positions.edgeAnchors=true;
      }
      for (const [id, element] of items) {
        if (inFlow()) {
          if (element.classList.contains(positioned)) element.classList.remove(positioned);
        } else restore(element, id, box);
      }
    }
    const observer = new ResizeObserver(syncLayout);
    for (const dock of zenDocks) observer.observe(dock);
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
      const point = pointAt(box,col,row);
      if (groupsOnly) {
        point.left -= box.originLeft;
        point.top -= box.originTop;
      }
      return point;
    }

    function itemRect(element) {
      const head = groupsOnly ? element.querySelector(":scope > .zgh-head") : element;
      const rect = head.getBoundingClientRect();
      // A bottom tab borrows space above its actual grid cell.
      if (groupsOnly && head.matches('[data-grid-edge="bottom"][data-edge-tall]')) {
        const row = parseFloat(getComputedStyle(grid).getPropertyValue("--romb-grid-row"));
        if (rect.height > row) return new DOMRect(rect.left, rect.top + row, rect.width, rect.height - row);
      }
      return rect;
    }

    function freeZenCell(element, desired, box, rect) {
      // The docked columns already stack in flow. Keep their scrollports free
      // when restoring or dragging a group out onto the fullscreen field.
      if (!(box.column > 0 && box.row > 0) || rect.width > box.width || rect.height > box.height) return null;
      const obstacles = [...zenDocks, ...grid.querySelectorAll(".romb-zen-positioned[data-romb-group]")];
      const bounds = obstacles.filter(node => node !== element).map(node => node.getBoundingClientRect())
        .filter(area => area.width && area.height);
      const [lastCol,lastRow] = gridCell(Infinity,Infinity,box,rect);
      let best = null, distance = Infinity;
      for (let row = 0; row <= lastRow; row++) {
        for (let col = 0; col <= lastCol; col++) {
          const score = (col - desired[0]) ** 2 + (row - desired[1]) ** 2;
          if (score >= distance) continue;
          const {left,top} = pointAt(box,col,row);
          if (bounds.some(area => left < area.right && left + rect.width > area.left &&
              top < area.bottom && top + rect.height > area.top)) continue;
          if (!score) return [col, row];
          best = [col, row];
          distance = score;
        }
      }
      return best;
    }

    function position(element, col, row, box, rect = itemRect(element)) {
      const size = groupsOnly ? {width:box.cellWidth, height:box.yAxis ? box.cellHeight : rect.height} : rect;
      let cells = gridCell(col, row, box, size);
      if (reservesTitle && cells[0] === 0 && cells[1] === 0) {
        const nextColumn = gridCell(1, 0, box, size);
        cells = nextColumn[0] ? nextColumn : [0,1];
      }
      if (zenDocks.length && element.hasAttribute("data-romb-group")) {
        const free = freeZenCell(element, cells, box, rect);
        if (!free) {
          if (element.classList.contains(positioned)) element.classList.remove(positioned);
          return cells;
        }
        cells = free;
      }
      if (groupsOnly) {
        // The settings grid reserves this anchor and packs full panels around it.
        const column = String(cells[0]), top = String(box.yAxis ? box.yAxis.start(cells[1]) : Math.round(cells[1] * box.row));
        if (element.dataset.rombDraftColumn !== column) element.dataset.rombDraftColumn = column;
        if (element.dataset.rombDraftTop !== top) element.dataset.rombDraftTop = top;
      } else {
        const point = cellPoint(box, cells);
        element.style.setProperty("--romb-position-left", point.left + "px");
        element.style.setProperty("--romb-position-top", point.top + "px");
      }
      if (!element.classList.contains(positioned)) element.classList.add(positioned);
      return cells;
    }

    function gridCounts(box) {
      const last=gridCell(Infinity,Infinity,box,{width:box.cellWidth,height:box.cellHeight});
      return last.map(index=>index+1);
    }
    function anchored(cells,box) {
      if (!groupsOnly) return cells;
      const counts=gridCounts(box);
      return cells.map((cell,axis)=>{
        const n=counts[axis];
        return cell>=n/2 && cell<n && n-cell<=(axis ? 5 : 6) ? cell-n : cell;
      });
    }
    function restore(element, id, box) {
      const cells = positions[id];
      if (!Array.isArray(cells) || cells.length !== 2 || !cells.every(Number.isInteger)) return;
      const rect = itemRect(element);
      if (!rect.width || !rect.height) return;
      const counts=groupsOnly && gridCounts(box);
      const target=groupsOnly ? cells.map((cell,i)=>cell<0 ? counts[i]+cell : cell) : cells;
      position(element, ...target, box, rect);
    }

    function findHandle(target) {
      const handle = target.closest?.(".romb-zen-grab");
      return handle && !target.closest(".zgh-pin") ? handles.get(handle) : null;
    }

    function dragItem(target) {
      if (!groupsOnly) return findHandle(target);
      const group = target.closest?.("#romb-controls > [data-romb-group]");
      if (!group || group.parentElement !== draftControls) return null;
      // These controls use the same gesture to edit their own value or order.
      if (target.closest("input:not([type=checkbox],[type=radio],[type=button]),select,textarea,[contenteditable=true]," +
          "[role=slider],.level-interval,.level-depth-list,.level-choices,.gz-sl .gz-mid,.romb-color-plane,.romb-side-tile,.romb-size-tab,dialog")) return null;
      return handles.get(group.querySelector(":scope > .zgh-head"));
    }

    function lift(element) {
      element.style.setProperty("--" + prefix + "-layer", String(++layer));
    }

    // Store links separately from the original grid coordinates so a group
    // can still be shown on its own when switching modes.
    const parentOf = element => element.dataset.rombDraftUnder && items.get("group-"+element.dataset.rombDraftUnder);
    function dock(element, parent) {
      if (parent) element.dataset.rombDraftUnder=parent.dataset.rombGroup;
      else delete element.dataset.rombDraftUnder;
    }
    if (groupsOnly) {
      for (const [id,above] of Object.entries(positions.under ?? {})) {
        const element=items.get(id), parent=items.get("group-"+above);
        if (!element || !parent) continue;
        let top=parent;
        while (top && top!==element) top=parentOf(top);
        if (!top) dock(element,parent);
      }
    }
    // Pick up already aligned, manually placed panels from older layouts.
    // Never turn a whole automatically packed menu into a single stack.
    function collectBelow(first) {
      const panels=[...items.values()].filter(node=>node.parentElement===draftControls && !node.hidden);
      const linked=[], visited=new Set();
      let upper=first;
      while (upper && !visited.has(upper)) {
        visited.add(upper);
        const child=[...items.values()].find(node=>parentOf(node)===upper);
        if (child) {
          upper=panels.includes(child) ? child : null;
          continue;
        }
        const box=upper.getBoundingClientRect();
        const lower=panels.find(node=>{
          if (visited.has(node) || !node.classList.contains(positioned) || parentOf(node)) return false;
          const r=node.getBoundingClientRect();
          return r.width && Math.abs(r.left-box.left)<2 && Math.abs(r.top-box.bottom)<=5;
        });
        if (lower) {
          let ancestor=upper;
          while (ancestor && ancestor!==lower) ancestor=parentOf(ancestor);
          if (ancestor) break;
          dock(lower,upper);
          linked.push(lower);
        }
        upper=lower;
      }
      return linked;
    }
    function dockTargets(element) {
      const blocked=new Set([element]);
      for (const other of items.values()) {
        if (other!==element && parentOf(other)) blocked.add(parentOf(other));
      }
      const targets=[];
      for (const [id,other] of items) {
        if (other.parentElement!==draftControls || other.hidden || blocked.has(other)) continue;
        let top=other;
        while (top && top!==element) top=parentOf(top);
        if (top) continue;
        const area=other.getBoundingClientRect();
        if (area.width && area.height) targets.push({element:other,id,area});
      }
      return targets;
    }
    function previewDock(target) {
      if (drag.target===target) return;
      const old=drag.target;
      if (old) {
        old.element.removeAttribute("data-romb-dock-target");
        if (old.anchor) old.element.classList.remove(positioned);
      }
      drag.target=target;
      dock(drag.element,target?.element);
      if (!target) return;
      const {element,area}=target;
      element.setAttribute("data-romb-dock-target","");
      if (!element.classList.contains(positioned) && !parentOf(element)) {
        // Pin an automatic panel before the packer makes room for its child.
        const box=drag.box;
        target.anchor=position(element,...nearestCell(box,area.left,area.top+drag.scroll),box);
      }
    }
    function save() {
      if (groupsOnly) {
        const links={...positions.under};
        for (const [id,element] of items) {
          if (element.dataset.rombDraftUnder) links[id]=element.dataset.rombDraftUnder;
          else delete links[id];
        }
        positions.under=links;
      }
      try { localStorage.setItem(key, JSON.stringify(positions)); } catch { /* Optional preferences. */ }
    }

    function finish(commit = false) {
      if (!drag) return false;
      const {element, id, pointer, active, cells} = drag;
      if (active && groupsOnly) {
        if (!commit) {
          previewDock(null);
          for (const lower of drag.collected) dock(lower,null);
          dock(element,drag.previous);
        } else if (drag.target) {
          const target=drag.target;
          target.element.removeAttribute("data-romb-dock-target");
          if (target.anchor) {
            positions[target.id]=anchored(target.anchor,drag.box);
            observer.observe(target.element);
          }
        }
      }
      drag = null;
      if (!active) return false;
      suppressClick = true;
      delete grid.dataset.dragging;
      if (grid.hasPointerCapture(pointer)) grid.releasePointerCapture(pointer);
      if (commit) {
        positions[id] = anchored(cells,geometry());
        observer.observe(element);
        save();
      } else if (positions[id]) restore(element, id, geometry());
      else element.classList.remove(positioned);
      return true;
    }

    grid.addEventListener("pointerdown", event => {
      suppressClick = false;
      if (inFlow() || event.button !== 0 || !event.isPrimary || drag) return;
      const item = dragItem(event.target);
      if (!item) return;
      const rect = itemRect(item.element);
      drag = {...item, rect, box: geometry(), pointer: event.pointerId, x: event.clientX, y: event.clientY, active: false};
    }, {capture:groupsOnly});

    window.addEventListener("pointermove", event => {
      if (event.pointerId !== drag?.pointer) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!drag.active) {
        const threshold = groupsOnly && event.pointerType === "touch" ? 10 : 5;
        if (Math.hypot(dx, dy) < threshold) return;
        grid.setPointerCapture(event.pointerId);
        grid.dataset.dragging = "";
        drag.active = true;
        if (groupsOnly) {
          drag.scroll=draftControls.scrollTop;
          drag.previous=parentOf(drag.element);
          drag.collected=event.altKey ? [] : collectBelow(drag.element);
          drag.targets=dockTargets(drag.element);
          dock(drag.element,null);
        }
        lift(drag.element);
      }
      const {rect, element} = drag;
      const box = groupsOnly ? geometry() : drag.box;
      const scroll = draftControls?.scrollTop || 0;
      let x=rect.left+dx, y=rect.top+dy+scroll;
      if (groupsOnly) {
        let target=null, best=Infinity;
        if (!event.altKey) for (const item of drag.targets) {
          const deltaX=Math.abs(x-item.area.left), deltaY=Math.abs(y-item.area.bottom-drag.scroll);
          if (deltaX>box.column*.4 || deltaY>box.row*.8) continue;
          const score=deltaX+2*deltaY;
          if (score<best) {target=item;best=score;}
        }
        previewDock(target);
        if (target) {
          x=target.area.left;
          y=target.area.bottom+drag.scroll;
        }
      }
      drag.cells = position(element, ...nearestCell(box,x,y), box, rect);
      drawGrid(grid,box);
      if (!box.xAxis) {
        grid.style.setProperty("--romb-drop-column", box.column + "px");
        grid.style.setProperty("--romb-drop-row", box.row + "px");
      }
      const {left, top} = cellPoint(box, drag.cells);
      highlight.style.left = (drag.target ? x-box.originLeft : left) + "px";
      highlight.style.top = (drag.target ? y-box.originTop-scroll : top-scroll) + "px";
      event.preventDefault();
    }, {passive: false});
    window.addEventListener("pointerup", event => {
      if (event.pointerId === drag?.pointer) finish(true);
    }, {capture:groupsOnly});
    window.addEventListener("pointercancel", event => {
      if (event.pointerId === drag?.pointer) finish();
    }, {capture:groupsOnly});
    grid.addEventListener("lostpointercapture", event => {
      if (event.target === grid && event.pointerId === drag?.pointer) finish();
    });
    grid.addEventListener("dragstart", event => {
      if (!inFlow() && dragItem(event.target)) event.preventDefault();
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
        if (groupsOnly) dock(element,null);
        delete positions[id];
        element.classList.remove(positioned);
        observer.unobserve(element);
      } else {
        const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
        const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
        if (!dx && !dy) return;
        if (groupsOnly) dock(element,null);
        const box = geometry(), rect = itemRect(element);
        const [col,row] = nearestCell(box,rect.left,rect.top + (draftControls?.scrollTop || 0));
        lift(element);
        positions[id] = anchored(position(element, col + dx, row + dy, box, rect),box);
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

  function mountFloating(board, element, grip, key, adjustPoint, {surface = grip, ignore} = {}) {
    const placement = placementGrid(board);
    const {grid, highlight} = placement;
    let saved, frame, drag, suppressClick = false;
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
      const point = adjustPoint ? adjustPoint(anchor, box, rect, !!drag) : anchor;
      element.style.setProperty("--romb-placement-left", point.left + "px");
      element.style.setProperty("--romb-placement-top", point.top + "px");
      element.dataset.positioned = "";
      return point;
    }

    function cellPoint(cell, box, rect) {
      const [col, row] = gridCell(...cell, box, rect);
      return pointAt(box,col,row);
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
      const {pointer, target, rect, capture} = drag;
      drag = null;
      placement.active = null;
      if (capture.hasPointerCapture(pointer)) capture.releasePointerCapture(pointer);
      if (!target) return false;
      suppressClick = true;
      grid.hidden = true;
      delete grid.dataset.dragging;
      delete element.dataset.moving;
      if (commit) save(target);
      position(saved, geometry(), rect);
      return true;
    }

    surface.addEventListener("pointerdown", event => {
      if (event.button !== 0 || !event.isPrimary || placement.active) return;
      if (ignore && event.target.closest(ignore)) return;
      // Keep a simple click on its original button, even with a nested label.
      const capture = grip.contains(event.target) ? grip : event.target.closest("button") || surface;
      placement.active = element;
      drag = {pointer: event.pointerId, capture, x: event.clientX, y: event.clientY, rect: element.getBoundingClientRect(), box: geometry()};
      capture.setPointerCapture(event.pointerId);
    });
    if (surface !== grip) {
      surface.addEventListener("pointerdown", () => { suppressClick = false; }, true);
      const cancelCommand = event => {
        if (!suppressClick || !event.detail) return;
        event.preventDefault();
        event.stopImmediatePropagation();
      };
      surface.addEventListener("click", cancelCommand, true);
      surface.addEventListener("dblclick", cancelCommand, true);
    }
    surface.addEventListener("pointermove", event => {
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
      const cell = nearestCell(box,left,top);
      drawGrid(grid,box);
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
    surface.addEventListener("pointerup", event => { if (event.pointerId === drag?.pointer) finish(true); });
    for (const type of ["pointercancel", "lostpointercapture"]) {
      surface.addEventListener(type, event => { if (event.pointerId === drag?.pointer && (type === "pointercancel" || event.target === drag.capture)) finish(false); });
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
        const [col,row] = nearestCell(box,rect.left,rect.top);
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

  window.MayatnikRhombZenLayout = {mount, mountFloating, edgeAxis};
})();
