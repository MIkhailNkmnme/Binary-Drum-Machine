/* Ромбовая Аниматрица v0.019 */
(() => {
  "use strict";

  // Code uses three states. An empty cell (-1) is distinct from a written zero.
  function nextValue(incoming, old, rule) {
    if (incoming < 0) return old;
    if (old < 0) return incoming;
    const cancel = rule === 'xnor' ? incoming !== old : incoming === old;
    return cancel ? -1 : incoming;
  }

  if (typeof module !== "undefined" && module.exports) { module.exports = {nextValue}; return; }

  if (document.documentElement.classList.contains("romb-draft-two")) {
    window.MayatnikRhombAnimatrix = {mount: mountFieldWave, nextValue};
    return;
  }

  const core = window.MayatnikAnimatrixCore;
  const source = window.MayatnikAnimatrixSource;
  const get = name => document.getElementById(`romb-animatrix-${name}`);
  const dialog = get("dialog");
  const canvas = get("canvas");
  const context = canvas.getContext("2d");
  const pass = get("pass");
  const row = get("row");
  const readout = get("readout");
  const period = get("period");
  const play = get("play");
  const playLabel = play.querySelector(".gz-nm");
  const back = get("back");
  const cycle = get("cycle");
  const height = canvas.height;
  const width = canvas.width;
  const cycleLength = 128;
  const image = context.createImageData(width, height);
  const colours = [[11, 22, 32, 255], [233, 189, 116, 255], [115, 222, 236, 255]];

  let field;
  let cycleStart = 65;
  let timer = null;

  function render() {
    const selectedRow = Math.min(height, Math.max(1, Math.trunc(row.valueAsNumber) || 1));
    let zeroes = 0;
    for (let i = 0; i < field.bits.length; i++) {
      const symbol = field.present[i] ? 1 + field.bits[i] : 0;
      if (symbol === 1) zeroes++;
      image.data.set(colours[symbol], 4 * i);
    }
    context.putImageData(image, 0, 0);
    context.fillStyle = "rgba(255, 255, 255, .2)";
    context.fillRect(0, selectedRow - 1, width, 1);

    const frame = field.stepCount;
    const end = cycleStart + cycleLength;
    const phase = frame < cycleStart ? "разгон" : frame === end ? `повтор прохода ${cycleStart}` : "цикл 128";
    pass.value = frame;
    readout.textContent = `${frame} / ${end} · нулей ${zeroes} · ${phase}`;
    period.textContent = `Период в цикле — ${2 ** Math.ceil(Math.log2(selectedRow))}`;
    back.disabled = frame === 0;
  }

  function go(frame) {
    if (frame < field.stepCount) core.seek(field, frame);
    else if (frame > field.stepCount) core.advance(field, frame - field.stepCount);
    render();
  }

  function step() {
    const frame = field.stepCount;
    // The final frame already displays the first phase of the clean cycle.
    go(frame === cycleStart + cycleLength ? cycleStart + 1 : frame + 1);
  }

  function syncPlayback() {
    const playing = timer !== null;
    play.setAttribute("aria-pressed", String(playing));
    playLabel.textContent = playing ? "Пауза" : "Пуск";
  }

  function stop() {
    if (timer === null) return;
    clearInterval(timer);
    timer = null;
    syncPlayback();
  }

  for (const button of document.querySelectorAll("[data-romb-animatrix]")) {
    button.addEventListener("click", () => {
      const pure = button.dataset.rombAnimatrix === "pure";
      const seed = source.decode(source.demo(height, "clean", "codeWave"));
      if (pure) seed.bits.set(seed.present);
      stop();
      field = core.create(seed, {algorithm: "codeWave"});
      cycleStart = pure ? 0 : 65;
      cycle.hidden = pure;
      pass.max = cycleStart + cycleLength;
      render();
      dialog.showModal();
    });
  }

  play.addEventListener("click", () => {
    if (timer !== null) {
      stop();
      return;
    }
    timer = setInterval(step, 350);
    syncPlayback();
  });
  get("next").addEventListener("click", () => { stop(); step(); });
  back.addEventListener("click", () => { stop(); go(field.stepCount - 1); });
  cycle.addEventListener("click", () => { stop(); go(cycleStart); });
  get("reset").addEventListener("click", () => { stop(); go(0); });
  pass.addEventListener("input", () => { stop(); go(pass.valueAsNumber); });
  row.addEventListener("input", render);
  row.addEventListener("change", () => {
    row.value = Math.min(height, Math.max(1, Math.trunc(row.valueAsNumber) || 1));
    render();
  });
  canvas.addEventListener("click", event => {
    const rect = canvas.getBoundingClientRect();
    row.value = Math.min(height, Math.max(1, Math.floor((event.clientY - rect.top) * height / rect.height) + 1));
    render();
  });
  dialog.addEventListener("keydown", event => event.stopPropagation());
  dialog.addEventListener("close", stop);
  window.addEventListener("pagehide", stop);

  function mountFieldWave(root, host) {
    const get = name => root.querySelector(`#romb-wave-${name}`);
    const starts = [...root.querySelectorAll('[data-romb-wave-start]')];
    const directionButtons = [...root.querySelectorAll('[data-romb-wave-direction]')];
    const wrapButton = get('wrap-rows');
    const status = get('status'), sourceControls = get('source-controls');
    const [statusPosition, statusDetail, statusProgress] = status.children;
    const countInput = get('count'), less = get('count-less'), more = get('count-more');
    const rows = get('sources'), extras = get('extra-sources');
    const sourceRows = [];
    const empty = new Int8Array(0);
    let blocks = [], positions = [], mode = 'mixed', apexSeed = 'source', pass = 0, controlSource = null;
    let running = false, nextAt = 0, build = null, operation = null, suspended = false;
    let sourceFrame = 0, sourceLap = 0, error = '';
    let generation = 0, revision = 0;
    let adjacentPair = null;
    let sweepDirection = 'down', wrapRows = false, rule = 'xor';
    let rowDraft = null, rewindToRow = false;
    let queuedRequest = null;
    let exportLocked = false;
    let busySince = null;
    const readySnapshots = new Set();
    const passHistory = new Map();
    const memoryLimit = 192 * 1024 * 1024;
    const historyLimit = 48 * 1024 * 1024;
    const checkpointInterval = 64;
    const recentPasses = 6;
    let historyBytes = 0;
    let preferences = {count:1, starts:null, direction:'down', wrapRows:false};
    try {
      const saved = JSON.parse(localStorage.getItem('romb-wave-sources-v1'));
      if (Number.isSafeInteger(saved?.count) && saved.count >= 1 && saved.count <= 32) {
        preferences = {count:saved.count, starts:Array.isArray(saved.starts) && saved.starts.length === saved.count &&
          saved.starts.every(validFrame) ? saved.starts : null,
          direction:saved.direction === 'up' ? 'up' : 'down', wrapRows:saved.wrapRows === true};
      }
    } catch { /* The scene link and reload snapshot still carry the selection. */ }
    countInput.value = preferences.count;

    function validFrame(value) { return Number.isSafeInteger(value) && value >= 0 && value <= host.limit; }
    function selectedPositions() { return build?.positions ?? positions; }
    function transportFrame() { return controlSource === null ? pass : positions[controlSource]?.frame ?? 0; }
    function transportTarget() {
      if (queuedRequest?.kind === 'seek') return queuedRequest.destination;
      if (queuedRequest?.kind === 'restore') return controlSource === null ? queuedRequest.state.pass : queuedRequest.state.sources?.[controlSource]?.frame ?? queuedRequest.state.pass;
      if (controlSource !== null) return build ? build.positions[controlSource]?.frame ?? null : null;
      return build?.target ?? operation?.target ?? null;
    }
    function rememberPreferences(changes) {
      preferences = {...preferences, ...changes};
      if (host.persistPreferences !== false) {
        try { localStorage.setItem('romb-wave-sources-v1', JSON.stringify(preferences)); } catch {}
      }
    }
    function changeFlow(changes) {
      if (busyNow()) return;
      if (blocks.length) {
        const state = captureReadyState();
        if (Object.keys(changes).some(key => state[key] !== changes[key])) {
          manual(()=>restore({...state, ...changes}, false, blocks.map(block => block.run)));
        }
      } else {
        rememberPreferences(changes);
        render();
      }
    }
    function selectTransport(index) {
      if (busyNow() || controlSource === index) return;
      running = false;
      adjacentPair = null;
      clearRowDraft();
      controlSource = index;
      render(); host.refresh();
    }
    function syncStartButtons(active, busy) {
      const selected = queuedRequest?.state?.rule ?? build?.state.rule ?? rule;
      for (const button of starts) {
        const value = button.dataset.rombWaveRule;
        const pressed = active && selected === value;
        button.disabled = exportLocked || (!pressed && busy);
        button.setAttribute('aria-pressed', String(pressed));
        const title = pressed ? 'Выключить Аниматрицу и вернуться к Маятнику'
          : value === 'xnor' ? 'XNOR · разные биты гасят друг друга' : 'XOR · одинаковые биты гасят друг друга';
        if ((button.dataset.hubTip ?? button.title) !== title) button.title = title;
      }
    }
    function positionSources() {
      if (extras.hidden) return;
      const anchor = rows.getBoundingClientRect();
      if (!anchor.width) return;
      const width = extras.offsetWidth;
      const left = anchor.left - width - 2, right = anchor.right + 2;
      const onLeft = anchor.left > innerWidth - anchor.right;
      const side = onLeft ? left : right;
      // Keep the extra frames in the group on screens too narrow for a second column.
      const fits = side >= 0 && side + width <= innerWidth;
      extras.toggleAttribute('data-side', fits);
      if (!fits) return;
      extras.style.left = side + 'px';
      extras.style.top = Math.max(0,Math.min(anchor.top,innerHeight - extras.offsetHeight - 38)) + 'px';
    }
    new ResizeObserver(positionSources).observe(rows);
    root.querySelector('#romb-controls')?.addEventListener('romb-tab-layout',positionSources);
    window.addEventListener('resize',positionSources);
    window.addEventListener('scroll',event=>{
      if (event.target !== extras) positionSources();
    },{capture:true,passive:true});

    function syncCount(busy) {
      countInput.disabled = busy;
      less.disabled = busy || countInput.valueAsNumber <= 1;
      more.disabled = busy || countInput.valueAsNumber >= 32;
    }
    function render() {
      const active = blocks.length > 0 || !!build;
      sourceControls.hidden = !active;
      const busy = busyNow();
      const flow = queuedRequest?.kind === 'restore' ? queuedRequest.state :
        build?.state ?? (active ? {direction:sweepDirection, wrapRows} : preferences);
      for (const button of directionButtons) {
        button.disabled = !active || busy;
        button.setAttribute('aria-pressed', String(active && button.dataset.rombWaveDirection === flow.direction));
      }
      wrapButton.disabled = !active || busy;
      wrapButton.setAttribute('aria-pressed', String(active && flow.wrapRows));
      const list = selectedPositions();
      countInput.value = active ? list.length : preferences.count;
      syncCount(busy);
      if (sourceRows.length !== list.length) {
        while (sourceRows.length > list.length) sourceRows.pop().remove();
        while (sourceRows.length < list.length) {
          const index = sourceRows.length;
          const row = document.createElement('div');
          row.className = 'gz-hx gz-pair gz-split romb-wave-source-row';
          row.setAttribute('role', 'group');
          row.setAttribute('aria-label', `Исходный кадр блока ${index + 1}`);
          row.innerHTML = `<button type="button" class="gz-half romb-wave-source-control" aria-pressed="false">◉</button><button type="button" class="gz-half romb-wave-source-back">−</button><label class="gz-half"><input type="number" min="0" step="1"></label><button type="button" class="gz-half romb-wave-source-next">+</button>`;
          const [toggle, back, next] = row.querySelectorAll('button');
          const input = row.querySelector('input');
          input.max = host.limit;
          input.setAttribute('aria-label', `Начальный кадр Маятника для блока ${index + 1}`);
          input.title = `Блок ${index + 1}: собственный начальный кадр Маятника`;
          back.title = `Блок ${index + 1}: предыдущий кадр Маятника`;
          next.title = `Блок ${index + 1}: следующий кадр Маятника`;
          toggle.title = `Управлять кадром Маятника блока ${index + 1} через общий плеер. Нажмите повторно, чтобы вернуться к проходам Аниматрицы.`;
          for (const button of [toggle, back, next]) button.setAttribute('aria-label', button.title);
          toggle.addEventListener('click', () => selectTransport(controlSource === index ? null : index));
          back.addEventListener('click', () => manual(()=>changeSource(index, positions[index].frame - 1)));
          next.addEventListener('click', () => manual(()=>changeSource(index, positions[index].frame + 1)));
          input.addEventListener('change', () => { manual(()=>changeSource(index, input.valueAsNumber)); render(); });
          sourceRows.push(row);
          (index ? extras : rows).append(row);
        }
        extras.hidden = list.length < 2;
        positionSources();
      }
      sourceRows.forEach((row, index) => {
        const [toggle, back, next] = row.querySelectorAll('button');
        const input = row.querySelector('input'), position = list[index];
        input.value = position.frame;
        input.disabled = toggle.disabled = busy;
        back.disabled = busy || position.frame === 0;
        next.disabled = busy || position.frame === host.limit;
        toggle.setAttribute('aria-pressed', String(active && controlSource === index));
      });
      syncStartButtons(active, busy);
      status.hidden = !active && !error;
      const at = transportFrame(), target = transportTarget();
      const now = performance.now();
      busySince = busy ? busySince ?? now : null;
      const showProgress = busy && (!running || now - busySince >= 160);
      const position = showProgress && target !== null && target !== at ? `${at} → ${target}` : String(at);
      const counter = rowDraft ? `Проход ${pass + 1}` :
        controlSource === null ? `Проход ${position}` : `Маятник ${controlSource + 1} · кадр ${position}`;
      const detail = rowDraft ? `Строка ${rowDraft.row}/${rowDraft.count}` : controlSource === null ? '' : `Проход ${pass}`;
      const rewind = controlSource === null && operation && target < pass && operation.pass < target;
      const progress = rewind ? `Пересчёт ${operation.pass} → ${target}` : 'Расчёт…';
      const progressText = !error && showProgress ? progress : '';
      status.toggleAttribute('data-error', !!error);
      for (const [line, text] of [[statusPosition, error || counter], [statusDetail, error ? '' : detail || progressText],
        [statusProgress, detail ? progressText : '']]) {
        if (line.textContent !== text) {
          line.textContent = text;
          line.title = text;
        }
      }
      if (active) host.transportLabel(controlSource === null ? 'Проход Аниматрицы' : `Кадр Маятника блока ${controlSource + 1}`);
    }
    function preparingRows() { return rowDraft !== null && rowDraft.row < rowDraft.target; }
    // Save the completed position of a user request, never intermediate work buffers.
    let beforeEdit=null;
    function editPosition() {
      return {state:captureReadyState(),row:rowDraft?.row || 0};
    }
    function manual(action) {
      if (host.record && blocks.length && !beforeEdit) beforeEdit=editPosition();
      action();
      finishEdit();
    }
    function finishEdit() {
      if (!beforeEdit || busyNow()) return;
      const before=beforeEdit,after=editPosition();
      beforeEdit=null;
      if (!error && after.state && JSON.stringify(before)!==JSON.stringify(after))
        host.record({before,after,apply:restoreEdit});
    }
    function restoreEdit({state,row}) {
      const now=captureReadyState();
      if (!now || busyNow()) return false;
      if (JSON.stringify({...now,pass:state.pass,controlSource:state.controlSource})!==JSON.stringify(state))
        return restore({...state,editRow:row})===true;
      controlSource=null;
      seek(state.pass,row);
      controlSource=state.controlSource;
      if (!operation && !queuedRequest && row) startRowDraft(rowCount(),row);
      render();host.refresh();
      return !error;
    }
    function busyNow() { return suspended || exportLocked || !!build || !!operation || !!queuedRequest || preparingRows(); }

    function clearRowDraft() {
      rowDraft = null;
      rewindToRow = false;
    }

    function draftStart(block) {
      if (wrapRows && pass > 0) return sweepDirection === 'up' ? block.source.H - 1 : 0;
      return sweepDirection === 'up' ? block.endRow - 2 : block.firstRow + 1;
    }

    function rowCount() {
      return Math.max(0, ...blocks.map(block => sweepDirection === 'up' ?
        draftStart(block) + 1 : block.source.H - draftStart(block)));
    }

    function canStepRow(direction) {
      return !busyNow() && rowCount() > 0 &&
        (direction < 0 ? pass > 0 || Boolean(rowDraft?.row) : pass < host.limit);
    }

    function startRowDraft(count, target = 0) {
      const preview = blocks.map((block,index) => {
        // The spare bank is idle while an ordinary pass is paused.
        block.spare.set(block.values);
        const draft={...block, values:block.spare, source:{...block.source, val:block.spare},
          areaPainter:null, differenceBits:null, changedBounds:new Map()};
        if (host.inkLab?.active) draft.paintCell=host.inkLab.waveStep(draft,block.source,false,
          pass+1,sweepDirection==='up',wrapRows && pass>0,index,true);
        return draft;
      });
      rowDraft = {blocks:preview, row:0, count, target};
    }

    function inputFromSweep(values, previous, cell, offset, loop) {
      const neighbor = cell + offset;
      if (neighbor >= 0 && neighbor < values.length) return values[neighbor];
      if (!loop) return -1;
      return previous[neighbor < 0 ? neighbor + values.length : neighbor - values.length];
    }

    function applyDraftRow(direction) {
      const index = direction > 0 ? rowDraft.row : rowDraft.row - 1;
      const stride = sweepDirection === 'up' ? -1 : 1;
      const loop = wrapRows && pass > 0;
      rowDraft.blocks.forEach((draft, blockIndex) => {
        const original = blocks[blockIndex], {W, H} = draft.source;
        const row = draftStart(original) + index * stride;
        if (row < 0 || row >= H) return;
        const from = row * W, end = from + W;
        if (direction > 0) {
          const {firstCell, firstRow, endRow} = draft;
          for (let cell = from; cell < end; cell++) {
            const input=inputFromSweep(draft.values,original.values,cell,-stride*W,loop);
            const old=original.values[cell];
            let bit=nextValue(input,old,rule);
            if (draft.paintCell) bit=draft.paintCell(cell,input,old,bit);
            draft.values[cell] = bit;
            if (bit >= 0) {
              draft.firstCell = Math.min(draft.firstCell, cell);
              draft.firstRow = Math.min(draft.firstRow, row);
              draft.endRow = Math.max(draft.endRow, row + 1);
            }
          }
          if (firstCell !== draft.firstCell || endRow !== draft.endRow) {
            draft.changedBounds.set(row, {firstCell, firstRow, endRow});
          }
        } else {
          draft.values.set(original.values.subarray(from, end), from);
          if (draft.paintCell && original.source.ink) draft.source.ink.set(original.source.ink.subarray(from,end),from);
          const bounds = draft.changedBounds.get(row);
          if (bounds) {
            Object.assign(draft, bounds);
            draft.changedBounds.delete(row);
          }
        }
      });
      rowDraft.row += direction;
    }

    function refreshDraftSources() {
      // Render caches associate a source object with one state of its cells.
      for (const draft of rowDraft.blocks) draft.source = {...draft.source};
    }

    function stepRow(direction) {
      if (!canStepRow(direction)) return;
      running = false;
      adjacentPair = null;
      if (host.canAdvance?.() === false) {
        queuedRequest = {kind:'row', direction};
        render(); host.refresh();
        return;
      }
      controlSource = null;
      error = '';
      if (direction < 0 && !rowDraft) { seek(pass - 1, true); return; }
      if (!rowDraft) startRowDraft(rowCount());
      if (direction > 0 && rowDraft.row + 1 === rowDraft.count) {
        seek(pass + 1);
        return;
      }
      applyDraftRow(direction);
      if (rowDraft.row === 0) rowDraft = null;
      else {
        rowDraft.target = rowDraft.row;
        refreshDraftSources();
      }
      render(); host.refresh();
    }

    // Each displayed block keeps its last complete buffer. The spare buffer is
    // filled in slices, then all blocks exchange buffers at the same commit.
    function work(items, target, initial = false, waveMode = mode, isolated = false, seedMode = apexSeed,
      flow = {direction:sweepDirection, wrapRows}) {
      const pending = isolated ? items.map(block => ({...block, previous:block.values,
        differenceBits:host.needsPrevious?.() ? new Int8Array(block.values.length) : null,
        values:block.spare, source:{W:block.source.W,H:block.source.H,val:block.spare,ink:block.source.ink,inkInput:block.source.inkInput}})) : items;
      if (isolated) pending.forEach((block, index) => host.prepareStep?.(block, items[index]));
      return {blocks:pending, pass:initial ? -1 : pass, target, phase:initial ? 'rewind' : null,
        block:0, cell:0, first:0, last:-1, zeroes:0, mode:waveMode, apexSeed:seedMode,
        direction:flow.direction, wrapRows:flow.wrapRows, rule:flow.rule ?? (initial ? 'xor' : rule)};
    }
    function apexBytes(lanes) {
      return (lanes ?? []).reduce((total, lane) => total + (lane.cells.size + lane.front.size) * 32, 0);
    }
    function memoryBytes(items) {
      return items.reduce((sum, block) => sum + block.seed.val.length + block.values.length + block.spare.length + (block.seed.ink?.byteLength ?? 0) + (block.seed.inkInput?.byteLength ?? 0) +
        (block.differenceBits?.length ?? 0) + apexBytes(block.run.apexWave) + apexBytes(block.apex), 0) + paintMemoryBytes(items);
    }
    function retainedSnapshotBytes() {
      const retained = new Set();
      let bytes = 0;
      for (const snapshot of readySnapshots) {
        bytes += snapshot.extraBytes;
        if (snapshot.blocks === blocks || retained.has(snapshot.blocks)) continue;
        retained.add(snapshot.blocks); bytes += memoryBytes(snapshot.blocks);
      }
      return bytes;
    }
    function paintMemoryBytes(items) {
      const painters = new Map();
      for (const block of items) if (block.areaPainter) {
        if (!painters.has(block.areaPainter)) painters.set(block.areaPainter, []);
        painters.get(block.areaPainter).push(block.source);
      }
      const inkBytes=items.reduce((n,b)=>n+(b.source.ink?.byteLength??0)+(b.source.inkInput?.byteLength??0),0);
      return inkBytes+[...painters].reduce((sum, [painter, sources]) => sum + (painter.memoryBytes?.(sources) ?? 0), 0);
    }
    function takeCheckpoint(at) {
      const checkpoint = passHistory.get(at);
      if (checkpoint) {
        passHistory.delete(at);
        historyBytes -= checkpoint.bytes;
      }
      return checkpoint;
    }
    function trimHistory(budget, count = 24) {
      while (passHistory.size && (historyBytes > budget || passHistory.size > count)) {
        takeCheckpoint(passHistory.keys().next().value);
      }
    }
    function discardPassHistory(from = 0) {
      for (const at of passHistory.keys()) if (at >= from) takeCheckpoint(at);
    }
    function rememberPass(at, items, required) {
      if (passHistory.has(at)) return;
      const bytes = items.reduce((sum, block) => sum + block.values.length +
        (block.differenceBits?.length ?? 0) + apexBytes(block.apex), 0) + paintMemoryBytes(items);
      const budget = Math.min(historyLimit, memoryLimit - required);
      if (bytes > budget) return;
      trimHistory(budget - bytes, 23);
      try {
        const snapshot = items.map(({values, spare, previous, source, ...block}, index) => {
          const bits = values.slice();
          const copy = {...block, values:bits, source:{W:source.W,H:source.H,val:bits,ink:source.ink,inkInput:source.inkInput},
            differenceBits:block.differenceBits?.slice() ?? null};
          host.prepareStep?.(copy, items[index]);
          return copy;
        });
        passHistory.set(at, {blocks:snapshot, bytes});
        historyBytes += bytes;
      } catch (failure) {
        // The history is optional. The current render can continue if allocation fails.
        if (!(failure instanceof RangeError)) throw failure;
      }
    }
    function passWork(destination) {
      let start = -1;
      for (const at of passHistory.keys()) {
        if (at <= destination && at > start && (destination < pass || at > pass)) start = at;
      }
      if (start < 0) return work(blocks, destination, false, mode, true);

      // A consumed checkpoint becomes the writable bank; the displayed bits stay in place.
      const saved = takeCheckpoint(start).blocks.map((block, index) => ({
        ...block, spare:blocks[index].spare, freeLinks:positions[index].freeLinks, freePositions:positions[index].freePositions ?? null
      }));
      const job = work(saved, destination);
      job.pass = start;
      // Unlike an ordinary step, this bank did not reuse the displayed values or the spare.
      job.displayedBytes = blocks.reduce((sum, block) => sum + block.values.byteLength, 0);
      return job;
    }
    function advanceWork(job, deadline, publish = false) {
      let committed = false;
      while (performance.now() < deadline) {
        if (!job.phase) {
          if (job.pass === job.target) return {done:true, committed};
          job.phase = job.target < job.pass ? 'rewind' : 'step';
          job.block = 0; job.cell = 0;
        }
        const block = job.blocks[job.block], values = block.values, W = block.source.W;
        if (job.cell === 0) {
          job.first = values.length; job.last = -1; job.zeroes = 0;
        }
        const end = Math.min(values.length, job.cell + 8192);
        const rewind = job.phase === 'rewind';
        const up = !rewind && job.direction === 'up';
        // Pass zero is the source. The first pass has an open boundary at its starting edge.
        const loop = job.wrapRows && job.pass > 0;
        const previous = block.previous ?? values;
        if (!job.cell && host.inkLab?.active) {
          job.paintCell=host.inkLab.waveStep(block,block.source,rewind,rewind?0:job.pass+1,up,loop,job.block);
        }
        for (let cell = job.cell; cell < end; cell++) {
          const i = up ? values.length - 1 - cell : cell;
          if (block.differenceBits) block.differenceBits[i] = rewind ? -1 : previous[i];
          if (rewind) {
            values[i] = block.seed.val[i];
            if (job.mode === 'pure' && values[i] === 0) values[i] = 1;
            if (job.paintCell) job.paintCell(i,-1,-1,values[i]);
          } else {
            const input=inputFromSweep(values,previous,i,up ? W : -W,loop);
            const old=previous[i], bit=nextValue(input,old,job.rule);
            values[i]=job.paintCell ? job.paintCell(i,input,old,bit) : bit;
          }
          if (values[i] >= 0) {
            job.first = Math.min(job.first, i);
            job.last = Math.max(job.last, i);
            if (values[i] === 0) job.zeroes++;
          }
        }
        job.cell = end;
        if (end < values.length) continue;
        job.paintCell=null;
        block.firstCell = job.first;
        block.firstRow = Math.floor(job.first / W);
        block.endRow = Math.ceil((job.last + 1) / W);
        block.zeroes = job.zeroes;
        host.paintStep(block, job.phase === 'rewind', job.phase === 'rewind' ? 0 : job.pass + 1, job.apexSeed);
        const retainedApex = job.blocks === blocks ? 0 : blocks.reduce((sum, item) =>
          sum + (item.differenceBits?.length ?? 0) + apexBytes(item.apex), 0);
        const required = retainedSnapshotBytes() + memoryBytes(job.blocks) + retainedApex + paintMemoryBytes(blocks) +
          (job.displayedBytes ?? 0) + ((build || job.external) ? memoryBytes(blocks) : 0);
        trimHistory(memoryLimit - required);
        if (required > memoryLimit) {
          throw new RangeError('Для кадров и раскраски нужно больше 192 МиБ. Уменьшите число кадров или размер поля.');
        }
        job.block++; job.cell = 0;
        if (job.block < job.blocks.length) continue;
        job.pass = job.phase === 'rewind' ? 0 : job.pass + 1;
        job.phase = null;
        host.afterComputedPass?.({blocks:job.blocks, pass:job.pass, scene:{...(job.scene ?? captureState()), pass:job.pass}});
        const committedBytes = retainedSnapshotBytes() + memoryBytes(job.blocks) + (job.displayedBytes ?? 0) +
          ((build || job.external) ? memoryBytes(blocks) : paintMemoryBytes(blocks));
        trimHistory(memoryLimit - committedBytes);
        if (committedBytes > memoryLimit) {
          throw new RangeError('Для кадров и истории раскраски нужно больше 192 МиБ. Уменьшите число кадров или размер поля.');
        }
        for (const item of job.blocks) if (item.previous) {
          item.spare = item.previous;
          delete item.previous;
        }
        if (!job.external && job.pass !== job.target &&
            (job.target - job.pass <= recentPasses || job.pass % checkpointInterval === 0)) {
          rememberPass(job.pass, job.blocks, committedBytes);
        }
        committed = true;
        if (publish) return {done:job.pass === job.target, committed};
      }
      return {done:job.phase === null && job.pass === job.target, committed};
    }

    function restore(state, keepRunning = false, reusable = null) {
      if (exportLocked) return 'Дождитесь завершения экспорта.';
      state = {...state, rule:state.rule === 'xnor' ? 'xnor' : 'xor', apexSeed:state.apexSeed === 'first' ? 'first' : 'source',
        direction:state.direction === 'up' ? 'up' : 'down', wrapRows:state.wrapRows === true};
      if (blocks.length && !build && !operation && host.canAdvance?.() === false) {
        queuedRequest = {kind:'restore', state, keepRunning, reusable}; running = false; render(); host.refresh(); return true;
      }
      const problem = host.capture();
      if (typeof problem === 'string') { error = problem; render(); return problem; }
      const requested = state.sources?.map(item => ({...item})) ??
        [{frame:state.sourceFrame, lap:state.sourceLap}];
      operation = build = queuedRequest = null;
      clearRowDraft();
      discardPassHistory();
      let capture;
      try {
        capture = host.prepareSources(requested, memoryBytes(blocks) + retainedSnapshotBytes(), reusable);
      } catch (failure) { error = failure.message; running = false; render(); return error; }
      running = keepRunning;
      operation = null;
      suspended = false;
      error = '';
      build = {capture, positions:requested, target:state.pass, work:null, state};
      generation++;
      host.setActive(true);
      render(); host.refresh();
      return true;
    }
    function changeSource(index, destination, keepRunning = false) {
      if (busyNow() || !validFrame(destination) || !positions[index]) return;
      const state = captureState();
      state.sources[index].frame = destination;
      state.sources[index].lap = host.sourceLap(destination);
      restore(state, keepRunning, blocks.map(block => block.run));
    }
    function seek(destination, showBeforeLastRow = false) {
      if (suspended || exportLocked || build || !validFrame(destination)) return;
      const hadDraft = Boolean(rowDraft);
      clearRowDraft();
      running = false;
      if (!operation && host.canAdvance?.() === false) {
        queuedRequest = {kind:'seek', destination, showBeforeLastRow}; render(); host.refresh(); return;
      }
      if (controlSource !== null) { changeSource(controlSource, destination); return; }
      if (destination === pass) {
        if (operation || hadDraft) {
          operation = null;
          error = '';
          generation++;
          render(); host.refresh();
        }
        return;
      }
      try {
        if (!operation || destination < operation.pass) operation = passWork(destination);
        else operation.target = destination;
        rewindToRow = showBeforeLastRow;
        error = '';
      } catch (failure) { error = failure.message; render(); return; }
      generation++;
      render(); host.refresh();
    }
    function togglePlayback() {
      if (exportLocked) return;
      clearRowDraft();
      if (queuedRequest) { queuedRequest = null; running = false; render(); host.refresh(); return; }
      if (suspended || build) {
        running = false;
        render(); host.refresh();
        return;
      }
      if (running || operation) {
        running = false;
        if (operation) operation.target = operation.phase === 'rewind' ? 0 : operation.phase ? operation.pass + 1 : operation.pass;
      } else if (transportFrame() < host.limit) {
        adjacentPair = null;
        running = true; nextAt = 0;
      }
      render(); host.refresh();
    }
    function advance(now, delay, stepSize) {
      if (exportLocked) return false;
      const deadline = performance.now() + 10;
      let changed = false;
      if (queuedRequest) {
        if (host.canAdvance?.() === false) { render(); return false; }
        const request = queuedRequest; queuedRequest = null;
        if (request.kind === 'seek') seek(request.destination, request.showBeforeLastRow);
        else if (request.kind === 'row') stepRow(request.direction);
        else restore(request.state, request.keepRunning, request.reusable);
      }
      if (build) {
        try {
          if (!build.work) {
            const captures = build.capture.advance(deadline);
            if (captures) {
              const fresh = captures.map((run, index) => {
                const seed = run.field, values = new Int8Array(seed.val.length), spare = new Int8Array(seed.val.length);
                return {run, seed, values, spare, differenceBits:host.needsPrevious?.() ? new Int8Array(seed.val.length) : null,
                  source:{W:seed.W, H:seed.H, val:values}, apex:null, freeLinks:build.positions[index].freeLinks, freePositions:build.positions[index].freePositions ?? null,
                  firstCell:values.length, firstRow:seed.H, endRow:0};
              });
              build.work = work(fresh, build.target, true, build.state.mode, false, build.state.apexSeed, build.state);
              build.capture = null;
            }
          }
          if (build.work && advanceWork(build.work, deadline).done) {
            blocks = build.work.blocks; positions = build.positions; pass = build.work.pass;
            mode = build.state.mode; rule = build.state.rule; apexSeed = build.state.apexSeed; sourceFrame = build.state.sourceFrame; sourceLap = build.state.sourceLap;
            sweepDirection = build.state.direction; wrapRows = build.state.wrapRows;
            controlSource = Number.isSafeInteger(build.state.controlSource) && build.state.controlSource >= 0 &&
              build.state.controlSource < positions.length ? build.state.controlSource : null;
            const editRow=build.state.editRow;
            build = null; nextAt = now + delay;
            if (editRow) startRowDraft(rowCount(),editRow);
            rememberPreferences({count:positions.length, starts:positions.map(item => item.frame), direction:sweepDirection, wrapRows});
            changed = true;
            revision++;
          }
        } catch (failure) {
          build = null; running = false; error = failure.message;
          discardPassHistory();
          if (!blocks.length) host.setActive(false);
          changed = true;
        }
      } else {
        if (running && !operation && now >= nextAt && host.canAdvance?.() !== false) {
          const destination = adjacentPair?.auto ? transportFrame() === adjacentPair.low ? adjacentPair.high : adjacentPair.low
            : Math.min(host.limit, transportFrame() + stepSize);
          if (destination === transportFrame()) running = false;
          else if (controlSource !== null) changeSource(controlSource, destination, true);
          else {
            try { operation = passWork(destination); generation++; }
            catch (failure) { error = failure.message; running = false; }
          }
        }
        if (operation) {
          try {
            const result = advanceWork(operation, deadline);
            if (result.done) {
              if (pass !== operation.pass) {
                const required = retainedSnapshotBytes() + memoryBytes(operation.blocks) + (operation.displayedBytes ?? 0);
                rememberPass(pass, blocks, required);
              }
              pass = operation.pass; blocks = operation.blocks;
              revision++; changed = true;
              operation = null; nextAt = now + delay;
              if (rewindToRow) {
                const row=rewindToRow;
                rewindToRow = false;
                const count = rowCount();
                if (count > 1) startRowDraft(count, row===true ? count-1 : Math.min(count-1,row));
              }
              if (pass === host.limit && !adjacentPair?.auto) running = false;
            }
          } catch (failure) {
            operation = null; running = false; clearRowDraft(); error = failure.message; changed = true;
          }
        }
        if (preparingRows()) {
          while (preparingRows() && performance.now() < deadline) applyDraftRow(1);
          if (!preparingRows()) {
            refreshDraftSources();
            changed = true;
          }
        }
      }
      finishEdit();
      render();
      return changed;
    }
    function close(restoreFocus = false) {
      if (exportLocked) return;
      beforeEdit=null;
      if (!blocks.length && !build && !error) return;
      running = false; build = operation = null; suspended = false;
      queuedRequest = null;
      adjacentPair = null;
      clearRowDraft();
      discardPassHistory();
      blocks = []; positions = []; error = ''; controlSource = null; apexSeed = 'source';
      generation++; revision++;
      render();
      host.setActive(false); host.refresh();
      if (restoreFocus) starts[0]?.focus({preventScroll:true});
    }
    function captureState() {
      if (queuedRequest?.kind === 'restore') return {...queuedRequest.state};
      return blocks.length || build ? {algorithm:'codeWave', mode:build?.state.mode ?? mode, rule:build?.state.rule ?? rule, apexSeed:build?.state.apexSeed ?? apexSeed,
        direction:build?.state.direction ?? sweepDirection, wrapRows:build?.state.wrapRows ?? wrapRows,
        sourceFrame:build?.state.sourceFrame ?? sourceFrame, sourceLap:build?.state.sourceLap ?? sourceLap,
        pass:controlSource === null && queuedRequest?.kind === 'seek' ? queuedRequest.destination : build?.target ?? operation?.target ?? pass,
        sources:selectedPositions().map((item, index) => ({...item,
          ...(controlSource === index && queuedRequest?.kind === 'seek' ? {frame:queuedRequest.destination, lap:host.sourceLap(queuedRequest.destination)} : {})})),
        controlSource:build ? build.state.controlSource ?? null : controlSource} : null;
    }
    function captureReadyState() {
      return blocks.length ? {algorithm:'codeWave', mode, rule, apexSeed, direction:sweepDirection, wrapRows, sourceFrame, sourceLap, pass,
        sources:positions.map(item => ({...item})), controlSource} : null;
    }
    function captureReadySnapshot(extraBytes = 0) {
      if (busyNow()) return null;
      const required = memoryBytes(blocks) + retainedSnapshotBytes() + extraBytes;
      if (!Number.isSafeInteger(extraBytes) || extraBytes < 0 || required > memoryLimit) {
        throw new RangeError('Для сохранения сцены перед переходом нужно больше 192 МиБ. Уменьшите N или поле.');
      }
      trimHistory(memoryLimit - required);
      const snapshot = {blocks, extraBytes, positions:positions.map(item => ({...item})), mode, rule, apexSeed, sweepDirection, wrapRows,
        sourceFrame, sourceLap, pass, controlSource, playback:playbackState(), hostState:host.captureReadyHost?.()};
      readySnapshots.add(snapshot);
      return snapshot;
    }
    function restoreReadySnapshot(snapshot) {
      if (!readySnapshots.has(snapshot)) throw new Error('Сохранённое состояние Аниматрицы уже освобождено.');
      build = operation = queuedRequest = null; suspended = exportLocked = false;
      clearRowDraft();
      discardPassHistory();
      ({blocks, positions, mode, rule, apexSeed, sweepDirection, wrapRows, sourceFrame, sourceLap, pass, controlSource} = snapshot);
      running = snapshot.playback.running; adjacentPair = snapshot.playback.adjacentPair;
      nextAt = 0; error = ''; generation++; revision++;
      host.setActive(blocks.length > 0); host.restoreReadyHost?.(snapshot.hostState); render(); host.refresh();
    }
    function releaseReadySnapshot(snapshot) { readySnapshots.delete(snapshot); }
    function setFreePositions(index, value, links) {
      if (!positions[index] || !blocks[index]) return;
      positions[index].freePositions = blocks[index].freePositions = value;
      positions[index].freeLinks = blocks[index].freeLinks = links;
    }
    function suspend() { const state = captureState(); running = false; clearRowDraft(); suspended = true; render(); return state; }
    function rebuild(changes = {}) { const state = captureState(); if (state) restore({...state, ...changes}); }
    function pause() { running = false; adjacentPair = null; render(); host.refresh(); }
    function playbackState() { return {running, adjacentPair:adjacentPair ? {...adjacentPair} : null}; }
    function lockExport(active) {
      exportLocked = active;
      if (active) running = false;
      render(); host.refresh();
    }
    function restorePlayback(state) { running = !!state?.running; adjacentPair = state?.adjacentPair ?? null; nextAt = 0; render(); host.refresh(); }
    function createExportRun(snapshot) {
      let job = null, capturedPositions = '', closed = false;
      return {
        async seek(destination, {signal, onProgress} = {}) {
          if (!validFrame(destination)) throw new RangeError('Недопустимый кадр экспорта.');
          const state = {...snapshot.scene.animatrix, sources:snapshot.scene.animatrix.sources.map(item => ({...item}))};
          if (snapshot.mode === 'source') {
            state.sources[snapshot.sourceIndex].frame = destination;
            state.sources[snapshot.sourceIndex].lap = host.sourceLap(destination);
          } else state.pass = destination;
          const key = JSON.stringify(state.sources);
          const yieldFrame = () => new Promise(resolve => setTimeout(resolve, 0));
          const cancelled = () => { if (closed || signal?.aborted) throw new DOMException('Экспорт отменён.', 'AbortError'); };
          cancelled();
          if (!job || capturedPositions !== key || state.pass < job.pass) {
            job = null;
            let captures;
            const ready = captureReadyState();
            if (ready && JSON.stringify(ready.sources) === key) captures = blocks.map(block => block.run);
            else {
              discardPassHistory();
              const collector = host.prepareSources(state.sources, memoryBytes(blocks) + retainedSnapshotBytes());
              while (!captures) { cancelled(); captures = collector.advance(performance.now() + 10); if (!captures) await yieldFrame(); }
            }
            const required = captures.reduce((sum, run) => sum + run.field.val.length * ((host.needsPrevious?.() ? 4 : 3)+(host.inkLab?.active ? 8+(host.inkLab.holdsInput ? 8 : 0) : 0)) +
              (run.apexWave ?? []).reduce((size, lane) => size + (lane.cells.size + lane.front.size) * 64, 0), 0);
            const totalBytes = memoryBytes(blocks) + retainedSnapshotBytes() + required;
            trimHistory(memoryLimit - totalBytes);
            if (totalBytes > memoryLimit) {
              throw new RangeError('Для живой сцены и частного экспорта нужно больше 192 МиБ. Уменьшите N или поле.');
            }
            const fresh = captures.map((run, index) => {
              const seed = run.field, values = new Int8Array(seed.val.length), spare = new Int8Array(seed.val.length);
              return {run, seed, values, spare, source:{W:seed.W,H:seed.H,val:values}, apex:null,
                differenceBits:host.needsPrevious?.() ? new Int8Array(seed.val.length) : null,
                firstCell:values.length, firstRow:seed.H, endRow:0, freeLinks:state.sources[index].freeLinks, freePositions:state.sources[index].freePositions ?? null};
            });
            job = work(fresh, state.pass, true, state.mode, false, state.apexSeed === 'first' ? 'first' : 'source', state);
            job.external = true;
            capturedPositions = key;
          }
          job.target = state.pass; job.scene = state;
          while (true) {
            cancelled();
            const result = advanceWork(job, performance.now() + 10);
            onProgress?.({pass:job.pass, target:state.pass});
            if (result.done) break;
            await yieldFrame();
          }
          return {blocks:job.blocks, pass:job.pass, positions:state.sources, scene:{...snapshot.scene,animatrix:{...state,pass:job.pass}}};
        },
        close() { closed = true; job = null; }
      };
    }
    function adjacent(auto, distance = 1) {
      if (busyNow()) return;
      clearRowDraft();
      if (auto && adjacentPair?.auto) { adjacentPair = null; running = false; render(); host.refresh(); return; }
      const at = transportFrame();
      if (!adjacentPair || ![adjacentPair.low, adjacentPair.high].includes(at) || adjacentPair.high - adjacentPair.low !== distance) {
        const low = Math.min(at, host.limit - distance);
        adjacentPair = {low:Math.max(0, low), high:Math.min(host.limit, Math.max(0, low) + distance), auto};
      } else adjacentPair.auto = auto;
      if (auto) { running = true; nextAt = 0; }
      else seek(at === adjacentPair.low ? adjacentPair.high : adjacentPair.low);
      render(); host.refresh();
    }
    for (const [button,step] of [[less,-1],[more,1]]) {
      button.addEventListener('click', () => {
        if (busyNow()) return;
        countInput.stepUp(step);
        countInput.dispatchEvent(new Event('change',{bubbles:true}));
      });
    }
    countInput.addEventListener('change', () => {
      const count = countInput.valueAsNumber;
      if (!Number.isSafeInteger(count) || count < 1 || count > 32 || busyNow()) {
        countInput.value = positions.length || preferences.count; return;
      }
      if (!blocks.length) {
        rememberPreferences({count, starts:null});
        syncCount(false);
        return;
      }
      const state = captureState();
      while (state.sources.length < count) {
        const previous = state.sources[state.sources.length - 1];
        state.sources.push({frame:Math.min(host.limit, previous.frame + 1), lap:previous.lap});
      }
      state.sources.length = count;
      if (state.controlSource >= count) state.controlSource = null;
      manual(()=>restore(state));
    });
    for (const button of directionButtons) {
      button.addEventListener('click', () => changeFlow({direction:button.dataset.rombWaveDirection}));
    }
    wrapButton.addEventListener('click', () => changeFlow({wrapRows:!(blocks.length ? wrapRows : preferences.wrapRows)}));
    function captureStartState(mode = 'mixed', rule = 'xor') {
      const position = host.position();
      const sources = Array.from({length:preferences.count}, (_, index) => {
        const frame = preferences.starts?.[index] ?? Math.min(host.limit, position.frame + index);
        return {frame, lap:host.sourceLap(frame)};
      });
      return {algorithm:'codeWave', mode, rule, apexSeed:'source', pass:0, sourceFrame:position.frame, sourceLap:position.lap,
        sources, controlSource:null, direction:preferences.direction, wrapRows:preferences.wrapRows};
    }
    for (const button of starts) button.addEventListener('click', () => {
      const selected = button.dataset.rombWaveRule;
      if (button.getAttribute('aria-pressed') === 'true') { close(); return; }
      if (busyNow()) return;
      if (blocks.length) changeFlow({rule:selected});
      else restore(captureStartState(button.dataset.rombWaveStart, selected));
    });
    window.addEventListener('pagehide', () => { running = false; });
    render();
    return {
      get values() { return blocks[0]?.values ?? (build ? empty : null); },
      get blocks() { return blocks; }, get pass() { return pass; },
      get displayBlocks() { return rowDraft && !preparingRows() ? rowDraft.blocks : blocks; },
      get rowPreview() { return rowDraft ? {row:rowDraft.row,count:rowDraft.count} : null; },
      get generation() { return generation; }, get revision() { return revision; },
      get looping() { return !!adjacentPair?.auto && running; },
      get target() { return transportTarget(); }, get transportFrame() { return transportFrame(); },
      get sourceControl() { return controlSource; },
      get source() { return blocks[controlSource ?? 0]?.source; }, get firstCell() { return blocks[controlSource ?? 0]?.firstCell; },
      get firstRow() { return blocks[controlSource ?? 0]?.firstRow; }, get endRow() { return blocks[controlSource ?? 0]?.endRow; },
      get partial() { return !blocks.length && !!build; },
      get busy() { return busyNow(); },
      get computing() { return exportLocked || !!build || !!operation || preparingRows(); },
      get moving() { return !exportLocked && (running || busyNow()); },
      get suspended() { return suspended; },
      captureState, captureStartState, captureReadyState, captureReadySnapshot, restoreReadySnapshot, releaseReadySnapshot, setFreePositions, suspend, restore, seek, togglePlayback, advance, close, rebuild, adjacent, pause,
      manualSeek:at=>manual(()=>seek(at)), manualAdjacent:distance=>manual(()=>adjacent(false,distance)),
      playbackState, lockExport, restorePlayback, createExportRun, discardPassHistory, canStepRow, stepRow:direction=>manual(()=>stepRow(direction))
    };
  }
})();
