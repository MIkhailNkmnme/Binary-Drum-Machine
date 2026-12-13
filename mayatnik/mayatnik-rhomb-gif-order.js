(() => {
  "use strict";

  const emptyRule = {order:[], excluded:[], frames:{}};
  const isFrame = key => Number.isSafeInteger(key) && key >= 0;
  const listText = ids => ids.map(id => id + 1).join(" ");

  function arrayOrder(ids) {
    return {length:ids.length, at:slot => ids.at(slot), key:"ids/" + ids.join(",")};
  }

  function lowerBound(values, target) {
    let start = 0, end = values.length;
    while (start < end) {
      const middle = Math.floor((start + end) / 2);
      if (values[middle] < target) start = middle + 1;
      else end = middle;
    }
    return start;
  }

  function filtered(order, excluded) {
    if (Array.isArray(order)) return arrayOrder(order.filter(id => !excluded.has(id)));
    if (!excluded.size) return order;
    // The inverse of the nested order maps each omitted phase to its original slot.
    // Each omission shifts all subsequent slots one place to the left.
    const removed = [...excluded].map(id => order.indexOf(id)).filter(slot => slot >= 0).sort((a, b) => a - b);
    const gaps = removed.map((slot, i) => slot - i);
    return {
      length:order.length - gaps.length,
      key:order.key + "/omit/" + removed.join(","),
      at(slot) { return order.at(slot + lowerBound(gaps, slot + 1)); }
    };
  }

  function makeResolver(base, rule) {
    const excluded = new Set(rule.excluded);
    const common = filtered(rule.order.length ? rule.order : base, excluded);
    const special = new Map();
    const frameKeys = Object.keys(rule.frames).map(Number).sort((a, b) => a - b);
    function resolve(frame) {
      if (!Object.hasOwn(rule.frames, frame)) return common;
      if (!special.has(frame)) special.set(frame, filtered(rule.frames[frame], excluded));
      return special.get(frame);
    }
    resolve.nextIncluded = (first, last) => {
      if (common.length) {
        while (first <= last && !resolve(first).length) first++;
        return first <= last ? first : null;
      }
      for (let i = lowerBound(frameKeys, first); i < frameKeys.length && frameKeys[i] <= last; i++) {
        if (resolve(frameKeys[i]).length) return frameKeys[i];
      }
      return null;
    };
    return resolve;
  }

  // Persist only explicit choices. Missing or empty lists inherit the live scene's order.
  function readRules(data) {
    const rules = {};
    for (const [key, raw] of Object.entries(data ?? {})) {
      const match = /^(field|wave):([1-9]\d*)$/.exec(key);
      if (!match || !raw || typeof raw !== "object") continue;
      const factor = Number(match[2]), total = factor * factor;
      if (factor < 2 || !Number.isSafeInteger(total)) continue;
      const readIds = value => Array.isArray(value)
        ? [...new Set(value.filter(id => Number.isSafeInteger(id) && id >= 0 && id < total))] : [];
      const frames = {};
      for (const [frame, list] of Object.entries(raw.frames ?? {})) {
        if (!/^(0|[1-9]\d*)$/.test(frame) || !isFrame(Number(frame))) continue;
        const ids = readIds(list);
        if (ids.length) frames[frame] = ids;
      }
      const order = readIds(raw.order), excluded = readIds(raw.excluded);
      if (order.length || excluded.length || Object.keys(frames).length) rules[key] = {order, excluded, frames};
    }
    return rules;
  }

  function phaseList(text, factor) {
    const total = factor * factor, depth = Math.log2(factor);
    // Accept the captions used by both the grid and the nested animation.
    const normalized = text.trim().replace(/\(\s*(\d+)\s*,\s*(\d+)\s*\)/g, (_, x, y) =>
      +x < factor && +y < factor ? String(1 + +y * factor + +x) : "?");
    if (!normalized) return [];
    const ids = new Set();
    for (const token of normalized.split(/[\s,;→]+/u)) {
      let id;
      if (/^#?\d+$/.test(token)) id = Number(token.replace(/^#/, "")) - 1;
      else if (/^[1-4](\.[1-4])+$/.test(token)) {
        const path = token.split(".");
        if (path.length === depth) {
          id = 0;
          for (let i = 0; i < depth; i++) {
            const child = Number(path[i]) - 1;
            id += ((child % 2) + Math.floor(child / 2) * factor) * 2 ** i;
          }
        }
      }
      if (!Number.isSafeInteger(id) || id < 0 || id >= total) throw Error("Введите номера фаз от 1 до " + total + ".");
      if (ids.has(id)) throw Error("Фаза «" + token + "» указана дважды.");
      ids.add(id);
    }
    return [...ids];
  }

  function mount(panel, {onChange} = {}) {
    panel.innerHTML = `
      <form novalidate>
        <small data-gif-order-hint></small>
        <label class="romb-gif-order-row">Порядок для всех кадров
          <span class="gz-hx romb-phase-input"><input type="text" data-gif-common autocomplete="off" placeholder="Как в образце"></span>
        </label>
        <label class="romb-gif-order-row">Исключить из всего GIF
          <span class="gz-hx romb-phase-input"><input type="text" data-gif-excluded autocomplete="off" placeholder="Номера фаз"></span>
        </label>
        <label class="romb-gif-order-row"><span data-gif-frame-label>Кадр</span>
          <span class="gz-hx romb-phase-input"><input type="number" step="1" data-gif-frame></span>
        </label>
        <label class="romb-gif-order-row"><span data-gif-local-label>Порядок для этого кадра</span>
          <span class="gz-hx romb-phase-input"><input type="text" data-gif-local autocomplete="off" placeholder="Общий порядок"></span>
        </label>
        <div class="romb-gif-order-actions"><button type="submit" class="gz-hx" title="Применить порядок фаз GIF" aria-label="Применить порядок фаз GIF"><span class="gz-nm" data-user-label>Применить</span></button></div>
        <output data-gif-order-status aria-live="off"></output>
        <span data-gif-order-feedback role="status"></span>
      </form>`;
    const find = selector => panel.querySelector(selector);
    const common = find("[data-gif-common]"), excluded = find("[data-gif-excluded]");
    const target = find("[data-gif-frame]"), local = find("[data-gif-local]");
    const status = find("[data-gif-order-status]");
    const feedback = find("[data-gif-order-feedback]");
    const caption = find(".gz-nm");
    caption.textContent = window.HubButtonText?.shortCaption("Применить") ?? "Применить";
    let scene = null, scope = "", baseKey, rules = {}, resolve = makeResolver([], emptyRule);
    let selectedFrame = null, followFrame = true;
    const rule = () => rules[scope] ?? emptyRule;
    const frameWord = () => scene?.orderScope === "wave" ? "Блок" : "Кадр";

    function showOrder() {
      const order = resolve(selectedFrame);
      const visible = Array.from({length:Math.min(8, order.length)}, (_, i) => order.at(i) + 1);
      const sequence = visible.join(" → ") + (order.length > visible.length ? " → …" : "");
      status.textContent = frameWord() + " " + selectedFrame + " · " + (sequence || "нет выбранных фаз");
    }

    function selectFrame(frame) {
      selectedFrame = frame;
      target.value = String(frame);
      local.value = listText(rule().frames[frame] ?? []);
      showOrder();
    }

    function rebuild() {
      resolve = makeResolver(scene?.order ?? [], rule());
    }

    function syncFields() {
      feedback.textContent = "";
      const total = scene.window.factor ** 2;
      find("[data-gif-order-hint]").textContent = "Введите через пробел номера от 1 до " + total +
        " или подписи фаз с экрана.";
      common.value = listText(rule().order);
      excluded.value = listText(rule().excluded);
      excluded.placeholder = "Например, 2";
      find("[data-gif-frame-label]").textContent = frameWord();
      find("[data-gif-local-label]").textContent = scene.orderScope === "wave"
        ? "Порядок для этого блока" : "Порядок для этого кадра";
      followFrame = true;
      selectFrame(scene.frameKey ?? Number(target.min));
    }

    function update(next) {
      scene = next;
      const nextScope = next ? (next.orderScope ?? "field") + ":" + next.window.factor : "";
      const nextKey = next?.order?.length ? (next.order.key ?? next.order) : null;
      const changed = scope !== nextScope;
      const baseChanged = baseKey !== nextKey;
      scope = nextScope;
      baseKey = nextKey;
      if (changed || baseChanged) rebuild();
      if (!next) return;
      if (target.min !== String(next.minFrame ?? 0)) target.min = String(next.minFrame ?? 0);
      if (target.max !== String(next.maxFrame)) target.max = String(next.maxFrame);
      if (changed) syncFields();
      else if ((followFrame && next.frameKey !== selectedFrame) || selectedFrame < +target.min || selectedFrame > +target.max) {
        selectFrame(next.frameKey ?? +target.min);
      }
      else if (baseChanged) showOrder();
    }

    function validTarget() {
      const frame = target.valueAsNumber;
      return isFrame(frame) && frame >= +target.min && frame <= +target.max;
    }

    for (const input of [target, local]) input.addEventListener("focus", () => { followFrame = false; });
    target.addEventListener("input", () => {
      if (validTarget() && target.valueAsNumber !== selectedFrame) selectFrame(target.valueAsNumber);
    });

    find("form").addEventListener("submit", event => {
      event.preventDefault();
      if (!scene) return;
      let editing = target;
      try {
        if (!validTarget()) throw Error(frameWord() + " должен быть от " + target.min + " до " + target.max + ".");
        const frame = target.valueAsNumber, factor = scene.window.factor;
        const read = input => { editing = input; return phaseList(input.value, factor); };
        const order = read(common), omitted = read(excluded), override = read(local);
        const frames = {...rule().frames};
        if (override.length) frames[frame] = override;
        else delete frames[frame];
        if (order.length || omitted.length || Object.keys(frames).length) rules[scope] = {order, excluded:omitted, frames};
        else delete rules[scope];
        rebuild();
        selectFrame(frame);
      } catch (error) {
        feedback.textContent = error.message;
        editing.focus();
        return;
      }
      feedback.textContent = "Порядок применён.";
      onChange?.();
    });

    return {
      update,
      orderFor:frame => resolve(frame),
      snapshot:() => resolve,
      capture:() => readRules(rules),
      restore(data) {
        rules = readRules(data);
        rebuild();
        if (scene) syncFields();
      }
    };
  }

  window.MayatnikRhombGifOrder = {mount};
})();
