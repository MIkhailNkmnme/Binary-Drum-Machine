// Render button labels in place without replacing controls or event targets.
(() => {
  "use strict";
  if (!document.documentElement.matches("html.romb-draft-two:not(.romb-hub-four,.romb-hub-scene)")) return;

  // Button geometry must also work before (or without) the optional fonts.
  const buttonPicker = document.getElementById("romb-button-size");
  if (buttonPicker) {
    const key = "romb-draft-two-button-height";
    const choices = Array.from(buttonPicker.querySelectorAll("[data-button-height]"));
    const summary = buttonPicker.querySelector("summary");
    function applySize(choice) {
      const height = choice.dataset.buttonHeight;
      document.documentElement.dataset.rombButtonHeight = height;
      for (const item of choices) item.setAttribute("aria-pressed", String(item === choice));
      summary.querySelector(".gz-nm").textContent = "Кнопки " + height;
      summary.setAttribute("aria-label", "Размер кнопок · " + choice.textContent.trim());
    }
    let saved;
    try { saved = localStorage.getItem(key); } catch { /* Session only. */ }
    applySize(choices.find(item => item.dataset.buttonHeight === saved) ||
      choices.find(item => item.dataset.buttonHeight === "24"));
    buttonPicker.hidden = false;
    for (const item of choices) item.addEventListener("click", () => {
      applySize(item);
      buttonPicker.open = false;
      try { localStorage.setItem(key, item.dataset.buttonHeight); } catch { /* Session only. */ }
    });
  }

  // A few captions in the shared templates predate automatic abbreviation.
  // Expand only built-in labels, before measuring them. Never rewrite entered names.
  const words = new Map(Object.entries({
    "Ромб-Маятнкъ":"Ромб-Маятник", "Зливк 0/1":"Заливка 0/1", "Зливк":"Заливка",
    "Палтр":"Палитра", "Шахмт":"Шахматка", "От врха":"От верха", "Искл.":"Исключить",
    "Урвни 7":"Уровни 7", "Урвни 7-1":"Уровни 7-1", "Урвни П":"Уровни пустот",
    "Чётъ":"Чётная", "Нечётъ":"Нечётная", "Чёт":"Чётные", "Нечёт":"Нечётные",
    "2 цв.":"2 цвета", "3 цв.":"3 цвета", "4 цв.":"4 цвета",
    "Съ пред. кадра":"С предыдущего кадра", "Безъ 1-го бита":"Без первого бита",
    "Верт.":"Вертикально", "Гориз.":"Горизонтально", "Диагон.":"По диагонали",
    "0 по чётн.":"0 по чётности", "Пред.":"Предыдущий кадр", "Пред. кадр":"Предыдущий кадр",
    "Пред. шахм.":"Предыдущая шахматка", "Зерк.":"Зеркало", "Сдвигъ":"Сдвиг",
    "Л чёт · П нечёт":"Слева чётные, справа нечётные", "Л нечёт · П чёт":"Слева нечётные, справа чётные",
    "2Рмба":"2 ромба", "Оснва":"Основа", "4 стор.":"4 стороны", "Фиксъ":"Закрепить",
    "Схранть":"Сохранить", "Загрзть":"Загрузить", "Зкрыть":"Закрыть",
    "Низъ · зерк.":"Зеркальный низ", "Низ-Зерк-Инверс":"Зеркальный низ с инверсией",
    "Центръ ↺":"Центр ↺", "Центръ":"Центр", "Маятникъ":"Маятник", "Дзнъ":"Дзен", "Фонъ":"Фон",
    "По час.":"По часовой", "Противъ":"Против часовой", "Встречн.":"Встречные",
    "Лев. ↔ прав.":"Левая ↔ правая", "↔ Антиходъ":"↔ Антиход", "Обе стор.":"Обе стороны",
    "1 · Нечёт":"1 · Нечётные", "0 · Чёт":"0 · Чётные", "Треугъ":"Треугольник",
    "Скр.":"Скрыть", "Ориг.":"Оригинал", "Выкл.":"Выключено", "Низ зерк.":"Зеркальный низ",
    "Обычн.":"Обычный", "Л/П":"Лево и право", "В/Н":"Верх и низ", "Черед":"По очереди"
  }));
  function expandBuiltIn(node) {
    const text = node.data.trim();
    const full = words.get(text);
    if (full && !node.parentElement?.closest(".hubPresetName,[contenteditable]")) {
      node.data = node.data.replace(text, full);
    }
    return node.data;
  }
  for (const root of [document, ...Array.from(document.querySelectorAll("template"), t => t.content)]) {
    for (const part of root.querySelectorAll("button, summary, .gz-nm, .gz-pm, .romb-draft-caption, option[value]")) {
      for (const node of part.childNodes) if (node.nodeType === Node.TEXT_NODE) expandBuiltIn(node);
    }
  }

  const controls = 'button, summary, .gz-half, .gz-hx:not(.gz-pair), .zgh-title, .romb-size-track output, .romb-checker-pair > .gz-pm, #romb-level-groups .level-parity output';
  const skip = 'svg, .gz-ic, .zgh-icon, .zgh-pin, .zgh-arrow, .romb-draft-reload, [contenteditable], .hubPresetName';
  const main = '16px "Zerk Serp"';
  const mini = '16px "Zerk Serp Mini"';
  const micro = '16px "Zerk Serp Micro"';
  const fold = '16px "Zerk Serp Fold"';
  const narrow = '16px "Zerk Serp Narrow"';
  const faces = {normal:main, mini, micro, fold, narrow,
    classic:'16px "Zerk Serp 807"', "classic-mini":'16px "Zerk Serp Mini 807"',
    "both":'16px "Zerk Serp Both"',
    "mini-fold":'16px "Zerk Serp Mini Fold"',
    "mini-narrow":'16px "Zerk Serp Mini Narrow"',
    "mini-both":'16px "Zerk Serp Mini Both"',
    "micro-fold":'16px "Zerk Serp Micro Fold"',
    "micro-narrow":'16px "Zerk Serp Micro Narrow"',
    "micro-both":'16px "Zerk Serp Micro Both"',
  };
  const isNarrow = face => /(?:narrow|both)$/.test(face);
  const faceName = (size, mode) => mode === "full" ? size : size === "normal" ? mode : size + "-" + mode;
  let groupFace = "auto";
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx || !document.fonts || !window.ResizeObserver) return;

  const checkerTargets = 'button, summary, .gz-half, .gz-hx:not(.gz-pair), .zgh-head, .romb-size-track output, .romb-checker-pair > .gz-pm';
  const loupe = document.getElementById("romb-loupe");
  // Attach movement only to the hovered button while playback is stopped.
  // Read pointer coordinates, never layout. The normal hover is the first
  // phase; moving to the opposite parity restores the primary diagonal.
  const playback = document.getElementById("romb-field-actions");
  let hovered = null, checkerFrame = 0, originParity = 0, nextParity = 0;
  function parity(event) {
    return (Math.floor(event.clientX) + Math.floor(event.clientY)) & 1;
  }
  function paintChecker() {
    checkerFrame = 0;
    const primary = nextParity !== originParity;
    if (hovered.hasAttribute("data-serp-primary") === primary) return;
    hovered.toggleAttribute("data-serp-primary", primary);
  }
  function moveChecker(event) {
    if (event.buttons || event.pointerType === "touch") return;
    const cell = parity(event);
    if (cell === nextParity) return;
    nextParity = cell;
    if (!checkerFrame) checkerFrame = requestAnimationFrame(paintChecker);
  }
  function syncChecker(control = hovered, event) {
    if (checkerFrame) cancelAnimationFrame(checkerFrame);
    checkerFrame = 0;
    if (hovered) {
      hovered.removeEventListener("pointermove", moveChecker);
      hovered.removeAttribute("data-serp-primary");
    }
    hovered = control;
    if (!hovered) return;
    if (event) originParity = parity(event);
    nextParity = originParity;
    if (!playback?.hasAttribute("data-playing") && !loupe?.matches('[aria-pressed="true"]')) {
      hovered.addEventListener("pointermove", moveChecker, {passive:true});
    }
  }

  function bindButtonEffects() {
    const power = document.getElementById("romb-serp-power");
    if (power) {
      const key = "romb-draft-two-serp-power";
      function setLights(on) {
        power.setAttribute("aria-pressed", String(on));
        document.getElementById("rhomb-pendulum").toggleAttribute("data-serp-dark", !on);
      }
      let on = true;
      try { on = localStorage.getItem(key) !== "0"; } catch { /* Default on. */ }
      setLights(on);
      power.hidden = false;
      power.addEventListener("click", () => {
        on = !on;
        setLights(on);
        try { localStorage.setItem(key, on ? "1" : "0"); } catch { /* Session only. */ }
      });
    }
    // The keyboard can switch on the loupe without moving the pointer.
    if (playback) new MutationObserver(() => syncChecker()).observe(playback, {attributeFilter:["data-playing"]});
    if (loupe) new MutationObserver(() => syncChecker())
      .observe(loupe, {attributeFilter:["aria-pressed"]});
    document.addEventListener("pointerover", event => {
      if (event.pointerType === "touch" || event.buttons) return;
      const control = event.target.closest(checkerTargets);
      if (control !== hovered && control?.matches(".romb-control-group :is(button,summary,a.gz-hx,.gz-half,.zgh-head):not(.gz-pair,.romb-top-tab)")) {
        syncChecker(control, event);
      }
    }, true);
    document.addEventListener("pointerout", event => {
      if (hovered && !hovered.contains(event.relatedTarget)) syncChecker(null);
    }, true);
  }

  function fitLabel(label, space) {
    if (space <= 0 || ctx.measureText(label).width <= space) return "";
    const letters = Array.from(label);
    let start = 0, end = letters.length;
    while (start + 1 < end) {
      const mid = Math.floor((start + end) / 2);
      if (ctx.measureText(letters.slice(0, mid).join("") + ".").width <= space) start = mid;
      else end = mid;
    }
    return letters.slice(0, start).join("").replace(/[\s.,·:—–-]+$/u, "") + ".";
  }

  function start() {
    bindButtonEffects();
    ctx.font = main;
    const pending = new Set();
    let frame = 0;
    function schedule(control) {
      pending.add(control);
      if (!frame) frame = requestAnimationFrame(update);
    }

    const picker = document.getElementById("romb-serp-font");
    if (picker) {
      // Start with automatic fitting even on devices that stored a compressed face.
      // Keep the previous preference intact for older releases.
      const key = "romb-draft-two-serp-face-894";
      const auto = picker.querySelector("[data-serp-auto]");
      const summary = picker.querySelector("summary");
      const sizes = Array.from(picker.querySelectorAll("[data-serp-choice]"));
      const modes = Array.from(picker.querySelectorAll("[data-serp-mode]"));
      let size = null, mode = null;
      let saved;
      try { saved = localStorage.getItem(key); } catch { /* Session only. */ }
      for (const s of sizes) for (const m of [null, ...modes]) {
        if (faceName(s.dataset.serpChoice, m?.dataset.serpMode ?? "full") === saved) {
          size = s;
          mode = m;
        }
      }
      function applyFace() {
        groupFace = size ? faceName(size.dataset.serpChoice, mode?.dataset.serpMode ?? "full") : "auto";
        auto.setAttribute("aria-pressed", String(!size));
        for (const item of sizes) item.setAttribute("aria-pressed", String(item === size));
        for (const item of modes) item.setAttribute("aria-pressed", String(item === mode));
        const label = summary.querySelector(".gz-nm");
        if (!size) {
          label.textContent = "Шрифт авто";
          summary.setAttribute("aria-label", auto.getAttribute("aria-label"));
          return;
        }
        const height = Number(size.value) / (/(?:fold|both)$/.test(groupFace) ? 2 : 1);
        label.textContent = "Шрифт " + height + (isNarrow(groupFace) ? " узкий" : "");
        summary.setAttribute("aria-label", "Шрифт кнопок · " + size.getAttribute("aria-label") + " · " + (mode?.getAttribute("aria-label") ?? "Без сжатия"));
      }
      applyFace();
      picker.hidden = false;
      for (const choice of [auto, ...sizes, ...modes]) choice.addEventListener("click", () => {
        if (choice === auto) size = mode = null;
        else if (choice.dataset.serpChoice) size = choice;
        else {
          size ??= sizes[0];
          mode = mode === choice ? null : choice;
        }
        applyFace();
        try { localStorage.setItem(key, groupFace); } catch { /* Session only. */ }
        for (const control of document.querySelectorAll(controls)) schedule(control);
      });
    }

    // Measure against the container, never against a caption that shrinks
    // to its own text. Switching faces must not change the size decision.
    function measure(control, changes) {
      if (!control.isConnected || !control.clientWidth) return;
      const readout = control.matches("#romb-level-groups .level-parity output");
      const inGroup = !control.closest(".romb-top-tab") && control.closest(
        ".romb-control-group,#romb-level-groups,#romb-level-table,#romb-manual-menu,#romb-phase-panel,#romb-ink-lab,.romb-links");
      const style = getComputedStyle(control);
      const inner = control.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const horizontal = style.display.includes("flex") && style.flexDirection.startsWith("row");
      const gap = parseFloat(style.columnGap) || 0;
      const parts = [control, ...control.querySelectorAll("span, strong, b, output")];
      for (const part of parts) {
        if (part.closest(controls) !== control || part.closest(skip)) continue;
        const text = Array.from(part.childNodes)
          .filter(node => node.nodeType === Node.TEXT_NODE)
          .map(expandBuiltIn).join("").replace(/\s+/g," ").trim();
        // Transport arrows, symbol-only controls and icon fonts keep their own metrics.
        if (!/[0-9A-Za-zА-Яа-яЁё∅]/.test(text)) {
          if (part.hasAttribute("data-serp-face")) changes.push([part, ""]);
          continue;
        }
        let space = inner;
        if (horizontal) {
          for (const sibling of control.children) {
            if (sibling.contains(part) || !sibling.offsetWidth) continue;
            const css = getComputedStyle(sibling);
            if (css.position === "absolute" || css.position === "fixed") continue;
            space -= sibling.offsetWidth + parseFloat(css.marginLeft) + parseFloat(css.marginRight) + gap;
          }
        }
        // Keep ink away from the sloping tips on the small diamond and hexagon.
        if (control.matches(".gz-half, .romb-size-track output, #romb-level-groups button")) {
          space = Math.min(space, control.clientWidth - 12);
        }
        const type = getComputedStyle(part);
        const heading = part.matches(".zgh-title");
        if (type.fontSize === "0px" && !heading && !part.hasAttribute("data-serp-short")) continue;
        const label = type.textTransform === "uppercase" ? text.toUpperCase() :
          type.textTransform === "lowercase" ? text.toLowerCase() : text;
        ctx.font = inGroup ? faces.classic : main;
        // Three or more full-width digits cross the sloping sides at mid-height.
        const sizeTab = control.dataset.rombTab === "size" && /^\d+$/.test(label);
        const diamond = control.matches(".romb-size-diamond[data-small]") ?
          (label.length >= 4 ? "micro-narrow" : "micro") : null;
        const fixed = diamond || control.dataset.serpChoice || (control.dataset.serpMode ? "mini" : null) || (sizeTab && label.length >= 3 ? "narrow" : null) ||
          (control.matches(".romb-size-track output") && label.length >= 5 ? "mini" : null);
        // The original two proportional masters share a 16px line box.
        // Measure the real caption after subtracting icons and side controls.
        const fits = ctx.measureText(label).width <= space && control.clientHeight >= 16;
        const face = fixed || (inGroup ?
          (groupFace === "auto" ? (fits ? "classic" : "classic-mini") : groupFace) :
          readout ? "micro" : control.offsetHeight === 15 ? "fold" : fits ? "normal" : "mini");
        ctx.font = faces[face];
        const canShorten = inGroup && !part.childElementCount && /[А-Яа-яЁё]/.test(label) &&
          !part.matches("output,[style*='--swatches']");
        const short = canShorten ? fitLabel(label, space) : "";
        if (part.dataset.serpFace !== face || (part.dataset.serpShort || "") !== short) {
          changes.push([part, face, short]);
        }
      }
    }
    function update() {
      frame = 0;
      const changes = [];
      for (const control of pending) measure(control, changes);
      pending.clear();
      for (const [part, face, short] of changes) {
        if (short) part.dataset.serpShort = short;
        else part.removeAttribute("data-serp-short");
        if (face) part.dataset.serpFace = face;
        else part.removeAttribute("data-serp-face");
      }
    }

    const sizes = new ResizeObserver(entries => {
      for (const {target, contentRect} of entries) if (contentRect.width) schedule(target);
    });
    function discover(root) {
      if (root.nodeType !== Node.ELEMENT_NODE) return;
      if (root.matches(controls)) sizes.observe(root);
      for (const control of root.querySelectorAll(controls)) sizes.observe(control);
    }
    discover(document.body);
    // Captions, cloned controls and palette buttons can change after startup.
    new MutationObserver(records => {
      if (hovered && !hovered.isConnected) syncChecker(null);
      for (const record of records) {
        const target = record.type === "characterData" ? record.target.parentElement : record.target;
        const control = target?.closest(controls);
        if (control) schedule(control);
        for (const node of record.addedNodes) if (node.nodeType === Node.ELEMENT_NODE) discover(node);
        for (const node of record.removedNodes) {
          if (node.nodeType !== Node.ELEMENT_NODE || node.isConnected) continue;
          sizes.unobserve(node);
          for (const child of node.querySelectorAll(controls)) sizes.unobserve(child);
        }
      }
    }).observe(document.body, {subtree:true, childList:true, characterData:true});
  }

  // If a font is unavailable, retain the original readable UI.
  Promise.all(Object.values(faces).map(font => document.fonts.load(font)))
    .then(faces => { if (faces.every(list => list.length)) start(); })
    .catch(() => {});
})();
