// Render button labels in place without replacing controls or event targets.
(() => {
  "use strict";
  if (!document.documentElement.matches("html.romb-draft-two:not(.romb-hub-four,.romb-hub-scene)")) return;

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
  const unfoldsTo = {fold:"normal", both:"narrow", "mini-fold":"mini", "mini-both":"mini-narrow",
    "micro-fold":"micro", "micro-both":"micro-narrow"};
  let groupFace = "fold";
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx || !document.fonts || !window.ResizeObserver) return;

  // Paint above overflow-clipped panels. The original 15px row remains the
  // sole pointer target, so moving directly to either neighbour always works.
  const zoomable = 'button, summary, .gz-half, .gz-hx:not(.gz-pair), .zgh-head, .romb-size-track output, .romb-checker-pair > .gz-pm';
  const preview = document.createElement("div");
  preview.id = "romb-serp-preview";
  preview.setAttribute("aria-hidden", "true");
  const loupe = document.getElementById("romb-loupe");
  const lift = document.getElementById("romb-serp-lift");
  let source = null;
  let hiddenCaption = null;

  function closePreview() {
    hiddenCaption?.removeAttribute("data-serp-lifted");
    hiddenCaption = source = null;
    preview.remove();
  }

  // The canvas uses the actual 16 ppem face, with a one-pixel outside
  // margin. Flood only blank pixels connected to the margin along an edge.
  // Everything still blank inside the ink is a counter (two for an 8).
  function counters(text, face, color, split) {
    const mask = document.createElement("canvas");
    const paint = mask.getContext("2d", {willReadFrequently:true});
    if (!paint) return null;
    paint.font = face;
    const w = mask.width = Math.ceil(paint.measureText(text).width) + (split ? 3 : 2);
    const h = mask.height = 18;
    paint.font = face;
    const baseline = face.includes("Micro") ? 12 : face.includes("Mini") ? 14 : 15;
    if (split) {
      paint.fillText(split[0], 1, baseline);
      paint.fillText(split[1], 2 + paint.measureText(split[0]).width, baseline);
    } else paint.fillText(text, 1, baseline);
    const bitmap = paint.getImageData(0, 0, w, h);
    const pixels = bitmap.data;
    const queue = [];
    function visit(i) {
      if (pixels[i * 4 + 3]) return;
      pixels[i * 4 + 3] = 255;
      queue.push(i);
    }
    visit(0);
    for (let next = 0; next < queue.length; next++) {
      const i = queue[next];
      if (i % w) visit(i - 1);
      if (i % w !== w - 1) visit(i + 1);
      if (i >= w) visit(i - w);
      if (i < w * (h - 1)) visit(i + w);
    }
    let empty = true;
    for (let i = 3; i < pixels.length; i += 4) {
      pixels[i] = pixels[i] ? 0 : 255;
      if (pixels[i]) empty = false;
    }
    if (empty) return null;
    paint.putImageData(bitmap, 0, 0);
    paint.globalCompositeOperation = "source-in";
    paint.fillStyle = color;
    paint.fillRect(0, 0, w, h);
    return mask;
  }

  function captionCase(part, text) {
    if (part.closest("[data-serp-mode]")) return text;
    return part.matches(".zgh-title, .romb-group-title") ? text.toUpperCase() : text.toLowerCase();
  }

  // Use the middle gap only when the ink spans an even number of pixels.
  // Narrow has a single trailing bearing and may have an odd advance.
  function titleParts(text) {
    const middle = Math.floor(text.length / 2);
    return [text.slice(0, middle), text.slice(middle)];
  }
  function centerTitle(part, split, face) {
    let skipGap = false;
    if (isNarrow(face)) {
      ctx.font = faces[face];
      skipGap = ctx.measureText(split.join("")).width % 2 === 0;
    }
    part.toggleAttribute("data-serp-no-gap", skipGap);
    part.dataset.serpFirst = split[0];
    part.dataset.serpLast = split[1];
  }

  // Lift only the visible text. No duplicate frame, hit area or icons.
  function showPreview(control) {
    if (lift?.getAttribute("aria-pressed") === "false") return closePreview();
    const edgeTab = control?.hasAttribute("data-grid-edge");
    // The full title replaces the short triangle label on hover.
    if (edgeTab && control.matches(":hover")) return closePreview();
    if (!control?.isConnected || (!edgeTab && control.offsetHeight !== 15) || loupe?.matches('[aria-pressed="true"]') ||
        control.closest("[data-find-results]") && !control.closest("[data-romb-hit]") ||
        control.closest(".romb-frame-speed, .zgh-pin, [contenteditable]") ||
        control.querySelector("input:not([type=hidden]),select,textarea")) return closePreview();
    const caption = control.querySelector(".gz-nm, .zgh-title, [data-serp-face]") || control;
    // Unfold just the vertical axis, retaining the selected master and width.
    if (control.closest("#romb-serp-font .romb-route-options")) return closePreview();
    const expanded = edgeTab ? "mini" : control.closest(".romb-control-group,#romb-level-groups")
      ? unfoldsTo[groupFace] : "normal";
    if (!expanded) return closePreview();
    const short = edgeTab ? caption.dataset.edgeLabel : caption.dataset.serpShort;
    const label = captionCase(caption, short || Array.from(caption.childNodes).filter(n => n.nodeType === Node.TEXT_NODE)
      .map(n => n.data).join("").trim().replace(/\s+/g, " "));
    const cap = caption.getBoundingClientRect();
    if (!cap.width || !/[0-9A-Za-zА-Яа-яЁё∅]/.test(label)) return closePreview();

    const box = control.getBoundingClientRect();
    const style = getComputedStyle(caption);
    const range = document.createRange();
    range.selectNodeContents(caption);
    let left = short ? cap.left + parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth)
      : range.getBoundingClientRect().left;
    const face = faces[expanded];
    ctx.font = face;
    const split = caption.matches(".zgh-title") ? titleParts(label) : null;
    const width = ctx.measureText(label).width + (split ? 1 : 0);
    if (split || (short && style.textAlign === "center")) left = cap.left + (cap.width - width) / 2;
    else if (short && style.textAlign === "right") {
      left = cap.right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth) - width;
    }
    ctx.font = main;
    if (left < box.left || left + width > box.right || (edgeTab && width > cap.width)) return closePreview();
    const offset = expanded.startsWith("micro") ? 16 : expanded.startsWith("mini") && !edgeTab ? 17 : 19;
    const top = Math.max(0, (edgeTab ? cap.bottom : box.bottom) - offset);
    if (hiddenCaption && hiddenCaption !== caption) closePreview();
    source = control;
    preview.toggleAttribute("data-serp-primary", control.hasAttribute("data-serp-primary"));
    hiddenCaption = caption;
    preview.style.left = left + "px";
    preview.style.top = top + "px";
    preview.style.color = edgeTab ? getComputedStyle(caption, "::after").color : style.color;
    const span = document.createElement("span");
    span.dataset.serpFace = expanded;
    span.textContent = label;
    if (split) centerTitle(span, split, expanded);
    const holes = counters(label, face, style.getPropertyValue("--romb-button-fill").trim() || "#132532", split);
    preview.replaceChildren();
    if (holes) preview.append(holes);
    preview.append(span);
    // Native picker lists are above every z-index in the document. Keep the
    // fixed caption in the same top layer as its button, including fullscreen.
    const host = control.closest("[popover],dialog[open]") || document.fullscreenElement || document.body;
    if (preview.parentNode !== host) host.append(preview);
    if (!preview.getClientRects().length) return closePreview();
    caption.setAttribute("data-serp-lifted", "");
  }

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
    if (source === hovered) preview.toggleAttribute("data-serp-primary", primary);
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
      if (source === hovered) preview.removeAttribute("data-serp-primary");
    }
    hovered = control;
    if (!hovered) return;
    if (event) originParity = parity(event);
    nextParity = originParity;
    if (!playback?.hasAttribute("data-playing") && !loupe?.matches('[aria-pressed="true"]')) {
      hovered.addEventListener("pointermove", moveChecker, {passive:true});
    }
  }

  function bindPreview() {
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
    if (lift) {
      const key = "romb-draft-two-serp-lift";
      try { lift.setAttribute("aria-pressed", String(localStorage.getItem(key) !== "0")); } catch { /* Default on. */ }
      lift.hidden = false;
      lift.addEventListener("click", () => {
        const on = lift.getAttribute("aria-pressed") !== "true";
        lift.setAttribute("aria-pressed", String(on));
        if (!on) closePreview();
        try { localStorage.setItem(key, on ? "1" : "0"); } catch { /* Session only. */ }
      });
    }
    // The keyboard can switch on the loupe without moving the pointer.
    if (playback) new MutationObserver(() => syncChecker()).observe(playback, {attributeFilter:["data-playing"]});
    if (loupe) new MutationObserver(() => { closePreview(); syncChecker(); })
      .observe(loupe, {attributeFilter:["aria-pressed"]});
    document.addEventListener("beforetoggle", event => {
      if (source && event.newState === "closed" && event.target.contains(source)) closePreview();
    }, true);
    document.addEventListener("pointerover", event => {
      if (event.pointerType === "touch" || event.buttons) return;
      const control = event.target.closest(zoomable);
      if (control !== hovered && control?.matches(".romb-control-group :is(button,summary,a.gz-hx,.gz-half,.zgh-head):not(.gz-pair,.romb-top-tab,[data-grid-edge])")) {
        syncChecker(control, event);
      }
      if (control !== source) showPreview(control);
    }, true);
    document.addEventListener("pointerout", event => {
      if (hovered && !hovered.contains(event.relatedTarget)) syncChecker(null);
      if (source && !source.contains(event.relatedTarget)) closePreview();
    }, true);
    document.addEventListener("focusin", event => {
      if (event.target.matches(":focus-visible")) showPreview(event.target.closest(zoomable));
    });
    document.addEventListener("focusout", closePreview);
    document.addEventListener("pointerdown", closePreview, true);
    document.addEventListener("click", event => {
      const control = event.target.closest(zoomable);
      if (!control || event.pointerType === "touch") return;
      requestAnimationFrame(() => {
        if (control.matches(":hover,:focus-visible")) showPreview(control);
      });
    }, true);
    document.addEventListener("keydown", event => { if (event.key === "Escape") closePreview(); });
    window.addEventListener("scroll", closePreview, true);
    window.addEventListener("resize", closePreview);
    window.addEventListener("blur", closePreview);
  }

  // Keep full names in the DOM and paint text-only captions in the group.
  function groupLabel(text) {
    if (text === "← стык") return "лев.";
    if (text === "стык →") return "прав.";
    if (!/[а-яёa-z]/.test(text)) return text; // Keep numeric rules and operators.
    return text.replace(/[←→↔↕↑↓▶↺↻△▽⌄]+/gu, " ").replace(/\s+/g, " ").trim();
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
    bindPreview();
    ctx.font = main;
    const pending = new Set();
    const panels = new Set();
    let frame = 0;
    function schedule(control) {
      pending.add(control);
      if (!frame) frame = requestAnimationFrame(update);
    }

    const picker = document.getElementById("romb-serp-font");
    if (picker) {
      const key = "romb-draft-two-serp-face";
      const summary = picker.querySelector("summary");
      const sizes = Array.from(picker.querySelectorAll("[data-serp-choice]"));
      const modes = Array.from(picker.querySelectorAll("[data-serp-mode]"));
      let size = sizes[0], mode = modes.find(item => item.dataset.serpMode === "fold");
      // The old single names (normal, mini, micro, fold, narrow) remain valid.
      let saved;
      try { saved = localStorage.getItem(key); } catch { /* Session only. */ }
      for (const s of sizes) for (const m of [null, ...modes]) {
        if (faceName(s.dataset.serpChoice, m?.dataset.serpMode ?? "full") === saved) {
          size = s;
          mode = m;
        }
      }
      function applyFace() {
        closePreview();
        groupFace = faceName(size.dataset.serpChoice, mode?.dataset.serpMode ?? "full");
        const height = Number(size.value) / (unfoldsTo[groupFace] ? 2 : 1);
        document.documentElement.toggleAttribute("data-serp-tall", height === 14);
        for (const item of sizes) item.setAttribute("aria-pressed", String(item === size));
        for (const item of modes) item.setAttribute("aria-pressed", String(item === mode));
        summary.querySelector(".gz-nm").textContent = "шрифт " + height + (isNarrow(groupFace) ? " узкий" : "");
        summary.setAttribute("aria-label", "Шрифт кнопок · " + size.getAttribute("aria-label") + " · " + (mode?.getAttribute("aria-label") ?? "Без сжатия"));
      }
      applyFace();
      picker.hidden = false;
      for (const choice of [...sizes, ...modes]) choice.addEventListener("click", () => {
        if (choice.dataset.serpChoice) size = choice;
        else mode = mode === choice ? null : choice;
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
      const inGroup = control.closest(".romb-control-group,#romb-level-groups");
      const buttonRow = !readout && (control.offsetHeight === 15 ||
        (inGroup && control.offsetHeight === 31 && document.documentElement.hasAttribute("data-serp-tall")) ||
        control.matches(".romb-checker-pair > .gz-pm"));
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
        const label = captionCase(part, text);
        ctx.font = main;
        // Three or more full-width digits cross the sloping sides at mid-height.
        const sizeTab = control.dataset.rombTab === "size" && /^\d+$/.test(label);
        const diamond = control.matches(".romb-size-diamond[data-small]") ?
          (label.length >= 4 ? "micro-narrow" : "micro") : null;
        const fixed = diamond || control.dataset.serpChoice || (control.dataset.serpMode ? "mini" : null) || (sizeTab && label.length >= 3 ? "narrow" : null) ||
          (control.matches(".romb-size-track output") && label.length >= 5 ? "mini" : null);
        const face = fixed || (readout ? "micro" : buttonRow ? (inGroup ? groupFace : "fold") :
          ctx.measureText(label).width <= space && control.clientHeight >= 16 ? "normal" : "mini");
        ctx.font = faces[face];
        if (heading) space -= isNarrow(face) ? 2 : 1;
        const canShorten = buttonRow && !part.childElementCount && /[А-Яа-яЁё]/.test(label) &&
          !part.matches("output,[style*='--swatches']");
        const plain = canShorten && control.closest(".romb-control-group") ? groupLabel(label) : label;
        const short = canShorten ? fitLabel(plain, space) || (plain !== label ? plain : "") : "";
        const title = heading ? short || label : "";
        // Chrome puts the baseline at ascent - 1 on the 15px row (+8
        // on a 31px row). Centre the actual ink including descenders.
        // An even ink height leaves the spare pixel below the caption.
        let shift = "";
        if (buttonRow && inGroup && part.matches(".gz-nm,.zgh-title") && !part.childElementCount) {
          const m = ctx.measureText(short || label);
          const offset = Math.floor((15 + m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2)
            - (m.fontBoundingBoxAscent - 1);
          if (Number.isInteger(offset) && offset) shift = offset + "px";
        }
        if (part.dataset.serpFace !== face || (part.dataset.serpShort || "") !== short ||
            part.style.getPropertyValue("--serp-ink-y") !== shift ||
            (heading && part.dataset.serpFirst + part.dataset.serpLast !== title)) {
          changes.push([part, face, short, title, shift]);
        }
      }
    }
    // Read visible rows in layout order. Hidden options and display:contents
    // wrappers must not change the side of the next caption.
    function collectRows(panel, alignments) {
      if (!panel.clientWidth) return;
      const rows = new Map();
      for (const control of panel.querySelectorAll("button,summary,a.gz-hx,.gz-half")) {
        if (!control.offsetWidth || control.closest(".romb-group-content,.romb-route-options") !== panel) continue;
        const box = control.getBoundingClientRect();
        if (!rows.has(box.top)) rows.set(box.top, []);
        rows.get(box.top).push(control);
      }
      let right = true;
      for (const y of [...rows.keys()].sort((a,b) => a-b)) {
        const row = rows.get(y);
        for (const control of row) {
          const half = control.matches(".gz-half") || (row.length === 2 && row[0].offsetWidth === row[1].offsetWidth);
          alignments.push([control, half, right && row.length === 1 && !half]);
        }
        right = !right;
      }
    }
    function update() {
      frame = 0;
      const alignments = [];
      for (const panel of panels) collectRows(panel, alignments);
      panels.clear();
      const changes = [];
      for (const control of pending) measure(control, changes);
      const refresh = source && (!source.isConnected || pending.has(source) || pending.has(source.querySelector(".zgh-title")));
      pending.clear();
      for (const [control, half, right] of alignments) {
        control.toggleAttribute("data-serp-half", half);
        control.toggleAttribute("data-serp-right", right);
      }
      for (const [part, face, short, title, shift] of changes) {
        if (shift) part.style.setProperty("--serp-ink-y", shift);
        else part.style.removeProperty("--serp-ink-y");
        if (title) centerTitle(part, titleParts(title), face);
        if (short) part.dataset.serpShort = short;
        else part.removeAttribute("data-serp-short");
        if (face) part.dataset.serpFace = face;
        else part.removeAttribute("data-serp-face");
      }
      if (refresh) showPreview(source);
    }

    const sizes = new ResizeObserver(entries => {
      for (const {target, contentRect} of entries) {
        const panel = target.closest(".romb-group-content,.romb-route-options");
        if (panel) panels.add(panel);
        if (panel || contentRect.width) schedule(target);
      }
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
      if (source && !source.isConnected) closePreview();
      for (const record of records) {
        if (preview.contains(record.target)) continue;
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
