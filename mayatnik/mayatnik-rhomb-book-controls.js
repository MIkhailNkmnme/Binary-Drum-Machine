(() => {
  "use strict";

  const counts = {quarters:8, halves:4, planes:2};
  const degrees = [0, 90, 180, 270, 360];
  const motions = ["page", "down", "up"];
  const cameras = {
    all:["4 стороны", "Показать все четыре стороны одновременно"],
    front:["Спереди", "Посмотреть на книгу спереди"],
    right:["Справа", "Посмотреть на книгу справа"],
    back:["Сзади", "Посмотреть на книгу сзади"],
    left:["Слева", "Посмотреть на книгу слева"],
    angle:["Под углом", "Посмотреть на рисунки двух плоскостей под углом"],
    top:["Сверху", "Посмотреть на книгу сверху вдоль общего корешка"]
  };
  const quarterTurn = Math.PI / 2;
  const clamp01 = value => Math.max(0, Math.min(1, value));
  const short = value => window.HubButtonText?.shortCaption(value) ?? value;

  function readLayout(mode, saved) {
    const ids = Array.from({length:counts[mode]}, (_, i) => i);
    const ordered = Array.isArray(saved?.order) && saved.order.length === ids.length &&
      ids.every(id => saved.order.includes(id));
    const parts = ids.map(id => {
      const rule = saved?.parts?.[id];
      return {
        angle: degrees.includes(rule?.angle) ? rule.angle : 90,
        direction: rule?.direction === -1 ? -1 : 1,
        motion: motions.includes(rule?.motion) ? rule.motion : "page"
      };
    });
    return {order:ordered ? saved.order.slice() : ids, selected:ids.includes(saved?.selected) ? saved.selected : -1, parts};
  }

  function readState(saved) {
    const mode = Object.keys(counts).includes(saved?.mode) ? saved.mode : "halves";
    const layouts = {};
    for (const name of Object.keys(counts)) layouts[name] = readLayout(name, saved?.layouts?.[name]);
    let projection = "all";
    if (Object.keys(cameras).includes(saved?.projection)) projection = saved.projection;
    else if (typeof saved?.overhead === "boolean") projection = saved.overhead ? "top" : "angle";
    return {mode, layouts, together:saved?.together === true, projection, holdFrame:saved?.holdFrame === true, xor:saved?.xor !== false};
  }

  function partName(mode, id) {
    if (mode === "planes") return id === 0 ? "А" : "Б";
    const leaf = id % 4;
    const name = (leaf % 2 === 0 ? "А" : "Б") + (leaf < 2 ? "1" : "2");
    return mode === "quarters" ? name + (id < 4 ? " ↑" : " ↓") : name;
  }

  function describePart(mode, id) {
    const leaf = id % 4;
    const plane = "Плоскость " + (leaf % 2 === 0 ? "А" : "Б");
    if (mode === "planes") return plane;
    const side = leaf < 2 ? "правая" : "левая";
    if (mode === "halves") return plane + ", " + side + " половина";
    return plane + ", " + side + (id < 4 ? " верхняя" : " нижняя") + " четверть";
  }

  function create(panel, changed) {
    let state = readState();
    let lastSlot = 0;
    let spans = [];
    const layout = () => state.layouts[state.mode];

    function makeButton(text, title, action, className = "gz-hx") {
      const button = document.createElement("button");
      button.type = "button";
      button.className = className;
      button.title = title;
      button.setAttribute("aria-label", title);
      const name = document.createElement("span");
      name.className = "gz-nm";
      name.textContent = short(text);
      name.dataset.userLabel = "";
      button.append(name);
      button.addEventListener("click", action);
      return button;
    }

    function pair(title, first, second) {
      const row = document.createElement("div");
      row.className = "gz-hx gz-pair gz-split romb-step-pair";
      row.setAttribute("role", "group");
      row.setAttribute("aria-label", title);
      const buttons = [first, second].map(([label, help, action], index) =>
        makeButton(label, help, action, "gz-half gz-h" + index));
      row.append(...buttons);
      panel.append(row);
      return buttons;
    }

    function select(title, options, action) {
      const label = document.createElement("label");
      label.className = "gz-hx";
      const choice = document.createElement("select");
      choice.setAttribute("aria-label", title);
      choice.title = title;
      for (const [id, name] of options) {
        const option = new Option(short(name), id);
        option.setAttribute("aria-label", name);
        choice.add(option);
      }
      choice.addEventListener("change", () => action(choice.value));
      label.append(choice);
      panel.append(label);
      return choice;
    }

    function update(kind) {
      sync();
      changed(kind);
    }

    function setGlobal(key, value, kind) {
      if (state[key] === value) return;
      state[key] = value;
      update(kind);
    }

    function selection() {
      const {parts, selected} = layout();
      return selected < 0 ? parts : [parts[selected]];
    }

    function edit(key, valueFor) {
      let different = false;
      for (const rule of selection()) {
        const value = valueFor(rule);
        if (rule[key] === value) continue;
        rule[key] = value;
        different = true;
      }
      if (different) update("motion");
    }

    function moveSelected(offset) {
      const {order, selected} = layout();
      const from = order.indexOf(selected), to = from + offset;
      if (from < 0 || to < 0 || to >= order.length) return;
      [order[from], order[to]] = [order[to], order[from]];
      update("motion");
    }

    const subdivision = select("Разбиение каждой плоскости книги", [
      ["quarters", "¼ · Четверти"], ["halves", "½ · Половины"], ["planes", "1 · Плоскости"]
    ], value => setGlobal("mode", value, "motion"));
    const timing = pair("Когда поворачивать части",
      ["По очереди", "Поворачивать части в выбранном порядке", () => setGlobal("together", false, "motion")],
      ["Вместе", "Все части начинают и заканчивают поворот вместе", () => setGlobal("together", true, "motion")]);
    const cameraChoice = id => [...cameras[id], () => setGlobal("projection", id, "geometry")];
    const all = makeButton(...cameraChoice("all"));
    all.setAttribute("aria-label", "Все стороны");
    panel.append(all);
    const [front, back] = pair("Передняя и задняя стороны книги", cameraChoice("front"), cameraChoice("back"));
    const [left, right] = pair("Боковые стороны книги", cameraChoice("left"), cameraChoice("right"));
    const [oblique, top] = pair("Дополнительные виды книги", cameraChoice("angle"), cameraChoice("top"));
    const cameraButtons = {all, front, right, back, left, angle:oblique, top};
    const hold = makeButton("Удержать кадр", "Вращать створки на текущем кадре Маятника. Повторное нажатие возвращает ход поля",
      () => setGlobal("holdFrame", !state.holdFrame, "transport"));
    panel.append(hold);
    const xor = makeButton("XOR", "Побитовое наложение пересекающихся рисунков по XOR", () => setGlobal("xor", !state.xor));
    panel.append(xor);
    const target = select("Какие части редактировать. Номера показывают порядок движения", [], value => {
      layout().selected = Number(value);
      update();
    });
    const orderButtons = pair("Позиция выбранной части в очереди",
      ["← Раньше", "Переместить выбранную часть на одну позицию раньше", () => moveSelected(-1)],
      ["Позже →", "Переместить выбранную часть на одну позицию позже", () => moveSelected(1)]);
    const angle = select("Угол поворота выбранных частей за один исходный кадр", [
      ["mixed", "Разные углы"], ["0", "0° · Покой"], ["90", "90° · Четверть"], ["180", "180° · Половина"],
      ["270", "270° · Три четверти"], ["360", "360° · Оборот"]
    ], value => edit("angle", () => Number(value)));
    angle.options[0].disabled = true;
    const direction = pair("Направление поворота при взгляде сверху",
      ["↻", "Вращать выбранные части по часовой стрелке при взгляде сверху", () => edit("direction", () => 1)],
      ["↺", "Вращать выбранные части против часовой стрелки при взгляде сверху", () => edit("direction", () => -1)]);
    const movement = pair("Движение выбранных частей",
      ["Лист", "Перелистывать выбранные части целиком", () => edit("motion", () => "page")],
      ["Скрутка", "Поворачивать ряды выбранных частей волной", () => edit("motion", rule => rule.motion === "page" ? "down" : rule.motion)]);
    const wave = pair("Откуда начинается волна скрутки в каждой части",
      ["Сверху ↓", "Начинать скрутку от верхнего края выбранной части", () => edit("motion", rule => rule.motion === "page" ? "page" : "down")],
      ["Снизу ↑", "Начинать скрутку от нижнего края выбранной части", () => edit("motion", rule => rule.motion === "page" ? "page" : "up")]);

    function pressed(button, value) {
      button.setAttribute("aria-pressed", String(value));
    }

    function showChoice(button, rules, matches) {
      const hits = rules.filter(matches).length;
      pressed(button, hits === 0 ? false : hits === rules.length ? true : "mixed");
    }

    function sync() {
      const {order, selected, parts} = layout();
      lastSlot = 0;
      spans = [];
      for (const id of order) {
        const duration = parts[id].angle / 90 * 12;
        spans[id] = {start:state.together ? 0 : lastSlot, duration};
        lastSlot = state.together ? Math.max(lastSlot, duration) : lastSlot + duration;
      }
      if (state.together) for (const span of spans) span.duration = lastSlot;

      subdivision.value = state.mode;
      pressed(timing[0], !state.together);
      pressed(timing[1], state.together);
      pressed(hold, state.holdFrame);
      for (const [id, button] of Object.entries(cameraButtons)) pressed(button, state.projection === id);
      pressed(xor, state.xor);
      const partOptions = order.map((id, position) => {
        const leaf = id % 4;
        const plane = leaf % 2 === 0 ? "А" : "Б";
        const side = leaf < 2 ? "правая" : "левая";
        const name = state.mode === "planes" ? short("Плоскость") + " " + plane :
          plane + " · " + short(side) + (state.mode === "quarters" ? (id < 4 ? " ↑" : " ↓") : "");
        const option = new Option((position + 1) + ". " + name, id);
        const description = (position + 1) + ". " + describePart(state.mode, id);
        option.title = description;
        option.setAttribute("aria-label", description);
        return option;
      });
      target.replaceChildren(new Option(short("Все части"), "-1"), ...partOptions);
      target.value = String(selected);
      const position = order.indexOf(selected);
      orderButtons[0].disabled = state.together || position <= 0;
      orderButtons[1].disabled = state.together || position < 0 || position >= order.length - 1;

      const rules = selection();
      angle.value = rules.every(rule => rule.angle === rules[0].angle) ? String(rules[0].angle) : "mixed";
      showChoice(direction[0], rules, rule => rule.direction === 1);
      showChoice(direction[1], rules, rule => rule.direction === -1);
      showChoice(movement[0], rules, rule => rule.motion === "page");
      showChoice(movement[1], rules, rule => rule.motion !== "page");
      const twisted = rules.filter(rule => rule.motion !== "page");
      wave[0].parentElement.hidden = !twisted.length;
      showChoice(wave[0], twisted, rule => rule.motion === "down");
      showChoice(wave[1], twisted, rule => rule.motion === "up");
    }

    // A full turn is split into 48 intervals. Slot zero and the last slot
    // show both endpoints with the current source frame still in place.
    function angles(slot, turn) {
      const mode = state.mode;
      const poses = layout().parts.map((rule, id) => {
        const {start, duration} = spans[id];
        const progress = duration ? clamp01((slot - start) / duration) : 0;
        const delta = rule.direction * rule.angle * Math.PI / 180;
        return {base:(turn % 4) * delta, delta, progress, motion:rule.motion};
      });
      return (leaf, band, rowFraction) => {
        const id = mode === "planes" ? leaf % 2 : mode === "quarters" ? band * 4 + leaf : leaf;
        const {base, delta, progress, motion} = poses[id];
        let travel = progress;
        if (motion !== "page") {
          const row = mode === "quarters" ? clamp01(2 * rowFraction - band) : rowFraction;
          travel = clamp01(2 * progress - (motion === "down" ? row : 1 - row));
        }
        return leaf * quarterTurn + base + delta * travel;
      };
    }

    function label(slot) {
      if (!lastSlot) return "0°";
      if (state.together) return "Все · " + slot + "/" + lastSlot;
      const {order} = layout();
      const moving = order.filter(id => spans[id].duration > 0);
      const id = moving.find(id => slot < spans[id].start + spans[id].duration) ?? moving.at(-1);
      return partName(state.mode, id) + " · " + (slot - spans[id].start) + "/" + spans[id].duration;
    }

    function capture() {
      const layouts = {};
      for (const [mode, {parts, selected, order}] of Object.entries(state.layouts)) {
        const settings = {};
        if (selected >= 0) settings.selected = selected;
        if (order.some((id, index) => id !== index)) settings.order = order.slice();
        if (parts.some(rule => rule.angle !== 90 || rule.direction !== 1 || rule.motion !== "page")) {
          settings.parts = parts.map(rule => ({...rule}));
        }
        if (Object.keys(settings).length) layouts[mode] = settings;
      }
      return {mode:state.mode, together:state.together, projection:state.projection, holdFrame:state.holdFrame,
        overhead:state.projection === "top", xor:state.xor, layouts};
    }

    sync();
    return {
      get projection() { return state.projection; },
      get holdFrame() { return state.holdFrame; },
      get overhead() { return state.projection === "top"; },
      get xor() { return state.xor; },
      get lastSlot() { return lastSlot; },
      restore(saved) { state = readState(saved); sync(); },
      capture, angles, label
    };
  }

  window.MayatnikRhombBookControls = {create};
})();
