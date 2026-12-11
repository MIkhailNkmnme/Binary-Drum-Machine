/* Free placement of the four half-scale Rhomb Pendulum phases, v0.002. */
(() => {
  "use strict";

  function mount(root, change) {
    const viewport = root.querySelector(".romb-free-phase-scroll");
    const surface = viewport.firstElementChild;
    const canvas = surface.querySelector("canvas");
    const context = canvas.getContext("2d");
    const choices = [...root.querySelectorAll("[data-free-phase-choice]")];
    const coordinates = ["(0, 0)", "(1, 0)", "(0, 1)", "(1, 1)"];
    const handles = coordinates.map(label => {
      const handle = document.createElement("button");
      handle.className = "romb-free-phase-handle";
      handle.type = "button";
      handle.title = "Переместить фазу " + label;
      const name = document.createElement("span");
      name.textContent = label;
      handle.append(name);
      surface.append(handle);
      return handle;
    });
    const margin = 24, limit = 8192;
    const bound = value => Math.max(0, Math.min(limit, Math.round(value)));
    let positions = null, active = 0, snapshot, raster, pending = 0, drag;

    function select(index) {
      active = index;
      for (let i = 0; i < handles.length; i++) {
        const pressed = String(i === active);
        handles[i].setAttribute("aria-pressed", pressed);
        choices[i].setAttribute("aria-pressed", pressed);
      }
    }
    select(active);

    function render() {
      if (root.hidden || !snapshot) return;
      const {width, height, ratio, tiles, palette, highlights, mode, cellSize} = snapshot;
      if (!positions) {
        positions = handles.map((_, i) => [margin + (i % 2) * (width + margin),
          margin + Math.floor(i / 2) * (height + margin)]);
      }
      let right = 0, bottom = 0;
      for (let i = 0; i < positions.length; i++) {
        const [x, y] = positions[i];
        right = Math.max(right, x + width);
        bottom = Math.max(bottom, y + height);
        const handle = handles[i];
        handle.style.left = x * cellSize / ratio + "px";
        handle.style.top = y * cellSize / ratio + "px";
        handle.style.width = width * cellSize / ratio + "px";
        handle.style.height = height * cellSize / ratio + "px";
      }
      surface.style.width = (right + margin) * cellSize / ratio + "px";
      surface.style.height = (bottom + margin) * cellSize / ratio + "px";
      surface.style.setProperty("--romb-free-grid-size", 8 * cellSize / ratio + "px");

      // Paint only the visible part of the shared grid, even with far-apart phases.
      const viewWidth = Math.round(viewport.clientWidth * ratio);
      const viewHeight = Math.round(viewport.clientHeight * ratio);
      if (!viewWidth || !viewHeight) return;
      if (!raster || raster.image.width !== viewWidth || raster.image.height !== viewHeight) {
        canvas.width = viewWidth;
        canvas.height = viewHeight;
        canvas.style.width = viewWidth / ratio + "px";
        canvas.style.height = viewHeight / ratio + "px";
        const image = context.createImageData(viewWidth, viewHeight);
        raster = {image, words: new Uint32Array(image.data.buffer), cells: new Uint8Array(viewWidth * viewHeight)};
      }
      const originX = Math.round(viewport.scrollLeft * ratio), originY = Math.round(viewport.scrollTop * ratio);
      const {words, cells} = raster;
      words.fill(0);
      cells.fill(0);
      for (let i = 0; i < tiles.length; i++) {
        const x = positions[i][0] * cellSize, y = positions[i][1] * cellSize;
        const source = tiles[i];
        const left = Math.max(0, originX - x), top = Math.max(0, originY - y);
        const endX = Math.min(width * cellSize, originX + viewWidth - x);
        const endY = Math.min(height * cellSize, originY + viewHeight - y);
        for (let row = top; row < endY; row++) {
          const src = Math.floor(row / cellSize) * width;
          const dst = (y + row - originY) * viewWidth + x - originX;
          for (let col = left; col < endX; col++) {
            const sourceIndex = src + Math.floor(col / cellSize);
            const cell = source.freeCells[sourceIndex];
            if (!cell) continue;
            const at = dst + col;
            const covered = cells[at];
            if (!covered) {
              cells[at] = cell;
              words[at] = source.words[sourceIndex];
              continue;
            }
            // Low bits encode presence and value. Upper bits carry search marks.
            const a = (covered & 3) - 1, b = (cell & 3) - 1;
            const bit = mode === "and" ? (a & b) : (a ^ b);
            const marks = (covered | cell) & 12;
            cells[at] = (bit + 1) | marks;
            const outputBit = mode === "xnor" ? (bit ^ 1) : bit;
            words[at] = marks ? highlights[outputBit + (marks & 8 ? 2 : 0)] : palette[outputBit];
          }
        }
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
      viewport.scrollTo((left + x) * snapshot.cellSize / snapshot.ratio - viewport.clientWidth / 2,
        (top + y) * snapshot.cellSize / snapshot.ratio - viewport.clientHeight / 2);
      schedule();
    }

    function moveFromKey(event, index) {
      const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
      const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
      if ((!dx && !dy) || !positions || !snapshot) return;
      event.preventDefault();
      const [x, y] = positions[index];
      positions[index] = [bound(x + dx), bound(y + dy)];
      select(index);
      render();
      handles[index].scrollIntoView({block: "nearest", inline: "nearest"});
      change();
    }

    handles.forEach((handle, index) => {
      choices[index].addEventListener("click", () => {
        if (snapshot) showCell(index, snapshot.width / 2, snapshot.height / 2);
      });
      choices[index].addEventListener("keydown", event => moveFromKey(event, index));
      handle.addEventListener("keydown", event => moveFromKey(event, index));
      handle.addEventListener("focus", () => select(index));
      handle.addEventListener("pointerdown", event => {
        if (event.button !== 0 || !positions || drag) return;
        event.preventDefault();
        select(index);
        handle.focus({preventScroll: true});
        handle.setPointerCapture(event.pointerId);
        drag = {pointer: event.pointerId, index, start: positions[index], x: event.clientX, y: event.clientY,
          left: viewport.scrollLeft, top: viewport.scrollTop};
      });
      handle.addEventListener("pointermove", event => {
        if (!snapshot || drag?.pointer !== event.pointerId || drag.index !== index) return;
        const ratio = snapshot.ratio / snapshot.cellSize;
        positions[index] = [
          bound(drag.start[0] + (event.clientX - drag.x + viewport.scrollLeft - drag.left) * ratio),
          bound(drag.start[1] + (event.clientY - drag.y + viewport.scrollTop - drag.top) * ratio)
        ];
        schedule();
      });
      handle.addEventListener("lostpointercapture", event => {
        if (drag?.pointer !== event.pointerId || drag.index !== index) return;
        drag = null;
        change();
      });
    });
    viewport.addEventListener("scroll", schedule, {passive: true});

    // Positions use source pixels, independent of display magnification. Drop
    // only paint buffers when an offscreen block is suspended.
    function clear() {
      if (pending) cancelAnimationFrame(pending);
      pending = 0;
      const previousDrag = drag;
      drag = null;
      if (previousDrag && handles[previousDrag.index].hasPointerCapture(previousDrag.pointer)) {
        handles[previousDrag.index].releasePointerCapture(previousDrag.pointer);
      }
      snapshot = raster = null;
      canvas.width = canvas.height = 1;
    }

    return {
      paint(value) {
        const cellSize = value.cellSize ?? 1;
        if (!Number.isSafeInteger(cellSize) || cellSize < 1) {
          throw new RangeError("Размер пикселя фазы должен быть целым числом от 1.");
        }
        snapshot = {...value, cellSize};
        render();
      },
      showCell, clear,
      capture() { return positions?.map(point => [...point]) ?? null; },
      restore(value) {
        const valid = Array.isArray(value) && value.length === handles.length &&
          value.every(point => Array.isArray(point) && point.length === 2 && point.every(Number.isSafeInteger));
        positions = valid ? value.map(point => point.map(bound)) : null;
        clear();
      }
    };
  }

  window.MayatnikRhombFreePhases = {mount};
})();
