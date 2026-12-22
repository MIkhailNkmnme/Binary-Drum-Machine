// Ромб-2 · независимый просмотр восьмибитных осей. Поле и часы сцены не меняем.
window.RhombAxisTree = (() => {
  "use strict";
  const W = 15, H = 8;
  const colors = ["#67e5d2", "#ff95bb", "#a69aff", "#8fdb76"];
  const gold = "#ffca71";
  const storageKey = "zerk.romb.axis-tree.1";
  const binary = id => id.toString(2).padStart(H, "0");
  const phaseAt = (x, y) => (x % 2) + 2 * (y % 2);
  function pyramid(axis) {
    const height = axis.length, width = 2 * height - 1;
    const val = new Int8Array(width * height).fill(-1);
    window.RhombSideFrames.seed({val, W:width}, axis, false, height-1, 0, 0, true);
    // Полное поле от (0,0), ось x = height-1. Крайний столбец не дублируем.
    const phases = colors.map((_, i) => {
      const dx = i % 2, dy = i >> 1;
      const w = Math.ceil((width - dx) / 2), h = Math.ceil((height - dy) / 2);
      const cells = new Int8Array(w * h);
      let count = 0, k = 0;
      for (let y = dy; y < height; y += 2) {
        for (let x = dx; x < width; x += 2) {
          const b = val[y * width + x];
          cells[k++] = b;
          if (b >= 0) count++;
        }
      }
      // Индекс нужен только для исходного дерева. Длинные оси храним как массивы.
      const key = height === H ? w + "x" + h + "/" + cells.join(",") : null;
      return {w, h, cells, count, key};
    });
    let total = 0;
    for (const p of phases) total += p.count;
    if (total !== height * height) throw Error("Нарушено число битов оси " + axis);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const p = phases[phaseAt(x,y)];
        if (p.cells[(y >> 1) * p.w + (x >> 1)] !== val[y * width + x])
          throw Error("Ошибка сборки оси " + axis + " в (" + x + ", " + y + ")");
      }
    }
    return {axis, val, phases, w:width, h:height};
  }

  const leaves = Array.from({length:256}, (_, id) => ({id, ...pyramid(binary(id))}));
  // Ключ содержит все клетки. Один лист может подходить сразу по двум номерам.
  const index = new Map();
  for (const leaf of leaves) leaf.phases.forEach(({key}, i) => {
    if (!index.has(key)) index.set(key, []);
    index.get(key).push({id:leaf.id, i});
  });
  function relatives(leaf, phase, any) {
    const matches = new Map();
    for (const {id,i} of index.get(leaf.phases[phase].key)) {
      if (id === leaf.id || (!any && i !== phase)) continue;
      if (!matches.has(id)) matches.set(id, []);
      matches.get(id).push(i);
    }
    return matches;
  }

  const dialog = document.createElement("dialog");
  dialog.id = "romb-axis-tree";
  dialog.setAttribute("aria-labelledby", "axis-tree-title");
  dialog.innerHTML = `
    <div class="at-bar">
      <strong id="axis-tree-title">Дерево 256 <span>· XOR</span></strong>
      <label>№ <input type="number" min="0" max="255" data-part="number" aria-label="Номер пирамиды"></label>
      <label>Ось <input data-part="axis" inputmode="numeric" maxlength="8" pattern="[01]{8}" aria-label="Восемь бит оси сверху вниз" spellcheck="false"></label>
      <button type="button" class="gz-hx" data-part="generations" aria-controls="at-generations" aria-expanded="false"><span></span></button>
      <a data-part="link" target="_blank" rel="noopener" title="Открыть эту ось и фазу по прямой ссылке">↗ Ссылка</a>
      <button type="button" class="gz-hx" data-part="close" autofocus aria-label="Закрыть дерево" title="Закрыть дерево (Esc)"><span>×</span></button>
    </div>
    <div id="at-generations" hidden>
      <div class="at-line">
        <b>Поколения · строка → ось</b>
        <label>Строка П0 <input type="number" data-part="row" min="1" max="8" value="8" required></label>
        <span data-part="limit"></span>
      </div>
      <div data-part="strip" role="group" aria-label="Поколения двух ветвей"></div>
      <div class="at-line at-steps">
        <button type="button" class="gz-hx" data-part="back" aria-label="Предыдущее поколение" title="Предыдущее поколение"><span>◀</span></button>
        <strong data-part="transition"></strong>
        <button type="button" class="gz-hx" data-part="forward" aria-label="Следующее поколение" title="Следующее поколение"><span>▶</span></button>
      </div>
      <div class="at-compare">
        <div data-part="left"></div>
        <div class="at-relations">
          <b>Связи фаз</b>
          <div data-part="matrix" role="group" aria-label="Фазы слева по строкам, справа по столбцам"></div>
          <p data-part="difference" aria-live="polite"></p>
        </div>
        <div data-part="right"></div>
      </div>
      <p class="at-help">Строки таблицы — фазы слева, столбцы — справа. Нажмите на пару. Знак = означает точное совпадение, число — сколько клеток различается, прочерк — разные размеры или пустая фаза. Золотом отмечены различия выбранной пары.</p>
    </div>
    <div class="at-desk">
      <section class="at-map">
        <div class="at-line"><b>0 ← Ветви → 1</b><span data-part="route"></span></div>
        <canvas data-part="tree" width="1024" height="304" role="img" aria-label="Дерево восьми битов с линиями к совпадающим листьям"></canvas>
        <div class="at-line"><span>№ 0–255 · по 16 в ряду</span><span><em>◆ выбор</em>　<b data-part="legend"></b></span></div>
        <div data-part="grid" role="group" aria-label="Пирамиды по номеру от 0 до 255"></div>
      </section>
      <section class="at-detail">
        <div class="at-pair">
          <div><b data-part="sourceName"></b><canvas data-part="source" aria-label="Исходная пирамида"></canvas></div>
          <button type="button" data-part="other" title="Перейти на эту ветвь с совпавшей фазой"><b data-part="targetName"></b><canvas data-part="target"></canvas></button>
        </div>
        <div class="at-line"><b>4 фазы</b><span>Число других пирамид</span></div>
        <div data-part="phases" role="group" aria-label="Фазы исходной пирамиды"></div>
        <div class="at-line at-filter"><span>Искать совпадения</span>
          <button type="button" class="gz-hx" data-part="mode" title="Искать среди всех четырёх фаз или только под тем же номером"><span></span></button>
        </div>
        <div class="at-line at-walk">
          <button type="button" class="gz-hx" data-part="prev" aria-label="Предыдущее совпадение" title="Предыдущее совпадение"><span>◀</span></button>
          <strong data-part="pair" aria-live="polite"></strong>
          <button type="button" class="gz-hx" data-part="next" aria-label="Следующее совпадение" title="Следующее совпадение"><span>▶</span></button>
        </div>
        <div data-part="list" role="group" aria-label="Ветви с такой же фазой"></div>
        <p data-part="stats"></p>
      </section>
    </div>
    <p class="at-help">Выберите фазу или клетку слева в паре. Номер в списке меняет правую пирамиду. Нажмите на неё, чтобы перейти на эту ветвь. В дереве нажатие меняет начало оси.</p>`;
  document.body.append(dialog);
  const get = name => dialog.querySelector('[data-part="' + name + '"]');
  const tree = get("tree"), grid = get("grid"), list = get("list");
  const axis = get("axis"), number = get("number");
  let selected, phase, any, matches, ids, other;
  const buttons = [], cards = [];
  const phaseNames = indices => indices.map(i => i + 1).join("/");
  const phaseLabel = i => "Ф" + (i + 1);
  function save() {
    const state = {axis:selected.axis, phase:phase + 1, any, other};
    if (!panel.hidden) state.gen = [firstRow, step, a+1, b+1].join(".");
    try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch {}
    const url = new URL("romb-2.html", location.href);
    url.searchParams.set("tree256", state.axis);
    url.searchParams.set("phase256", state.phase);
    if (other != null) url.searchParams.set("pair256", binary(other));
    if (!any) url.searchParams.set("same256", "1");
    if (state.gen) url.searchParams.set("gen256", state.gen);
    get("link").href = url.href;
  }

  // Холсты показывают целые клетки. Заполненный ноль имеет собственный фон.
  function draw(canvas, w, h, value, tint, size = 24) {
    canvas.width = w * size;
    canvas.height = h * size;
    const ctx = canvas.getContext("2d");
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 16px monospace";
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const b = value(y * w + x);
        if (b < 0) continue;
        const highlight = tint(x,y), ink = highlight || "#74879b";
        ctx.fillStyle = b ? ink : highlight ? ink + "38" : "#182533";
        ctx.fillRect(x * size, y * size, size - 1, size - 1);
        ctx.fillStyle = b ? "#08161e" : ink;
        ctx.fillText(b, (x + .5) * size, (y + .5) * size);
      }
    }
  }
  function showLeaf(canvas, leaf, parts) {
    draw(canvas, W, H, k => leaf.val[k], (x,y) => parts.includes(phaseAt(x,y)) ? colors[phase] : null);
  }
  for (const leaf of leaves) {
    const button = document.createElement("button");
    button.type = "button";
    const mini = document.createElement("canvas");
    mini.width = W; mini.height = H;
    const ctx = mini.getContext("2d");
    leaf.val.forEach((v,k) => {
      if (v < 0) return;
      ctx.fillStyle = v ? "#acf3ea" : "#284355";
      ctx.fillRect(k % W, Math.floor(k / W), 1, 1);
    });
    button.append(mini);
    button.onclick = () => select(leaf.id);
    button.onkeydown = event => {
      const step = {ArrowLeft:-1, ArrowRight:1, ArrowUp:-16, ArrowDown:16}[event.key];
      if (!step) return;
      event.preventDefault();
      const id = (leaf.id + step + 256) % 256;
      select(id);
      buttons[id].focus();
    };
    buttons.push(button);
    grid.append(button);
  }
  colors.forEach((color, i) => {
    const card = document.createElement("button");
    card.type = "button";
    card.style.setProperty("--ink", color);
    card.innerHTML = "<b></b><canvas></canvas>";
    card.onclick = () => select(selected.id, i);
    cards.push(card);
    get("phases").append(card);
  });

  // Бинарные префиксы слева направо. Центр узла — середина его интервала.
  const center = (depth, prefix) => (prefix + .5) * tree.width / 2 ** depth;
  const level = depth => 12 + depth * 27;
  function drawTree() {
    const ctx = tree.getContext("2d"), ink = colors[phase];
    ctx.clearRect(0, 0, tree.width, tree.height);
    function path(id, color, width) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(center(0,0),level(0));
      for (let depth = 1; depth <= H; depth++)
        ctx.lineTo(center(depth, id >> (H - depth)), level(depth));
      ctx.stroke();
    }
    ctx.beginPath();
    for (let d = 1; d <= H; d++) {
      for (let p = 0; p < 2 ** d; p++) {
        ctx.moveTo(center(d-1,p >> 1), level(d-1));
        ctx.lineTo(center(d,p), level(d));
      }
    }
    ctx.strokeStyle = "#344e63";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const start = center(H,selected.id), base = level(H);
    function connect(id, color, width) {
      const end = center(H,id), dy = 12 + Math.sqrt(Math.abs(end - start)) * 2.5;
      ctx.beginPath();
      ctx.moveTo(start, base);
      ctx.bezierCurveTo(start, base + dy, end, base + dy, end, base);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    for (const id of ids) {
      path(id,ink + "80",1.8);
      connect(id,ink + "88",1.7);
    }
    if (other != null) {
      path(other, "#f0f7ff", 3);
      connect(other, "#f0f7ff", 3);
    }
    path(selected.id, gold, 3.5);
    for (let d = 1; d <= H; d++) {
      ctx.fillStyle = gold;
      ctx.beginPath();
      ctx.arc(center(d,selected.id >> (H - d)),level(d),4.5,0,Math.PI*2);
      ctx.fill();
    }
  }
  function branch(event) {
    const box = tree.getBoundingClientRect();
    const d = Math.round(((event.clientY - box.top) * tree.height / box.height - level(0)) / 27);
    if (d < 1 || d > H) return null;
    const prefix = Math.min(2 ** d - 1, Math.floor((event.clientX - box.left) / box.width * 2 ** d));
    const n = 2 ** (H - d);
    return prefix * n + selected.id % n;
  }
  tree.onpointermove = e => {
    const id = branch(e);
    tree.title = id == null ? "" : "№ " + id + " · " + binary(id);
  };
  tree.onclick = e => {
    const id = branch(e);
    if (id != null) select(id);
  };

  // Сравниваем обе ветви на одной высоте. Номер фазы фиксирован при переходе
  // между поколениями, в том числе когда соответствие исчезает.
  const panel = dialog.querySelector("#at-generations"), strip = get("strip");
  const toggle = get("generations"), row = get("row"), matrix = get("matrix");
  const steps = [], sides = [get("left"), get("right")];
  let firstRow = H, step = 0, a = 0, b = 0;
  function nextPyramid(p, r) {
    const start = (r - 1) * p.w + p.h - r;
    const line = p.val.subarray(start, start + 2 * r - 1);
    const next = pyramid(line.join(""));
    for (let k = 0; k < line.length; k++) {
      if (line[k] !== next.val[k * next.w + next.h - 1])
        throw Error("Строка и новая ось расходятся на бите " + (k + 1));
    }
    return next;
  }
  function distance(left, right) {
    if (!left.count || !right.count || left.w !== right.w || left.h !== right.h) return null;
    let result = 0;
    for (let k = 0; k < left.cells.length; k++) {
      if (left.cells[k] !== right.cells[k]) result++;
    }
    return result;
  }
  // Один пиксель на исходную клетку для крупных полей, цифры для малых.
  // Сравнение идёт до любого масштабирования показа.
  function raster(canvas, w, h, cells, color, small = false) {
    canvas.hidden = !(w && h);
    if (canvas.hidden) return;
    if (w <= 29 && !small) {
      draw(canvas, w, h, k => cells[k], (x,y) => color(y*w+x));
      return;
    }
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d"), image = ctx.createImageData(w,h);
    const palette = new Map();
    for (let k = 0; k < cells.length; k++) {
      if (cells[k] < 0) continue;
      const hex = color(k) || "#74879b";
      if (!palette.has(hex)) palette.set(hex, parseInt(hex.slice(1),16));
      const rgb = palette.get(hex), j = k * 4;
      image.data[j] = rgb >> 16;
      image.data[j+1] = rgb >> 8 & 255;
      image.data[j+2] = rgb & 255;
      image.data[j+3] = cells[k] ? 255 : 75;
    }
    ctx.putImageData(image,0,0);
  }
  function rebuild() {
    steps.length = 0;
    strip.replaceChildren();
    let left = selected, right = leaves[other], r = firstRow;
    while (true) {
      const i = steps.length;
      const table = left.phases.map(p => right.phases.map(q => distance(p,q)));
      const equal = table.flat().filter(n => n === 0).length;
      const button = document.createElement("button");
      button.type = "button";
      button.innerHTML = "<b></b><canvas></canvas><canvas></canvas><span></span>";
      button.firstChild.textContent = "П" + i + " · " + left.h;
      button.title = "Поколение " + i + " · ось " + left.h + " · совпадающих пар фаз " + equal;
      button.setAttribute("aria-label", button.title);
      button.onclick = () => showStep(i);
      [left,right].forEach((p, side) => {
        raster(button.children[side+1], p.w, p.h, p.val, () => side ? "#fe9dbc" : "#68dfd1", true);
      });
      strip.append(button);
      steps.push({left,right,table,button,r});
      if (left.h === 1 || 2 * r - 1 > 1024) break;
      left = nextPyramid(left,r);
      right = nextPyramid(right,r);
      r = left.h;
    }
    get("limit").textContent = left.h === 1 ? "Один бит повторяется" : "Далее " + (2*r-1) + " бит · предел 1024";
    showStep(step);
  }
  const matrixCells = [];
  matrix.append(document.createElement("span"));
  for (let i=0; i<4; i++) {
    const head = document.createElement("b");
    head.textContent = phaseLabel(i);
    head.style.color = colors[i];
    matrix.append(head);
  }
  for (let i=0; i<4; i++) {
    matrix.append(matrix.children[i+1].cloneNode(true));
    for (let j=0; j<4; j++) {
      const cell = document.createElement("button");
      cell.type = "button";
      cell.onclick = () => { a = i; b = j; showStep(step); };
      matrix.append(cell);
      matrixCells.push(cell);
    }
  }
  for (const [side, box] of sides.entries()) {
    box.innerHTML = '<b></b><canvas class="at-main"></canvas><input readonly aria-label="Ось поколения"><div class="at-four"></div>';
    const input = box.querySelector("input");
    input.onfocus = () => input.select();
    for (let i=0; i<4; i++) {
      const card = document.createElement("button");
      card.type = "button";
      card.innerHTML = "<b></b><canvas></canvas>";
      card.style.setProperty("--ink",colors[i]);
      card.onclick = () => {
        if (side) b = i;
        else a = i;
        showStep(step);
      };
      box.lastChild.append(card);
    }
  }
  function showSide(side, p, focus, opposite, comparable) {
    const box = sides[side], part = p.phases[focus];
    const ink = k => comparable && part.cells[k] !== opposite.cells[k] ? gold : colors[focus];
    box.firstChild.textContent = "№ " + (side ? other : selected.id) + " · П" + step + " · " + p.w + " × " + p.h;
    box.querySelector("input").value = p.axis;
    raster(box.querySelector(".at-main"), p.w, p.h, p.val, k => {
      const x = k % p.w, y = Math.floor(k / p.w);
      if (phaseAt(x,y) !== focus) return null;
      return ink((y >> 1) * part.w + (x >> 1));
    });
    p.phases.forEach((q,i) => {
      const card = box.lastChild.children[i];
      card.setAttribute("aria-pressed", String(focus === i));
      card.disabled = !q.count;
      card.firstChild.textContent = phaseLabel(i) + (q.count ? " · " + q.w + "×" + q.h : " · ∅");
      card.title = (side ? "Справа" : "Слева") + " · " + phaseLabel(i) + " · битов " + q.count;
      raster(card.lastChild, q.w, q.h, q.cells, focus === i ? ink : () => colors[i]);
    });
  }
  function showStep(i) {
    step = Math.max(0, Math.min(steps.length-1, i));
    const {left,right,table,button} = steps[step];
    get("back").disabled = !step;
    get("forward").disabled = step === steps.length-1;
    for (const s of steps) {
      const delta = s.table[a][b];
      s.button.setAttribute("aria-pressed", String(s.button === button));
      const label = s.button.lastChild;
      label.textContent = phaseLabel(a) + (delta === null ? " — " : delta ? " ≠ " : " = ") + phaseLabel(b);
      label.classList.toggle("at-same",delta === 0);
    }
    if (button.offsetLeft < strip.scrollLeft || button.offsetLeft + button.offsetWidth > strip.scrollLeft + strip.clientWidth)
      strip.scrollLeft = button.offsetLeft - (strip.clientWidth-button.offsetWidth)/2;
    get("transition").textContent = step === 0 ? "П0 · исходные оси" :
      "П" + (step-1) + " · строка " + steps[step-1].r + " → П" + step + " · ось " + left.h;
    table.forEach((line,y) => line.forEach((count,x) => {
      const cell = matrixCells[y*4+x];
      cell.textContent = count === null ? "—" : count === 0 ? "=" : count;
      cell.classList.toggle("at-equal",count === 0);
      cell.disabled = !left.phases[y].count || !right.phases[x].count;
      cell.setAttribute("aria-pressed", String(a === y && b === x));
      cell.title = phaseLabel(y) + " ↔ " + phaseLabel(x) + " · " +
        (cell.disabled ? "пустая фаза" : count === null ? "разные размеры" : "различий " + count);
      cell.setAttribute("aria-label",cell.title);
    }));
    const p = left.phases[a], q = right.phases[b], delta = table[a][b];
    get("difference").textContent = phaseLabel(a) + " ↔ " + phaseLabel(b) + " · " +
      (!p.count || !q.count ? "пустая фаза" : delta === null ? "разные размеры" :
       delta === 0 ? "совпали все клетки (" + p.cells.length + ")" : "различий " + delta + " из " + p.cells.length);
    showSide(0,left,a,q,delta !== null);
    showSide(1,right,b,p,delta !== null);
    save();
  }
  function setGenerations(value) {
    const on = !!value && other != null;
    panel.hidden = !on;
    dialog.classList.toggle("at-expanded",on);
    toggle.setAttribute("aria-expanded",String(on));
    toggle.classList.toggle("gz-on",on);
    toggle.firstChild.textContent = on ? "← Дерево" : "Поколения";
    toggle.title = on ? "Вернуться к выбранным ветвям дерева" : "Сравнить поколения двух выбранных ветвей";
    toggle.setAttribute("aria-label",toggle.title);
    if (on) {
      const items = typeof value === "string" ? value.split(".").map(Number) : [];
      firstRow = Number.isInteger(items[0]) && items[0]>=1 && items[0]<=H ? items[0] : H;
      row.value = firstRow;
      step = Number.isInteger(items[1]) ? items[1] : 0;
      a = [1,2,3,4].includes(items[2]) ? items[2]-1 : phase;
      const found = matches.get(other);
      b = [1,2,3,4].includes(items[3]) ? items[3]-1 : found.includes(a) ? a : found[0];
      rebuild();
    } else {
      steps.length = 0;
      strip.replaceChildren();
      save();
    }
    dialog.scrollTop = 0;
  }
  toggle.onclick = () => setGenerations(panel.hidden);
  get("back").onclick = () => showStep(step-1);
  get("forward").onclick = () => showStep(step+1);
  row.onchange = () => {
    if (!row.reportValidity()) { row.value = firstRow; return; }
    firstRow = row.valueAsNumber;
    step = 1;
    rebuild();
  };
  row.onkeydown = e => { if (e.key === "Enter") row.blur(); };

  function compare(id) {
    if (other != null) buttons[other].classList.remove("at-other");
    other = id;
    const target = get("other"), found = matches.get(id);
    target.disabled = !found;
    get("next").disabled = get("prev").disabled = ids.length < 2;
    if (found) {
      buttons[id].classList.add("at-other");
      showLeaf(get("target"), leaves[id], found);
      get("targetName").textContent = "№ " + id + " · " + binary(id);
      const position = ids.indexOf(id);
      get("pair").textContent = phaseLabel(phase) + " = Ф" + phaseNames(found) + " · " + (position + 1) + " / " + ids.length;
      for (const b of list.children) b.setAttribute("aria-pressed", String(Number(b.value) === id));
      const active = list.children[position];
      const y = active.offsetTop;
      if (y < list.scrollTop || y + active.offsetHeight > list.scrollTop + list.clientHeight)
        list.scrollTop = y;
    } else {
      get("targetName").textContent = "Нет пары";
      get("target").getContext("2d").clearRect(0, 0, get("target").width, get("target").height);
      get("pair").textContent = "Нет совпадений";
    }
    drawTree();
    toggle.disabled = !found;
    if (panel.hidden) save();
    else if (found) rebuild();
    else setGenerations(false);
  }
  function walk(step) {
    if (ids.length) compare(ids[(ids.indexOf(other) + step + ids.length) % ids.length]);
  }
  function select(id, nextPhase = phase, preferred = other) {
    if (!Number.isInteger(id) || !leaves[id]) return;
    selected = leaves[id];
    phase = nextPhase;
    axis.value = selected.axis;
    number.value = id;
    dialog.style.setProperty("--match", colors[phase]);
    get("sourceName").textContent = "№ " + id + " · " + selected.axis;
    get("route").textContent = selected.axis.split("").join(" → ");
    showLeaf(get("source"), selected, [phase]);
    cards.forEach((card, i) => {
      const p = selected.phases[i], group = relatives(selected, i, any);
      if (i === phase) matches = group;
      card.setAttribute("aria-pressed", String(phase === i));
      card.title = "Фаза " + (i+1) + " · (" + (i%2) + ", " + (i>>1) + ") · " +
        p.w + " × " + p.h + " · других пирамид " + group.size;
      card.setAttribute("aria-label", card.title);
      card.firstChild.textContent = phaseLabel(i) + " · " + group.size;
      draw(card.lastChild, p.w, p.h, k => p.cells[k], () => colors[i]);
    });
    ids = [...matches.keys()];
    const p = selected.phases[phase];
    get("legend").textContent = phaseLabel(phase) + " · " + ids.length;
    get("stats").textContent = phaseLabel(phase) + " · " + p.w + " × " + p.h + " · битов " + p.count +
      " · пустот " + (p.cells.length - p.count) + ". Совпадают все клетки, включая нули и пустоты.";
    get("mode").firstChild.textContent = any ? "Ф1–Ф4" : phaseLabel(phase);
    get("mode").setAttribute("aria-pressed", String(any));
    get("mode").setAttribute("aria-label", any ? "Поиск во всех четырёх фазах" : "Поиск только в фазе " + (phase+1));
    get("mode").classList.toggle("gz-on", any);
    buttons.forEach((button, k) => {
      const found = matches.get(k);
      button.setAttribute("aria-pressed", String(k === id));
      button.tabIndex = k === id ? 0 : -1;
      button.classList.toggle("at-match", !!found);
      button.title = "№ " + k + " · " + binary(k) + (found ? " · совпадает Ф" + phaseNames(found) : "");
      button.setAttribute("aria-label", button.title);
    });
    list.replaceChildren();
    for (const k of ids) {
      const b = document.createElement("button");
      b.type = "button";
      b.value = k;
      b.textContent = k + "·Ф" + phaseNames(matches.get(k));
      b.title = "Сравнить с № " + k + " · " + binary(k);
      b.onclick = () => compare(k);
      list.append(b);
    }
    compare(matches.has(preferred) ? preferred : ids[0]);
  }

  get("source").onclick = event => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = Math.floor(W * (event.clientX - box.left) / box.width);
    const y = Math.floor(H * (event.clientY - box.top) / box.height);
    if (selected.val[y * W + x] >= 0) select(selected.id, phaseAt(x,y));
  };
  get("other").onclick = () => {
    const found = matches.get(other);
    if (found) select(other, found.includes(phase) ? phase : found[0], selected.id);
  };
  get("prev").onclick = () => walk(-1);
  get("next").onclick = () => walk(1);
  get("mode").onclick = () => { any = !any; select(selected.id); };
  for (const input of [number, axis]) {
    input.required = true;
    input.onfocus = () => input.select();
    input.onchange = () => {
      if (!input.reportValidity()) {
        input.value = input === axis ? selected.axis : selected.id;
        return;
      }
      select(input === axis ? parseInt(axis.value,2) : number.valueAsNumber);
    };
    input.onkeydown = event => {
      if (event.key === "Enter") { event.preventDefault(); input.blur(); }
    };
  }
  dialog.onkeydown = event => {
    event.stopPropagation();
    if (event.target.tagName === "INPUT" || event.defaultPrevented) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const direction = event.key === "ArrowLeft" ? -1 : 1;
      if (panel.hidden) walk(direction);
      else showStep(step + direction);
    }
  };
  dialog.onclose = () => {
    steps.length = 0;
    strip.replaceChildren();
    for (const canvas of panel.querySelectorAll("canvas")) canvas.width = 0;
  };
  get("close").onclick = () => dialog.close();
  dialog.onclick = event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  };
  function open(options) {
    let state;
    try { state = JSON.parse(localStorage.getItem(storageKey)); } catch {}
    const fromLink = /^[01]{8}$/.test(options.axis);
    const active = fromLink ? options : state || {};
    const bits = /^[01]{8}$/.test(active.axis) ? active.axis :
      /^[01]{8}$/.test(options.seed) ? options.seed : "01011010";
    any = active.any !== false;
    const i = [1,2,3,4].includes(active.phase) ? active.phase - 1 : 1;
    panel.hidden = true;
    dialog.classList.remove("at-expanded");
    dialog.showModal();
    select(parseInt(bits,2), i, Number.isInteger(active.other) ? active.other : null);
    setGenerations(active.gen);
    get("close").focus({preventScroll:true});
  }
  return {open};
})();
