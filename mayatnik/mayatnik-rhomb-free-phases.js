/* Shared placement editor for half-scale phases and mirrored sides, v0.021. */
(() => {
  "use strict";

  // Convex boundary of the occupied cells, including diagonal edges of the phase.
  function outline(cells, width, height) {
    const points = [];
    for (let y = 0; y < height; y++) {
      let left = 0, right = width - 1;
      while (left < width && !cells[y * width + left]) left++;
      if (left === width) continue;
      while (right > left && !cells[y * width + right]) right--;
      for (const x of [left, right + 1]) points.push([x, y], [x, y + 1]);
    }
    if (!points.length) return [[0,0],[width,0],[width,height],[0,height]];
    points.sort((a,b) => a[0] - b[0] || a[1] - b[1]);
    function chain(list) {
      const hull = [];
      for (const p of list) {
        while (hull.length >= 2) {
          const a = hull.at(-2), b = hull.at(-1);
          if ((b[0]-a[0])*(p[1]-a[1]) > (b[1]-a[1])*(p[0]-a[0])) break;
          hull.pop();
        }
        hull.push(p);
      }
      hull.pop();
      return hull;
    }
    return [...chain(points), ...chain(points.reverse())];
  }

  function geometry(polygon, origin) {
    const vertices = polygon.map(([x,y]) => [x+origin[0], y+origin[1]]);
    const edges = vertices.map((a,i) => [a, vertices[(i+1)%vertices.length]]);
    const anchors = edges.flatMap(([a,b]) => [a, [(a[0]+b[0])/2,(a[1]+b[1])/2]]);
    const axes = [0,1].map(axis => {
      const values = vertices.map(p => p[axis]);
      return (Math.min(...values) + Math.max(...values)) / 2;
    });
    return {edges, anchors, axes};
  }

  function snap(shape, position, targets, tolerance, preferCenter = false) {
    const moving = geometry(shape, position);
    let center, point, edge, bestCenter = tolerance, bestPoint = tolerance, bestEdge = tolerance;
    const axisShift = [0,0], bestAxis = [tolerance,tolerance];
    for (const other of targets) {
      if (preferCenter) {
        const shift = other.axes.map((value, axis) => value - moving.axes[axis]);
        const distance = Math.hypot(...shift);
        if (distance <= bestCenter) { center = shift; bestCenter = distance; }
      }
      for (const axis of [0,1]) {
        const d = other.axes[axis] - moving.axes[axis];
        if (Math.abs(d) <= bestAxis[axis]) { bestAxis[axis] = Math.abs(d); axisShift[axis] = d; }
      }
      for (const [x,y] of moving.anchors) {
        for (const [tx,ty] of other.anchors) {
          const d = Math.hypot(tx-x, ty-y);
          if (d <= bestPoint) { bestPoint = d; point = [tx-x,ty-y]; }
        }
        for (const [[ax,ay],[bx,by]] of other.edges) {
          const dx = bx-ax, dy = by-ay;
          const t = ((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy);
          if (!(t >= 0 && t <= 1)) continue;
          const sx = ax+t*dx-x, sy = ay+t*dy-y, d = Math.hypot(sx,sy);
          if (d <= bestEdge) { bestEdge = d; edge = [sx,sy]; }
        }
      }
    }
    const shift = center ?? point ?? edge ?? axisShift;
    return position.map((coordinate,axis) => Math.round(coordinate + shift[axis]));
  }

  function sideSnapMatch(shape, position, targets) {
    const moving = geometry(shape, position);
    const near = (a,b) => Math.abs(a - b) < 1e-6;
    const samePoint = (a,b) => near(a[0],b[0]) && near(a[1],b[1]);
    function projected(a, b, p) {
      const dx = b[0] - a[0], dy = b[1] - a[1];
      if (!near(dx * (p[1]-a[1]), dy * (p[0]-a[0]))) return NaN;
      return ((p[0]-a[0])*dx + (p[1]-a[1])*dy) / (dx*dx + dy*dy);
    }
    let match;
    function offer(index, priority, label) {
      if (!match || match.priority < priority) match = {index,priority,label};
    }
    for (const other of targets) {
      const {index} = other;
      const vertical = near(other.axes[0], moving.axes[0]), horizontal = near(other.axes[1], moving.axes[1]);
      if (vertical && horizontal) offer(index, 7, index < 0 ? "центр поля" : "центр к центру");
      else if (vertical || horizontal) offer(index, 1, vertical ? "вертикальная ось" : "горизонтальная ось");
      for (const [a,b] of other.edges) {
        if (moving.edges.some(([p,q]) => {
          const t = projected(a,b,p), u = projected(a,b,q);
          return Math.min(1,Math.max(t,u)) - Math.max(0,Math.min(t,u)) > 1e-6;
        })) offer(index, 6, "грань к грани");
        for (const [i,p] of moving.anchors.entries()) {
          const j = other.anchors.findIndex(q => samePoint(p,q));
          if (j >= 0) {
            if (i % 2 && j % 2) offer(index, 5, "середина к середине грани");
            else if (i % 2 || j % 2) offer(index, 4, "вершина к середине грани");
            else offer(index, 3, "вершина к вершине");
          } else {
            const t = projected(a,b,p);
            if (t > 0 && t < 1) offer(index, 2, i % 2 ? "середина на грани" : "вершина на грани");
          }
        }
      }
    }
    return match;
  }

  function validPositions(value) {
    return Array.isArray(value) && value.length === 4 && value.every(point => Array.isArray(point) &&
      (point.length === 2 || point.length === 3 && Number.isInteger(point[2]) && point[2] >= 0 && point[2] <= 3) &&
      Number.isSafeInteger(point[0]) && Number.isSafeInteger(point[1]));
  }


  function diamond(parent, symbol, title, action) {
    const button = document.createElement("button");
    button.className = "romb-view-mode phase-diamond" + (symbol.length > 2 ? " small" : "");
    button.type = "button";
    button.title = title;
    button.setAttribute("aria-label", title);
    button.innerHTML = '<svg viewBox="0 0 44 44" aria-hidden="true"><use href="#romb-view-frame"/><use class="romb-view-inner" href="#romb-view-frame-inner"/></svg>';
    button.append(symbol);
    if (action) button.addEventListener("click", action);
    parent.append(button);
    return button;
  }

  const sideMotionModes = [
    ["shift","Сдвиг"], ["cycle","Цикл"], ["back-and-forth","Туда-сюда"],
    ["bounce","Отскоки"], ["wrap","Перескоки"], ["stop","Стоп"]
  ];
  const defaultMotion = {mode:"shift", x:0, y:0, step:1, at:0};

  function sideMotionRuns(motion) {
    return !!motion && motion.mode !== "shift" && motion.mode !== "stop";
  }

  function sideMotionOffset(motion, at) {
    if (!sideMotionRuns(motion) || at <= motion.at) return [0,0];
    const {mode,x,y,step} = motion, elapsed = at - motion.at;
    if (mode === "bounce" || mode === "wrap") {
      const bounce = mode === "bounce";
      // Use the same reflection and wrap rules as the edges of the main field.
      return [x,y].map(distance => {
        const length = Math.abs(distance);
        if (!length) return 0;
        const period = bounce ? 2 * length : length + 1;
        const distanceTravelled = (elapsed % period) * step;
        return Math.sign(distance) * window.MayatnikEdgeFlow.mapColumn(distanceTravelled, length + 1, bounce);
      });
    }
    const length = Math.max(Math.abs(x), Math.abs(y));
    if (!length) return [0,0];
    const leg = Math.ceil(length / step);
    const phase = mode === "cycle" ? elapsed % (leg + 1)
      : window.MayatnikEdgeFlow.mapColumn(elapsed, leg + 1, true);
    const progress = Math.min(phase * step, length) / length;
    return [Math.sign(x) * Math.round(Math.abs(x) * progress), Math.sign(y) * Math.round(Math.abs(y) * progress)];
  }

  function sideMotionControls(parent, limit, apply, refresh) {
    const form = document.createElement("form");
    form.className = "romb-side-motion";
    form.setAttribute("aria-label", "Движение выбранного ромба в битовых ячейках");
    let mode = "shift";
    const picker = document.createElement("div"), modeLabel = document.createElement("span");
    picker.className = "romb-side-command-grid";
    picker.setAttribute("role", "group");
    picker.setAttribute("aria-label", "Режим движения");
    modeLabel.className = "romb-side-motion-mode";
    const symbols = ["→","⟳","↔","↶","⇥","■"];
    const buttons = sideMotionModes.map(([id,label],index) => diamond(picker,symbols[index],label,() => {
      mode = id;
      syncMode();
      refresh();
    }));
    form.append(picker,modeLabel);
    const lengths = document.createElement("div");
    lengths.className = "romb-side-motion-lengths";
    const inputs = [["ΔX","Смещение по X в битовых ячейках", -limit],
      ["ΔY","Смещение по Y в битовых ячейках", -limit],
      ["Шаг","Шаг за кадр в битовых ячейках", 1]].map(([title,name,min]) => {
      const label = document.createElement("label");
      label.textContent = title;
      const input = document.createElement("input");
      input.type = "number";
      input.min = min;
      input.max = limit;
      input.step = 1;
      input.required = true;
      input.setAttribute("aria-label", name);
      label.append(input);
      lengths.append(label);
      return input;
    });
    form.append(lengths);
    const run = diamond(form,"✓","Применить движение выбранного ромба");
    run.type = "submit";
    const status = document.createElement("output");
    status.setAttribute("aria-live", "polite");
    form.append(status);
    function syncMode() {
      const stopped = mode === "stop";
      inputs[0].disabled = inputs[1].disabled = stopped;
      inputs[2].disabled = stopped || mode === "shift";
      for (const [index,button] of buttons.entries()) {
        const [id,label] = sideMotionModes[index];
        button.setAttribute("aria-pressed", String(id === mode));
        if (id === mode) modeLabel.textContent = label;
      }
      status.textContent = "";
    }
    form.addEventListener("input", () => { status.textContent = ""; refresh(); });
    for (const type of ["pointerdown","keydown","wheel"])
      form.addEventListener(type, event => event.stopPropagation());
    form.addEventListener("submit", event => {
      event.preventDefault();
      const [x,y,step] = inputs.map(input => input.valueAsNumber);
      status.textContent = apply({mode,x,y,step:Number.isSafeInteger(step) && step > 0 ? step : 1}) ?? "";
    });
    parent.append(form);
    return {
      sync(motion = defaultMotion) {
        mode = motion.mode;
        inputs[0].value = motion.x;
        inputs[1].value = motion.y;
        inputs[2].value = motion.step;
        syncMode();
      }
    };
  }

  function movableDesk(desk, root, {grip = desk, key, anchor} = {}) {
    let offset = [0,0], start, saved;
    if (key) try {
      const value = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(value) && value.length === 2 && value.every(Number.isFinite)) saved = value;
    } catch { /* Optional preferences. */ }
    function place(x, y, relativeToField = false) {
      const box = desk.getBoundingClientRect(), area = root.getBoundingClientRect();
      if (!box.width || !area.width) return;
      const left = box.left - offset[0], top = box.top - offset[1];
      if (relativeToField) { x += area.left - left; y += area.top - top; }
      offset = [Math.max(area.left-left, Math.min(x, area.right-left-box.width)),
        Math.max(area.top-top, Math.min(y,area.bottom-top-box.height))];
      desk.style.transform = `translate(${offset[0]}px,${offset[1]}px)`;
    }
    function constrain() {
      if (start) return;
      if (saved) { place(...saved, true); return; }
      const group = anchor?.getBoundingClientRect();
      if (group?.width && group.height && desk.offsetWidth) {
        const area = root.getBoundingClientRect(), editor = desk.parentElement.getBoundingClientRect();
        const below = Math.max(editor.top + 8, group.bottom + 8);
        const above = group.top - desk.offsetHeight - 8;
        const top = below + desk.offsetHeight <= area.bottom || above < editor.top ? below : above;
        place(group.left + (group.width - desk.offsetWidth) / 2 - area.left, top - area.top, true);
      } else if (offset[0] || offset[1]) place(...offset);
    }
    function remember() {
      if (!key) return;
      const box = desk.getBoundingClientRect(), area = root.getBoundingClientRect();
      saved = [Math.round(box.left - area.left), Math.round(box.top - area.top)];
      try { localStorage.setItem(key, JSON.stringify(saved)); } catch { /* Optional preferences. */ }
    }
    function reset() {
      saved = null;
      if (key) try { localStorage.removeItem(key); } catch { /* Optional preferences. */ }
      place(0,0);
      constrain();
    }
    const onControl = event => {
      const control = event.target.closest("button, form, .zgh-head");
      return control && control !== grip;
    };
    desk.addEventListener("pointerdown", e => {
      if (start || e.button !== 0 || onControl(e)) return;
      start = {id:e.pointerId, x:e.clientX, y:e.clientY, offset, moved:false};
      desk.setPointerCapture(e.pointerId);
    });
    desk.addEventListener("pointermove", e => {
      if (start?.id !== e.pointerId) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (!start.moved && Math.hypot(dx,dy) < 4) return;
      start.moved = true;
      desk.setAttribute("data-moving", "");
      place(start.offset[0]+dx,start.offset[1]+dy);
    });
    function finish(event, save) {
      if (event.pointerId !== start?.id) return;
      const {moved, offset: before} = start;
      start = null;
      desk.removeAttribute("data-moving");
      if (!moved) return;
      if (save) remember();
      else place(...before);
      constrain();
    }
    desk.addEventListener("pointerup", event => finish(event,true));
    for (const type of ["pointercancel","lostpointercapture"]) {
      desk.addEventListener(type, event => finish(event,false));
    }
    desk.addEventListener("dblclick", e => { if (!onControl(e)) reset(); });
    if (grip !== desk) grip.addEventListener("keydown", event => {
      if (!event.altKey) return;
      const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
      const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
      if (event.key === "Home") reset();
      else if (dx || dy) {
        place(offset[0] + dx * 16, offset[1] + dy * 16);
        remember();
      }
      else return;
      event.preventDefault();
    });
    if (key) {
      const resize = new ResizeObserver(constrain);
      for (const element of [desk,root,anchor]) if (element) resize.observe(element);
    }
    return constrain;
  }

  function mount(root, change, options = {}) {
    const viewport = root.querySelector(".romb-free-phase-scroll");
    const surface = viewport.firstElementChild;
    const canvas = surface.querySelector("canvas");
    const context = canvas.getContext("2d");
    const desk = root.querySelector(".phase-desk");
    desk.replaceChildren();
    desk.style.transform = "";
    const menu = options.menu;
    const panel = root.querySelector(".romb-side-map-panel");
    const constrainDesk = panel
      ? movableDesk(panel, root.closest("#romb-board") ?? root, {
        grip:panel.querySelector(".romb-side-map-grip"), key:"romb-side-minimap-position",
        anchor:options.sourceControl
      })
      : movableDesk(desk, root);
    const info = document.createElement("output"), tools = menu ?? document.createElement("div");
    desk.append(info);
    const snapNote = panel && document.createElement("output");
    if (snapNote) {
      snapNote.className = "romb-side-snap-note";
      snapNote.hidden = true;
      desk.append(snapNote);
    }
    if (!menu) {
      tools.className = "phase-tools";
      desk.append(tools);
    }
    const coordinates = options.labels ?? ["(0, 0)", "(1, 0)", "(0, 1)", "(1, 1)"];
    const sides = !!options.labels;
    let sourceHandle, sourcePosition, sourceDrag, axes, routes, routeBounds, routeArrow, diagramOrder;
    let schemeButton, measureGuide, measureText;
    let schematic = false, previewIndex = null, followMotionFrame;
    let motions = coordinates.map(() => null);
    const motionLimit = sides ? window.MayatnikEdgeFlow.MAX_FRAME : 0;
    if (sides) {
      schemeButton = diamond(root,"Схема","Переключить схему расположения и движения",() => {
        schematic = !schematic;
        schemeButton.setAttribute("aria-pressed", String(schematic));
        root.toggleAttribute("data-side-schematic", schematic);
        commit();
      });
      schemeButton.classList.add("romb-side-scheme");
      schemeButton.setAttribute("aria-pressed", "false");
      sourceHandle = document.createElement("div");
      sourceHandle.tabIndex = 0;
      sourceHandle.setAttribute("role", "group");
      sourceHandle.id = "romb-side-origin-field";
      sourceHandle.className = "romb-side-source-handle";
      sourceHandle.setAttribute("aria-label", "Переместить исходное поле");
      sourceHandle.setAttribute("aria-keyshortcuts", "ArrowLeft ArrowUp ArrowRight ArrowDown");
      sourceHandle.setAttribute("touch-action", "none");
      sourceHandle.hidden = true;
      surface.prepend(sourceHandle);
      axes = document.createElement("div");
      axes.className = "romb-side-center-axes";
      axes.setAttribute("aria-hidden", "true");
      surface.append(axes);
      const svg = "http://www.w3.org/2000/svg";
      routes = document.createElementNS(svg, "svg");
      routes.classList.add("romb-side-motion-route");
      routes.setAttribute("aria-hidden", "true");
      routeBounds = document.createElementNS(svg, "path");
      routeBounds.setAttribute("class", "romb-side-motion-bounds");
      routeArrow = document.createElementNS(svg, "path");
      measureGuide = document.createElementNS(svg, "path");
      measureGuide.setAttribute("class", "romb-side-measure-guide");
      routes.append(measureGuide, routeBounds, routeArrow);
      surface.append(routes);
      diagramOrder = document.createElement("output");
      diagramOrder.className = "romb-side-diagram-order";
      desk.append(diagramOrder);
      measureText = document.createElement("div");
      measureText.className = "romb-side-measure-text";
      measureText.setAttribute("aria-label", "Размеры и расстояния между центрами ромбов");
      measureText.hidden = true;
      desk.append(measureText);
    }
    if (sides && !menu) tools.classList.add("romb-side-groups");
    function group(name, id, icon) {
      const el = document.createElement("div");
      el.setAttribute("role","group");
      el.setAttribute("aria-label",name);
      if (sides) {
        el.className = "romb-control-group romb-side-command-group";
        el.dataset.rombGroup = id;
        if (menu) {
          el.dataset.rombSideMenu = "";
          el.hidden = true;
        }
        const title = document.createElement("span");
        title.className = "romb-group-title";
        title.dataset.icon = icon;
        title.textContent = name;
        el.append(title);
      }
      tools.append(el);
      if (!sides) return el;
      const grid = document.createElement("div");
      grid.className = "romb-side-command-grid";
      el.append(grid);
      return grid;
    }
    const orientation = [0,0,0,0];
    const orientationMarks = [null, ["↔","отражён слева направо"], ["↕","отражён сверху вниз"], ["↻","повёрнут на 180°"]];
    const layers = !sides && group("Фаза","rhomb","◇");
    const flip = group("Фигура","shape","↕"), layout = group("Раскладка","arrangement","⊞");
    const motionGroup = sides && group("Сдвиги","side-motion","↔");
    if (motionGroup) motionGroup.classList.add("romb-side-motion-group");
    const motionControls = motionGroup && sideMotionControls(motionGroup,motionLimit,applyMotion,schedule);
    const choices = layers ? coordinates.map((label,i) => {
      const button = diamond(layers, String(i+1), "Выбрать и показать фазу " + label, () => focusTile(i));
      button.dataset.freePhaseChoice = i;
      return button;
    }) : [];
    const transforms = [
      [2,"↕","Отразить сверху вниз"],
      [1,"↔","Отразить слева направо"],
      [3,"180°","Повернуть на 180°"]
    ].map(([mask,symbol,title]) => {
      const button = diamond(flip,symbol,title,() => {
        if (!positions || !snapshot) return;
        remember();
        orientation[active] ^= mask;
        commit();
      });
      button.dataset.phaseTransform = mask;
      return button;
    });
    let magnet = true, together = false, hand = false;
    const undo = [], redo = [];
    const snapButton = diamond(flip,"⊙","Привязка к граням, вершинам, серединам и осям",() => {magnet = !magnet; select(active);});
    const grid = diamond(layout,"⊞",sides ? "Разложить ромбы парами" : "Разложить фазы сеткой 2×2",() => arrange(false));
    const back = diamond(layout,"↶","Отменить изменение раскладки",() => travel(undo,redo));
    const next = diamond(layout,"↷","Повторить изменение раскладки",() => travel(redo,undo));
    const stack = diamond(layout,"▣",sides ? "Совместить все ромбы с выбранным" : "Совместить все фазы с выбранной",() => arrange(true));
    const actions = {grid,back,next,stack,snap:snapButton};
    if (!sides) {
      const row = document.createElement("div");
      row.className = "phase-diamonds";
      desk.append(row);
      function mode(symbol,title,caption,action) {
        const label = document.createElement("label");
        row.append(label);
        const button = diamond(label,symbol,title,action);
        label.append(caption);
        return button;
      }
      actions.all = mode("⧉","Двигать четыре фазы вместе","Вместе",() => {together = !together; hand = false; select(active);});
      actions.pan = mode("✥","Двигать поле за любую область","Поле",() => {hand = !hand; select(active);});
      actions.center = mode("⌖","Показать все четыре фазы с отступами","Центр",() => centre());
      const arrows = document.createElement("div");
      arrows.className = "phase-arrows";
      row.append(arrows);
      const steps = [["←",-1,0,"Влево"],["↑",0,-1,"Вверх"],["↓",0,1,"Вниз"],["→",1,0,"Вправо"]];
      for (const [symbol,x,y,caption] of steps) diamond(arrows,symbol,caption + " на одну клетку",() => nudge(active,x,y));
    } else if (!menu) {
      window.MayatnikRhombGroups?.mount([...tools.children], "romb-side-editor-groups", {tabGrid:true, flowTabs:true});
    }
    for (const [name,button] of Object.entries(actions)) button.dataset.phaseAction = name;
    const sideLabels = [];
    const handles = coordinates.map((label,i) => {
      const handle = document.createElement("button");
      handle.className = "romb-free-phase-handle";
      handle.type = "button";
      handle.title = (sides ? "Переместить ромб из " : "Переместить фазу ") + label;
      const name = document.createElement("span");
      if (sides) {
        handle.style.setProperty("--side-color",options.colors[i]);
        handle.setAttribute("aria-label", handle.title);
        handle.dataset.sourceHalf = i % 2 ? "right" : "left";
        handle.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polygon class="romb-side-half-left" points="50,0 0,50 50,100"/>
          <polygon class="romb-side-half-right" points="50,0 100,50 50,100"/>
          <path class="romb-side-half-axis" d="M50 1v98" vector-effect="non-scaling-stroke"/>
          <polygon points="50,0 100,50 50,100 0,50" vector-effect="non-scaling-stroke"/>
        </svg>`;
        name.className = "romb-side-rhomb-number";
        name.setAttribute("aria-hidden", "true");
        name.style.setProperty("--side-color",options.colors[i]);
        name.textContent = String(i+1);
        name.hidden = true;
        sideLabels.push(name);
        surface.append(name);
      } else {
        name.textContent = label;
        handle.append(name);
      }
      surface.append(handle);
      return handle;
    });
    const margin = 24, camera = [0,0];
    // Phase positions are always source cells. Only the view can be reduced.
    let pixelsPerCell = 1, overview = false, lastWidth = 0, lastHeight = 0;
    let pan = null, edgeFrame = 0, zoomAnchor;
    let positions = null, active = 0, snapshot, raster, pending = 0, drag;

    function select(index) {
      if (index !== active) motionControls?.sync?.(motions[index] ?? defaultMotion);
      active = index;
      options.onSelect?.(index);
      viewport.classList.toggle("move-together", together && !hand);
      viewport.classList.toggle("is-panning", hand);
      snapButton.setAttribute("aria-pressed",String(magnet));
      actions.all?.setAttribute("aria-pressed",String(together && !hand));
      actions.pan?.setAttribute("aria-pressed",String(hand));
      back.disabled = !undo.length;
      next.disabled = !redo.length;
      for (const button of transforms) {
        const mask = Number(button.dataset.phaseTransform);
        button.setAttribute("aria-pressed", String((orientation[index] & mask) === mask));
      }
      for (let i = 0; i < handles.length; i++) {
        const pressed = String(i === active);
        handles[i].setAttribute("aria-pressed", pressed);
        choices[i]?.setAttribute("aria-pressed", pressed);
      }
    }
    select(active);
    motionControls?.sync?.();

    function positionAt(index, at = snapshot?.at ?? 0) {
      const [x,y] = positions[index];
      const [dx,dy] = sideMotionOffset(motions[index], at);
      return [x+dx,y+dy];
    }
    function baseAt(index, point) {
      const motion = motions[index], offsets = sideMotionOffset(motion, snapshot.at);
      const distances = sideMotionRuns(motion) ? [motion.x,motion.y] : [0,0];
      return point.map((value,axis) => between(value - offsets[axis],
        -motionLimit - Math.min(0,distances[axis]), motionLimit - Math.max(0,distances[axis])));
    }
    function shownPositions(at = snapshot?.at ?? 0, preview = false) {
      return sides && positions ? positions.map((_, index) => preview && index === drag?.index && drag.point
        ? drag.point : positionAt(index, at)) : positions;
    }
    function applyMotion({mode,x,y,step}) {
      if (!snapshot || !positions || active >= snapshot.count || drag) return;
      const origin = positionAt(active), stopped = mode === "stop";
      if (!stopped && !x && !y) return "Задайте ΔX или ΔY";
      const end = stopped ? origin : [origin[0]+x,origin[1]+y];
      if (end.some(value => Math.abs(value) > motionLimit)) return "Сдвиг выходит за пределы координат";
      remember();
      positions[active] = mode === "shift" ? end : origin;
      const next = {mode, x:stopped ? 0 : x, y:stopped ? 0 : y, step, at:snapshot.at};
      motions = motions.map((motion,index) => index === active ? next : motion);
      motionControls.sync(next);
      if (mode === "shift") keepMotionInView(active);
      commit();
    }
    function capture(points = positions) {
      return points?.map((p,i) => orientation[i] ? [...p,orientation[i]] : [...p]) ?? null;
    }
    function load(value) {
      positions = value?.map(point => point.slice(0,2)) ?? null;
      orientation.forEach((_,i) => { orientation[i] = value?.[i][2] ?? 0; });
    }
    function remember(before = capture(), source = sourcePosition) {
      if (undo.length >= 80) undo.shift();
      undo.push({positions:before, source, motions});
      redo.length = 0;
    }
    function commit() {
      select(active);
      render();
      change();
    }
    function travel(from,to) {
      if (!from.length || !snapshot) return;
      to.push({positions:capture(), source:sourcePosition, motions});
      const previous = from.pop();
      load(previous.positions);
      sourcePosition = previous.source;
      motions = previous.motions;
      motionControls?.sync?.(motions[active] ?? defaultMotion);
      centre();
      commit();
    }
    function fitPhases(recenter) {
      const w = viewport.clientWidth, h = viewport.clientHeight;
      if (!w || !h) return;
      const {width,height,ratio,cellSize} = snapshot;
      const xs = positions.map(p => p[0]), ys = positions.map(p => p[1]);
      const left = Math.min(...xs), right = Math.max(...xs) + width;
      const top = Math.min(...ys), bottom = Math.max(...ys) + height;
      const pad = Math.min(margin, w / 6, h / 6);
      const bar = parseFloat(root.closest("#romb-board")?.style.getPropertyValue("--romb-bottom-space")) || 42;
      const bottomPad = Math.max(pad, Math.min(h / 4, bar + 6));
      const fit = Math.min(cellSize, (w - 2 * pad) * ratio / (right - left),
        (h - pad - bottomPad) * ratio / (bottom - top));
      // Keep the pointer scale stable during a gesture. On release move only
      // the edges that would hide a phase, including its coordinate label.
      pixelsPerCell = recenter ? fit : Math.min(pixelsPerCell, fit);
      const cellsPerPx = ratio / pixelsPerCell;
      function place(axis, low, high, end) {
        const min = high - end * cellsPerPx, max = low - pad * cellsPerPx;
        camera[axis] = recenter ? (min + max) / 2 : Math.max(min, Math.min(camera[axis], max));
      }
      place(0, left, right, w - pad);
      place(1, top, bottom, h - bottomPad);
    }
    function sideAreas() {
      const {count,width,height,source} = snapshot;
      const areas = shownPositions(undefined,true).slice(0,count).map(([x,y]) => [x,y,x+width,y+height]);
      if (source && sourcePosition) {
        const [x,y] = sourcePosition;
        areas.push([x,y,x+source.width,y+source.height]);
      }
      return areas;
    }
    function sideLimits() {
      const box = viewport.getBoundingClientRect();
      const board = root.closest("#romb-board");
      const footer = parseFloat(board?.style.getPropertyValue("--romb-bottom-space")) || 42;
      const top = Math.max(0, -box.top);
      const bottom = Math.min(viewport.clientHeight, innerHeight - footer - box.top);
      if (bottom <= top) return null;
      const unit = snapshot.ratio / pixelsPerCell;
      return [top * unit, bottom * unit];
    }
    function between(value, a, b) {
      return Math.max(Math.min(a,b), Math.min(value,Math.max(a,b)));
    }
    function sideAxisCenter() {
      const unit = snapshot.ratio / pixelsPerCell;
      const offsetX = snapshot.width / 2, offsetY = snapshot.height / 2;
      // Keep the displayed guides on a cell centre that a diamond can reach.
      return [Math.round(camera[0] + viewport.clientWidth * unit / 2 - offsetX) + offsetX,
        Math.round(camera[1] + viewport.clientHeight * unit / 2 - offsetY) + offsetY];
    }
    function keepMotionInView(index) {
      const [left,top] = positionAt(index);
      const {width,height,ratio} = snapshot;
      const [first,last] = sideLimits() ?? [0, viewport.clientHeight * ratio / pixelsPerCell];
      const visibleWidth = viewport.clientWidth * ratio / pixelsPerCell;
      if (left + width <= camera[0] || left >= camera[0] + visibleWidth)
        camera[0] = left + (width - visibleWidth) / 2;
      if (top + height <= camera[1] + first || top >= camera[1] + last)
        camera[1] = top + (height - first - last) / 2;
    }
    function limitSideCamera() {
      const limits = sideLimits(), areas = sideAreas();
      if (!limits || !areas.length) return;
      const top = Math.min(...areas.map(area => area[1]));
      const bottom = Math.max(...areas.map(area => area[3]));
      camera[1] = between(camera[1], top - limits[0], bottom - limits[1]);
    }
    function limitSideObject(y, height) {
      const limits = sideLimits();
      if (!limits) return Math.round(y);
      const a = camera[1] + limits[0], b = camera[1] + limits[1] - height;
      const low = Math.ceil(Math.min(a,b)), high = Math.floor(Math.max(a,b));
      return low <= high ? between(Math.round(y),low,high) : Math.round((a+b)/2);
    }
    function wheelZone(clientX, clientY) {
      if (!sides || !snapshot || !positions) return "";
      const rect = viewport.getBoundingClientRect(), areas = sideAreas();
      if (!areas.length) return "";
      const zoom = pixelsPerCell / snapshot.ratio;
      const left = Math.min(...areas.map(area => area[0]));
      const right = Math.max(...areas.map(area => area[2]));
      const x = camera[0] + (clientX-rect.left)/zoom;
      const y = camera[1] + (clientY-rect.top)/zoom;
      const zone = x < left ? "left" : x >= right ? "right" :
        areas.some(([l,t,r,b]) => x >= l && x < r && y >= t && y < b) ? "inside" : "";
      viewport.style.setProperty("--romb-side-left-band", Math.max(0, Math.min(rect.width,(left-camera[0])*zoom)) + "px");
      viewport.style.setProperty("--romb-side-right-band", Math.max(0, Math.min(rect.width,rect.width-(right-camera[0])*zoom)) + "px");
      if (zone === "left" || zone === "right") viewport.dataset.scrollSide = zone;
      else delete viewport.dataset.scrollSide;
      return zone;
    }
    function centre() {
      if (!snapshot || !positions) return;
      if (!sides) {
        overview = true;
        fitPhases(true);
        schedule();
        return;
      }
      const {width,height,ratio,cellSize} = snapshot;
      const points = shownPositions();
      for (const [axis,size] of [viewport.clientWidth, viewport.clientHeight].entries()) {
        const values = points.slice(0,snapshot.count).map(p => p[axis]);
        const ends = values.map(value => value + (axis ? height : width));
        if (snapshot.source && sourcePosition) {
          values.push(sourcePosition[axis]);
          ends.push(sourcePosition[axis] + (axis ? snapshot.source.height : snapshot.source.width));
        }
        if (values.length) camera[axis] = Math.round((Math.min(...values)+Math.max(...ends)-size*ratio/cellSize)/2);
      }
      schedule();
    }
    function arrange(overlap) {
      if (!snapshot || !positions) return;
      remember();
      if (overlap && snapshot.source) {
        const [x,y] = positionAt(active), {source,width,height} = snapshot;
        const anchor = source.anchors[active] ?? [source.width / 2, source.height / 2];
        sourcePosition = [Math.round(x + width / 2 - anchor[0]), Math.round(y + height / 2 - anchor[1])];
      }
      const target = sides ? positionAt(active) : positions[active];
      const points = overlap ? positions.map(() => target.slice()) : initialLayout(snapshot);
      positions = sides ? points.map((point,index) => baseAt(index, point)) : points;
      centre();
      commit();
    }
    function initialLayout({width,height,ratio,cellSize}) {
      if (options.initialLayout) return options.initialLayout(width,height);
      const gap = Math.max(margin,Math.ceil(18 * ratio / cellSize));
      return handles.map((_,i) => [gap + (i%2)*(width+gap), gap + Math.floor(i/2)*(height+gap)]);
    }

    function placeSideLabels(centers, rx, ry, width, height) {
      const halfHeight = 7, gap = 4, occupied = [];
      for (const [i, label] of sideLabels.entries()) {
        const mark = orientationMarks[orientation[i]], halfWidth = mark ? 16 : 9;
        const caption = String(i+1) + (mark ? " " + mark[0] : "");
        if (label.textContent !== caption) label.textContent = caption;
        label.toggleAttribute("data-reflected", !!mark);
        const handleLabel = "Переместить ромб из " + coordinates[i] + (mark ? ", " + mark[1] : "");
        if (handles[i].getAttribute("aria-label") !== handleLabel) handles[i].setAttribute("aria-label", handleLabel);
        const center = centers[i];
        let spot;
        if (center && center.x + rx > 0 && center.x - rx < width && center.y + ry > 0 && center.y - ry < height) {
          const {x,y} = center;
          const edgeX = rx + halfWidth + gap, edgeY = ry + halfHeight + gap;
          const candidates = [[x,y-edgeY],[x+edgeX,y],[x-edgeX,y],[x,y+edgeY]];
          spot = candidates.find(([px,py]) => px >= halfWidth && px <= width - halfWidth &&
            py >= halfHeight && py <= height - halfHeight && !occupied.some(([a,b,otherHalfWidth]) =>
              Math.abs(a-px) < halfWidth + otherHalfWidth && Math.abs(b-py) < 2 * halfHeight) &&
            !centers.some(({x,y}) => {
              const dx = Math.max(0, Math.abs(px-x) - halfWidth - 2);
              const dy = Math.max(0, Math.abs(py-y) - halfHeight - 2);
              return dx / rx + dy / ry <= 1;
            }));
        }
        label.hidden = !spot;
        if (spot) {
          label.style.left = spot[0] + "px";
          label.style.top = spot[1] + "px";
          occupied.push([...spot,halfWidth]);
        }
      }
    }

    function paintSideMeasurements(points, zoom, originX, originY) {
      const {count,width,height,ratio} = snapshot;
      measureText.hidden = !schematic || active >= count;
      if (measureText.hidden) {
        if (measureGuide.hasAttribute("d")) measureGuide.removeAttribute("d");
        return;
      }
      const [baseX,baseY] = points[active];
      const center = ([x,y]) => [(x + width/2)*zoom - originX/ratio, (y + height/2)*zoom - originY/ratio];
      const [x,y] = center(points[active]), hx = width*zoom/2, hy = height*zoom/2;
      let path = "M" + (x-hx) + " " + y + "H" + (x+hx) + "M" + x + " " + (y-hy) + "V" + (y+hy);
      const lines = ["Ромб " + (active+1) + " · " + width + " × " + height + " кл."];
      const signed = value => value > 0 ? "+" + value : String(value);
      for (let i = 0; i < count; i++) {
        if (i === active) continue;
        const [otherX,otherY] = points[i];
        lines.push((active+1) + " → " + (i+1) + " · ΔX " + signed(otherX-baseX) + " · ΔY " + signed(otherY-baseY));
        if (previewIndex == null || previewIndex === active || previewIndex === i) {
          const [px,py] = center(points[i]);
          path += "M" + x + " " + y + "H" + px + "V" + py;
        }
      }
      const text = lines.join("\n");
      if (measureText.textContent !== text) measureText.textContent = text;
      if (measureGuide.getAttribute("d") !== path) measureGuide.setAttribute("d", path);
    }

    function paintMotionRoute(points, zoom, originX, originY) {
      const {at,count,width,height,ratio} = snapshot;
      const odd = at % 2 === 1;
      root.toggleAttribute("data-side-even", !odd);
      diagramOrder.hidden = !schematic || !count;
      if (schematic && count) {
        const order = "Порядок " + points.slice(0,count).map((_,i) => i+1).join(" → ") +
          (odd ? " · нечётный шаг" : " · чётный шаг");
        if (diagramOrder.textContent !== order) diagramOrder.textContent = order;
      }
      routes.style.display = schematic && count ? "" : "none";
      if (!schematic || !count) return;
      const index = previewIndex ?? active, motion = motions[index];
      let bounds = "", arrow = "";
      if (sideMotionRuns(motion) && index < count) {
        const center = ([x,y]) => [(x + width/2)*zoom - originX/ratio, (y + height/2)*zoom - originY/ratio];
        const [baseX,baseY] = positions[index], [x0,y0] = center(positions[index]);
        const [x1,y1] = center([baseX + motion.x, baseY + motion.y]);
        const independent = motion.mode === "bounce" || motion.mode === "wrap";
        bounds = independent && motion.x && motion.y ? `M${x0} ${y0}H${x1}V${y1}H${x0}Z` : `M${x0} ${y0}L${x1} ${y1}`;
        const [x,y] = center(points[index]);
        const [nextX,nextY] = center(positionAt(index,at+1));
        const length = Math.hypot(nextX-x,nextY-y);
        if (length && drag?.index !== index) {
          const dx = (nextX-x)/length, dy = (nextY-y)/length;
          const reach = Math.max(18,Math.min(52,length)), tipX = x + reach*dx, tipY = y + reach*dy;
          arrow = `M${x} ${y}L${tipX} ${tipY}m${-8*dx+4*dy} ${-8*dy-4*dx}l${8*dx-4*dy} ${8*dy+4*dx}l${-8*dx-4*dy} ${-8*dy+4*dx}`;
        }
        routes.style.color = options.colors[index];
      }
      routeBounds.setAttribute("d", bounds);
      routeArrow.setAttribute("d", arrow);
    }

    function render() {
      if (root.hidden || !snapshot) return;
      const {width, height, ratio, tiles, palette, highlights, mode} = snapshot;
      if (!positions) positions = initialLayout(snapshot);
      const w = viewport.clientWidth, h = viewport.clientHeight;
      if (!sides && !drag && !pan && (w !== lastWidth || h !== lastHeight)) {
        lastWidth = w;
        lastHeight = h;
        overview = true;
        fitPhases(true);
      }
      if (!w || !h) return;
      constrainDesk?.();
      const points = shownPositions(undefined,true);
      const [x,y] = points[active];
      const scaleLabel = pixelsPerCell < snapshot.cellSize ? " · обзор " + Math.round(100 * pixelsPerCell / snapshot.cellSize) + "%" : "";
      const position = "X " + x + "  Y " + y + " · " + width + " × " + height + scaleLabel;
      const badge = orientationMarks[orientation[active]];
      const line = sides ? (badge ? badge[0] + " · " : "") + position : "⠿  #" + (active+1) + " " + coordinates[active] + " · " + position;
      if (info.textContent !== line) info.textContent = line;
      const zoom = pixelsPerCell / ratio;
      if (sides) {
        if (snapshot.source) sourcePosition ??= [Math.round(camera[0] + w * .3 / zoom - snapshot.source.width / 2),
          Math.round(camera[1] + h * .5 / zoom - snapshot.source.height / 2)];
        if (!drag && !sourceDrag) {
          if (!pan && snapshot.at !== followMotionFrame && active < snapshot.count &&
              sideMotionRuns(motions[active])) keepMotionInView(active);
          limitSideCamera();
        }
        followMotionFrame = snapshot.at;
        const [axisX,axisY] = sideAxisCenter();
        root.style.setProperty("--romb-side-axis-x", (axisX - camera[0]) * zoom + "px");
        axes.style.setProperty("--romb-side-axis-y", (axisY - camera[1]) * zoom + "px");
        const match = drag?.match;
        const [dragX,dragY] = drag ? points[drag.index] : [];
        axes.toggleAttribute("data-snap-x", !!match && dragX + width / 2 === axisX);
        axes.toggleAttribute("data-snap-y", !!match && dragY + height / 2 === axisY);
        snapNote.hidden = !match;
        if (match) {
          const target = match.index < 0 ? "оси поля" : "ромб " + (match.index + 1);
          const text = "Ромб " + (drag.index + 1) + " ↔ " + target + " · " + match.label;
          if (snapNote.textContent !== text) snapNote.textContent = text;
        }
        for (const [index,handle] of handles.entries()) {
          handle.toggleAttribute("data-snap-source", !!match && index === drag.index);
          handle.toggleAttribute("data-snap-target", index === match?.index);
        }
      }
      const originX = Math.round(camera[0] * pixelsPerCell), originY = Math.round(camera[1] * pixelsPerCell);
      const centers = [];
      for (let i = 0; i < points.length; i++) {
        const [x, y] = points[i];
        const handle = handles[i];
        const left = (x * pixelsPerCell - originX) / ratio, top = (y * pixelsPerCell - originY) / ratio;
        handle.style.left = left + "px";
        handle.style.top = top + "px";
        handle.style.width = width * zoom + "px";
        handle.style.height = height * zoom + "px";
        if (sides && i < snapshot.count) centers.push({x:left+width*zoom/2, y:top+height*zoom/2});
      }
      if (sides) {
        placeSideLabels(centers, width*zoom/2, height*zoom/2, w, h);
        const showGrid = zoom >= 5;
        axes.toggleAttribute("data-bit-grid", showGrid);
        if (showGrid) {
          axes.style.backgroundSize = zoom + "px " + zoom + "px";
          axes.style.backgroundPosition = (-originX / ratio % zoom) + "px " + (-originY / ratio % zoom) + "px";
        }
        paintMotionRoute(points, zoom, originX, originY);
        paintSideMeasurements(points, zoom, originX, originY);
        if (options.onFieldView) {
          const rect = viewport.getBoundingClientRect(), areas = sideAreas();
          const occupied = areas.length ? {
            left:rect.left + Math.min(...areas.map(area => area[0])) * zoom - originX / ratio,
            top:rect.top + Math.min(...areas.map(area => area[1])) * zoom - originY / ratio,
            right:rect.left + Math.max(...areas.map(area => area[2])) * zoom - originX / ratio,
            bottom:rect.top + Math.max(...areas.map(area => area[3])) * zoom - originY / ratio
          } : {left:rect.left + w/2, right:rect.left + w/2, top:rect.top + h/2, bottom:rect.top + h/2};
          options.onFieldView(rect, occupied);
        }
      } else {
        const gridSize = 8 * zoom * Math.max(1, Math.ceil(4 / (8 * zoom)));
        surface.style.setProperty("--romb-free-grid-size", gridSize + "px");
        surface.style.backgroundPosition = (-originX / ratio % gridSize) + "px " + (-originY / ratio % gridSize) + "px";
      }

      // Paint only the visible part of the shared grid, even with far-apart phases.
      const viewWidth = Math.round(w * ratio), viewHeight = Math.round(h * ratio);
      if (!viewWidth || !viewHeight) return;
      if (snapshot.draw) {
        const {source} = snapshot;
        if (sourceHandle) sourceHandle.hidden = !source;
        if (canvas.width !== viewWidth || canvas.height !== viewHeight) {
          canvas.width = viewWidth;
          canvas.height = viewHeight;
          canvas.style.width = viewWidth / ratio + "px";
          canvas.style.height = viewHeight / ratio + "px";
        }
        let sourceOrigin;
        if (source) {
          const left = Math.round(sourcePosition[0] * pixelsPerCell - originX);
          const top = Math.round(sourcePosition[1] * pixelsPerCell - originY);
          sourceHandle.style.left = left / ratio + "px";
          sourceHandle.style.top = top / ratio + "px";
          sourceHandle.style.width = source.width * zoom + "px";
          sourceHandle.style.height = source.height * zoom + "px";
          sourceOrigin = {left,top,worldX:sourcePosition[0],worldY:sourcePosition[1]};
        }
        snapshot.draw(canvas, capture(points), -originX, -originY, sourceOrigin, schematic);
        return;
      }
      if (!raster || raster.image.width !== viewWidth || raster.image.height !== viewHeight) {
        canvas.width = viewWidth;
        canvas.height = viewHeight;
        canvas.style.width = viewWidth / ratio + "px";
        canvas.style.height = viewHeight / ratio + "px";
        const image = context.createImageData(viewWidth, viewHeight);
        raster = {image, words:new Uint32Array(image.data.buffer), oneInks:new Uint32Array(viewWidth * viewHeight),
          columns:new Float64Array(viewWidth), rows:new Float64Array(viewHeight),
          cells:new Uint8Array(viewWidth * viewHeight)};
      }
      const {words, oneInks, cells, columns, rows} = raster;
      // All phases sample the same world cell at each pixel centre, including
      // fractional zoom. Never allocate a bitmap the size of the whole layout.
      for (let col = 0; col < viewWidth; col++) columns[col] = Math.floor((originX + col + 0.5) / pixelsPerCell);
      for (let row = 0; row < viewHeight; row++) rows[row] = Math.floor((originY + row + 0.5) / pixelsPerCell);
      const inks = [words, oneInks], inputMask = [16, 32], overlap = 64;
      words.fill(0);
      cells.fill(0);
      for (let i = 0; i < tiles.length; i++) {
        const [x,y] = positions[i];
        const source = tiles[i], flipX = orientation[i] & 1, flipY = orientation[i] & 2;
        let left = 0, endX = viewWidth;
        while (left < endX && columns[left] < x) left++;
        while (endX > left && columns[endX-1] >= x + width) endX--;
        if (left === endX) continue;
        for (let row = 0; row < viewHeight; row++) {
          const sourceRow = rows[row] - y;
          if (sourceRow < 0) continue;
          if (sourceRow >= height) break;
          const src = (flipY ? height - 1 - sourceRow : sourceRow) * width;
          const dst = row * viewWidth;
          for (let col = left; col < endX; col++) {
            const sourceCol = columns[col] - x;
            const sourceIndex = src + (flipX ? width - 1 - sourceCol : sourceCol);
            const cell = source.freeCells[sourceIndex];
            const at = dst + col;
            const ink = source.words[sourceIndex];
            const covered = cells[at];
            if (!cell) {
              // A fill on an empty cell has a colour but contributes no bit.
              if (ink && !covered) words[at] = ink;
              continue;
            }
            // An explicitly matched empty position represents zero in a search.
            const bit = (cell & 3) === 2 ? 1 : 0;
            if (!covered) {
              words[at] = oneInks[at] = 0;
              cells[at] = (cell & 12) | (bit + 1) | inputMask[bit];
            } else {
              const previous = (covered & 3) - 1;
              const combined = mode === "and" ? previous & bit : previous ^ bit;
              cells[at] = ((covered | cell) & ~3) | (combined + 1) | overlap | inputMask[bit];
            }
            // Retain a locally painted colour for each possible result. A plain
            // or hidden sample cannot erase an overlapping painted sample.
            if (ink && (!inks[bit][at] || ink !== palette[bit])) inks[bit][at] = ink;
          }
        }
      }
      for (let at = 0; at < cells.length; at++) {
        const cell = cells[at];
        if (!cell) continue;
        let bit = (cell & 3) - 1;
        if (mode === "xnor" && (cell & overlap)) bit ^= 1;
        if (cell & 4) words[at] = highlights[bit + (cell & 8 ? 2 : 0)];
        else if (cell & inputMask[bit]) words[at] = inks[bit][at];
        else words[at] = words[at] || oneInks[at] ? palette[bit] : 0;
      }
      context.putImageData(raster.image, 0, 0);
    }

    function schedule() {
      if (pending) return;
      pending = requestAnimationFrame(() => { pending = 0; render(); });
    }
    const resizeObserver = !sides && new ResizeObserver(() => {
      if (!viewport.clientWidth || !viewport.clientHeight) lastWidth = lastHeight = 0;
      else if (snapshot && (viewport.clientWidth !== lastWidth || viewport.clientHeight !== lastHeight)) schedule();
    });

    function focusTile(index) {
      if (!snapshot || index >= snapshot.count) return;
      hand = false;
      if (overview) { select(index); schedule(); }
      else showCell(index, snapshot.width / 2, snapshot.height / 2);
    }

    function showCell(index, x, y) {
      if (!positions || !snapshot) return;
      select(index);
      overview = false;
      pixelsPerCell = snapshot.cellSize;
      const [left, top] = sides ? positionAt(index) : positions[index];
      if (orientation[index] & 1) x = snapshot.width - x;
      if (orientation[index] & 2) y = snapshot.height - y;
      camera[0] = left + x - viewport.clientWidth * snapshot.ratio / (2 * snapshot.cellSize);
      camera[1] = top + y - viewport.clientHeight * snapshot.ratio / (2 * snapshot.cellSize);
      schedule();
    }

    function moveFromKey(event, index) {
      const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
      const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
      if ((!dx && !dy) || !positions || !snapshot) return;
      event.preventDefault();
      event.stopPropagation();
      nudge(index, dx, dy);
    }
    function nudge(index, dx, dy) {
      if (!positions || !snapshot) return;
      remember();
      if (sides) {
        const [left,top] = positionAt(index);
        positions[index] = baseAt(index,[left + dx, dy ? limitSideObject(top + dy,snapshot.height) : top]);
      } else positions = positions.map(([x,y],i) => together || i === index ? [x+dx,y+dy] : [x,y]);
      select(index);
      const zoom = pixelsPerCell / snapshot.ratio;
      if (overview) fitPhases(false);
      else for (const [axis, size] of [viewport.clientWidth, viewport.clientHeight].entries()) {
        const point = sides ? positionAt(index) : positions[index];
        const center = point[axis] + (axis ? snapshot.height : snapshot.width) / 2;
        if (center < camera[axis] || center > camera[axis] + size / zoom) camera[axis] = center - size / (2 * zoom);
      }
      schedule();
      change();
    }

    handles.forEach((handle, index) => {
      if (sides) {
        const markHalf = event => {
          if (event.pointerType === "touch" || drag) return;
          const rect = handle.getBoundingClientRect();
          const half = event.clientX < rect.left + rect.width / 2 ? "left" : "right";
          if (handle.dataset.hoverHalf === half) return;
          handle.dataset.hoverHalf = half;
          options.onHover?.(index);
        };
        handle.addEventListener("pointerenter", markHalf);
        handle.addEventListener("pointermove", markHalf);
        for (const type of ["pointerleave","pointercancel","lostpointercapture"]) handle.addEventListener(type, () => {
          if (!handle.hasAttribute("data-hover-half")) return;
          delete handle.dataset.hoverHalf;
          options.onHover?.(null);
        });
      }

      choices[index]?.addEventListener("keydown", event => moveFromKey(event, index));
      handle.addEventListener("keydown", event => moveFromKey(event, index));
      handle.addEventListener("focus", () => select(index));
      handle.addEventListener("pointerdown", event => {
        if (event.button !== 0 || !positions || drag || sourceDrag || hand || pan || !snapshot) return;
        event.preventDefault();
        select(index);
        handle.focus({preventScroll: true});
        handle.setPointerCapture(event.pointerId);
        const shapes = together || !magnet ? [] : snapshot.shape ? Array(snapshot.count).fill(snapshot.shape)
          : snapshot.tiles.map((tile,i) => outline(tile.freeCells, snapshot.width, snapshot.height)
            .map(([x,y]) => [orientation[i] & 1 ? snapshot.width - x : x, orientation[i] & 2 ? snapshot.height - y : y]));
        const points = shownPositions();
        const targets = shapes.flatMap((shape,i) => i === index ? [] : [{...geometry(shape, points[i]), index:i}]);
        targets.push({axes:sides ? sideAxisCenter() : [0,0], edges:[], anchors:[], index:-1});
        drag = {pointer:event.pointerId, index, before:capture(), together, start:points[index], x:event.clientX, y:event.clientY,
          camera:camera.slice(), shape:shapes[index], targets};
      });
      handle.addEventListener("pointermove", event => {
        if (drag?.pointer !== event.pointerId || drag.index !== index) return;
        drag.pointerX = event.clientX;
        drag.pointerY = event.clientY;
        if (!edgeFrame) moveDragged();
      });
      handle.addEventListener("lostpointercapture", event => {
        if (drag?.pointer !== event.pointerId || drag.index !== index) return;
        const {before,point,start} = drag;
        if (sides && point && (point[0] !== start[0] || point[1] !== start[1]))
          positions[index] = baseAt(index,point);
        drag = null;
        if (JSON.stringify(before) !== JSON.stringify(capture())) {
          remember(before);
          if (overview) fitPhases(false);
          commit();
        } else if (sides) schedule();
      });
    });
    function moveDragged() {
      edgeFrame = 0;
      if (!drag || !snapshot) return;
      const box = viewport.getBoundingClientRect(), scale = snapshot.ratio / pixelsPerCell;
      const scroll = (v, low, high) => v < low + 20 ? -6 : v > high - 20 ? 6 : 0;
      const dx = scroll(drag.pointerX, box.left, box.right), dy = sides ? 0 : scroll(drag.pointerY, box.top, box.bottom);
      camera[0] += dx * scale;
      camera[1] += dy * scale;
      const position = [drag.start[0] + (drag.pointerX-drag.x)*scale + camera[0]-drag.camera[0],
        drag.start[1] + (drag.pointerY-drag.y)*scale + camera[1]-drag.camera[1]];
      if (drag.together) {
        const [dx,dy] = position.map((v,i) => Math.round(v-drag.start[i]));
        positions = drag.before.map(([x,y]) => [x+dx,y+dy]);
      } else {
        if (sides) {
          const fieldAxes = drag.targets.at(-1);
          fieldAxes.axes = sideAxisCenter();
          drag.targets = drag.targets.slice(0,-1).map(({index}) =>
            ({...geometry(drag.shape,positionAt(index)), index}));
          drag.targets.push(fieldAxes);
        }
        const point = drag.shape ? snap(drag.shape, position, drag.targets, 6*scale, sides) : position.map(Math.round);
        if (sides) {
          point[1] = limitSideObject(point[1], snapshot.height);
          const snapped = point.some((value,axis) => Math.abs(value - position[axis]) <= 6*scale);
          drag.match = drag.shape && snapped ? sideSnapMatch(drag.shape, point, drag.targets) : null;
          drag.point = point;
        } else positions[drag.index] = point;
      }
      schedule();
      if (dx || dy) edgeFrame = requestAnimationFrame(moveDragged);
    }
    if (sourceHandle) {
      sourceHandle.addEventListener("pointerdown", event => {
        if (event.button !== 0 || !snapshot?.source || !sourcePosition || drag || sourceDrag || hand || pan) return;
        event.preventDefault();
        event.stopPropagation();
        sourceHandle.focus({preventScroll:true});
        sourceHandle.setPointerCapture(event.pointerId);
        sourceDrag = {pointer:event.pointerId, x:event.clientX, y:event.clientY, before:sourcePosition};
      });
      sourceHandle.addEventListener("pointermove", event => {
        if (event.pointerId !== sourceDrag?.pointer || !snapshot?.source) return;
        const unit = snapshot.ratio / pixelsPerCell;
        sourcePosition = [sourceDrag.before[0] + Math.round((event.clientX-sourceDrag.x)*unit),
          limitSideObject(sourceDrag.before[1] + (event.clientY-sourceDrag.y)*unit, snapshot.source.height)];
        schedule();
      });
      sourceHandle.addEventListener("lostpointercapture", event => {
        if (event.pointerId !== sourceDrag?.pointer) return;
        const before = sourceDrag.before;
        sourceDrag = null;
        if (sourcePosition[0] !== before[0] || sourcePosition[1] !== before[1]) {
          remember(capture(), before);
          commit();
        }
      });
      sourceHandle.addEventListener("keydown", event => {
        const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
        const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
        if ((!dx && !dy) || !sourcePosition || !snapshot?.source) return;
        event.preventDefault();
        event.stopPropagation();
        remember();
        sourcePosition = [sourcePosition[0]+dx,limitSideObject(sourcePosition[1]+dy,snapshot.source.height)];
        commit();
      });
    }
    viewport.addEventListener("pointerdown", event => {
      if (!snapshot || drag || sourceDrag || pan || event.button !== 0) return;
      const action = sides && event.target.closest("[data-romb-field-action]");
      if (action?.dataset.rombFieldAction === "play") return;
      // The side zones can also pan when dragged. Keep an ordinary tap on the button.
      if (!action) event.preventDefault();
      pan = {pointer:event.pointerId, x:event.clientX, y:event.clientY, start:camera.slice(), action};
      (action || viewport).setPointerCapture(event.pointerId);
    });
    viewport.addEventListener("pointermove", event => {
      if (sides && event.pointerType !== "touch" && !pan) wheelZone(event.clientX, event.clientY);
      if (!snapshot || pan?.pointer !== event.pointerId) return;
      const dx = event.clientX-pan.x, dy = event.clientY-pan.y;
      if (pan.action && !pan.moved) {
        if (Math.hypot(dx,dy) <= 6) return;
        pan.moved = true;
        pan.action.setAttribute("data-field-action-dragged", "");
      }
      overview = false;
      const scale = snapshot.ratio / pixelsPerCell;
      camera[0] = pan.start[0] - dx*scale;
      camera[1] = pan.start[1] - dy*scale;
      schedule();
    });
    viewport.addEventListener("lostpointercapture", event => { if (pan?.pointer === event.pointerId) pan = null; });
    if (sides) viewport.addEventListener("pointerleave", () => { delete viewport.dataset.scrollSide; });
    viewport.addEventListener("wheel", event => {
      if (!snapshot) return;
      if (sides) {
        // Leave wheel events inside the frame for the main pixel zoom.
        if (wheelZone(event.clientX,event.clientY) === "inside") return;
      } else if (event.ctrlKey) return;
      event.preventDefault();
      event.stopPropagation();
      overview = false;
      const scale = snapshot.ratio / pixelsPerCell * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1);
      camera[0] += (event.deltaX || (event.shiftKey ? event.deltaY : 0)) * scale;
      camera[1] += (event.shiftKey ? 0 : event.deltaY) * scale;
      schedule();
    }, {passive:false});

    // Positions use source pixels, independent of display magnification. Drop
    // only paint buffers when an offscreen block is suspended.
    function clear() {
      if (pending) cancelAnimationFrame(pending);
      pending = 0;
      if (edgeFrame) cancelAnimationFrame(edgeFrame);
      edgeFrame = 0;
      const previousDrag = drag;
      drag = null;
      pan = null;
      if (sourceDrag) {
        const {pointer} = sourceDrag;
        sourceDrag = null;
        if (sourceHandle.hasPointerCapture(pointer)) sourceHandle.releasePointerCapture(pointer);
      }
      if (previousDrag && handles[previousDrag.index].hasPointerCapture(previousDrag.pointer)) {
        handles[previousDrag.index].releasePointerCapture(previousDrag.pointer);
      }
      snapshot = raster = null;
      previewIndex = null;
      followMotionFrame = undefined;
      for (const label of sideLabels) label.hidden = true;
      if (sides) {
        for (const handle of handles) delete handle.dataset.hoverHalf;
        sourceHandle.hidden = true;
        options.onHover?.(null);
      }
      zoomAnchor = null;
      if (resizeObserver) resizeObserver.disconnect();
      lastWidth = lastHeight = 0;
      canvas.width = canvas.height = 1;
    }

    return {
      paint(value) {
        const cellSize = value.cellSize ?? 1;
        if (value.draw ? !Number.isFinite(cellSize) || cellSize <= 0 : !Number.isSafeInteger(cellSize) || cellSize < 1) {
          throw new RangeError("Размер пикселя фазы должен быть целым числом от 1.");
        }
        const previousScale = snapshot && snapshot.cellSize / snapshot.ratio;
        const resize = snapshot && previousScale !== cellSize / value.ratio;
        const count = value.count ?? handles.length;
        const reframe = !snapshot || snapshot.count !== count || snapshot.ratio !== value.ratio ||
          snapshot.width !== value.width || snapshot.height !== value.height;
        if (!snapshot && resizeObserver) resizeObserver.observe(viewport);
        snapshot = {...value, cellSize, count};
        if (sides) pixelsPerCell = cellSize;
        if (sides && (reframe || resize)) {
          for (let i = 0; i < handles.length; i++) handles[i].hidden = i >= count;
          if (active >= count) select(0);
          positions ??= initialLayout(snapshot);
          // At high magnification the gap between four diamonds can occupy the entire viewport.
          if (zoomAnchor && !reframe) {
            const shift = 1 / previousScale - value.ratio / cellSize;
            camera[0] += zoomAnchor.x * shift;
            camera[1] += zoomAnchor.y * shift;
          } else if (count && (value.width * cellSize > viewport.clientWidth * value.ratio ||
              value.height * cellSize > viewport.clientHeight * value.ratio)) {
            showCell(active, value.width / 2, value.height / 2);
          } else centre();
        } else if (reframe) {
          lastWidth = lastHeight = 0;
        } else if (resize && positions) showCell(active, value.width / 2, value.height / 2);
        zoomAnchor = null;
        render();
      },
      anchorZoom(clientX, clientY) {
        const rect = viewport.getBoundingClientRect();
        zoomAnchor = {x:clientX - rect.left,y:clientY - rect.top};
      },
      highlightTile(index) {
        previewIndex = index;
        for (const [i, handle] of handles.entries()) handle.toggleAttribute("data-origin-preview", i === index);
      },
      showCell, focusTile, clear, wheelZone,
      capture,
      captureFrame(at) { return capture(shownPositions(at)); },
      captureSource() { return sourcePosition?.slice(); },
      captureMotions() { return motions.some(Boolean) ? motions : undefined; },
      get schematic() { return schematic; },
      restore(value, source, savedMotions, diagram = false) {
        const valid = validPositions(value);
        undo.length = redo.length = 0;
        load(valid ? value : null);
        if (sides) {
          motions = motions.map((_,index) => {
            const motion = savedMotions?.[index];
            if (!motion || !sideMotionModes.some(([mode]) => mode === motion.mode)) return null;
            const {mode,x,y,step,at} = motion;
            return [x,y,step,at].every(Number.isSafeInteger) && Math.max(Math.abs(x),Math.abs(y)) <= motionLimit &&
              step >= 1 && step <= motionLimit && at >= 0 ? {mode,x,y,step,at} : null;
          });
          schematic = diagram === true;
          root.toggleAttribute("data-side-schematic", schematic);
          schemeButton.setAttribute("aria-pressed", String(schematic));
          motionControls.sync(motions[active] ?? defaultMotion);
        }
        sourcePosition = Array.isArray(source) && source.length === 2 && source.every(Number.isSafeInteger)
          ? source.slice() : null;
        select(active);
        camera[0] = camera[1] = 0;
        clear();
      }
    };
  }

  window.MayatnikRhombFreePhases = {mount, validPositions, diamond};
})();
