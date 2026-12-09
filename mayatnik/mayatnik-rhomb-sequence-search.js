/* Sequence search for the Rhomb Pendulum, v0.023. */
(() => {
  "use strict";

  const matchScripts = ["mayatnik-variants.js?v=902", "mayatnik-large-search.js?v=1003"];
  function search({width, height, values, settings, skip, includeUnmasked, onlyRow, phaseOrigin}, progress) {
    const alreadyFound = new Set(skip);
    const vsets = (settings.rows || ZZ_INITIAL_ROWS).map((word, i) => {
      if ((onlyRow !== undefined && i !== onlyRow) || alreadyFound.has(i)) return [];
      // The eraser visits every row, including a one-bit row with no suffix.
      const query = settings.skipFirstBit && (onlyRow === undefined || word.length > 1) ? word.slice(1) : word;
      if (!query) return [];
      return MayatnikVariants.generate(query, settings).map(variant => [variant.word, variant.vn, variant]);
    });
    const options = {
      mode: settings.mode, latticeStride: settings.dense ? 1 : 2, parity: -1, compact: true,
      skipSpaces: settings.skipSpaces, vsets, includeUnmasked,
      positionMasks: [settings.mask01 ? "01" : null, settings.mask10 ? "10" : null].filter(Boolean)
    };

    function scan({width: columns, height: rows, step = 1, left = 0, top = 0}, skip, onProgress) {
      const stride = Math.ceil(columns / 32);
      const bits = new Uint32Array(stride * rows), present = new Uint32Array(bits.length);
      for (let r = 0; r < rows; r++) {
        const start = (top + r * step) * width + left;
        for (let c = 0; c < columns; c++) {
          const bit = values[start + c * step];
          if (bit < 0) continue;
          const at = r * stride + (c >>> 5), mask = 1 << (c & 31);
          present[at] |= mask;
          if (bit) bits[at] |= mask;
        }
      }
      const result = MayatnikLargeSearch.search({width: columns, height: rows, stride, bits, present}, {...options, skip}, onProgress);
      for (const hit of result.found) {
        const cells = cellsOf(hit);
        if (step !== 1) {
          hit.cells = cells.map(cell => (top + Math.floor(cell / columns) * step) * width + left + cell % columns * step);
        }
        hit.text = (hit.cells || cells).map(cell => values[cell]).join("");
      }
      return result;
    }

    if (!phaseOrigin) return scan({width, height}, skip, progress);
    const found = [];
    for (let index = 0; index < 4; index++) {
      const dx = index % 2, dy = Math.floor(index / 2);
      const left = dx ^ phaseOrigin[0], top = dy ^ phaseOrigin[1];
      const columns = Math.ceil((width - left) / 2), rows = Math.ceil((height - top) / 2);
      if (!columns || !rows) continue;
      const result = scan({width: columns, height: rows, step: 2, left, top}, skip, progress && (event => {
        if (event.phase === "search") progress({...event, done: index + event.done / Math.max(1, event.total), total: 4});
      }));
      for (const hit of result.found) {
        hit.phase = [dx, dy];
        found.push(hit);
      }
      if (onlyRow !== undefined && found.length) break;
    }
    return {found: found.sort((a, b) => a.i - b.i)};
  }

  function cellsOf(hit) {
    return hit.cells || Array.from({length: hit.n}, (_, i) => hit.start + i * hit.step);
  }

  if (typeof document === "undefined") {
    importScripts("../_js/initial-rows.js", ...matchScripts);
    onmessage = ({data}) => {
      try { postMessage({result: search(data, progress => postMessage({progress}))}); }
      catch (error) { postMessage({error: error.message || String(error)}); }
    };
    return;
  }

  const workerUrl = new URL(document.currentScript.src);
  let localScripts;
  function loadLocalScripts() {
    if (!localScripts) {
      localScripts = Promise.all(matchScripts.map((path, i) => {
        if (i === 0 ? window.MayatnikVariants : window.MayatnikLargeSearch) return;
        return new Promise((resolve, reject) => {
          const script = document.createElement("script");
          script.src = new URL(path, workerUrl).href;
          script.onload = resolve;
          script.onerror = () => { script.remove(); reject(Error("Не удалось загрузить модуль поиска.")); };
          document.head.append(script);
        });
      })).catch(error => { localScripts = null; throw error; });
    }
    return localScripts;
  }

  const defaults = {enabled: false, mode: "all", inverse: false, reverse: false,
    half: false, rowReverseMask: false, unmasked: true, mask01: false, mask10: false,
    skipFirstBit: true, skipSpaces: false, dense: false, everyFrame: false, rows: null};
  const readingModes = ["unmasked", "mask01", "mask10"];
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
    const group = byId("controls"), toggle = byId("toggle"), mode = byId("mode");
    const again = byId("again");
    const againTitle = again.title;
    const statusFrame = byId("status-frame"), statusState = byId("status-state");
    const statusPercent = byId("status-percent"), statusCount = byId("status-count"), statusError = byId("status-error");
    const statusCountLabel = byId("status-count-label");
    const findings = byId("findings"), list = byId("list"), summary = byId("summary"), dialog = byId("dialog");
    const journal = host.showJournal ? byId("journal") : null;
    const journalList = journal && byId("journal-list");
    const journalRows = journalList && byId("journal-rows");
    const eraseButton = host.showJournal ? byId("erase") : null;
    if (eraseButton) eraseButton.hidden = false;
    const journalSummary = journal && byId("journal-summary"), journalStatus = journal && byId("journal-status");
    const journalError = journal && byId("journal-error");
    const editor = byId("editor"), text = byId("text"), highlight = byId("highlight"), error = byId("error");
    const switches = [...group.querySelectorAll("[data-sequence-option]")];
    const draftTwo = document.documentElement.classList.contains("romb-draft-two");
    if (draftTwo) {
      list.tabIndex = 0;
      list.setAttribute("role", "region");
      list.setAttribute("aria-labelledby", "romb-sequence-title");
      group.querySelector('[data-sequence-option="unmasked"]').hidden = false;
    }
    // Keep modal widths independent of the collapsed 120px group.
    root.append(dialog, editor);
    let settings = {...defaults}, owner = null, frame = -1, lap = 0, moving = false, phaseSearch = false;
    let worker = null, timer = 0, revision = 0, active = false, attempted = "", failure = "";
    const found = new Map(), hitsByFrame = new Map(), checked = new Set();
    const erasures = new Map();
    let eraseRun = null;
    const matched = new Set(), selected = new Set();
    let chosen = null, focusPending = false, searchableCount = 0, awaitingPaint = false;
    let journalSource;
    const frameKey = (at, round) => round + "/" + at;
    const rows = () => settings.rows || ZZ_INITIAL_ROWS;
    const searching = () => settings.enabled || eraseRun !== null;
    const progressText = () => (eraseRun ? "Очищено " : "Найдено ") + found.size + " из " + searchableCount + " за заход";
    const searchState = () => eraseRun ? "Строка " + (eraseRun.next + 1) : "Поиск";

    function setText(node, value) {
      if (node.textContent !== value) node.textContent = value;
    }

    function setSummary(value) {
      setText(summary, value);
      if (journalSummary) setText(journalSummary, value);
    }

    function resetJournal(sourceRows) {
      if (!journalRows) return;
      if (journalSource === sourceRows) {
        for (const index of found.keys()) {
          const entry = journalRows.rows[index];
          const [, word, frameCell, method, mask] = entry.cells;
          word.textContent = sourceRows[index];
          frameCell.textContent = method.textContent = mask.textContent = "";
          entry.removeAttribute("data-found");
        }
      } else {
        const entries = document.createDocumentFragment();
        for (const word of sourceRows) {
          const entry = document.createElement("tr");
          for (const value of [word.length, word, "", "", ""]) entry.insertCell().textContent = value;
          entries.append(entry);
        }
        journalRows.replaceChildren(entries);
        journalSource = sourceRows;
      }
      journalList.scrollTop = 0;
    }

    function showJournalProgress() {
      if (!journalStatus) return;
      const at = statusFrame.textContent, progress = statusPercent.textContent;
      const parts = [statusState.textContent];
      if (at !== "—") parts.push("Кадр " + at);
      if (progress !== "—") parts.push(progress);
      setText(journalStatus, parts.join(" · "));
      setText(journalError, statusError.textContent);
      journalError.hidden = statusError.hidden;
    }

    function showStatus(state, atFrame = -1, percent = null, message = "") {
      setText(statusFrame, atFrame < 0 ? "—" : String(atFrame));
      setText(statusState, state);
      setText(statusPercent, percent === null ? "—" : percent + "%");
      setText(statusCountLabel, eraseRun ? "Очищено" : "Найдено");
      setText(statusCount, searching() ? found.size + "/" + searchableCount : "—");
      setText(statusError, message);
      statusError.hidden = !message;
      showJournalProgress();
    }

    function showComplete(atFrame) {
      showStatus(found.size === searchableCount ? "Готово" : searchState(), atFrame, 100);
    }

    function isLastReadingMode(key) {
      return readingModes.includes(key) && settings[key] && !readingModes.some(mode => mode !== key && settings[mode]);
    }

    function sync() {
      toggle.setAttribute("aria-pressed", String(settings.enabled && !eraseRun));
      eraseButton?.setAttribute("aria-pressed", String(eraseRun !== null));
      again.title = eraseRun || erasures.size ? "Отменить все очистки и восстановить поле на текущем кадре" : againTitle;
      mode.value = settings.mode;
      for (const button of switches) {
        const key = button.dataset.sequenceOption;
        const required = key === "everyFrame" && eraseRun !== null;
        button.setAttribute("aria-pressed", String(required || settings[key]));
        if (key === "everyFrame") button.setAttribute("aria-disabled", String(required));
        if (draftTwo && readingModes.includes(key)) button.setAttribute("aria-disabled", String(isLastReadingMode(key)));
      }
      byId("source").title = settings.rows ? "Свой список: " + settings.rows.length + " строк. Открыть редактор" : "Начальная последовательность обычного Маятника. Открыть редактор";
      findings.disabled = !checked.size;
      if (journal) journal.hidden = !searching();
    }

    function invalidate() {
      clearTimeout(timer); timer = 0;
      worker?.terminate(); worker = null;
      active = false; attempted = ""; failure = ""; awaitingPaint = false;
      revision++;
    }

    function restart(from = host.currentFrame()) {
      invalidate();
      const sourceRows = rows();
      if (eraseRun) eraseRun = {through: from - 1, next: 0};
      searchableCount = eraseRun ? sourceRows.length : sourceRows.filter(word => word.length - (settings.skipFirstBit ? 1 : 0) >= 1).length;
      resetJournal(sourceRows);
      found.clear(); hitsByFrame.clear(); checked.clear();
      matched.clear(); selected.clear(); chosen = null; focusPending = false;
      list.replaceChildren();
      setSummary("Находок нет");
      sync();
    }

    function change(newRun = true) {
      if (newRun) restart();
      else invalidate();
      sync(); host.change();
    }

    function changeSearchSetting(newRun = true) {
      if (!journal) { change(newRun); return; }
      if (!eraseRun) {
        settings.enabled = true;
        if (!settings.everyFrame) host.pause();
      }
      change();
    }

    function cellsInField(hit, source) {
      // A growing field inserts the same number of rows/columns on both sides.
      const x = (source.W - hit.width) / 2, y = (source.H - hit.height) / 2;
      return cellsOf(hit).map(cell => (Math.floor(cell / hit.width) + y) * source.W + cell % hit.width + x);
    }

    function currentCells(hit) {
      return cellsInField(hit, owner);
    }

    function replayErasure(source, atFrame) {
      const hit = erasures.get(atFrame);
      if (!hit) return;
      for (const cell of cellsInField(hit, source)) source.val[cell] = -1;
    }

    function discardErasuresAfter(atFrame) {
      if (!erasures.size) return;
      for (const at of erasures.keys()) if (at > atFrame) erasures.delete(at);
      if (!erasures.size) host.clearErasureOrigin();
    }

    function needsErasure(atFrame) {
      return eraseRun && atFrame > eraseRun.through && eraseRun.next < searchableCount && !erasures.has(atFrame);
    }

    function refreshMarks() {
      matched.clear();
      selected.clear();
      for (const hit of hitsByFrame.get(frameKey(frame, lap)) || []) {
        for (const cell of currentCells(hit)) matched.add(cell);
        if (hit === chosen) for (const cell of currentCells(hit)) selected.add(cell);
      }
    }

    function syncHighlightScroll() {
      highlight.scrollTop = text.scrollTop;
      highlight.scrollLeft = text.scrollLeft;
    }

    function highlightSource() {
      highlight.replaceChildren();
      let index = 0;
      for (const line of text.value.split("\n")) {
        const word = line.replace(/\s/g, "");
        const span = document.createElement("span");
        if (word) {
          if (found.has(index) && word === rows()[index]) span.className = "romb-sequence-found-source";
          index++;
        }
        span.textContent = line + "\n";
        highlight.append(span);
      }
      syncHighlightScroll();
    }

    function appendHit(hit) {
      const row = document.createElement("div"), button = document.createElement("button"), description = document.createElement("code");
      row.className = "romb-sequence-hit";
      button.type = "button"; button.className = "gz-hx";
      button.setAttribute("aria-pressed", "false");
      const phase = hit.phase ? "(" + hit.phase.join(",") + ")" : "";
      const at = "Кадр " + hit.frame + (hit.lap ? ", круг " + (hit.lap + 1) : "") + (phase ? " · Фаза " + phase : "");
      const flags = hit.variantFlags ?? {};
      const mask = hit.positionMask ?? flags.positionMask;
      const methods = [flags.inverse && "Инверс", flags.reverse && "Реверс", flags.half && "Полуинверсия"].filter(Boolean);
      button.title = at + ". Строка списка " + (hit.i + 1) + ", " + hit.n + " битов. Ряд " +
        (hit.r + 1) + ", столбец " + (hit.c + 1) + ". " + (hit.variantLabel || "Исходная") +
        (hit.erased ? ". Клетки очищены. Перейти к месту очистки" : ". Показать на поле");
      description.textContent = hit.text;
      const label = document.createElement("span");
      label.textContent = draftTwo && arrows[hit.dir] ? at + " " + arrows[hit.dir] : at;
      function goToHit() {
        chosen = hit;
        focusPending = true;
        for (const other of list.querySelectorAll("button")) other.setAttribute("aria-pressed", String(other === button));
        if (dialog.open) dialog.close();
        host.go(hit.frame, hit.lap);
      }
      button.addEventListener("click", goToHit);
      if (draftTwo) {
        const count = document.createElement("span");
        count.className = "gz-nm";
        count.textContent = hit.n;
        button.append(count);
        button.setAttribute("aria-label", "Показать совпадение длиной " + hit.n + " бит. " + at);
        const variants = [mask && "Маска " + mask, flags.rowReverseMask && "Маска реверса", ...methods].filter(Boolean);
        const pattern = document.createElement("span");
        pattern.className = "romb-sequence-hit-pattern";
        pattern.append(description);
        if (variants.length) {
          const variant = document.createElement("span");
          variant.className = "romb-sequence-hit-variant";
          variant.textContent = variants.join(" · ");
          pattern.append(variant);
        }
        row.append(button, label, pattern);
      } else {
        button.textContent = "№" + (hit.i + 1) + " · " + hit.n + " · " + arrows[hit.dir];
        description.title = button.title;
        row.append(button, description, label);
      }
      list.append(row);
      const entry = journalRows?.rows[hit.i];
      if (entry) {
        const [, word, frameCell, method, maskCell] = entry.cells;
        const link = document.createElement("a");
        link.href = "#romb-field";
        link.title = button.title;
        link.textContent = word.textContent;
        link.addEventListener("click", event => {
          event.preventDefault();
          goToHit();
        });
        word.replaceChildren(link);
        frameCell.textContent = phase ? hit.frame + " " + phase : hit.frame;
        method.textContent = methods.join(" · ") || "Прямой";
        maskCell.textContent = [mask, flags.rowReverseMask && "Реверса"].filter(Boolean).join(" · ");
        entry.setAttribute("data-found", "");
      }
    }

    function showResult(value, atFrame, atLap, width, height, run) {
      const key = frameKey(atFrame, atLap);
      checked.add(key);
      const hits = [];
      if (run) run.through = atFrame;
      for (const item of value.found) {
        const earlier = found.get(item.i);
        if (earlier && (!item.phase || earlier.frame !== atFrame || earlier.lap !== atLap)) continue;
        const hit = {...item, frame: atFrame, lap: atLap, width, height, erased: Boolean(run)};
        hits.push(hit);
        if (earlier) continue;
        found.set(hit.i, hit);
        appendHit(hit);
        if (run) {
          discardErasuresAfter(atFrame);
          host.erasureChanged(atFrame, erasures.size === 0);
          erasures.set(atFrame, hit);
          replayErasure(owner, atFrame);
          run.next++;
          break;
        }
      }
      hitsByFrame.set(key, hits);
      awaitingPaint = true;
      refreshMarks();
      if (editor.open) highlightSource();
      setSummary(progressText());
      showComplete(atFrame);
      sync(); host.change(false);
    }

    function syncTarget(atFrame = host.currentFrame()) {
      const phases = Boolean(host.phaseOrigin?.());
      if (phases !== phaseSearch) {
        phaseSearch = phases;
        restart(atFrame);
      }
    }

    function useFrame(source, atFrame, atLap) {
      syncTarget(atFrame);
      if (source === owner && atFrame === frame && atLap === lap) return;
      if (waitsForFrames() && (active || timer || attempted)) invalidate();
      owner = source;
      frame = atFrame;
      lap = atLap;
      refreshMarks();
    }

    function waitsForFrames() {
      return eraseRun !== null || (settings.enabled && settings.everyFrame);
    }

    function start() {
      timer = 0;
      if (!searching() || !owner || active || (moving && !waitsForFrames()) || (eraseRun && !needsErasure(frame))) return;
      const run = eraseRun;
      const atFrame = frame, atLap = lap, token = revision;
      attempted = frameKey(atFrame, atLap);
      const {W: width, H: height, val} = owner;
      active = true;
      let percent = 0;
      showStatus(searchState(), atFrame, percent);
      function receive(data) {
        if (token !== revision) return;
        if (data.progress) {
          const {phase, done, total} = data.progress;
          // Preparation has its own counters. Show progress of the scan itself.
          if (phase === "search") {
            const next = Math.min(99, Math.floor(100 * done / Math.max(1, total)));
            if (next > percent) {
              percent = next;
              setText(statusPercent, percent + "%");
              showJournalProgress();
            }
          }
          return;
        }
        worker?.terminate(); worker = null; active = false;
        if (data.error) {
          failure = "Поиск не завершён: " + data.error;
          showStatus("Ошибка", atFrame, null, failure);
          if (waitsForFrames()) host.pause();
        } else showResult(data.result, atFrame, atLap, width, height, run);
      }

      try {
        const payload = {width, height, values: val.slice(), settings, skip: [...found.keys()], includeUnmasked:draftTwo && settings.unmasked,
          onlyRow:run?.next, phaseOrigin: host.phaseOrigin?.()};
        if (workerUrl.protocol === "file:") {
          // Chromium blocks workers from file URLs. Classic scripts can still load beside the HTML.
          loadLocalScripts().then(() => {
            if (token === revision) receive({result: search(payload)});
          }).catch(error => receive({error: error.message || String(error)}));
          return;
        }
        worker = new Worker(workerUrl);
        worker.onmessage = ({data}) => receive(data);
        worker.onerror = event => receive({error: event.message || "не удалось запустить фоновый поиск"});
        worker.postMessage(payload, [payload.values.buffer]);
      } catch (error) { receive({error: error.message || String(error)}); }
    }

    function queue() {
      if (!searching() || !owner) { showStatus("Выключен"); return; }
      if (active || timer) return;
      if (!searchableCount) { showStatus("Нет строк", frame); return; }
      if (found.size === searchableCount) return;
      if (moving && !waitsForFrames()) { showStatus("На паузе", frame); return; }
      const key = frameKey(frame, lap);
      if (checked.has(key)) { showComplete(frame); return; }
      if (eraseRun && !needsErasure(frame)) { showStatus(searchState(), frame); return; }
      if (attempted === key) {
        if (failure) showStatus("Ошибка", frame, null, failure);
        return;
      }
      failure = "";
      timer = setTimeout(start, waitsForFrames() ? 0 : 60);
    }

    function blocksEraseStep(source, atFrame, atLap) {
      if (!needsErasure(atFrame)) return false;
      useFrame(source, atFrame, atLap);
      if (failure) invalidate();
      queue();
      return true;
    }

    toggle.addEventListener("click", () => {
      const wasErasing = eraseRun !== null;
      eraseRun = null;
      if (wasErasing) host.erasureModeChanged();
      settings.enabled = wasErasing || !settings.enabled;
      if (settings.enabled) host.pause();
      change();
    });
    eraseButton?.addEventListener("click", () => {
      eraseRun = eraseRun ? null : {through: -1, next: 0};
      host.erasureModeChanged();
      restart();
      host.change(false);
    });
    mode.addEventListener("change", () => { settings.mode = mode.value; changeSearchSetting(); });
    for (const button of switches) button.addEventListener("click", () => {
      const key = button.dataset.sequenceOption;
      if ((key === "everyFrame" && eraseRun) || (draftTwo && isLastReadingMode(key))) return;
      settings[key] = !settings[key];
      changeSearchSetting(key !== "everyFrame");
    });
    again.addEventListener("click", () => {
      host.pause();
      if (eraseRun || erasures.size) {
        const erased = erasures.size > 0;
        eraseRun = null;
        erasures.clear();
        restart();
        if (erased) host.undoErasures();
        host.erasureModeChanged();
        host.change(false);
        return;
      }
      settings.enabled = true;
      change();
    });
    findings.addEventListener("click", () => {
      host.pause();
      host.change(false);
      dialog.showModal();
    });
    byId("close").addEventListener("click", () => dialog.close());
    byId("source").addEventListener("click", () => {
      host.pause(); host.change(false); error.textContent = "";
      text.value = rows().join("\n");
      editor.showModal();
      highlightSource();
    });
    text.addEventListener("input", highlightSource);
    text.addEventListener("scroll", syncHighlightScroll);
    byId("apply").addEventListener("click", () => {
      try { settings.rows = parseRows(text.value); editor.close(); changeSearchSetting(); }
      catch (failure) { error.textContent = failure.message; }
    });
    byId("initial").addEventListener("click", () => { settings.rows = null; editor.close(); changeSearchSetting(); });
    byId("cancel").addEventListener("click", () => editor.close());
    window.addEventListener("pagehide", invalidate);
    restart();
    return {
      capture: () => ({...settings, rows: settings.rows?.slice() || null}),
      restore(saved) {
        eraseRun = null;
        erasures.clear();
        host.clearErasureOrigin();
        phaseSearch = Boolean(host.phaseOrigin?.());
        settings = {...defaults};
        if (saved && typeof saved === "object") {
          for (const key of Object.keys(defaults)) {
            if (typeof defaults[key] === "boolean" && typeof saved[key] === "boolean") settings[key] = saved[key];
          }
          if (Object.hasOwn(directions, saved.mode)) settings.mode = saved.mode;
          if (Array.isArray(saved.rows)) try { settings.rows = parseRows(saved.rows.join("\n")); } catch { /* Use the initial sequence for invalid old settings. */ }
        }
        if (draftTwo && !readingModes.some(key => settings[key])) settings.unmasked = true;
        restart();
      },
      waitsForFrames,
      altersField: () => eraseRun !== null || erasures.size > 0,
      resetErasures(from = 1) { erasures.clear(); host.clearErasureOrigin(); restart(from); },
      discardErasuresAfter, replayErasure, blocksEraseStep,
      blocksStep(source, atFrame, atLap) {
        if (!waitsForFrames()) return false;
        useFrame(source, atFrame, atLap);
        if (awaitingPaint) return true;
        if (eraseRun) return blocksEraseStep(source, atFrame, atLap);
        if (found.size === searchableCount || checked.has(frameKey(frame, lap))) return false;
        if (failure) invalidate();
        queue();
        return true;
      },
      update(source, atFrame, isMoving, atLap) {
        useFrame(source, atFrame, atLap);
        awaitingPaint = false;
        moving = isMoving;
        if (focusPending && !moving && chosen.frame === frame && chosen.lap === lap) {
          focusPending = false;
          refreshMarks();
          host.focus(currentCells(chosen), chosen.phase);
        }
        queue();
      },
      has(source, atFrame, cell, inPhase = false) {
        return phaseSearch === inPhase && searching() && owner === source && frame === atFrame && matched.has(cell);
      },
      selected: cell => selected.has(cell),
      invalidate, restart, syncTarget
    };
  }
  window.MayatnikRhombSequenceSearch = {mount};
})();
