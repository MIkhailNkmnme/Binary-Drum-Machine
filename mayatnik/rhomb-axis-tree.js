// Ромб-2 · независимый просмотр восьмибитных осей. Поле и часы сцены не меняем.
window.RhombAxisTree = (() => {
  "use strict";
  const W = 15, H = 8, mid = (W - 1) / 2;
  const colors = ["#67e5d2", "#ff95bb", "#a69aff", "#8fdb76"];
  const gold = "#ffca71";
  const storageKey = "zerk.romb.axis-tree.1";
  const binary = id => id.toString(2).padStart(H, "0");
  const phaseAt = (x, y) => (x % 2) + 2 * (y % 2);
  function pyramid(id) {
    const axis = binary(id), val = new Int8Array(W * H).fill(-1);
    window.RhombSideFrames.seed({val, W}, axis, false, mid, 0, 0, true);
    // Координаты от левого верхнего угла, включая пустоты. При нечётной
    // ширине крайний столбец принадлежит только двум из четырёх выборок.
    const phases = colors.map((_, i) => {
      const dx = i % 2, dy = i >> 1;
      const w = Math.ceil((W - dx) / 2), h = Math.ceil((H - dy) / 2);
      let cells = "", count = 0;
      for (let y = dy; y < H; y += 2) {
        for (let x = dx; x < W; x += 2) {
          const b = val[y * W + x];
          cells += ".01"[b + 1];
          if (b >= 0) count++;
        }
      }
      return {w, h, cells, count, key:w + "x" + h + "/" + cells};
    });
    // Проверка обратной сборки в исходных координатах, до отрисовки.
    let total = 0;
    for (const p of phases) total += p.count;
    if (total !== H * H) throw Error("Нарушено число битов оси " + axis);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const p = phases[phaseAt(x,y)];
        if (p.cells[(y >> 1) * p.w + (x >> 1)] !== ".01"[val[y * W + x] + 1])
          throw Error("Ошибка сборки оси " + axis + " в (" + x + ", " + y + ")");
      }
    }
    return {id, axis, val, phases};
  }

  const leaves = Array.from({length:256}, (_, i) => pyramid(i));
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
      <a data-part="link" target="_blank" rel="noopener" title="Открыть эту ось и фазу по прямой ссылке">↗ Ссылка</a>
      <button type="button" class="gz-hx" data-part="close" autofocus aria-label="Закрыть дерево" title="Закрыть дерево (Esc)"><span>×</span></button>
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
    try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch {}
    const url = new URL("romb-2.html", location.href);
    url.searchParams.set("tree256", state.axis);
    url.searchParams.set("phase256", state.phase);
    if (other != null) url.searchParams.set("pair256", binary(other));
    if (!any) url.searchParams.set("same256", "1");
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
    save();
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
      draw(card.lastChild, p.w, p.h, k => ".01".indexOf(p.cells[k]) - 1, () => colors[i]);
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
      walk(event.key === "ArrowLeft" ? -1 : 1);
    }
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
    dialog.showModal();
    select(parseInt(bits,2), i, Number.isInteger(active.other) ? active.other : null);
    dialog.scrollTop = 0;
    get("close").focus({preventScroll:true});
  }
  return {open};
})();
