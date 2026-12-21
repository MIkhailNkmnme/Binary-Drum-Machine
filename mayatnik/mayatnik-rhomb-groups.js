(() => {
  "use strict";
  /* Group layout v0.822. */

  const layoutVersion = 3;
  // Черновик 2. Столбец, строка заголовка, раскрытие. Отрицательные
  // координаты отсчитываются от правого и нижнего краёв окна.
  const draftHome = new Map([
    ["paint", [0, 1, true]], ["edge", [1, 1, true]], ["manual", [2, 1, false]],
    ["thinning", [-6, 0, false]], ["horizontal", [-5, 0, true]],
    ["vertical", [-4, 0, true]], ["pendulum-route", [-3, 0, true]],
    ["size", [-2, 0, true]], ["assemblies", [-1, 0, true]],
    ["boundaries", [0, -1, false]], ["serp", [-4, -1, true]], ["view", [-3, -1, true]],
    ["animatrix", [-2, -1, true]], ["book", [-1, -1, false]],
    ["fractal", [-1, -2, false]], ["axis-search", [-1, -3, false]],
    ["simple-ink", [-1, -4, false]], ["pigment", [-1, -5, false]]
  ]);
  const canReorder = group => group.parentElement.matches(".romb-controls, .romb-hub-groups");

  // Flattened wrappers share the group's grid. Split controls move as a row,
  // never as individual halves. Popups and spatial grids keep their own order.
  const rowParents = ".romb-group-content,.romb-motion-options,.romb-pattern-modes," +
    ".romb-area-fill-tools,#romb-wave-controls,#romb-book-controls,#romb-phase-cycle-controls," +
    "#romb-assembly-center-options,.romb-pattern-palette,#romb-sound-panel";
  const pressed = ":is(button,summary,.gz-hx,.gz-half):is([aria-pressed=true],[aria-selected=true],.gz-on):not([hidden],:disabled)";
  const activeRows = ":is(" + rowParents + ") > :is(" + pressed +
    ",:is(.gz-pair,.romb-setting,details):has(> " + pressed + ")" +
    ",.romb-setting:has(> .gz-pair:not([hidden]) > " + pressed + "))";

  function mountRowOrder(group, content) {
    if (!document.documentElement.matches("html.romb-draft-two:not(.romb-hub-four,.romb-hub-scene)")) return;
    const selector = group.matches(".level-branch")
      ? ":scope > button:is([data-palette],[data-zero-palette])[aria-pressed=true]:not([hidden])"
      : activeRows;
    const active = new Set();
    const switchedOff = new Set();
    let displayed = new Set();
    let hovering = false;

    function applyOrder() {
      // Both lists meet at the same boundary. Untouched rows keep order 0.
      const ordered = new Set([...active, ...Array.from(switchedOff).reverse()]);
      for (const row of displayed) {
        if (!ordered.has(row)) row.style.removeProperty("order");
      }
      let order = -ordered.size;
      for (const row of ordered) {
        const value = String(order++);
        if (row.style.order !== value) row.style.order = value;
      }
      displayed = ordered;
    }

    function updateRows() {
      const next = new Set(content.querySelectorAll(selector));
      // A single selected parity can be aria-disabled to prevent deselecting
      // the last half. It is still pressed. Retain the row until both are off.
      for (const row of active) {
        if (next.has(row)) continue;
        active.delete(row);
        switchedOff.add(row);
      }
      for (const row of switchedOff) {
        if (next.has(row) || !content.contains(row)) switchedOff.delete(row);
      }
      for (const row of next) active.add(row);
      if (!hovering) applyOrder();
    }

    updateRows();
    group.addEventListener("pointerenter", event => {
      if (event.pointerType !== "touch") hovering = true;
    });
    group.addEventListener("pointerleave", event => {
      if (event.pointerType === "touch") return;
      hovering = false;
      applyOrder();
    });
    // Keep recording activation order during hover, but defer both directions
    // of movement until the pointer has left the header and the whole panel.
    new MutationObserver(records => {
      for (const {type, target, attributeName, oldValue, addedNodes, removedNodes} of records) {
        if (type === "childList") {
          if (![...addedNodes, ...removedNodes].some(node => node.nodeType === Node.ELEMENT_NODE)) continue;
        } else {
          if (target.getAttribute(attributeName) === oldValue) continue;
          if (attributeName === "class" && target.classList.contains("gz-on") === /(?:^|\s)gz-on(?:\s|$)/.test(oldValue || "")) continue;
        }
        updateRows();
        break;
      }
    }).observe(content, {subtree:true, childList:true, attributes:true, attributeOldValue:true,
      attributeFilter:["aria-pressed","aria-selected","disabled","hidden","class"]});
  }

  function mount(groups, key, {tabGrid = false, startCollapsed = false, reorderTabs = true, flowTabs = false} = {}) {
    const grid = tabGrid ? groups[0]?.parentElement : null;
    grid?.classList.add("romb-tab-grid");
    let stored;
    try { stored = JSON.parse(localStorage.getItem(key)); } catch { /* Optional preferences. */ }
    const byId = new Map(groups.map(group => [group.dataset.rombGroup, group]));
    const ids = name => new Set(Array.isArray(stored?.[name]) ? stored[name].filter(id => byId.has(id)) : []);
    const fullHeaders = document.documentElement.matches("html.romb-draft-two:not(.romb-hub-four,.romb-hub-scene)");
    const pinned = ids("pinned"), shut = ids("shut");
    const mini = fullHeaders ? new Set() : ids("mini");
    // Right-clicked groups stay visible even in the hover-only comparison view.
    const held = fullHeaders ? ids("held") : new Set();
    const savedOrder = ids("order");
    const order = [...new Set([...savedOrder, ...byId.keys()])];
    // The old order included the separate zoom group at the bottom of the page.
    if (stored && (stored.version || 0) < 2 && byId.has("zoom") && byId.has("view")) {
      order.splice(order.indexOf("zoom"), 1);
      order.splice(order.indexOf("view") + 1, 0, "zoom");
    }
    if (byId.has("boundaries") && byId.has("paint") && !savedOrder.has("boundaries")) {
      order.splice(order.indexOf("boundaries"), 1);
      order.splice(order.indexOf("paint") + 1, 0, "boundaries");
    }
    if (byId.has("thinning") && byId.has("view") && !savedOrder.has("thinning")) {
      order.splice(order.indexOf("thinning"), 1);
      order.splice(order.indexOf("view") + 1, 0, "thinning");
    }
    const draft = (key === "romb-groups-draft-two" || key === "romb-groups-salut") && tabGrid;
    // Сохранённые изменения владельца важнее начальной раскладки.
    if (!draft && !startCollapsed && stored?.version !== layoutVersion) {
      shut.clear();
      for (const id of byId.keys()) pinned.add(id);
    }
    for (const id of byId.keys()) {
      if (savedOrder.has(id)) continue;
      pinned.add(id);
      if (startCollapsed || (draft && !draftHome.get(id)?.[2])) shut.add(id);
    }
    let active = byId.has(stored?.active) ? stored.active : null;
    let dragged;

    function move(group, before) {
      // Keep the Zen return marker next to its control group.
      const home = group.previousSibling;
      const destination = before?.previousSibling;
      const isHome = node => node?.nodeType === Node.COMMENT_NODE && node.nodeValue === "romb-zen-home";
      const nodes = document.createDocumentFragment();
      if (isHome(home)) nodes.append(home);
      const parent = group.parentNode;
      nodes.append(group);
      parent.insertBefore(nodes, isHome(destination) ? destination : before ?? null);
    }

    for (const id of order) {
      const group = byId.get(id);
      if (canReorder(group) || (flowTabs && group.parentElement === grid)) move(group, null);
    }

    function save() {
      try {
        localStorage.setItem(key, JSON.stringify({
          version: layoutVersion, active, pinned: [...pinned], shut: [...shut], order,
          ...(fullHeaders ? {held: [...held]} : {mini: [...mini]})
        }));
      } catch { /* Optional preferences. */ }
    }

    // Search previews never enter the persisted layout.
    let preview = new Set();
    function sync() {
      for (const {id, group, view, body} of entries) {
        const open = tabGrid ? !shut.has(id) || preview.has(group) : id === active || (pinned.has(id) && !shut.has(id));
        if (!open && !body.hidden) {
          for (const picker of body.querySelectorAll("details[open]")) picker.open = false;
          if (body.contains(document.activeElement)) view.head.focus({preventScroll: true});
        }
        body.hidden = !open;
        if (fullHeaders) {
          if (!open || !pinned.has(id)) held.delete(id);
          group.toggleAttribute("data-romb-held", held.has(id));
        }
        group.classList.toggle("romb-group-mini", mini.has(id));
        view.sync({open, mini: mini.has(id), pinned: pinned.has(id)});
      }
    }

    function update() {
      sync();
      save();
    }

    function toggle(entry, closeOnly = false) {
      const {id, body} = entry;
      if (preview.delete(entry.group) && shut.has(id)) {
        sync();
        return;
      }
      // В сравнении наведение даёт временный просмотр. Щелчок оставляет
      // всю панель открытой без изменения раскладки остальных групп.
      if (grid?.closest("#romb-board[data-romb-stack] .romb-draft-controls:not([data-romb-draft-flow])") &&
          matchMedia("(hover:hover)").matches) {
        if (closeOnly || held.has(id) || entry.group.hasAttribute("data-romb-stack-open")) {
          entry.group.removeAttribute("data-romb-stack-open");
        } else {
          for (const {group} of entries) group.removeAttribute("data-romb-stack-open");
          entry.group.setAttribute("data-romb-stack-open", "");
          if (!body.hidden) return;
        }
      }
      if (body.hidden && entry.group.dataset.rombExclusive === "true") {
        active = id;
        for (const other of entries) {
          if (other === entry) shut.delete(other.id); else shut.add(other.id);
        }
        update();
        entry.group.dispatchEvent(new CustomEvent("romb-group-open", {bubbles:true}));
        return;
      }
      if (tabGrid) {
        if (!shut.delete(id)) shut.add(id);
        update();
        return;
      }
      if (body.hidden) {
        active = id;
        shut.delete(id);
      } else {
        if (active === id) active = null;
        if (pinned.has(id)) shut.add(id);
      }
      update();
    }

    function pin(id) {
      if (pinned.has(id)) {
        pinned.delete(id);
        if (!tabGrid) shut.delete(id);
      } else {
        pinned.add(id);
        shut.delete(id);
      }
      update();
    }

    function moveToTab(entry, target) {
      const sibling = entry.group, group = target.group;
      const follows = Boolean(sibling.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING);
      move(sibling, follows ? group.nextElementSibling : group);
      order.splice(order.indexOf(entry.id), 1);
      order.splice(order.indexOf(target.id) + Number(follows), 0, entry.id);
      update();
    }

    const entries = groups.map(group => {
      const id = group.dataset.rombGroup;
      const heading = group.querySelector(":scope > .romb-group-title");
      const view = ZerkGroupHeader.create({
        title: heading.textContent,
        icon: heading.dataset.icon,
        dualPins: true,
        onToggle: () => toggle(entry),
        onPin: () => pin(id)
      });
      const body = document.createElement("div");
      const content = document.createElement("div");
      body.className = "romb-group-panel";
      body.id = key + "-" + id;
      body.hidden = true;
      content.className = "romb-group-content";
      heading.remove();
      content.append(...group.childNodes);
      body.append(content);
      group.append(view.head, body);
      mountRowOrder(group, content);
      group.classList.add("romb-foldable");
      if (key === "romb-groups-draft-two") {
        const name = heading.textContent.trim().toLowerCase();
        const aliases = {pigment:"крас.", "simple-ink":"чб", paint:"раск.", "axis-search":"оси", "pendulum-route":"ход"};
        view.head.querySelector(".zgh-title").dataset.edgeLabel = aliases[id] ?? (name.length <= 4 ? name : name.slice(0,4) + ".");
      }
      view.head.setAttribute("aria-controls", body.id);
      view.head.title = group.getAttribute("aria-label") || heading.textContent;
      view.head.setAttribute("aria-label", view.head.title);
      const entry = {id, group, view, body};
      if (tabGrid) view.head.setAttribute("aria-keyshortcuts", "Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown");

      view.head.addEventListener("contextmenu", event => {
        if (!fullHeaders && event.target.closest(".zgh-pin")) return;
        event.preventDefault();
        if (fullHeaders) {
          pinned.add(id);
          shut.delete(id);
          held.add(id);
          group.removeAttribute("data-romb-stack-open");
        } else if (!mini.delete(id)) mini.add(id);
        update();
      });
      group.addEventListener("keydown", event => {
        if (event.key !== "Escape" || event.defaultPrevented || body.hidden ||
            event.target.closest(".romb-route-picker[open]")) return;
        event.preventDefault();
        toggle(entry, true);
        view.head.focus({preventScroll: true});
      });
      if (tabGrid) return entry;
      view.head.draggable = true;
      view.head.addEventListener("dragstart", event => {
        if (!canReorder(group) || event.target.closest(".zgh-pin")) {
          event.preventDefault();
          return;
        }
        dragged = entry;
        event.dataTransfer.setData("text/plain", id);
        event.dataTransfer.effectAllowed = "move";
      });
      view.head.addEventListener("dragend", () => { dragged = null; });
      view.head.addEventListener("dragover", event => {
        if (dragged && dragged !== entry && dragged.group.parentNode === group.parentNode) {
          event.preventDefault();
          event.dataTransfer.dropEffect = "move";
        }
      });
      view.head.addEventListener("drop", event => {
        if (!dragged || dragged === entry || dragged.group.parentNode !== group.parentNode) return;
        event.preventDefault();
        moveToTab(dragged, entry);
        dragged = null;
      });
      return entry;
    });

    if (grid) {
      const byGroup = new Map(entries.map(entry => [entry.group, entry]));
      if (!flowTabs) mountPackedTabs(grid, byGroup, reorderTabs, draft, key === "romb-groups-draft-two");
      if (reorderTabs) bindTabReordering(grid, byGroup, moveToTab);
    }
    sync();
    if (draft && fullHeaders) return groups => {
      preview = groups;
      sync();
    };
  }

  // Rebuild from the saved anchors each time. A folded heading borrows
  // its inward neighbour without creating a permanent drag-and-drop link.
  function packEdges(items, columns, maxHeight, byGroup, rowPitch) {
    const sides = [new Map(), new Map()];
    for (const item of items) {
      const {group, manual, home} = item;
      if (!manual && !home) continue;
      const header = rowPitch || byGroup.get(group).view.head.offsetHeight;
      const y = manual ? Number(group.dataset.rombDraftTop) : home[1] * header;
      if (y < 0 || y > header) continue;
      const col = manual ? Number(group.dataset.rombDraftColumn) : home[0];
      const right = manual ? col >= columns / 2 : col < 0;
      const index = col < 0 ? columns + col : col;
      const side = sides[Number(right)];
      // Manually placed groups come first if two anchors coincide.
      if (!side.has(index)) side.set(index, {item, y});
    }
    for (const [side, direction] of [[sides[0],1], [sides[1],-1]]) {
      let previous, target, above;
      for (const [column, {item, y}] of [...side].sort(([a],[b])=>direction*(a-b))) {
        if (column !== previous + direction) {
          target = column;
          above = null;
        }
        previous = column;
        if (above && above.y + above.height + item.height <= maxHeight) {
          item.borrowed = true;
          item.stack[0].temporaryChild = true;
          above.stack.push(...item.stack);
          above.height += item.height;
        } else {
          item.target = target;
          target += direction;
          item.y = y;
          above = item;
        }
        const last = item.stack[item.stack.length-1];
        if (!byGroup.get(last.group).body.hidden) above = null;
      }
    }
  }

  function mountPackedTabs(grid, byGroup, reorderTabs, draft, autoEdges) {
    let layoutFrame = 0;
    function compact() {
      layoutFrame = 0;
      // Fieldsets may expose an unresolved repeat(...) here, not a list of tracks.
      // Derive the count from available pixels and set explicit tracks instead.
      const style = getComputedStyle(grid);
      const rowPitch = parseFloat(style.getPropertyValue("--romb-grid-row"));
      const trackWidth = parseFloat(style.getPropertyValue("--romb-grid-column")) || parseFloat(style.getPropertyValue("--gz-w")) || 120;
      const gap = parseFloat(style.columnGap) || 0;
      const desktop = grid.closest(".romb-draft-controls:not([data-romb-draft-flow])");
      const bounds = desktop?.getBoundingClientRect();
      const available = (bounds?.width ?? grid.clientWidth) - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0);
      const gridHeight = bounds?.height ?? grid.clientHeight;
      const axis = desktop && !gap && window.MayatnikRhombZenLayout?.edgeAxis?.(available,trackWidth);
      const columns = axis ? axis.count : Math.max(1, Math.floor((available + gap) / (trackWidth + gap)));
      grid.style.gridTemplateColumns = `repeat(${columns}, ${trackWidth}px)`;
      const useHome = draft && desktop && columns >= 8;
      const floating = desktop?.closest("[data-romb-stack],[data-manual-film]");
      const slots = Array.from({length:columns}, () => []);
      const title = desktop?.querySelector(":scope > .romb-draft-name");
      if (title) slots[0].push({top:0, end:Math.ceil(title.getBoundingClientRect().height)});
      const sideFocus = desktop?.closest("[data-side-focus]");
      if (sideFocus || (autoEdges && desktop)) {
        // Only columns beneath the caption or a top tab need extra space.
        const box=grid.getBoundingClientRect();
        const pitch=columns>1 ? (available-trackWidth)/(columns-1) : trackWidth;
        const obstacles=[title?.querySelector(".romb-draft-caption"),
          ...document.querySelectorAll("#rhomb-pendulum .romb-top-tab, #romb-phase-tabs:not([hidden]), #romb-wave-tabs:not([hidden]), #romb-global-history"),
          ...(sideFocus?.querySelectorAll("#romb-side-source,.romb-side-scheme,.romb-side-map-panel") ?? [])];
        for (const node of obstacles) {
          const rect=node?.getBoundingClientRect();
          if (!rect?.width || rect.bottom<=box.top) continue;
          for (let i=0;i<columns;i++) {
            const x=box.left+(axis ? axis.start(i) : i*pitch);
            if (x+trackWidth>rect.left && x<rect.right) {
              const end=Math.ceil(rect.bottom-box.top+grid.scrollTop);
              const edge=node.dataset.tabEdge;
              const top=edge && edge!=="top" ? Math.max(0,Math.floor(rect.top-box.top+grid.scrollTop)) : 0;
              slots[i].push({top,end});
            }
          }
        }
        for (const slot of slots) slot.sort((a,b)=>a.top-b.top);
      }

      // Find the nearest start that fits the entire panel between occupied intervals.
      // The last interval is unbounded so crowded columns remain scrollable.
      function freeTop(column, desired, height) {
        let start = 0, best = Infinity;
        for (const slot of slots[column]) {
          if (start + height <= slot.top) {
            const top = Math.max(start, Math.min(desired, slot.top - height));
            if (Math.abs(top - desired) < Math.abs(best - desired)) best = top;
          }
          start = Math.max(start,slot.end);
        }
        const tail = Math.max(desired, start);
        return Math.abs(tail - desired) < Math.abs(best - desired) ? tail : best;
      }

      const visible = [];
      for (const group of byGroup.keys()) {
        if (group.parentElement !== grid) {
          group.style.removeProperty("grid-column");
          group.style.removeProperty("grid-row");
        }
      }
      for (const group of grid.children) {
        if (!byGroup.has(group) || group.hidden) continue;
        // Always pack from the single-row footprint. An edge tab can use a
        // spare row inward, but must never move its own anchor on the next pass.
        const head = byGroup.get(group).view.head;
        const extra = head.hasAttribute("data-edge-tall") && !head.hasAttribute("data-romb-hit") ? rowPitch : 0;
        const height = Math.ceil(group.getBoundingClientRect().height) - extra;
        if (!height) continue;
        const manual = !!desktop && group.classList.contains("romb-draft-positioned");
        const home = useHome && !manual && draftHome.get(group.dataset.rombGroup);
        visible.push({group, height, manual, home});
      }
      // A docked column occupies one interval. Its children keep their own
      // saved anchors for layouts where the upper group is hidden.
      const entries = new Map(visible.map(item => [item.group.dataset.rombGroup,item]));
      if (desktop) for (const item of visible) {
        const parent = entries.get(item.group.dataset.rombDraftUnder);
        if (parent && !parent.child) {
          parent.child = item;
          item.docked = true;
        }
      }
      const columnsToPlace = [], placed = new Set();
      for (const first of [...visible.filter(item => !item.docked), ...visible]) {
        if (placed.has(first)) continue;
        const stack = [];
        let height = 0;
        for (let item=first;item && !placed.has(item);item=item.child) {
          placed.add(item);
          stack.push(item);
          height+=item.height;
        }
        columnsToPlace.push({...first,stack,height});
      }
      const priority = item => item.manual ? 2 : item.home ? 1 : 0;
      columnsToPlace.sort((a,b)=>priority(b)-priority(a));
      if (autoEdges && useHome && !floating && !sideFocus && !desktop.hasAttribute("data-dragging")) {
        packEdges(columnsToPlace, columns, gridHeight, byGroup, rowPitch);
      }
      const placements = [];
      for (const {group, height, manual, home, stack, target, borrowed} of columnsToPlace) {
        if (borrowed) continue;
        let column = 0, top;
        if (manual || home) {
          const col = manual ? Number(group.dataset.rombDraftColumn) : home[0];
          column = target ?? (col < 0 ? columns + col : Math.min(columns - 1, col));
          const header = rowPitch || group.querySelector(".zgh-head").offsetHeight;
          const anchor = manual ? Number(group.dataset.rombDraftTop)
            : (home[1] < 0 ? gridHeight : 0) + home[1]*header;
          const up = stack.length===1 && (home ? home[1]<0 :
            (floating || anchor + height > gridHeight) && anchor > (gridHeight - header) / 2);
          group.toggleAttribute("data-romb-draft-open-up", up);
          const desired = stack.length>1 ? Math.min(anchor,Math.max(0,gridHeight-height)) : anchor;
          const start = Math.max(0, up ? anchor + header - height : desired);
          top = freeTop(column, start, height);
          // На низком экране занимаем ближайшую свободную колонку у того же края.
          if (home && top + height > gridHeight) {
            const step = col < 0 ? -1 : 1;
            for (let c=column+step; c>=0 && c<columns; c+=step) {
              const y = freeTop(c,start,height);
              if (y+height <= gridHeight) { column=c; top=y; break; }
            }
          }
        } else {
          group.removeAttribute("data-romb-draft-open-up");
          top = freeTop(0, 0, height);
          for (let next = 1; next < columns; next++) {
            const candidate = freeTop(next, 0, height);
            if (candidate < top) { column = next; top = candidate; }
          }
        }
        slots[column].push({top, end:top + height + gap});
        slots[column].sort((a, b) => a.top - b.top);
        placements.push({column, top, stack, height});
      }

      // Decide on the final cells, including displaced groups. A larger
      // triangle must not displace any later group from its own cell.
      const edgeGrid = autoEdges && axis && rowPitch && !grid.closest(".romb-hub-four,.romb-hub-scene");
      for (let {column, top, stack, height} of placements) {
        const first = stack[0].group;
        const upwards = first.hasAttribute("data-romb-draft-open-up");
        let extra = 0;
        if (edgeGrid && stack.length === 1 && !byGroup.get(first).view.head.hasAttribute("data-romb-hit") &&
            ((!upwards && top === 0) || (upwards && top + height === gridHeight))) {
          const y = upwards ? top - rowPitch : top + height;
          if (y >= 0 && y + rowPitch <= gridHeight && !slots[column].some(s => s.top < y + rowPitch && s.end > y)) {
            slots[column].push({top:y, end:y + rowPitch});
            extra = rowPitch;
            if (upwards) top = y;
          }
        }
        for (const item of stack) {
          if (item.group!==first) item.group.removeAttribute("data-romb-draft-open-up");
          item.group.toggleAttribute("data-romb-auto-under", !!item.temporaryChild);
          const head = byGroup.get(item.group).view.head;
          const h = item.height + extra;
          const headerTop = item.group.hasAttribute("data-romb-draft-open-up") ? top + h - rowPitch - extra : top;
          const edge = !edgeGrid ? "" : headerTop === 0 ? "top"
            : headerTop + rowPitch + extra === gridHeight ? "bottom"
            : column === 0 ? "left" : column === columns - 1 ? "right" : "";
          if (edge && head.dataset.gridEdge !== edge) head.dataset.gridEdge = edge;
          else if (!edge) delete head.dataset.gridEdge;
          head.toggleAttribute("data-edge-tall", !!extra);
          item.group.style.gridColumn = String(column + 1);
          // CSS grid lines use integer indices. Keep the fractional part of the
          // anchor separately so even a half-pixel centre survives placement.
          const line = Math.floor(top);
          item.group.style.gridRow = `${line + 1} / span ${h}`;
          if (axis) {
            item.group.style.setProperty("--romb-grid-dx", (axis.start(column)-column*trackWidth)+"px");
            item.group.style.setProperty("--romb-grid-dy", (top-line)+"px");
          }
          top+=h;
        }
      }
      if (!reorderTabs) grid.dispatchEvent(new Event("romb-tab-layout"));
    }
    function queueLayout() {
      if (!layoutFrame) layoutFrame = requestAnimationFrame(compact);
    }
    if (autoEdges) grid.addEventListener("romb-top-tabs-moved",queueLayout);
    const sizes = new ResizeObserver(queueLayout);
    sizes.observe(grid);
    for (const group of byGroup.keys()) sizes.observe(group);
    const changes = new MutationObserver(queueLayout);
    changes.observe(grid, {childList:true});
    if (autoEdges && grid.parentElement) changes.observe(grid.parentElement, {attributeFilter:["data-dragging"]});
    if (!reorderTabs) {
      for (const group of byGroup.keys()) changes.observe(group, {attributeFilter:["class","data-romb-draft-column","data-romb-draft-top","data-romb-draft-under","hidden"]});
    }
    queueLayout();
  }

  function bindTabReordering(grid, byGroup, moveToTab) {
    let drag = null, suppressClick = false;

    function cells() {
      return [...grid.children].flatMap(group => {
        const entry = byGroup.get(group);
        if (!entry || group.hidden) return [];
        const rect = group.getBoundingClientRect();
        return rect.width && rect.height ? [{entry, rect}] : [];
      });
    }

    function closestCell(x, y) {
      const bounds = grid.getBoundingClientRect();
      if (x < bounds.left || x >= bounds.right || y < bounds.top || y >= bounds.bottom) return null;
      const visible = cells();
      if (!visible.length) return null;
      let row = visible[0].rect.top;
      for (const {rect} of visible) if (rect.top <= y && rect.top > row) row = rect.top;
      let closest = null, distance = Infinity;
      for (const {entry, rect} of visible) {
        if (rect.top !== row) continue;
        const dx = Math.max(rect.left - x, 0, x - rect.right);
        if (dx < distance) {
          closest = entry;
          distance = dx;
        }
      }
      return closest;
    }

    function setTarget(target) {
      if (target === drag.entry) target = null;
      if (target === drag.target) return;
      drag.target?.group.classList.remove("romb-tab-drop-before", "romb-tab-drop-after");
      drag.target = target;
      if (target) {
        const follows = drag.entry.group.compareDocumentPosition(target.group) & Node.DOCUMENT_POSITION_FOLLOWING;
        target.group.classList.add(follows ? "romb-tab-drop-after" : "romb-tab-drop-before");
      }
    }

    function finish(commit) {
      const {entry, target, pointer, active} = drag;
      drag = null;
      if (!active) return;
      entry.group.classList.remove("romb-tab-dragging");
      target?.group.classList.remove("romb-tab-drop-before", "romb-tab-drop-after");
      if (grid.hasPointerCapture(pointer)) grid.releasePointerCapture(pointer);
      suppressClick = true;
      if (commit && target && entry.group.parentElement === grid && target.group.parentElement === grid) {
        moveToTab(entry, target);
      }
    }

    grid.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0 || drag) return;
      suppressClick = false;
      const head = event.target.closest(".zgh-head");
      const entry = byGroup.get(head?.parentElement);
      if (!entry || entry.group.parentElement !== grid || event.target.closest(".zgh-pin")) return;
      drag = {entry, pointer:event.pointerId, x:event.clientX, y:event.clientY, active:false, target:null};
    });
    window.addEventListener("pointermove", event => {
      if (event.pointerId !== drag?.pointer) return;
      if (!(event.buttons & 1) || drag.entry.group.parentElement !== grid) { finish(false); return; }
      if (!drag.active) {
        if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5) return;
        grid.setPointerCapture(event.pointerId);
        drag.active = true;
        drag.entry.group.classList.add("romb-tab-dragging");
      }
      setTarget(closestCell(event.clientX, event.clientY));
      event.preventDefault();
    }, {passive:false});
    window.addEventListener("pointerup", event => {
      if (event.pointerId !== drag?.pointer) return;
      if (drag.active) setTarget(closestCell(event.clientX, event.clientY));
      finish(true);
    });
    for (const type of ["pointercancel", "lostpointercapture"]) grid.addEventListener(type, event => {
      if (event.pointerId === drag?.pointer) finish(false);
    });
    grid.addEventListener("click", event => {
      if (!suppressClick || !event.detail) return;
      suppressClick = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);

    grid.addEventListener("keydown", event => {
      if (event.key === "Escape" && drag?.active) {
        finish(false);
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (!event.altKey || !event.target.matches(".zgh-head")) return;
      const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
      const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
      if (!dx && !dy) return;
      const entry = byGroup.get(event.target.parentElement);
      const visible = cells();
      const index = visible.findIndex(cell => cell.entry === entry);
      if (index < 0) return;
      event.preventDefault();
      let target = dx ? visible[index + dx] : null;
      if (dy) {
        const rect = visible[index].rect;
        let bestRow = Infinity, bestColumn = Infinity;
        for (const cell of visible) {
          const row = dy * (cell.rect.top - rect.top);
          const column = Math.abs(cell.rect.left - rect.left);
          if (row <= 0 || row > bestRow || (row === bestRow && column >= bestColumn)) continue;
          bestRow = row;
          bestColumn = column;
          target = cell;
        }
      }
      if (target) {
        moveToTab(entry, target.entry);
        entry.view.head.focus({preventScroll:true});
      }
    }, true);
  }

  window.MayatnikRhombGroups = {mount, mountRowOrder};
})();
