// Square walks on the native, centred Serp lattice. Coordinates and frame
// numbers are integers. No canvas rotation or interpolated image transforms.
(() => {
  "use strict";

  // Clockwise perimeter starts at the top-left. Every corner belongs to
  // exactly one half-open side. A quarter turn is exactly 2*r positions.
  function perimeter(x, y, r) {
    if (y === -r) return x + r;
    if (x === r) return 3*r + y;
    if (y === r) return 5*r - x;
    return 7*r - y;
  }

  // A continuous square spiral. Consecutive turns meet along one grid edge,
  // including the transition from (r,-r) to (r+1,-r).
  function spiralSide(x, y, r) {
    if (x === r && y !== -r) return 0;
    if (y === r) return 1;
    if (x === -r) return 2;
    return 3;
  }

  function mount({group, board, size, one, start, release}) {
    const canvas = document.createElement("canvas");
    canvas.id = "romb-serp-squares";
    canvas.setAttribute("aria-label", "Вложенные квадраты Серпинского");
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    let mode = "", clockwise = false, inward = false, radius = 0;
    let levels = [], at = 1, last = 1, image;
    const choices = [];
    function command(parent, text, label, pressed, action) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = parent === group ? "gz-hx" : "gz-half gz-h" + parent.childElementCount;
      button.setAttribute("aria-label", label);
      const caption = document.createElement("span");
      caption.className = "gz-nm";
      caption.textContent = text;
      button.append(caption);
      choices.push(() => button.setAttribute("aria-pressed", String(pressed())));
      button.addEventListener("click", action);
      parent.append(button);
    }
    function pair() {
      const row = document.createElement("div");
      row.className = "gz-hx gz-pair gz-split";
      group.append(row);
      return row;
    }
    function sync() {
      for (const update of choices) update();
    }
    function close() {
      if (!mode) return;
      mode = "";
      observer.disconnect();
      canvas.remove();
      image = null;
      canvas.width = canvas.height = 0;
      release();
      sync();
    }
    function build(position = 1) {
      sync();
      if (!mode) return;
      radius = Number(size.value) - 1;
      // Half-sides 1, 3, 7, ... . Include an arbitrary final N exactly.
      levels = [];
      for (let inner = 0; inner < radius;) {
        const outer = Math.min(radius, 2 * inner + 1);
        levels.push({inner, outer});
        inner = outer;
      }
      if (inward) levels.reverse();
      let end = 0;
      for (const level of levels) {
        level.begin = end;
        end += 2 * level.outer;
        level.end = end;
      }
      last = 1 + (mode === "spiral" ? 4 * radius : mode === "turn" ? levels.length : end);
      if (!canvas.isConnected) {
        board.append(canvas);
        observer.observe(canvas, {box:"device-pixel-content-box"});
      }
      start(last, draw, Math.min(last, position));
    }

    // Geometry outside the active band stays in place. Each moving ring
    // advances one pixel per tick until its four sides reach their neighbours.
    function draw(frame) {
      at = frame;
      if (!image || !mode) return;
      const {width, height, data} = image;
      const cx = (width - (width % 2)) / 2;
      const cy = (height + (height % 2)) / 2 - 1;
      const left = width % 2 ? 0 : 1, bottom = height % 2 ? height : height - 1;
      const sign = clockwise ? 1 : -1;
      const step = at - 1;
      const band = mode === "sides" ? levels.find(item => step <= item.end) : null;
      const turnRadius = mode !== "turn" ? 0 : inward ? levels[step]?.outer ?? 0 : levels[step - 1]?.outer ?? 0;
      const progress = inward ? 4 * radius - step : step;
      const spiralRadius = Math.ceil(progress / 4);
      const visible = mode === "turn" ? turnRadius : mode === "spiral" && !inward ? spiralRadius : radius;
      const rotation = sign * (step % 4);
      const direction = inward ? -sign : sign;
      data.fill(0);
      for (let j = Math.max(0, cy-visible); j < Math.min(bottom, cy+visible+1); j++) {
        const y = j - cy;
        for (let i = Math.max(left, cx-visible); i < Math.min(width, cx+visible+1); i++) {
          const x = i - cx;
          const r = Math.max(Math.abs(x), Math.abs(y));
          let sx = x, sy = y, mark = false;
          if (mode === "spiral") {
            if (inward && r < spiralRadius) continue;
            if (r && r === spiralRadius) {
              const order = 4 * (r - 1) + spiralSide(x, y * direction, r) + 1;
              const first = inward && !step && x === r && y === -direction*r;
              if (!first && (inward ? order <= progress : order > progress)) continue;
              mark = at !== last && order === progress + (inward ? 1 : 0);
            }
            if (inward && progress % 4 === 0 && r === spiralRadius + 1 && at !== last) {
              mark = spiralSide(x, y * direction, r) === 0;
            }
          } else if (r && (mode === "turn" || (band && r > band.inner && r <= band.outer))) {
            const shift = band ? sign * Math.min(step - band.begin, 2 * r) : rotation * 2 * r;
            const p = (perimeter(x, y, r) - shift + 8*r) % (8*r);
            if (p < 2*r) { sx = p-r; sy = -r; mark = true; }
            else if (p < 4*r) { sx = r; sy = p-3*r; }
            else if (p < 6*r) { sx = 5*r-p; sy = r; }
            else { sx = -r; sy = 7*r-p; }
          }
          if ((sx + sy) & 1) continue;
          const bit = one(Math.abs(sx), Math.abs(sy));
          const offset = 4 * (j * width + i);
          data[offset] = bit ? mark ? 255 : 225 : 33;
          data[offset+1] = bit ? mark ? 196 : 242 : 98;
          data[offset+2] = bit ? mark ? 80 : 236 : 126;
          data[offset+3] = bit ? mark || !r ? 255 : 155 : 66;
        }
      }
      ctx.putImageData(image, 0, 0);
      ctx.fillStyle = "#ff00ff";
      if (left) ctx.fillRect(0, 0, 1, height);
      if (bottom < height) ctx.fillRect(0, bottom, width, 1);
    }
    const observer = new ResizeObserver(([entry]) => {
      if (!mode) return;
      const pixels = entry.devicePixelContentBoxSize?.[0];
      const width = pixels?.inlineSize ?? entry.contentRect.width * devicePixelRatio;
      const height = pixels?.blockSize ?? entry.contentRect.height * devicePixelRatio;
      if (!Number.isInteger(width) || !Number.isInteger(height) || !width || !height) return;
      canvas.width = width;
      canvas.height = height;
      image = ctx.createImageData(width, height);
      draw(at);
    });

    for (const [key, name, label] of [
      ["sides", "ход сторон", "Маятник · четыре стороны переходят на соседние стороны"],
      ["spiral", "спираль", "Построение по квадратной спирали"],
      ["turn", "поворот 90°", "Поворот на 90 градусов и переход на соседний уровень"]
    ]) command(group, name, label, () => mode === key, () => {
      if (mode === key) return close();
      mode = key;
      build();
    });
    const rotation = pair(), travel = pair();
    function direction(row, text, label, selected, change) {
      command(row, text, label, selected, () => {
        if (selected()) return;
        change();
        build(at);
      });
    }
    direction(rotation, "по час.", "По часовой стрелке", () => clockwise, () => { clockwise = true; });
    direction(rotation, "против", "Против часовой стрелки", () => !clockwise, () => { clockwise = false; });
    direction(travel, "наружу", "Из центра наружу", () => !inward, () => { inward = false; });
    direction(travel, "внутрь", "От внешних сторон к центру", () => inward, () => { inward = true; });
    size.addEventListener("change", () => { if (mode) build(); });
    sync();
    function open(params) {
      const requested = params.get("serp");
      if (!["sides", "spiral", "turn"].includes(requested)) return;
      mode = requested;
      clockwise = params.get("serpSpin") === "cw";
      inward = params.get("serpPath") === "in";
      const frame = Number(params.get("serpFrame"));
      build(Number.isSafeInteger(frame) && frame > 0 ? frame : 1);
      group.querySelector(':scope > .zgh-head[aria-expanded="false"]')?.click();
    }
    function link() {
      if (!mode) return "";
      return "?" + new URLSearchParams({serp:mode, serpSpin:clockwise ? "cw" : "ccw",
        serpPath:inward ? "in" : "out", serpFrame:at});
    }
    return {close, open, link, get active() { return !!mode; }};
  }

  window.RhombSerpSquares = {mount};
})();
