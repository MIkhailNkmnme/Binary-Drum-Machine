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
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx || !document.fonts || !window.ResizeObserver) return;

  // Paint above overflow-clipped panels. The original 15px row remains the
  // sole pointer target, so moving directly to either neighbour always works.
  const zoomable = 'button, summary, .gz-half, .gz-hx:not(.gz-pair), .zgh-head, .romb-size-track output, .romb-checker-pair > .gz-pm';
  const preview = document.createElement("div");
  preview.id = "romb-serp-preview";
  preview.setAttribute("aria-hidden", "true");
  const loupe = document.getElementById("romb-loupe");
  let source = null;

  function closePreview() {
    source = null;
    preview.remove();
  }

  function showPreview(control) {
    const edgeTab = control?.hasAttribute("data-grid-edge");
    if (!control?.isConnected || (!edgeTab && control.offsetHeight !== 15) || loupe?.matches('[aria-pressed="true"]') ||
        control.closest("[data-find-results]") && !control.closest("[data-romb-hit]") ||
        control.closest(".romb-frame-speed, .zgh-pin, [contenteditable]") ||
        control.querySelector("input:not([type=hidden]),select,textarea")) return closePreview();
    const box = control.getBoundingClientRect();
    const caption = control.querySelector(".gz-nm, .zgh-title, [data-serp-face]") || control;
    const marks = [...control.querySelectorAll(".gz-ic,.zgh-icon,.zgh-arrow,.zgh-pin,.romb-color-swatch,:scope > svg,#romb-turn-field > span:last-child")]
      .filter(el => el.getBoundingClientRect().width && getComputedStyle(el).visibility === "visible");
    const full = caption === control && marks.length
      ? Array.from(control.childNodes).filter(n => n.nodeType === Node.TEXT_NODE).map(n => n.data).join("")
      : caption.textContent;
    const label = full.toLowerCase().trim().replace(/\s+/g, " ");
    if (!box.width || !(label || marks.length)) return closePreview();

    // Keep the same origin as the folded glyphs. Short captions paint a
    // pseudo-element instead of the original text, so measure its prefix.
    const range = document.createRange();
    range.selectNodeContents(caption);
    const ink = range.getBoundingClientRect();
    const short = edgeTab ? caption.dataset.edgeLabel : caption.dataset.serpShort;
    const cap = caption.getBoundingClientRect();
    if (edgeTab) ctx.font = micro;
    const prefixWidth = short ? ctx.measureText(short).width : ink.width;
    if (edgeTab) ctx.font = main;
    let origin = short ? cap.left + (cap.width - prefixWidth) / 2 : ink.left;
    // In the full view each pin occupies 15px at its end of the row.
    if (edgeTab) origin = Math.max(box.left + 18, Math.min(origin, box.right - 18 - prefixWidth));
    const extra = short ? Math.max(0, ctx.measureText(label).width - prefixWidth) : 0;
    const limit = document.documentElement.clientWidth;
    const top = box.top;
    const tip = 7.5;
    const items = marks.map(el => {
      let rect = el.getBoundingClientRect();
      if (edgeTab && el.matches(".zgh-pin")) {
        const x = el.matches(".zgh-pin-left") ? box.left : box.right - rect.width;
        rect = new DOMRect(x, box.bottom - 14, rect.width, rect.height);
      }
      return {el, rect, before:rect.left < origin};
    });
    const trailing = items.filter(i => !i.before);
    const leading = items.filter(i => i.before);
    const end = Math.min(box.right - tip, ...trailing.map(i => i.rect.left - 3));
    const start = Math.max(box.left + tip, ...leading.map(i => i.rect.right + 3));
    const growRight = extra ? Math.max(0, origin + prefixWidth + extra - end) : 0;
    const growLeft = extra ? Math.max(0, start - origin + extra) : 0;
    const reverse = box.right + growRight > limit;
    const growth = Math.min(reverse ? box.left : limit - box.right, reverse ? growLeft : growRight);
    const left = reverse ? box.left - growth : box.left;
    const width = box.width + growth;
    const textX = reverse ? Math.max(origin - extra, start - growth) : origin;
    const space = end + (reverse ? 0 : growth) - textX;

    source = control;
    const css = getComputedStyle(control);
    const edge = css.getPropertyValue("--c") || css.getPropertyValue("--cyan") || "#82dcff";
    const selected = control.matches('[aria-pressed=true],[aria-expanded=true],[aria-selected=true],.gz-on');
    preview.style.setProperty("--edge", edge);
    preview.style.setProperty("--rim", selected ? "2px" : "1px");
    preview.style.setProperty("--tip", tip + "px");
    preview.style.left = left + "px";
    preview.style.top = top + "px";
    preview.style.height = box.height + "px";
    preview.style.width = width + "px";
    preview.style.color = control.matches(":disabled") ? "#99a9b1" : selected ? edge : "#e3f5ff";
    preview.replaceChildren();
    for (const {el, rect, before} of items) {
      const style = getComputedStyle(el);
      const mark = document.createElement("i");
      const shift = before === reverse ? (reverse ? -growth : growth) : 0;
      Object.assign(mark.style, {
        left:rect.left + shift - left + "px", top:rect.top - top + "px",
        width:rect.width + "px", height:rect.height + "px", color:style.color,
        font:style.font, background:style.background, border:style.border, borderRadius:style.borderRadius
      });
      const svg = el.matches("svg") ? el : el.querySelector("svg");
      if (svg) {
        const copy = svg.cloneNode(true);
        copy.removeAttribute("id");
        for (const node of copy.querySelectorAll("[id]")) node.removeAttribute("id");
        const paint = getComputedStyle(svg);
        for (const prop of ["color","fill","stroke","strokeWidth","strokeLinecap","strokeLinejoin","transform"])
          copy.style[prop] = paint[prop];
        mark.append(copy);
      } else mark.textContent = el.textContent;
      preview.append(mark);
    }
    if (label) {
      const span = document.createElement("span");
      span.textContent = label;
      span.style.left = textX - left + "px";
      // The letters alone unfold above the row. Keep their bottom anchored.
      const baseline = edgeTab ? cap.bottom : box.bottom;
      span.style.bottom = box.bottom - baseline + Math.min(3, baseline - 16) + "px";
      if (/[0-9A-Za-zА-Яа-яЁё]/.test(label)) {
        span.dataset.serpFace = "normal";
        if (short && ctx.measureText(label).width > space) {
          span.dataset.serpFace = "mini";
          span.style.width = space + "px";
        }
      }
      preview.append(span);
    }
    if (!preview.isConnected) {
      (document.fullscreenElement || document.body).append(preview);
    }
  }

  function bindPreview() {
    // The keyboard can switch on the loupe without moving the pointer.
    if (loupe) new MutationObserver(closePreview).observe(loupe, {attributeFilter:["aria-pressed"]});
    document.addEventListener("pointerover", event => {
      if (event.pointerType === "touch" || event.buttons) return;
      const control = event.target.closest(zoomable);
      if (control !== source) showPreview(control);
    }, true);
    document.addEventListener("pointerout", event => {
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

  // Leave the full text in the DOM, including the accessible name. Only the
  // compact face paints a shortened prefix, and only on actual overflow.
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
    let frame = 0;
    function schedule(control) {
      pending.add(control);
      if (!frame) frame = requestAnimationFrame(update);
    }

    // Measure against the container, never against a caption that shrinks
    // to its own text. Switching faces must not change the size decision.
    function measure(control, changes) {
      if (!control.isConnected || !control.clientWidth) return;
      const readout = control.matches("#romb-level-groups .level-parity output");
      const compact = !readout && (control.offsetHeight === 15 || control.matches(".romb-checker-pair > .gz-pm"));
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
        if (!/[0-9A-Za-zА-Яа-яЁё]/.test(text)) {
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
        if (type.fontSize === "0px" && !part.hasAttribute("data-serp-short")) continue;
        const label = text.toLowerCase();
        // The folded and unfolded masters have identical advances, including digits.
        const face = readout ? "micro" : compact ? "fold" : ctx.measureText(label).width <= space && control.clientHeight >= 16 ? "normal" : "mini";
        const canShorten = compact && !part.childElementCount && /[А-Яа-яЁё]/.test(label) &&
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
      const refresh = source && (!source.isConnected || pending.has(source) || pending.has(source.querySelector(".zgh-title")));
      pending.clear();
      for (const [part, face, short] of changes) {
        if (short) part.dataset.serpShort = short;
        else part.removeAttribute("data-serp-short");
        if (face) part.dataset.serpFace = face;
        else part.removeAttribute("data-serp-face");
      }
      if (refresh) showPreview(source);
    }

    const sizes = new ResizeObserver(entries => {
      for (const entry of entries) if (entry.contentRect.width) schedule(entry.target);
    });
    function discover(root) {
      if (root.nodeType !== Node.ELEMENT_NODE) return;
      if (root.matches(controls)) sizes.observe(root);
      for (const control of root.querySelectorAll(controls)) sizes.observe(control);
    }
    discover(document.body);
    // Captions, cloned controls and palette buttons can change after startup.
    new MutationObserver(records => {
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
  Promise.all([document.fonts.load(main), document.fonts.load(mini), document.fonts.load(micro), document.fonts.load(fold)])
    .then(faces => { if (faces.every(list => list.length)) start(); })
    .catch(() => {});
})();
