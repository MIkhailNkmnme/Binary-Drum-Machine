/* Shared placement editor for half-scale phases and mirrored sides, v0.007. */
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

  function snap(shape, position, targets, tolerance) {
    const moving = geometry(shape, position);
    let point, edge, bestPoint = tolerance, bestEdge = tolerance;
    const axisShift = [0,0], bestAxis = [tolerance,tolerance];
    for (const other of targets) {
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
    const shift = point ?? edge ?? axisShift;
    return position.map((coordinate,axis) => Math.round(coordinate + shift[axis]));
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
    button.addEventListener("click", action);
    parent.append(button);
    return button;
  }

  function movableDesk(desk, root) {
    let offset = [0,0], start;
    function place(x, y) {
      const box = desk.getBoundingClientRect(), area = root.getBoundingClientRect();
      const left = box.left - offset[0], top = box.top - offset[1];
      offset = [Math.max(area.left-left, Math.min(x, area.right-left-box.width)),
        Math.max(area.top-top, Math.min(y,area.bottom-top-box.height))];
      desk.style.translate = offset[0] + "px " + offset[1] + "px";
    }
    desk.addEventListener("pointerdown", e => {
      if (start || e.button !== 0 || e.target.closest("button")) return;
      start = {id:e.pointerId, x:e.clientX-offset[0], y:e.clientY-offset[1]};
      desk.setPointerCapture(e.pointerId);
    });
    desk.addEventListener("pointermove", e => {
      if (start?.id === e.pointerId) place(e.clientX-start.x,e.clientY-start.y);
    });
    desk.addEventListener("lostpointercapture", e => { if (e.pointerId === start?.id) start = null; });
    desk.addEventListener("dblclick", e => { if (!e.target.closest("button")) place(0,0); });
    return () => { if (!start && (offset[0] || offset[1])) place(...offset); };
  }

  function mount(root, change, options = {}) {
    const viewport = root.querySelector(".romb-free-phase-scroll");
    const surface = viewport.firstElementChild;
    const canvas = surface.querySelector("canvas");
    const context = canvas.getContext("2d");
    const desk = root.querySelector(".phase-desk");
    desk.replaceChildren();
    desk.style.translate = "";
    const constrainDesk = movableDesk(desk, root);
    const info = document.createElement("output"), tools = document.createElement("div");
    tools.className = "phase-tools";
    desk.append(info, tools);
    function group(name) {
      const el = document.createElement("div");
      el.setAttribute("role","group");
      el.setAttribute("aria-label",name);
      tools.append(el);
      return el;
    }
    const orientation = [0,0,0,0];
    const coordinates = options.labels ?? ["(0, 0)", "(1, 0)", "(0, 1)", "(1, 1)"];
    const sides = !!options.labels;
    const layers = group(sides ? "Ромб" : "Фаза"), flip = group("Фигура"), layout = group("Раскладка");
    const choices = coordinates.map((label,i) => {
      const b = diamond(layers, String(i+1), (sides ? "Показать ромб из " : "Выбрать и показать фазу ") + label, () => {
        if (snapshot) { hand = false; showCell(i, snapshot.width / 2, snapshot.height / 2); }
      });
      if (sides) b.style.setProperty("--side-color",options.colors[i]);
      b.dataset.freePhaseChoice = i;
      return b;
    });
    const transforms = [[2,"↕","Отразить сверху вниз"],[1,"↔","Отразить слева направо"],[3,"180°","Повернуть на 180°"]].map(([mask,symbol,title]) => {
      const b = diamond(flip,symbol,title,() => {
        if (!positions || !snapshot) return;
        remember();
        orientation[active] ^= mask;
        commit();
      });
      b.dataset.phaseTransform = mask;
      return b;
    });
    let magnet = true, together = false, hand = false;
    const undo = [], redo = [];
    const snapButton = diamond(flip,"⊙","Привязка к граням, вершинам, серединам и осям",() => {magnet = !magnet; select(active);});
    const grid = diamond(layout,"⊞",sides ? "Разложить ромбы парами" : "Разложить фазы сеткой 2×2",() => arrange(false));
    const back = diamond(layout,"↶","Отменить изменение раскладки",() => travel(undo,redo));
    const next = diamond(layout,"↷","Повторить изменение раскладки",() => travel(redo,undo));
    const stack = diamond(layout,"▣",sides ? "Совместить все ромбы с выбранным" : "Совместить все фазы с выбранной",() => arrange(true));
    const row = document.createElement("div");
    row.className = "phase-diamonds";
    desk.append(row);
    function mode(symbol,title,caption,action) {
      const label = document.createElement("label");
      row.append(label);
      const b = diamond(label,symbol,title,action);
      label.append(caption);
      return b;
    }
    const all = mode("⧉",sides ? "Двигать все достройки вместе" : "Двигать четыре фазы вместе","Вместе",() => {together = !together; hand = false; select(active);});
    const panButton = mode("✥","Двигать поле за любую область","Поле",() => {hand = !hand; select(active);});
    const center = mode("⌖","Показать центр всей раскладки","Центр",() => centre());
    const arrows = document.createElement("div");
    arrows.className = "phase-arrows";
    row.append(arrows);
    const stepButtons = [["←",-1,0],["↑",0,-1],["↓",0,1],["→",1,0]];
    for (const [symbol,x,y] of stepButtons) diamond(arrows,symbol,"На одну клетку " + symbol,() => nudge(active,x,y));
    for (const [name,b] of Object.entries({grid,back,next,stack,all,pan:panButton,center,snap:snapButton})) b.dataset.phaseAction = name;
    const handles = coordinates.map((label,i) => {
      const handle = document.createElement("button");
      handle.className = "romb-free-phase-handle";
      handle.type = "button";
      handle.title = (sides ? "Переместить ромб из " : "Переместить фазу ") + label;
      const name = document.createElement("span");
      if (sides) {
        handle.style.setProperty("--side-color",options.colors[i]);
        handle.setAttribute("aria-label", handle.title);
        handle.innerHTML = '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polygon points="50,0 100,50 50,100 0,50" vector-effect="non-scaling-stroke"/></svg>';
      }
      name.textContent = sides ? String(i+1) : label;
      handle.append(name);
      surface.append(handle);
      return handle;
    });
    const margin = 24, camera = [0,0];
    let pan = null, edgeFrame = 0;
    let positions = null, active = 0, snapshot, raster, pending = 0, drag;

    function select(index) {
      active = index;
      viewport.classList.toggle("move-together", together && !hand);
      viewport.classList.toggle("is-panning", hand);
      snapButton.setAttribute("aria-pressed",String(magnet));
      all.setAttribute("aria-pressed",String(together && !hand));
      panButton.setAttribute("aria-pressed",String(hand));
      back.disabled = !undo.length;
      next.disabled = !redo.length;
      for (const button of transforms) {
        const mask = Number(button.dataset.phaseTransform);
        button.setAttribute("aria-pressed", String((orientation[index] & mask) === mask));
      }
      for (let i = 0; i < handles.length; i++) {
        const pressed = String(i === active);
        handles[i].setAttribute("aria-pressed", pressed);
        choices[i].setAttribute("aria-pressed", pressed);
      }
    }
    select(active);

    function capture() {
      return positions?.map((p,i) => orientation[i] ? [...p,orientation[i]] : [...p]) ?? null;
    }
    function load(value) {
      positions = value?.map(point => point.slice(0,2)) ?? null;
      orientation.forEach((_,i) => { orientation[i] = value?.[i][2] ?? 0; });
    }
    function remember(before = capture()) {
      if (undo.length >= 80) undo.shift();
      undo.push(before);
      redo.length = 0;
    }
    function commit() {
      select(active);
      render();
      change();
    }
    function travel(from,to) {
      if (!from.length || !snapshot) return;
      to.push(capture());
      load(from.pop());
      centre();
      commit();
    }
    function centre() {
      if (!snapshot || !positions) return;
      const {width,height,ratio,cellSize} = snapshot;
      for (const [axis,size] of [viewport.clientWidth, viewport.clientHeight].entries()) {
        const values = positions.slice(0,snapshot.count).map(p => p[axis]);
        camera[axis] = Math.round((Math.min(...values)+Math.max(...values)+(axis ? height : width)-size*ratio/cellSize)/2);
      }
      schedule();
    }
    function arrange(overlap) {
      if (!snapshot || !positions) return;
      remember();
      positions = overlap ? positions.map(() => positions[active].slice()) : initialLayout(snapshot);
      centre();
      commit();
    }
    function initialLayout({width,height,ratio,cellSize}) {
      if (options.initialLayout) return options.initialLayout(width,height);
      const gap = Math.max(margin,Math.ceil(18 * ratio / cellSize));
      return handles.map((_,i) => [gap + (i%2)*(width+gap), gap + Math.floor(i/2)*(height+gap)]);
    }

    function render() {
      if (root.hidden || !snapshot) return;
      const {width, height, ratio, tiles, palette, highlights, mode, cellSize} = snapshot;
      if (!positions) positions = initialLayout(snapshot);
      constrainDesk();
      const [x,y] = positions[active];
      const line = "⠿  #" + (active+1) + (sides ? " из " : " ") + coordinates[active] + " · X " + x + "  Y " + y + " · " + width + " × " + height;
      if (info.textContent !== line) info.textContent = line;
      const zoom = cellSize / ratio;
      for (let i = 0; i < positions.length; i++) {
        const [x, y] = positions[i];
        const handle = handles[i];
        handle.style.left = (x - camera[0]) * zoom + "px";
        handle.style.top = (y - camera[1]) * zoom + "px";
        handle.style.width = width * cellSize / ratio + "px";
        handle.style.height = height * cellSize / ratio + "px";
      }
      surface.style.setProperty("--romb-free-grid-size", 8 * zoom + "px");
      surface.style.backgroundPosition = (-camera[0] % 8) * zoom + "px " + (-camera[1] % 8) * zoom + "px";

      // Paint only the visible part of the shared grid, even with far-apart phases.
      const viewWidth = Math.round(viewport.clientWidth * ratio);
      const viewHeight = Math.round(viewport.clientHeight * ratio);
      if (!viewWidth || !viewHeight) return;
      const originX = Math.round(camera[0] * cellSize), originY = Math.round(camera[1] * cellSize);
      if (snapshot.draw) {
        if (canvas.width !== viewWidth || canvas.height !== viewHeight) {
          canvas.width = viewWidth;
          canvas.height = viewHeight;
          canvas.style.width = viewWidth / ratio + "px";
          canvas.style.height = viewHeight / ratio + "px";
        }
        snapshot.draw(canvas, capture(), -originX, -originY);
        return;
      }
      if (!raster || raster.image.width !== viewWidth || raster.image.height !== viewHeight) {
        canvas.width = viewWidth;
        canvas.height = viewHeight;
        canvas.style.width = viewWidth / ratio + "px";
        canvas.style.height = viewHeight / ratio + "px";
        const image = context.createImageData(viewWidth, viewHeight);
        raster = {image, words:new Uint32Array(image.data.buffer), oneInks:new Uint32Array(viewWidth * viewHeight),
          cells:new Uint8Array(viewWidth * viewHeight)};
      }
      const {words, oneInks, cells} = raster;
      const inks = [words, oneInks], inputMask = [16, 32], overlap = 64;
      words.fill(0);
      cells.fill(0);
      for (let i = 0; i < tiles.length; i++) {
        const x = positions[i][0] * cellSize, y = positions[i][1] * cellSize;
        const source = tiles[i], flipX = orientation[i] & 1, flipY = orientation[i] & 2;
        const left = Math.max(0, originX - x), top = Math.max(0, originY - y);
        const endX = Math.min(width * cellSize, originX + viewWidth - x);
        const endY = Math.min(height * cellSize, originY + viewHeight - y);
        for (let row = top; row < endY; row++) {
          const sourceRow = Math.floor(row / cellSize);
          const src = (flipY ? height - 1 - sourceRow : sourceRow) * width;
          const dst = (y + row - originY) * viewWidth + x - originX;
          for (let col = left; col < endX; col++) {
            const sourceCol = Math.floor(col / cellSize);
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

    function showCell(index, x, y) {
      if (!positions || !snapshot) return;
      select(index);
      const [left, top] = positions[index];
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
      positions = positions.map(([x,y],i) => together || i === index ? [x+dx,y+dy] : [x,y]);
      select(index);
      render();
      const zoom = snapshot.cellSize / snapshot.ratio;
      for (const [axis, size] of [viewport.clientWidth, viewport.clientHeight].entries()) {
        const center = positions[index][axis] + (axis ? snapshot.height : snapshot.width) / 2;
        if (center < camera[axis] || center > camera[axis] + size / zoom) camera[axis] = center - size / (2 * zoom);
      }
      schedule();
      change();
    }

    handles.forEach((handle, index) => {

      choices[index].addEventListener("keydown", event => moveFromKey(event, index));
      handle.addEventListener("keydown", event => moveFromKey(event, index));
      handle.addEventListener("focus", () => select(index));
      handle.addEventListener("pointerdown", event => {
        if (event.button !== 0 || !positions || drag || hand || pan || !snapshot) return;
        event.preventDefault();
        select(index);
        handle.focus({preventScroll: true});
        handle.setPointerCapture(event.pointerId);
        const shapes = together || !magnet ? [] : snapshot.shape ? Array(snapshot.count).fill(snapshot.shape)
          : snapshot.tiles.map((tile,i) => outline(tile.freeCells, snapshot.width, snapshot.height)
            .map(([x,y]) => [orientation[i] & 1 ? snapshot.width - x : x, orientation[i] & 2 ? snapshot.height - y : y]));
        const targets = shapes.flatMap((shape,i) => i === index ? [] : [geometry(shape, positions[i])]);
        targets.push({axes:[0,0], edges:[], anchors:[]});
        drag = {pointer:event.pointerId, index, before:capture(), together, start:positions[index], x:event.clientX, y:event.clientY,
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
        const before = drag.before;
        drag = null;
        if (JSON.stringify(before) !== JSON.stringify(capture())) {
          remember(before);
          commit();
        }
      });
    });
    function moveDragged() {
      edgeFrame = 0;
      if (!drag || !snapshot) return;
      const box = viewport.getBoundingClientRect(), scale = snapshot.ratio / snapshot.cellSize;
      const scroll = (v, low, high) => v < low + 20 ? -6 : v > high - 20 ? 6 : 0;
      const dx = scroll(drag.pointerX, box.left, box.right), dy = scroll(drag.pointerY, box.top, box.bottom);
      camera[0] += dx * scale;
      camera[1] += dy * scale;
      const position = [drag.start[0] + (drag.pointerX-drag.x)*scale + camera[0]-drag.camera[0],
        drag.start[1] + (drag.pointerY-drag.y)*scale + camera[1]-drag.camera[1]];
      if (drag.together) {
        const [dx,dy] = position.map((v,i) => Math.round(v-drag.start[i]));
        positions = drag.before.map(([x,y]) => [x+dx,y+dy]);
      } else {
        positions[drag.index] = drag.shape ? snap(drag.shape, position, drag.targets, 6*scale) : position.map(Math.round);
      }
      schedule();
      if (dx || dy) edgeFrame = requestAnimationFrame(moveDragged);
    }
    viewport.addEventListener("pointerdown", event => {
      if (!snapshot || drag || pan || event.button !== 0) return;
      event.preventDefault();
      pan = {pointer:event.pointerId,x:event.clientX,y:event.clientY,start:camera.slice()};
      viewport.setPointerCapture(event.pointerId);
    });
    viewport.addEventListener("pointermove", event => {
      if (!snapshot || pan?.pointer !== event.pointerId) return;
      const scale = snapshot.ratio / snapshot.cellSize;
      camera[0] = pan.start[0] - (event.clientX-pan.x)*scale;
      camera[1] = pan.start[1] - (event.clientY-pan.y)*scale;
      schedule();
    });
    viewport.addEventListener("lostpointercapture", event => { if (pan?.pointer === event.pointerId) pan = null; });
    viewport.addEventListener("wheel", event => {
      if (event.ctrlKey || !snapshot) return;
      event.preventDefault();
      event.stopPropagation();
      const scale = snapshot.ratio / snapshot.cellSize * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1);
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
      if (previousDrag && handles[previousDrag.index].hasPointerCapture(previousDrag.pointer)) {
        handles[previousDrag.index].releasePointerCapture(previousDrag.pointer);
      }
      snapshot = raster = null;
      canvas.width = canvas.height = 1;
    }

    return {
      paint(value) {
        const cellSize = value.cellSize ?? 1;
        if (value.draw ? !Number.isFinite(cellSize) || cellSize <= 0 : !Number.isSafeInteger(cellSize) || cellSize < 1) {
          throw new RangeError("Размер пикселя фазы должен быть целым числом от 1.");
        }
        const resize = snapshot && snapshot.cellSize / snapshot.ratio !== cellSize / value.ratio;
        const count = value.count ?? handles.length;
        const reframe = sides && (!snapshot || snapshot.count !== count || resize ||
          snapshot.width !== value.width || snapshot.height !== value.height);
        snapshot = {...value, cellSize, count};
        if (reframe) {
          for (let i = 0; i < handles.length; i++) handles[i].hidden = choices[i].hidden = i >= count;
          if (active >= count) select(0);
          positions ??= initialLayout(snapshot);
          // At high magnification the gap between four diamonds can occupy the entire viewport.
          if (value.width * cellSize > viewport.clientWidth * value.ratio ||
              value.height * cellSize > viewport.clientHeight * value.ratio) {
            showCell(active, value.width / 2, value.height / 2);
          } else centre();
        } else if (resize && positions) showCell(active, value.width / 2, value.height / 2);
        render();
      },
      showCell, clear,
      capture,
      restore(value) {
        const valid = validPositions(value);
        undo.length = redo.length = 0;
        load(valid ? value : null);
        select(active);
        camera[0] = valid ? positions[active][0] - margin : 0;
        camera[1] = valid ? positions[active][1] - margin : 0;
        clear();
      }
    };
  }

  window.MayatnikRhombFreePhases = {mount, validPositions, diamond};
})();
