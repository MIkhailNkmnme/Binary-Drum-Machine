"use strict";
(() => {
  const $ = (id) => document.getElementById(id),
    R = (id) => $("romb-" + id);
  const root = $("rhomb-pendulum"),
    board = R("board"),
    stage = R("field-stage"),
    canvas = R("field");
  const ctx = canvas.getContext("2d"),
    map = R("overview"),
    mini = map.getContext("2d");
  const buffer = document.createElement("canvas"),
    pen = buffer.getContext("2d");
  const groupRoot = R("controls"),
    style = document.createElement("style");
  style.textContent = SalutUI.css;
  $("sceneStyles").before(style);
  groupRoot.insertAdjacentHTML("beforeend", SalutUI.view);
  root.insertAdjacentHTML("beforeend", SalutUI.rail);
  const group = R("field-view-group");
  group
    .querySelector(".romb-group-title")
    .after(document.createRange().createContextualFragment(SalutUI.void));
  function split(id, name, icon, selector) {
    const section = document.createElement("div");
    section.className = "romb-control-group romb-view-group";
    section.dataset.rombGroup = id;
    section.setAttribute("aria-label", name);
    const heading = document.createElement("div");
    heading.className = "romb-group-title";
    heading.dataset.icon = icon;
    heading.textContent = name;
    section.append(heading, ...group.querySelectorAll(":scope > :is(" + selector + ")"));
    groupRoot.append(section);
  }
  split(
    "thinning",
    "Прорежи",
    "▦",
    ".romb-parity,#romb-pack-rows,#romb-trim-controls,#romb-column-picker,.romb-gap-pair,#romb-field-unfold-controls,.romb-board-parity",
  );
  split(
    "phases",
    "Фазы",
    "◫",
    "#romb-phase-layout,#romb-phase-cycle-controls,#romb-corner-tips-down,#romb-phase-rhomb-controls,#romb-copy-rhombs",
  );
  for (const id of [
    "column-picker",
    "turn-field",
    "field-axis-a",
    "phase-cycle-controls",
    "vertex-meeting",
    "bit-grid",
  ])
    R(id).hidden = false;
  for (const id of ["side-palette-target", "side-bit-palette", "side-presets", "workspace"]) R(id).remove();
  root.querySelector(".romb-view-buttons").append(...R("bit-mark-shortcuts").children);
  R("bit-mark-shortcuts").remove();
  const actions = R("field-actions"),
    fieldPlay = actions.querySelector('[data-romb-field-action="play"]');
  actions.hidden = false;
  actions.querySelector("svg").remove();
  for (const button of actions.querySelectorAll("button")) {
    const action = button.dataset.rombFieldAction;
    button.onclick = () =>
      action === "play" ? transport.toggle() : transport.step(action === "back" ? -1 : 1);
  }
  R("row-pin").removeAttribute("popover");
  R("field-axis-a").setAttribute("aria-controls", "romb-field");
  R("reduced-zoom").setAttribute("aria-controls", "romb-field");
  R("settings-reset").removeAttribute("data-reset-all-settings");
  R("settings-reset").title = "Вернуть настройки Салюта к исходным";
  R("settings-reset").setAttribute("aria-label", R("settings-reset").title);
  R("vertex-meeting").title = "Показать место встречи двух волн";
  R("vertex-outline").title = "Отметить границы строки каждой волны";
  R("vertex-flash").title = "Подсветить единицы, которые переместились на этом шаге";
  R("field-axis-a").title = "Показать центральную ось поля";
  R("vertex-flash").querySelector(".gz-nm").textContent = "Всп.";
  R("corner-phases").title = "Четыре выборки через один бит по углам";
  R("phase-cycle").title = "Перебирать заполненные фазы текущего кадра при воспроизведении";
  R("bit-digits").title = "Показывать 1 и 0 в ячейках. При мелком масштабе приблизить до 8/1";
  R("statistics-toggle").title = "Показать количество единиц, нулей и пустот текущего кадра";
  R("corner-tips-down").title = "Повернуть две угловые фазы вершинами вниз";
  R("phase-grid").title = "Разложить четыре выборки поля в сетку 2 × 2";
  const defaults = {
    ...SalutSound.defaults,
    height: 64,
    rhomb: false,
    duet: false,
    everyStep: false,
    collision: "",
    interval: 16,
    lattice: true,
    centered: false,
    pairs: true,
    previousLattice: false,
    blend: false,
    zeroColor: "#21627e",
    one: "#e1f2ec",
    other: "#ffac62",
    background: "default",
    speed: 48,
    step: 1,
    evenRow: true,
    oddRow: true,
    evenBoard: true,
    oddBoard: true,
    fill: "",
    pack: false,
    boardPrev: false,
    columns: "all",
    columnAction: "hide",
    trim: false,
    trimCount: 1,
    hide0: false,
    hide1: false,
    direction: "up",
    unfold: false,
    mirrored: false,
    turned: false,
    xor: false,
    recolor: false,
    axis: false,
    turn: 0,
    layout: "",
    copy: false,
    down: false,
    flash: false,
    outline: false,
    meeting: false,
    stride: 2,
    digits: true,
    centers: false,
    grid: false,
    overview: false,
    levels: false,
    fixed: false,
  };
  const state = { ...defaults },
    key = "zerk.salut.4";
  // Shared runs start from the scene defaults, independent of this browser's last run.
  const query = new URLSearchParams(location.search);
  const linked = query.get("play") === "1";
  function readSettings() {
    const options = {
      collision: ["cancel", "split"],
      background: ["default", "black", "white"],
      columns: ["all", "even", "odd", "leftEven", "leftOdd"],
      columnAction: ["hide", "pack", "copy", "previous"],
      fill: ["down", "previous"],
      direction: ["up", "down", "triangleUp", "left", "right"],
      layout: ["corners", "grid", "cycle", "rhombs", "xor", "xnor", "sample"],
    };
    const limits = {
      interval: [1, 64], speed: [0, 117], step: [1, 256], trimCount: [1, 63], turn: [0, 3],
      wavesLevel: [0, 100], meetingsLevel: [0, 100], bouncesLevel: [0, 100],
    };
    for (const [name, initial] of Object.entries(defaults)) {
      const raw = query.get(name);
      if (!raw) continue;
      if (typeof initial === "boolean") {
        if (raw === "1" || raw === "0") state[name] = raw === "1";
      } else if (options[name]?.includes(raw)) state[name] = raw;
      else if (["one", "other", "zeroColor"].includes(name)) {
        if (/^[0-9a-f]{6}$/i.test(raw)) state[name] = "#" + raw;
      } else if (name === "height") {
        if (SalutField.heights.includes(+raw)) state.height = +raw;
      } else if (name === "stride") {
        if ([2, 4, 8, 16].includes(+raw)) state.stride = +raw;
      } else if (limits[name]) {
        const [min, max] = limits[name];
        if (Number.isInteger(+raw) && +raw >= min && +raw <= max) state[name] = +raw;
      }
    }
    if (state.centered) state.lattice = false;
    if (!state.evenRow && !state.oddRow) state.oddRow = true;
    if (!state.evenBoard && !state.oddBoard) state.oddBoard = true;
    state.step = Math.min(state.step, SalutField.lastFrame(state));
  }
  if (linked) readSettings();
  else {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || localStorage.getItem("zerk.salut.display")) || {};
      for (const k of Object.keys(defaults)) if (typeof saved[k] === typeof defaults[k]) state[k] = saved[k];
    } catch {}
  }
  const save = () => {
    if (linked) return;
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {}
  };
  const press = (el, on) => el.setAttribute("aria-pressed", String(!!on));
  const syncers = [];
  let transport,
    loupe,
    pinned = null,
    image,
    previousBits,
    rowShifts,
    seams = new Map(),
    raw,
    raster,
    halves = 1,
    zoom = state.fixed ? 1 : null,
    panX = 0,
    panY = 0;
  if (linked) {
    const pitch = Number(query.get("zoom"));
    if (Number.isInteger(pitch) && pitch >= 1 && pitch <= 128) zoom = pitch;
    panX = Number(query.get("x")) || 0;
    panY = Number(query.get("y")) || 0;
  }
  let phaseCount = 1,
    cell = 1,
    left = 0,
    top = 0,
    ratio = 1,
    drag = null,
    quiet = false,
    zen = false;
  const update = () => {
    save();
    for (const sync of syncers) sync();
    transport.refresh();
  };
  function bind(el, fn, selected) {
    if (typeof el === "string") el = R(el);
    el.onclick = () => {
      fn();
      update();
    };
    if (selected) syncers.push(() => press(el, selected()));
  }
  function toggle(el, prop, after) {
    bind(
      el,
      () => {
        state[prop] = !state[prop];
        after?.();
      },
      () => state[prop],
    );
  }
  function fit() {
    panX = panY = 0;
    zoom = null;
    state.fixed = false;
  }
  const heightRows = $("height-rows");
  for (const rows of SalutField.heights) heightRows.add(new Option(rows, rows));
  function setHeight(rows) {
    state.height = SalutField.configure(rows);
    state.trimCount = Math.min(state.trimCount, state.height / 2 - 1);
    state.step = Math.min(state.step, SalutField.lastFrame(state));
    R("trim-count").max = state.height / 2 - 1;
  }
  setHeight(state.height);
  heightRows.onchange = () => {
    const running = transport.playing;
    setHeight(+heightRows.value);
    pinned = null;
    fit();
    transport.seek(0);
    update();
    if (running) transport.run(RhombTransport.delayAt(state.speed));
  };
  toggle($("rhomb"), "rhomb", () => {
    pinned = null;
    fit();
  });
  syncers.push(() => {
    heightRows.value = state.height;
    $("rhomb").querySelector(".gz-nm").textContent = "Ромб " + (2 * state.height - 1);
  });
  bind(
    $("duet"),
    () => {
      state.duet = SalutField.isStream(state) ? true : !state.duet;
      state.everyStep = false;
      state.collision = "";
      pinned = null;
    },
    () => state.duet && !SalutField.isStream(state),
  );
  toggle($("every-step"), "everyStep", () => {
    pinned = null;
  });
  for (const mode of ["cancel", "split"]) {
    bind(
      $(mode + "-waves"),
      () => {
        state.collision = state.collision === mode ? "" : mode;
        pinned = null;
      },
      () => state.collision === mode,
    );
  }
  const interval = $("launch-interval");
  interval.onchange = () => {
    state.interval = Math.min(64, Math.max(1, Math.round(+interval.value) || 1));
    pinned = null;
    update();
  };
  interval.onkeydown = (e) => {
    if (e.key === "Enter") interval.blur();
  };
  syncers.push(() => {
    interval.value = state.interval;
    $("launch-settings").hidden = !state.collision || state.everyStep;
    R("vertex-meeting").title = state.collision
      ? "Отметить клетки столкновений"
      : "Показать место встречи двух волн";
  });
  for (const id of ["lattice", "blend"])
    toggle($(id), id, () => {
      pinned = null;
      if (id === "lattice") {
        state.centered = false;
        fit();
      }
    });
  toggle($("pairs"), "pairs");
  syncers.push(() => {
    $("pairs").hidden = !state.centered;
    R("exact").title = state.centered
      ? "Минимальная клетка 2 × 2 пикселя с точным сдвигом на один пиксель"
      : "Масштаб 1/1";
    R("fixed-exact-zoom").title = state.centered
      ? "Зафиксировать размер клетки 2 × 2 пикселя"
      : "Зафиксировать размер клетки 1 × 1 пиксель";
  });
  toggle($("centered"), "centered", () => {
    if (state.centered) state.previousLattice = state.lattice;
    const lattice = state.centered ? false : state.previousLattice;
    pinned = null;
    state.lattice = lattice;
  });
  for (const [id, k] of Object.entries({
    "void-levels": "levels",
    "field-axis-a": "axis",
    "vertex-flash": "flash",
    "vertex-outline": "outline",
    "vertex-meeting": "meeting",
    "bit-digits": "digits",
    "bit-centers": "centers",
    "bit-grid": "grid",
    "overview-toggle": "overview",
    "board-previous": "boardPrev",
    "trim-columns": "trim",
    "field-unfold": "unfold",
  }))
    toggle(id, k, () => {
      if (k === "digits" || k === "centers" || k === "grid") {
        const min = k === "grid" ? 16 : 8;
        if (cell < min) {
          state[k] = true;
          zoom = min;
          state.fixed = false;
        }
      }
      if (k === "meeting" && state.meeting && !SalutField.isStream(state)) state.duet = true;
    });
  bind(
    "turn-field",
    () => {
      state.turn = (state.turn + 1) % 4;
      fit();
    },
    () => state.turn,
  );
  function readColor(el, k) {
    el.oninput = () => {
      state[k] = el.value;
      if (k === "zeroColor") state.blend = false;
      update();
    };
    syncers.push(() => {
      el.value = state[k];
    });
  }
  readColor($("other"), "other");
  for (const [id, k] of [
    ["bit-zero", "zeroColor"],
    ["bit-one", "one"],
  ]) {
    const el = R(id),
      label = document.createElement("label");
    const details = el.closest("details");
    label.className = "gz-half";
    label.title = details.querySelector("summary").title;
    label.textContent = k === "one" ? "1" : "0";
    el.type = "color";
    el.setAttribute("aria-label", label.title);
    label.append(el);
    details.replaceWith(label);
    readColor(el, k);
  }
  bind("bit-palette-swap", () => {
    [state.one, state.zeroColor] = [state.zeroColor, state.one];
    state.blend = false;
  });
  function eachData(attr, fn) {
    for (const button of groupRoot.querySelectorAll("[data-" + attr + "]"))
      fn(button, button.getAttribute("data-" + attr));
  }
  for (const [attr, k] of [
    ["romb-background", "background"],
    ["romb-column-parity", "columns"],
    ["romb-column-action", "columnAction"],
  ]) {
    eachData(attr, (el, val) =>
      bind(
        el,
        () => {
          state[k] = val;
        },
        () => state[k] === val,
      ),
    );
  }
  for (const [attr, suffix, id] of [
    ["romb-row-visibility", "Row", "row-swap"],
    ["board-visibility", "Board", "board-swap"],
  ]) {
    const e = "even" + suffix,
      o = "odd" + suffix;
    eachData(attr, (el, v) =>
      toggle(el, v + suffix, () => {
        if (!state[e] && !state[o]) state[v === "even" ? o : e] = true;
      }),
    );
    bind(id, () => {
      state[e] = state[o];
      state[o] = !state[e];
    });
  }
  eachData("romb-hide-checker", (el, val) => toggle(el, "hide" + val));
  eachData("row-fill", (el, val) =>
    bind(
      el,
      () => {
        state.fill = state.fill === val ? "" : val;
        state.pack = false;
        pinned = null;
        if (state.fill && state.evenRow && state.oddRow) state.evenRow = false;
      },
      () => state.fill === val,
    ),
  );
  toggle("pack-rows", "pack", () => {
    state.fill = "";
    pinned = null;
    if (state.pack && state.evenRow && state.oddRow) state.evenRow = false;
  });
  bind(
    "row-pin",
    () => (pinned = pinned ? null : SalutField.display(Math.max(0, transport.frame - 1), state)),
    () => pinned,
  );
  R("trim-count").onchange = () => {
    state.trimCount = Math.min(state.height / 2 - 1, Math.max(1, Math.round(+R("trim-count").value) || 1));
    state.trim = true;
    update();
  };
  eachData("field-unfold", (el, val) => {
    const effect = ["mirrored", "turned", "xor"].includes(val);
    bind(
      el,
      () => {
        state.unfold = val !== "original";
        if (effect) state[val] = !state[val];
        else if (["sourceColor", "recolor"].includes(val)) state.recolor = val === "recolor";
        else if (state.unfold) state.direction = val;
      },
      () =>
        val === "original"
          ? !state.unfold
          : val === "sourceColor"
            ? !state.recolor
            : val === "recolor"
              ? state.recolor
              : effect
                ? state[val]
                : state.direction === val,
    );
  });
  for (const [id, name] of Object.entries({
    "corner-phases": "corners",
    "phase-grid": "grid",
    "phase-cycle": "cycle",
    "phase-rhombs": "rhombs",
    "phase-blend-xor": "xor",
    "phase-blend-xnor": "xnor",
    "reduced-zoom": "sample",
  })) {
    bind(
      id,
      () => {
        state.layout = state.layout === name ? "" : name;
        fit();
        if (state.layout !== "rhombs") state.copy = false;
        if (state.layout !== "corners") state.down = false;
        if (state.layout === "sample") zoom = 1;
      },
      () => state.layout === name,
    );
  }
  toggle("corner-tips-down", "down", () => {
    state.layout = "corners";
    fit();
  });
  toggle("copy-rhombs", "copy", () => {
    state.layout = "rhombs";
    fit();
  });
  syncers.push(() => {
    board.style.background =
      state.background === "default"
        ? "radial-gradient(ellipse at center,#094051,#0b1620 90%)"
        : state.background;
    $("position").style.color = state.background === "white" ? "#19354a" : "#adcedf";
    R("trim-count").value = state.trimCount;
    R("row-pin").hidden = state.fill !== "previous";
    R("row-previous").setAttribute("aria-expanded", String(!R("row-pin").hidden));
    R("turn-field").querySelector("[data-field-angle]").textContent = state.turn * 90 + "°";
    R("turn-field").title = "Повернуть поле на 90°. Текущий угол " + state.turn * 90 + "°";
    R("turn-field").setAttribute("aria-label", R("turn-field").title);
    R("corner-tips-down").disabled = false;
    R("phase-order").hidden = state.layout !== "cycle";
    R("phase-cycle").setAttribute("aria-expanded", String(state.layout === "cycle"));
    map.hidden = !state.overview;
  });
  for (const picker of groupRoot.querySelectorAll("details")) {
    const placePicker = () => {
      if (!picker.open) return;
      const popup = picker.querySelector(".romb-route-options");
      const rect = picker.getBoundingClientRect();
      popup.style.left = (rect.right + 140 < innerWidth ? rect.right + 4 : rect.left - 136) + "px";
      popup.style.top =
        Math.max(2, Math.min(picker.getBoundingClientRect().top, innerHeight - popup.offsetHeight - 4)) +
        "px";
    };
    picker.ontoggle = placePicker;
    picker.querySelector("summary").addEventListener("click", () => requestAnimationFrame(placePicker));
    window.addEventListener("resize", placePicker);
    document.addEventListener("pointerdown", (e) => {
      if (!picker.contains(e.target)) picker.open = false;
    });
  }
  MayatnikRhombGroups.mount([...groupRoot.children], "salut-groups-4");
  HubButtonText.observe(document);
  $("collapse").onclick = () => $("menu").classList.toggle("open");
  root.querySelector(".romb-draft-reload").onclick = () => location.reload();
  function playbackLink() {
    const url = new URL(location.pathname, location.href);
    const params = url.searchParams;
    params.set("play", "1");
    for (const [name, initial] of Object.entries(defaults)) {
      const value = state[name];
      if (value === initial) continue;
      params.set(name, typeof value === "boolean" ? Number(value) : String(value).replace(/^#/, ""));
    }
    if (zoom !== null) params.set("zoom", zoom);
    if (panX) params.set("x", Math.round(panX));
    if (panY) params.set("y", Math.round(panY));
    return url.href;
  }
  const shareButton = $("share-play"), caption = shareButton.querySelector(".gz-nm");
  let feedback;
  shareButton.onclick = async () => {
    const url = playbackLink();
    try {
      await navigator.clipboard.writeText(url);
      caption.textContent = "Скопировано";
      clearTimeout(feedback);
      feedback = setTimeout(() => { caption.textContent = "Ссылка"; }, 1800);
    } catch {
      const field = $("play-url");
      field.value = url;
      $("play-open").href = url;
      $("play-link").showModal();
      field.select();
    }
  };
  R("settings-reset").onclick = () => {
    if (linked) return location.replace("?play=1");
    Object.assign(state, defaults);
    setHeight(state.height);
    pinned = null;
    fit();
    save();
    try {
      localStorage.removeItem("salut-groups-4");
    } catch {}
    location.reload();
  };

  function render(at, sub, strobe, moved) {
    const f = SalutField.display(at, state),
      old = pinned || SalutField.display(Math.max(0, at - 1), state);
    const levels = state.levels ? SalutField.levels(at, state) : null;
    if (state.centered && !state.layout) {
      if (rowShifts?.length !== f.H) rowShifts = Float32Array.from({ length: f.H }, (_, r) => (r % 2 ? 0 : 0.5));
    } else rowShifts = null;
    raw = SalutView.project(f, old, state, levels, strobe);
    const view = SalutView.layout(raw, state, sub);
    phaseCount = view.phases || 1;
    image = SalutView.rotate(view, state.turn);
    halves = state.centered && state.pairs ? 2 : 1;
    seams.clear();
    // Both source cells must keep their own two digits in the paired view.
    if (halves === 1 && rowShifts && !state.unfold && !state.pack && !state.trim && state.columns === "all") {
      for (const center of f.centers || [f.center]) {
        if (!center?.seam) continue;
        const { x, row } = center;
        const far = f.W - 1, bottom = f.H - 1;
        const point = (c) =>
          [
            [c, row],
            [bottom - row, c],
            [far - c, bottom - row],
            [row, far - c],
          ][state.turn];
        const [cx, cy] = point(x),
          [nx, ny] = point(x + 1);
        const i = cy * image.W + cx,
          j = ny * image.W + nx;
        if (image.bits[i] === 1 && image.bits[j] >= 0) {
          const seam = { cx, cy, nx, ny, i, j, x: (cx + nx) / 2, y: (cy + ny) / 2 };
          seams.set(i, seam);
          seams.set(j, seam);
        }
      }
    }
    if (state.flash && at) {
      const prior = SalutField.display(at - 1, state);
      const projected = SalutView.project(prior, prior, state, null, strobe);
      previousBits = SalutView.rotate(SalutView.layout(projected, state, sub), state.turn).bits;
    }
    const { W, H, words } = image;
    const width = W * halves;
    raster = halves === 2 ? SalutView.halves(image, raw.base, state.blend) : words;
    if (buffer.width !== width || buffer.height !== H) {
      buffer.width = width;
      buffer.height = H;
    }
    pen.putImageData(new ImageData(new Uint8ClampedArray(raster.buffer), width, H), 0, 0);
    press($("origin"), at === 0);
    const rising = at < SalutField.N || at >= SalutField.period + 1;
    const stages =
      f.stream && at
        ? state.everyStep
          ? "↑ " + f.rising + "  ↓ " + (f.rows.length - f.rising) + (state.collision ? "  ·  Встреч " + f.meetings.length : "")
          : "Волн " + f.rows.length + "  ·  Встреч " + f.meetings.length
        : at
          ? f.rows.map((row, wave) => ((wave ? !rising : rising) ? "↑ " : "↓ ") + (row + 1)).join("  ·  ")
          : state.rhomb ? "Ромб" : "Треугольник";
    $("position").textContent =
      "Салют  ·  " +
      f.W +
      " × " +
      f.H +
      "  ·  " +
      stages +
      "  ·  " +
      at +
      (f.stream ? " / ∞" : " / " + SalutField.lastFrame(state));
    R("phase-order").textContent = "Фаза " + ((sub % phaseCount) + 1) + " / " + phaseCount;
    if (R("statistics").open) statistics(f);
    canvas.setAttribute("aria-label", $("position").textContent);
    draw();
    if (moved) mixer.step(SalutField.frame(at, state));
  }
  function statistics(f) {
    const count = [0, 0, 0];
    for (const b of f.val) count[b + 1]++;
    $("numbers").textContent = [
      "Кадр       " + f.at + (f.stream ? " / ∞" : " / " + SalutField.lastFrame(state)),
      "Поле       " + f.W + " × " + f.H,
      "Единицы    " + count[2],
      "Нули       " + count[1],
      "Пустоты    " + count[0],
      "Всего      " + f.val.length,
      ...(f.stream
        ? [
            "Запусков   " + f.launches,
            "Волн       " + f.rows.length,
            "Вверх      " + f.rising,
            "Вниз       " + (f.rows.length - f.rising),
            "Встреч     " + f.meetings.length,
            "Диагонали  " + f.rayCount,
          ]
        : []),
    ].join("\n");
  }
  // A row keeps the same coordinates as in frame zero, including when
  // only one wave has reached it or the user has hidden all zeros.
  function rowOffset(line, size) {
    if (!rowShifts || line < 0 || line >= rowShifts.length) return 0;
    const reversed = state.turn === 1 || state.turn === 2;
    const row = reversed ? rowShifts.length - 1 - line : line;
    const offset = (state.turn >= 2 ? -1 : 1) * rowShifts[row];
    return size * offset;
  }
  function paintField(context, x, y, width, height) {
    const { W, H } = image;
    if (!rowShifts) {
      context.drawImage(buffer, x, y, width, height);
      return;
    }
    const dx = width / W,
      dy = height / H;
    if (state.turn % 2) {
      for (let i = 0; i < W; i++)
        context.drawImage(buffer, i * halves, 0, halves, H, x + i * dx, y + rowOffset(i, dy), dx, height);
    } else {
      for (let i = 0; i < H; i++)
        context.drawImage(buffer, 0, i, W * halves, 1, x + rowOffset(i, dx), y + i * dy, width, dy);
    }
    // In an even-length row the axis passes between the middle cells.
    // Keep the returning one on that axis instead of alternating left/right.
    for (const [index, seam] of seams) {
      if (index !== seam.i || image.bits[seam.j] !== 0) continue;
      const { cx, cy, nx, ny } = seam;
      context.clearRect(x + cx * dx, y + cy * dy, dx, dy);
      context.drawImage(buffer, nx, ny, 1, 1, x + cx * dx, y + cy * dy, dx, dy);
      context.drawImage(buffer, cx, cy, 1, 1, x + seam.x * dx, y + seam.y * dy, dx, dy);
    }
  }
  function draw() {
    if (!image) return;
    const { W, H, bits, words } = image;
    const w = canvas.width,
      h = canvas.height;
    // Both axes use the same integer pitch. Centring requires an exact half step.
    const unit = state.centered ? 2 : 1;
    const target = zoom ?? Math.min(w / W, h / H);
    cell = Math.max(unit, Math.floor(target / unit) * unit);
    panX = Math.max((-W * cell) / 2, Math.min((W * cell) / 2, panX));
    panY = Math.max((-H * cell) / 2, Math.min((H * cell) / 2, panY));
    left = Math.round((w - W * cell) / 2 + panX);
    top = Math.round((h - H * cell) / 2 + panY);
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    paintField(ctx, left, top, W * cell, H * cell);
    const at = transport.frame;
    actions.querySelector('[data-romb-field-action="back"]').disabled = at === 0;
    press(fieldPlay, transport.playing);
    const f = SalutField.display(at, state);
    if (
      bits &&
      ((cell >= 8 && (state.digits || state.centers)) || (cell >= 16 && state.grid) || state.flash)
    ) {
      ctx.font = "bold " + Math.floor(cell * 0.84) + "px monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let y = Math.max(0, Math.floor(-top / cell) - 1); y < Math.min(H, (h - top) / cell + 1); y++) {
        for (let x = Math.max(0, Math.floor(-left / cell) - 1); x < Math.min(W, (w - left) / cell + 1); x++) {
          const i = y * W + x,
            b = bits[i],
            v = words[i];
          const seam = seams.get(i);
          if (b < 0 || (halves === 1 && !v) || i === seam?.j) continue;
          const px = left + (i === seam?.i ? seam.x : x) * cell + (state.turn % 2 ? 0 : rowOffset(y, cell)),
            py = top + (i === seam?.i ? seam.y : y) * cell + (state.turn % 2 ? rowOffset(x, cell) : 0);
          const partWidth = cell / halves;
          for (let part = 0; part < halves; part++) {
            const tone = raster[i * halves + part];
            if (!tone) continue;
            const value = b ^ part,
              start = px + part * partWidth;
            const luminance =
              (tone & 255) * 0.299 + ((tone >>> 8) & 255) * 0.587 + ((tone >>> 16) & 255) * 0.114;
            ctx.fillStyle = ctx.strokeStyle = luminance > 135 ? "#09101a" : "#e8f8ff";
            if (i === seam?.i && bits[seam.j] === 1 && cell >= 8) {
              ctx.globalAlpha = 0.36;
              ctx.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
              ctx.globalAlpha = 1;
            }
            if (state.digits && cell >= 8)
              ctx.fillText(String(value), start + partWidth / 2, py + cell * 0.54, partWidth);
            if (state.centers && cell >= 8) {
              const a = Math.max(1, Math.floor(partWidth / 4));
              if (value) ctx.fillRect(start + 1, py + 1, a, a);
              else ctx.strokeRect(start + 1.5, py + 1.5, a, a);
            }
          }
          if (state.grid && cell >= 16) {
            ctx.globalAlpha = 0.35;
            for (let j = 0; j < 4; j++) {
              ctx.fillRect(px + (cell * j) / 4, py, 1, cell);
              ctx.fillRect(px, py + (cell * j) / 4, cell, 1);
            }
            ctx.globalAlpha = 1;
          }
          if (state.flash && b === 1 && at && previousBits[i] !== 1) {
            ctx.strokeStyle = "#ff5fb6";
            ctx.lineWidth = Math.max(1, cell / 6);
            ctx.strokeRect(px + 1, py + 1, cell - 2, cell - 2);
            ctx.lineWidth = 1;
          }
        }
      }
    }
    if (state.axis) {
      ctx.fillStyle = "#ff7171";
      if (state.turn % 2) ctx.fillRect(left, top + (H * cell) / 2, W * cell, 1);
      else ctx.fillRect(left + (W * cell) / 2, top, 1, H * cell);
    }
    if (at && (state.outline || state.meeting)) {
      if (state.meeting && f.stream && !state.layout && !state.unfold) {
        ctx.strokeStyle = "#ff5475";
        for (const i of f.meetings) {
          const u = i % f.W,
            v = Math.floor(i / f.W);
          const x = [u, f.H - 1 - v, f.W - 1 - u, v][state.turn];
          const y = [v, u, f.H - 1 - v, f.W - 1 - u][state.turn];
          const px = left + x * cell + (state.turn % 2 ? 0 : rowOffset(y, cell));
          const py = top + y * cell + (state.turn % 2 ? rowOffset(x, cell) : 0);
          ctx.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
        }
      }
      const meet = state.meeting && !f.stream && f.rows.length === 2 && Math.abs(f.rows[0] - f.rows[1]) <= 1;
      if (state.outline || meet)
        f.rows.forEach((row, k) => {
          const lines = state.rhomb && row !== state.height - 1 ? [row, f.H - 1 - row] : [row];
          ctx.strokeStyle = meet ? "#ff4040" : k ? state.other : "#6cdffd";
          ctx.setLineDash(meet ? [] : [4, 3]);
          for (const r of lines) {
            const t = state.turn >= 2 ? f.H - 1 - r : r;
            if (state.turn % 2) ctx.strokeRect(left + (W - 1 - t) * cell + 0.5, top + 0.5, cell, H * cell);
            else ctx.strokeRect(left + 0.5, top + t * cell + 0.5, W * cell, cell);
          }
          ctx.setLineDash([]);
        });
    }
    if (state.overview) {
      const d = unit;
      map.width = W * d;
      map.height = H * d;
      mini.imageSmoothingEnabled = false;
      paintField(mini, 0, 0, map.width, map.height);
      mini.strokeStyle = "#ffdf63";
      mini.strokeRect(
        Math.max(0.5, (-left * d) / cell),
        Math.max(0.5, (-top * d) / cell),
        Math.min(map.width - 1, (w * d) / cell),
        Math.min(map.height - 1, (h * d) / cell),
      );
    }
    R("zoom-readout").textContent = state.layout === "sample" ? "÷" + state.stride : cell + "/1";
    R("zoom-readout").dataset.reduced = String(state.layout === "sample");
    press(R("exact"), cell === unit);
    press(R("plain-zoom"), state.layout === "sample");
    press(R("fixed-exact-zoom"), state.fixed);
    R("zoom-in").disabled = state.fixed || cell >= 128;
    R("zoom-out").disabled = state.fixed || cell <= unit;
    R("plain-zoom").disabled =
      state.fixed || (cell <= unit && state.layout === "sample" && state.stride >= 16);
    loupe?.refresh?.();
  }
  function resize(entries) {
    ratio = devicePixelRatio || 1;
    const box = entries?.[0]?.devicePixelContentBoxSize?.[0];
    const rect = stage.getBoundingClientRect();
    // Some browsers report the CSS box during device emulation. Compare
    // with the physical screen edges before trusting the observer.
    const w = Math.round(rect.right * ratio) - Math.round(rect.left * ratio);
    const h = Math.round(rect.bottom * ratio) - Math.round(rect.top * ratio);
    const physical = box && Math.abs(box.inlineSize - w) <= 1 && Math.abs(box.blockSize - h) <= 1;
    canvas.width = Math.max(1, physical ? box.inlineSize : w);
    canvas.height = Math.max(1, physical ? box.blockSize : h);
    draw();
  }
  function magnify(inward, x = 0, y = 0) {
    if (state.fixed) return;
    const unit = state.centered ? 2 : 1;
    // A reversible sequence of whole-pixel sizes, with fine steps at small scales.
    const steps = [];
    for (let n = unit; n <= 128; n += Math.max(unit, n < 16 ? 1 : n < 32 ? 2 : n < 64 ? 4 : 8)) steps.push(n);
    const next = inward ? steps.find((n) => n > cell) : steps.reverse().find((n) => n < cell);
    if (!next) return;
    zoom = next;
    panX = x + ((panX - x) * zoom) / cell;
    panY = y + ((panY - y) * zoom) / cell;
    draw();
  }
  R("zoom-in").onclick = () => magnify(true);
  R("zoom-out").onclick = () => magnify(false);
  R("plain-zoom").title = "Уменьшить на один шаг. При минимальной клетке перейти к выборке через один бит";
  R("plain-zoom").onclick = () => {
    if (cell > (state.centered ? 2 : 1)) return magnify(false);
    state.stride = state.layout === "sample" ? Math.min(16, state.stride * 2) : 2;
    state.layout = "sample";
    panX = panY = 0;
    zoom = 1;
    update();
  };
  R("exact").onclick = () => {
    panX = panY = 0;
    zoom = 1;
    draw();
  };
  R("fixed-exact-zoom").onclick = () => {
    state.fixed = !state.fixed;
    if (state.fixed) zoom = 1;
    save();
    draw();
  };
  $("fit").onclick = () => {
    fit();
    draw();
    save();
  };
  canvas.onwheel = (e) => {
    e.preventDefault();
    if (e.ctrlKey && state.layout === "sample") {
      state.stride = Math.max(2, Math.min(16, state.stride * (e.deltaY < 0 ? 0.5 : 2)));
      update();
      return;
    }
    magnify(
      e.deltaY < 0,
      (e.offsetX - stage.clientWidth / 2) * ratio,
      (e.offsetY - stage.clientHeight / 2) * ratio,
    );
  };
  canvas.onpointerdown = (e) => {
    if (e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, px: panX, py: panY };
  };
  canvas.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return;
    panX = drag.px + (e.clientX - drag.x) * ratio;
    panY = drag.py + (e.clientY - drag.y) * ratio;
    draw();
  };
  canvas.onlostpointercapture = () => {
    drag = null;
  };
  canvas.ondblclick = () => transport.toggle();
  canvas.onclick = () => {
    if (quiet) showUI(false, false);
    $("menu").classList.remove("open");
  };
  map.onclick = (e) => {
    panX = (0.5 - e.offsetX / map.clientWidth) * image.W * cell;
    panY = (0.5 - e.offsetY / map.clientHeight) * image.H * cell;
    draw();
  };
  loupe = MayatnikRhombLoupe.mount({
    stage,
    fieldCanvas: canvas,
    button: R("loupe"),
    sample({ clientX, clientY, columns, rows }) {
      const rect = canvas.getBoundingClientRect();
      const px = (clientX - rect.x) * ratio - left,
        py = (clientY - rect.y) * ratio - top;
      const x = Math.floor(
        ((px - (state.turn % 2 ? 0 : rowOffset(Math.floor(py / cell), cell))) * halves) / cell,
      );
      const y = Math.floor((py - (state.turn % 2 ? rowOffset(Math.floor(px / cell), cell) : 0)) / cell);
      return pen.getImageData(x - (columns >> 1), y - (rows >> 1), columns, rows);
    },
  });
  function showUI(full, hide) {
    zen = full;
    quiet = hide;
    root.classList.toggle("zen", zen);
    root.classList.toggle("quiet", quiet);
    press(R("zen"), zen);
    resize();
  }
  R("zen").onclick = () => showUI(!zen, false);
  async function fullscreen() {
    if (document.fullscreenElement) await document.exitFullscreen();
    else
      try {
        await document.documentElement.requestFullscreen();
      } catch {
        showUI(true, true);
      }
  }
  $("expand").onclick = fullscreen;
  document.onfullscreenchange = () => {
    press($("expand"), document.fullscreenElement);
    resize();
  };
  function modal(dialog) {
    const running = transport.playing;
    transport.pause();
    dialog.showModal();
    dialog.onclose = () => {
      if (running) transport.run();
    };
  }
  R("statistics-toggle").onclick = () => {
    statistics(SalutField.display(transport.frame, state));
    modal(R("statistics"));
  };
  $("about").onclick = () => modal($("help"));

  const mixer = SalutSound.mount({ state, save, press, player: () => transport });
  transport = mountSalutTransport({
    root,
    state,
    save,
    render,
    subframes: () => (state.layout === "cycle" ? phaseCount : 1),
  });
  $("origin").onclick = () => transport.seek(0);
  document.addEventListener("keydown", (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || document.querySelector("dialog[open]"))
      return;
    if (e.key === "Escape") {
      for (const el of groupRoot.querySelectorAll("details[open]")) el.open = false;
      showUI(false, false);
      return;
    }
    if (e.target.matches("input:not([type=range]),select,textarea")) return;
    if (
      e.code === "Space" &&
      !e.target.closest("button:not([data-romb-field-action]),a,summary,[role=button]")
    ) {
      e.preventDefault();
      if (!e.repeat) transport.toggle();
    }
    if (e.code === "KeyH") showUI(!quiet, !quiet);
    if (e.code === "KeyF") fullscreen();
    if (e.target.matches("input[type=range]") && !["Home", "End"].includes(e.key)) return;
    if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      transport.seek(e.key === "Home" ? 0 : SalutField.N);
    }
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      transport.step(e.key === "ArrowLeft" ? -1 : 1);
    }
  });
  const observer = new ResizeObserver(resize);
  try {
    observer.observe(stage, { box: "device-pixel-content-box" });
  } catch {
    observer.observe(stage);
  }
  window.addEventListener("resize", resize);
  resize();
  update();
  if (linked) transport.run(RhombTransport.delayAt(state.speed));
  else if (!matchMedia("(prefers-reduced-motion: reduce)").matches) transport.run(2400);
})();
