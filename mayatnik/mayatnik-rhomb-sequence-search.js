/* Sequence search for the Rhomb Pendulum, v0.001.
 * The worker uses the ordinary Pendulum's exact matcher and variants. */
(() => {
  "use strict";
  if (typeof document === "undefined") {
    importScripts("../_js/initial-rows.js", "mayatnik-variants.js?v=902", "mayatnik-large-search.js?v=1001");
    onmessage = ({data}) => {
      try {
        const {width, height, values, settings} = data;
        const stride = Math.ceil(width / 32);
        const bits = new Uint32Array(stride * height), present = new Uint32Array(bits.length);
        for (let r = 0; r < height; r++) for (let c = 0; c < width; c++) {
          const bit = values[r * width + c];
          if (bit < 0) continue;
          const at = r * stride + (c >>> 5), mask = 1 << (c & 31);
          present[at] |= mask;
          if (bit) bits[at] |= mask;
        }
        const rows = settings.rows || Array.from(ZZ_INITIAL_ROWS);
        const vsets = rows.map(word => MayatnikVariants.generate(word, settings)
          .map(variant => [variant.word, variant.vn, variant]));
        const result = MayatnikLargeSearch.search({width, height, stride, bits, present}, {
          mode: settings.mode, latticeStride: settings.dense ? 1 : 2, parity: -1, compact: true,
          skipSpaces: settings.skipSpaces, vsets
        }, progress => postMessage({progress}));
        postMessage({result});
      } catch (error) { postMessage({error: error.message || String(error)}); }
    };
    return;
  }

  const workerUrl = new URL(document.currentScript.src);
  const defaults = {enabled: false, mode: "all", inverse: false, reverse: false,
    half: false, rowReverseMask: false, skipSpaces: false, dense: false, everyFrame: false, rows: null};
  const directions = {row: "По рядам", col: "По столбцам", diag: "Диагональ", antidiag: "Противодиагональ", all: "Все направления"};
  const arrows = {0: "→", 2: "↓", 1: "↘", "-1": "↙"};
  function parseRows(text) {
    const rows = text.trim().split(/\r?\n/).map(line => line.replace(/\s/g, "")).filter(Boolean);
    if (!rows.length || rows.length > 4096 || rows.some(row => !/^[01]{1,4096}$/.test(row)) || rows.reduce((n, row) => n + row.length, 0) > 1000000)
      throw Error("Нужны строки из 0 и 1: до 4096 строк, до 4096 битов в строке и до 1 000 000 битов всего.");
    return rows;
  }
  function mount(root, host) {
    const byId = id => root.querySelector("#romb-sequence-" + id);
    const group = byId("controls"), toggle = byId("toggle"), mode = byId("mode"), status = byId("status");
    const findings = byId("findings"), list = byId("list"), summary = byId("summary");
    const editor = byId("editor"), text = byId("text"), error = byId("error");
    const switches = [...group.querySelectorAll("[data-sequence-option]")];
    // Keep modal widths independent of the 120px group and its collapsed panel.
    root.append(byId("dialog"), editor);
    let settings = {...defaults}, owner = null, frame = -1, moving = false;
    let worker = null, timer = 0, revision = 0, attempted = null, result = null;
    let matched = new Set(), selected = new Set(), resultOwner = null, resultFrame = -1;
    function sync() {
      toggle.setAttribute("aria-pressed", String(settings.enabled));
      mode.value = settings.mode;
      for (const button of switches) button.setAttribute("aria-pressed", String(settings[button.dataset.sequenceOption]));
      byId("source").title = settings.rows ? "Свой список: " + settings.rows.length + " строк. Открыть редактор" : "Начальная последовательность обычного Маятника. Открыть редактор";
      findings.disabled = !result;
    }
    function cancel() {
      clearTimeout(timer); timer = 0;
      worker?.terminate(); worker = null;
      revision++;
    }
    function clear() {
      result = null; resultOwner = null; resultFrame = -1;
      matched.clear(); selected.clear(); list.replaceChildren(); findings.disabled = true;
      summary.textContent = "Находок нет";
    }
    function invalidate() { cancel(); attempted = null; clear(); }
    function change() {
      invalidate(); sync(); host.change();
    }
    function cellsOf(hit) {
      if (hit.cells) return hit.cells;
      return Array.from({length: hit.n}, (_, i) => hit.start + i * hit.step);
    }
    function showResult(value, source, atFrame) {
      clear(); result = value; resultOwner = source; resultFrame = atFrame;
      for (const hit of value.found) for (const cell of cellsOf(hit)) matched.add(cell);
      summary.textContent = "Кадр " + atFrame + ": найдено " + value.found.length + " из " + value.total;
      for (const hit of value.found) {
        const row = document.createElement("div"), button = document.createElement("button"), description = document.createElement("code");
        row.className = "romb-sequence-hit";
        button.type = "button"; button.className = "gz-hx";
        button.textContent = "№" + (hit.i + 1) + " · " + hit.n + " · " + arrows[hit.dir];
        button.setAttribute("aria-pressed", "false");
        button.title = "Строка списка " + (hit.i + 1) + ", " + hit.n + " битов. На поле: ряд " + (hit.r + 1) + ", столбец " + (hit.c + 1) + ". " + (hit.variantLabel || "Исходная") + ". Показать на поле";
        description.textContent = cellsOf(hit).map(cell => source.val[cell]).join("");
        description.title = button.title;
        button.addEventListener("click", () => {
          if (source !== owner || atFrame !== frame) return;
          selected = new Set(cellsOf(hit));
          for (const other of list.querySelectorAll("button")) other.setAttribute("aria-pressed", String(other === button));
          byId("dialog").close();
          host.focus(hit, cellsOf(hit)); host.change(false);
        });
        row.append(button, description); list.append(row);
      }
      status.textContent = summary.textContent;
      sync(); host.change(false);
    }
    function start() {
      timer = 0;
      if (!settings.enabled || !owner || worker || (moving && !settings.everyFrame)) return;
      const source = owner, atFrame = frame, token = revision;
      attempted = {source, frame: atFrame};
      status.textContent = "Поиск · кадр " + atFrame;
      try {
        worker = new Worker(workerUrl);
        worker.onmessage = ({data}) => {
          if (token !== revision) return;
          if (data.progress) {
            if (source === owner && atFrame === frame) status.textContent = "Поиск · кадр " + atFrame + " · " + Math.round(100 * data.progress.done / Math.max(1, data.progress.total)) + "%";
            return;
          }
          worker.terminate(); worker = null;
          if (source !== owner || atFrame !== frame) { queue(); return; }
          if (data.error) { status.textContent = "Поиск не завершён: " + data.error; return; }
          showResult(data.result, source, atFrame);
        };
        worker.onerror = event => {
          if (token !== revision) return;
          worker?.terminate(); worker = null;
          if (source !== owner || atFrame !== frame) { queue(); return; }
          status.textContent = "Поиск не завершён: " + (event.message || "не удалось запустить фоновый поиск");
        };
        const values = source.val.slice();
        worker.postMessage({width: source.W, height: source.H, values, settings}, [values.buffer]);
      } catch (failure) {
        worker?.terminate(); worker = null;
        status.textContent = "Поиск не завершён: " + failure.message;
      }
    }
    function queue() {
      if (!settings.enabled || !owner) { status.textContent = "Поиск выключен"; return; }
      if (moving && !settings.everyFrame) { status.textContent = "Поставьте кадр на паузу для поиска"; return; }
      if (worker || timer || (attempted?.source === owner && attempted.frame === frame)) return;
      timer = setTimeout(start, moving ? 150 : 60);
    }
    toggle.addEventListener("click", () => {
      settings.enabled = !settings.enabled;
      if (settings.enabled) host.pause();
      change();
    });
    mode.addEventListener("change", () => { settings.mode = mode.value; change(); });
    for (const button of switches) button.addEventListener("click", () => {
      const key = button.dataset.sequenceOption; settings[key] = !settings[key]; change();
    });
    byId("again").addEventListener("click", () => {
      host.pause(); settings.enabled = true; change();
    });
    findings.addEventListener("click", () => { host.pause(); host.change(false); byId("dialog").showModal(); });
    byId("close").addEventListener("click", () => byId("dialog").close());
    byId("source").addEventListener("click", () => {
      host.pause(); host.change(false); error.textContent = "";
      text.value = settings.rows?.join("\n") || ""; editor.showModal();
    });
    byId("apply").addEventListener("click", () => {
      try { settings.rows = parseRows(text.value); editor.close(); change(); }
      catch (failure) { error.textContent = failure.message; }
    });
    byId("initial").addEventListener("click", () => { settings.rows = null; editor.close(); change(); });
    byId("cancel").addEventListener("click", () => editor.close());
    window.addEventListener("pagehide", cancel);
    sync();
    return {
      capture: () => ({...settings, rows: settings.rows?.slice() || null}),
      restore(saved) {
        settings = {...defaults};
        if (saved && typeof saved === "object") {
          for (const key of Object.keys(defaults)) if (typeof defaults[key] === "boolean") settings[key] = saved[key] === true;
          if (Object.hasOwn(directions, saved.mode)) settings.mode = saved.mode;
          if (Array.isArray(saved.rows)) try { settings.rows = parseRows(saved.rows.join("\n")); } catch { /* Use the initial sequence for invalid old settings. */ }
        }
        invalidate(); sync();
      },
      update(source, atFrame, isMoving) {
        if (source !== owner || atFrame !== frame) {
          owner = source; frame = atFrame; clear();
          if (!settings.everyFrame) cancel();
        }
        moving = isMoving; queue();
      },
      has(source, atFrame, cell) { return settings.enabled && resultOwner === source && resultFrame === atFrame && matched.has(cell); },
      selected: cell => selected.has(cell),
      invalidate
    };
  }
  window.MayatnikRhombSequenceSearch = {mount};
})();
