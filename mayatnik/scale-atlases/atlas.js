/* v0.004 · N-selection, native viewport, touching alternating strip, GIF and undo/redo. */
import './indexed-png.js?v=2';
import './source.js?v=3';
const {colourAt, touching} = globalThis.MayatnikScaleAtlasSource;

const byId = id => document.getElementById(id);
const rows = byId('rows');
const frame = byId('frame');
const factor = byId('factor');
const order = byId('order');
const page = byId('page');
const previous = byId('previous');
const next = byId('next');
const pageCount = byId('page-count');
const hideEmpty = byId('hide-empty');
const catalogStatus = byId('catalog-status');
const tiles = byId('tiles');
const mode = byId('mode');
const phaseMode = byId('phase-mode');
const compositionStatus = byId('composition-status');
const saveComposition = byId('save-composition');
const surface = byId('composition-surface');
const board = byId('board');
const boardSpace = byId('board-space');
const batchStep = byId('batch-step');
const batchPhase = byId('batch-phase');
const everyPhase = byId('every-phase');
const everyFrame = byId('every-frame');
const cancelBatch = byId('cancel-batch');
const batchStatus = byId('batch-status');
const gifFps = byId('gif-fps'), gifWidth = byId('gif-width');
const saveGif = byId('save-gif'), cancelGif = byId('cancel-gif'), gifStatus = byId('gif-status');
const clearSelection = byId('clear-selection'), undoSelection = byId('undo-selection'), redoSelection = byId('redo-selection');
const historyStatus = byId('history-status');
const past = [], future = [];
let committedMode = 'free';
const preview = byId('preview');
const previewCanvas = byId('preview-canvas');
const worker = new Worker('worker.js?v=3');
const titles = new Intl.NumberFormat('ru-RU');
const canvasArea = 16_000_000;
const streamedArea = 64_000_000;
const maxSide = 16_384;
const selectionBytes = 128 * 1024 * 1024;
const maxSelection = 1024;
const preferencesKey = 'mayatnik-scale-atlases-v1';
const selection = new Map();
const visibleButtons = new Map();
const indexes = new Map();
let collection, plan, previewItem, loadNumber = 0, requestNumber = 0;
let busyRequest = false, queuedRequest, exportingComposition = false;
let batchJob = null, nativeView = null, gifJob = null;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(label, action) {
  const control = element('button');
  control.type = 'button';
  if (label) caption(control, label);
  control.addEventListener('click', action);
  return control;
}

function caption(control, label) {
  const short = window.HubButtonText?.shortCaption(label) || label;
  if (control.classList.contains('batch-button')) {
    const symbols = {'every-phase': '▦', 'every-frame': '▤', 'cancel-batch': '×', 'save-gif': '▶',
      'cancel-gif': '×', 'clear-selection': '×', 'undo-selection': '↶', 'redo-selection': '↷'};
    const icon = element('span', symbols[control.id] || '◇', 'gz-ic');
    icon.setAttribute('aria-hidden', 'true');
    control.replaceChildren(icon, element('span', short, 'gz-nm'));
  }
  else control.textContent = short;
  control.title = label;
  if (!control.hasAttribute('aria-label')) control.setAttribute('aria-label', label);
}

function nameOf(item) {
  return `${item.rows} · кадр ${item.frame} · ÷${item.factor} · фаза ${item.index + 1}`;
}

function filename(item) {
  return `mayatnik-${item.rows}-k${item.frame}-q${item.factor}-dx${item.dx}-dy${item.dy}.png`;
}

function fittedSize(width, height, maxWidth, maxHeight) {
  const scale = Math.min(1, maxWidth / width, maxHeight / height);
  return [Math.max(1, Math.floor(width * scale)), Math.max(1, Math.floor(height * scale))];
}

function bitmap(item, canvas = document.createElement('canvas'), maxWidth = Infinity, maxHeight = Infinity) {
  const [width, height] = fittedSize(item.width, item.height, maxWidth, maxHeight);
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  const image = context.createImageData(width, height);
  const pixels = new Uint32Array(image.data.buffer);
  if (!item.palette && !item.rotate180 && width === item.width && height === item.height) {
    pixels.set(item.raster);
  } else {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        pixels[y * width + x] = colourAt(item, Math.floor(x * item.width / width), Math.floor(y * item.height / height));
      }
    }
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = element('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function download(canvas, name, status) {
  canvas.toBlob(blob => {
    if (!blob) {
      status.textContent = 'Не удалось создать PNG.';
      return;
    }
    downloadBlob(blob, name);
  }, 'image/png');
}

function setPageControls(loading) {
  page.disabled = loading || !plan || plan.pages === 1;
  previous.disabled = loading || !plan || plan.page === 0;
  next.disabled = loading || !plan || plan.page + 1 === plan.pages;
  if (plan) {
    page.max = String(plan.pages);
    page.value = String(plan.page + 1);
  }
  pageCount.textContent = plan ? `из ${titles.format(plan.pages)}` : '';
}

function sendPageRequest(request) {
  if (busyRequest) {
    queuedRequest = request;
    return;
  }
  busyRequest = true;
  worker.postMessage(request);
}

function requestPage(number = 0) {
  if (!collection) return;
  visibleButtons.clear();
  tiles.replaceChildren();
  const level = collection.levels.find(level => level.factor === Number(factor.value));
  const current = collection.frames[frame.selectedIndex];
  if (!level || !current) return;
  batchPhase.max = String(level.phases);
  syncBatchControls();
  plan = null;
  const sample = level.factor === 3 ? ` · непустых фаз ${current.occupiedAt3.filter(Boolean).length} из 9` : '';
  byId('source-note').textContent = `Поле ${collection.width} × ${collection.height} · фаза ${level.width} × ${level.height} · ${titles.format(level.phases)} фаз${sample}`;
  catalogStatus.textContent = 'Рассчитываются фазы…';
  setPageControls(true);
  sendPageRequest({id: ++requestNumber, rows: collection.rows, frame: current.number, factor: level.factor, page: number});
}

function selectLevels(value) {
  const levels = collection.levels;
  const list = order.value === 'large' ? levels : [...levels].reverse();
  factor.replaceChildren(...list.map(level => new Option(`${level.width} × ${level.height} · ÷${level.factor}`, String(level.factor))));
  factor.value = levels.some(level => level.factor === value) ? String(value) : '3';
}

async function loadCollection(number, level, pageNumber = 0) {
  stopBatch('Остановлено при смене набора.');
  const request = ++loadNumber;
  requestNumber++;
  queuedRequest = null;
  plan = null;
  collection = null;
  syncBatchControls();
  frame.disabled = factor.disabled = order.disabled = true;
  setPageControls(true);
  tiles.replaceChildren();
  catalogStatus.textContent = 'Загрузка атласа…';
  byId('source-note').textContent = '';
  try {
    const size = Number(rows.value);
    if (!indexes.has(size)) {
      const response = await fetch(`index-${size}.json`);
      if (!response.ok) throw Error(`Атлас ${size} не открылся (HTTP ${response.status}).`);
      indexes.set(size, await response.json());
    }
    if (request !== loadNumber) return;
    collection = indexes.get(size);
    frame.replaceChildren(...collection.frames.map(({number}) => new Option(String(number), String(number))));
    if (collection.frames.some(item => item.number === number)) frame.value = String(number);
    selectLevels(level);
    frame.disabled = factor.disabled = order.disabled = false;
    requestPage(pageNumber);
  } catch (error) {
    if (request === loadNumber) catalogStatus.textContent = error.message;
  }
}

function syncSelectionButtons() {
  for (const [key, control] of visibleButtons) {
    const included = selection.has(key);
    control.disabled = !!batchJob || !!gifJob || exportingComposition;
    control.setAttribute('aria-pressed', String(included));
    caption(control, included ? 'В сборке' : 'В сборку');
  }
}

function showPreview(item) {
  previewItem = item;
  byId('preview-title').textContent = nameOf(item);
  if (item.palette) bitmap(item, previewCanvas, 1024, 640);
  else bitmap(item, previewCanvas);
  preview.showModal();
}

function renderTiles() {
  if (!plan) return;
  const fragment = document.createDocumentFragment();
  const pictured = plan.items.filter(item => !hideEmpty.checked || item.occupied);
  visibleButtons.clear();
  for (const item of pictured) {
    const card = element('figure', '', 'tile');
    const inspect = button('', () => showPreview(item));
    inspect.className = 'tile-preview';
    inspect.setAttribute('aria-label', 'Рассмотреть ' + nameOf(item));
    inspect.append(item.palette ? bitmap(item, undefined, 192, 112) : bitmap(item));
    const caption = element('figcaption', `Фаза ${item.index + 1} · dx ${item.dx}, dy ${item.dy}`);
    const toggle = button('В сборку', () => togglePhase(item));
    toggle.setAttribute('aria-label', 'Фаза в сборке · ' + nameOf(item));
    visibleButtons.set(item.id, toggle);
    card.append(inspect, caption, toggle);
    fragment.append(card);
  }
  const range = `Фазы ${titles.format(plan.start + 1)}–${titles.format(plan.end)} из ${titles.format(plan.total)}`;
  catalogStatus.textContent = pictured.length ? range : `${range}. На этой странице все фазы пустые.`;
  tiles.replaceChildren(fragment);
  syncSelectionButtons();
}

function togglePhase(item) {
  if (batchJob || exportingComposition || gifJob) return;
  const before = snapshot();
  if (selection.has(item.id)) {
    selection.delete(item.id);
  } else {
    if (selection.size >= maxSelection || usedRasterBytes() + item.raster.byteLength > selectionBytes) {
      batchStatus.textContent = 'Фаза не добавлена: предел 1024 фазы и 128 МиБ растров. Удалите часть сборки.';
      return;
    }
    const last = Array.from(selection.values()).at(-1);
    selection.set(item.id, {...item, x: last ? last.x + last.width + 4 : 0, y: last?.y || 0});
  }
  renderSelection();
  syncSelectionButtons();
  remember(before);
}

function snapshot() {
  return {mode: mode.value, items: Array.from(selection.values(), item => ({...item}))};
}

function historyBytes() {
  const buffers = new Set();
  for (const item of selection.values()) buffers.add(item.raster.buffer);
  for (const entry of [...past, ...future]) for (const state of [entry.before, entry.after]) {
    for (const item of state.items) buffers.add(item.raster.buffer);
  }
  return Array.from(buffers).reduce((sum, buffer) => sum + buffer.byteLength, 0);
}

function remember(before) {
  const after = snapshot();
  committedMode = mode.value;
  if (before.mode === after.mode && before.items.length === after.items.length && before.items.every((item, index) => {
    const other = after.items[index];
    return item.id === other.id && item.x === other.x && item.y === other.y;
  })) return;
  future.length = 0;
  past.push({before, after});
  let dropped = 0;
  while (past.length > 24 || historyBytes() > 256 * 1024 * 1024) { past.shift(); dropped++; }
  historyStatus.textContent = dropped ? `Удалено старейших действий: ${dropped}; предел истории 24 действия / 256 МиБ. Текущая сборка сохранена.` : '';
  syncBatchControls();
}

function restoreHistory(from, to) {
  if (batchJob || gifJob || exportingComposition || !from.length) return;
  const entry = from.pop();
  to.push(entry);
  const state = from === past ? entry.before : entry.after;
  selection.clear();
  for (const item of state.items) selection.set(item.id, {...item});
  mode.value = committedMode = state.mode;
  renderSelection();
  committedMode = mode.value;
  syncSelectionButtons();
  saveBrowse();
  historyStatus.textContent = `Действий назад: ${past.length}; вперёд: ${future.length}.`;
}

function usedRasterBytes() {
  return Array.from(selection.values()).reduce((sum, item) => sum + item.raster.byteLength, 0);
}

function syncBatchControls() {
  const locked = !!batchJob || exportingComposition || !!gifJob;
  everyPhase.disabled = everyFrame.disabled = !collection || locked;
  cancelBatch.disabled = !batchJob;
  batchStep.disabled = batchPhase.disabled = locked;
  mode.disabled = locked;
  clearSelection.disabled = locked || !selection.size;
  undoSelection.disabled = locked || !past.length;
  redoSelection.disabled = locked || !future.length;
  saveGif.disabled = !selection.size || locked;
  cancelGif.disabled = !gifJob;
  gifFps.disabled = locked;
  gifWidth.disabled = locked || mode.value !== 'alternate';
  rows.disabled = locked;
  frame.disabled = factor.disabled = order.disabled = !collection || locked;
  for (const [control, kind] of [[everyPhase, 'phases'], [everyFrame, 'frames']]) {
    const active = batchJob?.kind === kind;
    if (!active && control.getAttribute('aria-pressed') === 'true') control.dataset.off = '';
    control.setAttribute('aria-pressed', String(active));
  }
  for (const input of byId('selection').querySelectorAll('input')) input.disabled = locked || mode.value !== 'free';
  for (const control of byId('selection').querySelectorAll('button:not(.selection-preview)')) control.disabled = locked;
  syncSelectionButtons();
}

function stopBatch(reason = 'Отменено.') {
  const job = batchJob;
  if (!job) return;
  batchJob = null;
  job.worker.terminate();
  if (mode.value === 'alternate' && job.done) {
    try {
      const packed = touching(Array.from(selection.values()));
      if (freeLayout(packed.items).tooLarge) throw Error(`Плотная сборка ${packed.width} × ${packed.height} превышает предел размера.`);
    } catch (error) {
      selection.clear();
      for (const item of job.before.items) selection.set(item.id, {...item});
      mode.value = job.before.mode;
      job.done = 0;
      reason = `Добавка целиком отклонена: ${error.message} Предыдущая сборка сохранена.`;
    }
  }
  batchStatus.textContent = `${reason} Добавлено ${job.done} из ${job.pending.length}; уже в сборке ${job.duplicates}. ${job.summary}`;
  renderSelection();
  syncSelectionButtons();
  syncBatchControls();
  remember(job.before);
}

function startBatch(kind) {
  if (!collection || batchJob || exportingComposition || gifJob) return;
  const before = snapshot();
  const step = batchStep.valueAsNumber;
  const ordinal = batchPhase.valueAsNumber;
  const level = collection.levels.find(item => item.factor === Number(factor.value));
  if (!level || !Number.isSafeInteger(step) || step < 1 || step > 1_000_000_000 ||
      (kind === 'frames' && (!Number.isSafeInteger(ordinal) || ordinal < 1 || ordinal > level.phases))) {
    batchStatus.textContent = 'Введите целый шаг N от 1 до 1 000 000 000 и существующий номер фазы от 1 до ' + (level?.phases || 1) + '.';
    return;
  }
  const total = Math.ceil((kind === 'phases' ? level.phases : collection.frames.length) / step);
  if (total > maxSelection + selection.size) {
    batchStatus.textContent = `Выбрано ${titles.format(total)} элементов. Предел сборки — 1024 фазы; увеличьте N. Ничего не добавлено.`;
    return;
  }
  const pending = [];
  let duplicates = 0;
  for (let at = 0; at < (kind === 'phases' ? level.phases : collection.frames.length); at += step) {
    const number = kind === 'phases' ? Number(frame.value) : collection.frames[at].number;
    const index = kind === 'phases' ? at : ordinal - 1;
    const id = `${collection.rows}:${number}:phase:${level.factor}:${index}`;
    if (selection.has(id)) duplicates++;
    else pending.push({frame: number, index, id});
  }
  const summary = kind === 'phases'
    ? `Кадр ${frame.value}; фазы 1, 1+${step}, … до ${1 + (total - 1) * step}.`
    : `Фаза ${ordinal}; каждый ${step}-й в списке, с кадра ${collection.frames[0].number}; последний кадр ${collection.frames[(total - 1) * step].number}.`;
  if (!pending.length) { batchStatus.textContent = `Все ${duplicates} уже в сборке. ${summary}`; return; }
  const compact = collection.rows >= 2048;
  const bytesPerItem = level.width * level.height * (compact ? 1 : 4);
  if (selection.size + pending.length > maxSelection || usedRasterBytes() + pending.length * bytesPerItem > selectionBytes) {
    batchStatus.textContent = `Добавка целиком превышает предел 1024 фаз или 128 МиБ растров. Увеличьте N либо уменьшите размер. Ничего не добавлено. ${summary}`;
    return;
  }
  const existing = Array.from(selection.values());
  let x = 0, y = existing.length ? Math.max(...existing.map(item => item.y + item.height)) + 4 : 0;
  const rowWidth = Math.max(4096, level.width);
  for (const item of pending) {
    if (x && x + level.width > rowWidth) { x = 0; y += level.height + 4; }
    Object.assign(item, {x, y, width: level.width, height: level.height, rows: collection.rows,
      factor: level.factor, palette: compact ? true : undefined});
    x += level.width + 4;
  }
  const combined = [...existing, ...pending];
  const aligned = mode.value === 'phases' && combined.every(item => item.rows === collection.rows && item.factor === level.factor);
  const alternate = mode.value === 'alternate';
  const layout = alternate ? {width: combined.reduce((sum, item) => sum + item.width, 0), height: Math.max(...combined.map(item => item.height))} : aligned ? {width: collection.width, height: collection.height,
    tooLarge: collection.width * collection.height > (compact ? streamedArea : canvasArea) || collection.width > maxSide || collection.height > maxSide} : freeLayout(combined);
  // The silhouettes are not known until sampled. Memory/count are bounded
  // above; stopBatch checks the exact packed extent and rolls back the whole
  // addition on failure, rather than rejecting a valid triangular packing.
  if (layout.tooLarge) {
    batchStatus.textContent = `${alternate ? 'Верхняя оценка размера добавки' : 'Размер добавки'} ${layout.width} × ${layout.height}: превышен предел сборки. Увеличьте N, уменьшите размер или выберите исходную сетку. Ничего не добавлено. ${summary}`;
    return;
  }
  let batchWorker;
  try { batchWorker = new Worker('worker.js?v=3'); }
  catch (_) { batchStatus.textContent = 'Не удалось запустить расчёт. Ничего не добавлено.'; return; }
  if (!aligned && !alternate) mode.value = 'free';
  saveBrowse();
  const job = {kind, before, pending, duplicates, summary, done: 0, id: 0, rows: collection.rows,
    factor: level.factor, chunk: Math.max(1, Math.min(8, Math.floor(16 * 1024 * 1024 / bytesPerItem))),
    worker: batchWorker};
  batchJob = job;
  const send = () => {
    if (batchJob !== job) return;
    batchStatus.textContent = `Добавляется ${job.done} из ${pending.length}; уже в сборке ${duplicates}. ${summary}`;
    try {
      job.worker.postMessage({id: ++job.id, rows: job.rows, factor: job.factor,
        requests: pending.slice(job.done, job.done + job.chunk).map(({frame, index}) => ({frame, index}))});
    } catch (_) { stopBatch('Ошибка передачи порции.'); }
  };
  job.worker.onmessage = ({data}) => {
    if (batchJob !== job || data.id !== job.id) return;
    if (data.error) { stopBatch('Ошибка: ' + data.error); return; }
    for (const item of data.items) {
      const target = pending[job.done++];
      selection.set(target.id, {...item, rows: job.rows, id: target.id, x: target.x, y: target.y});
    }
    if (job.done === pending.length) stopBatch('Готово.');
    else setTimeout(send, 0);
  };
  job.worker.onerror = () => { if (batchJob === job) stopBatch('Ошибка расчёта.'); };
  job.worker.onmessageerror = () => { if (batchJob === job) stopBatch('Ошибка передачи результата.'); };
  syncBatchControls();
  renderSelection();
  send();
}

function coordinate(item, key, phases) {
  const label = element('label', key.toUpperCase());
  const input = element('input');
  input.type = 'number';
  input.step = '1';
  input.value = item[key];
  input.disabled = phases || !!batchJob || exportingComposition || !!gifJob;
  input.setAttribute('aria-label', key.toUpperCase() + ' · ' + nameOf(item));
  input.addEventListener('change', () => {
    if (batchJob || gifJob || exportingComposition) { input.value = item[key]; return; }
    const before = snapshot();
    const value = input.valueAsNumber;
    if (Number.isSafeInteger(value)) item[key] = value;
    input.value = item[key];
    drawComposition();
    remember(before);
  });
  label.append(input);
  return label;
}

function renderSelection() {
  const items = Array.from(selection.values());
  const first = items[0];
  phaseMode.disabled = !first || !items.every(item => item.rows === first.rows && item.factor === first.factor);
  if (phaseMode.disabled && mode.value === 'phases') mode.value = 'free';
  const phases = mode.value !== 'free';
  const entries = items.map(item => {
    const row = element('li');
    const inspect = button('', () => showPreview(item));
    inspect.className = 'selection-preview';
    inspect.textContent = `${nameOf(item)} · ${item.width} × ${item.height}`;
    inspect.setAttribute('aria-label', 'Рассмотреть ' + nameOf(item));
    const placement = element('div', '', 'placement');
    const remove = button('Убрать', () => togglePhase(item));
    remove.disabled = !!batchJob || !!gifJob || exportingComposition;
    remove.setAttribute('aria-label', 'Убрать из сборки · ' + nameOf(item));
    placement.append(coordinate(item, 'x', phases), coordinate(item, 'y', phases), remove);
    row.append(inspect, placement);
    return row;
  });
  byId('selection').replaceChildren(...entries);
  drawComposition();
  syncBatchControls();
}

function setBoard(width, height) {
  nativeView = null;
  surface.classList.remove('native-window');
  boardSpace.style.width = width + 'px'; boardSpace.style.height = height + 'px';
  board.style.left = board.style.top = '';
  board.width = width;
  board.height = height;
  return board.getContext('2d');
}

function drawPhases(items, width, height) {
  const context = setBoard(width, height);
  const image = context.createImageData(width, height);
  const pixels = new Uint32Array(image.data.buffer);
  for (const item of items) {
    for (let y = 0; y < item.validHeight; y++) {
      const row = (item.factor * y + item.dy) * width + item.dx;
      for (let x = 0; x < item.validWidth; x++) {
        const colour = item.raster[y * item.width + x];
        if (colour) pixels[row + item.factor * x] = colour;
      }
    }
  }
  context.putImageData(image, 0, 0);
}

function drawLargePreview(items, layout, aligned) {
  nativeView = {items, layout, aligned};
  surface.classList.add('native-window');
  boardSpace.style.width = layout.width + 'px';
  boardSpace.style.height = layout.height + 'px';
  paintNativeWindow();
}

function paintNativeWindow() {
  if (!nativeView || surface.hidden) return;
  const {items, layout: {width, height, left = 0, top = 0}, aligned} = nativeView;
  const sx = Math.max(0, Math.min(width - 1, Math.floor(surface.scrollLeft)));
  const sy = Math.max(0, Math.min(height - 1, Math.floor(surface.scrollTop)));
  const viewWidth = Math.min(width - sx, Math.max(1, surface.clientWidth));
  const viewHeight = Math.min(height - sy, Math.max(1, Math.min(640, surface.clientHeight)));
  board.width = viewWidth; board.height = viewHeight;
  board.style.left = sx + 'px'; board.style.top = sy + 'px';
  const context = board.getContext('2d');
  const image = context.createImageData(viewWidth, viewHeight);
  const pixels = new Uint32Array(image.data.buffer);
  for (const item of items) {
    const q = aligned ? item.factor : 1;
    const dx = aligned ? item.dx : item.x - left;
    const dy = aligned ? item.dy : item.y - top;
    const endX = Math.min(aligned ? item.validWidth : item.width, Math.ceil((sx + viewWidth - dx) / q));
    const endY = Math.min(aligned ? item.validHeight : item.height, Math.ceil((sy + viewHeight - dy) / q));
    for (let y = Math.max(0, Math.ceil((sy - dy) / q)); y < endY; y++) {
      const row = (q * y + dy - sy) * viewWidth;
      for (let x = Math.max(0, Math.ceil((sx - dx) / q)); x < endX; x++) {
        const colour = colourAt(item, x, y);
        if (colour) pixels[row + q * x + dx - sx] = colour;
      }
    }
  }
  context.putImageData(image, 0, 0);
}

function freeLayout(items) {
  let {x: left, y: top} = items[0];
  for (const item of items) {
    left = Math.min(left, item.x);
    top = Math.min(top, item.y);
  }
  let width = 0, height = 0;
  for (const item of items) {
    width = Math.max(width, item.x - left + item.width);
    height = Math.max(height, item.y - top + item.height);
  }
  const area = width * height;
  const limit = items.every(item => item.palette) ? streamedArea : canvasArea;
  const tooLarge = width > maxSide || height > maxSide || area > limit;
  return {left, top, width, height, limit, tooLarge, streamed: area > canvasArea && !tooLarge};
}

function drawComposition() {
  let items = Array.from(selection.values());
  const first = items[0];
  surface.hidden = !first;
  saveComposition.disabled = !first || exportingComposition || !!batchJob || !!gifJob;
  if (!first) {
    nativeView = null;
    board.width = board.height = 0;
    compositionStatus.textContent = 'Добавьте фазы из каталога.';
    return;
  }

  if (mode.value === 'alternate') {
    try { items = touching(items).items; }
    catch (error) { compositionStatus.textContent = error.message; nativeView = null; saveComposition.disabled = surface.hidden = true; return; }
  }
  let width, height;
  if (mode.value === 'phases') {
    width = first.sourceWidth;
    height = first.sourceHeight;
    if (first.palette) drawLargePreview(items, {width, height}, true);
    else drawPhases(items, width, height);
  } else {
    const layout = freeLayout(items);
    ({width, height} = layout);
    if (layout.tooLarge) {
      compositionStatus.textContent = `Допустимо до ${titles.format(layout.limit)} пикселей и ${titles.format(maxSide)} по стороне. Сдвиньте фигуры ближе друг к другу.`;
      saveComposition.disabled = surface.hidden = true;
      return;
    }
    if (layout.streamed) {
      drawLargePreview(items, layout, false);
    } else {
      const context = setBoard(width, height);
      const tile = document.createElement('canvas');
      for (const item of items) context.drawImage(bitmap(item, tile), item.x - layout.left, item.y - layout.top);
    }
  }
  compositionStatus.textContent = `Фаз в сборке ${items.length} · ${width} × ${height} пикселей · 1:1, прокрутка`;
}

async function downloadComposition() {
  let items = Array.from(selection.values());
  if (!items.length || exportingComposition || batchJob || gifJob) return;
  if (mode.value === 'alternate') {
    try { items = touching(items).items; } catch (error) { compositionStatus.textContent = error.message; return; }
  }
  const name = 'mayatnik-sborka-faz.png';
  const aligned = mode.value === 'phases';
  const layout = aligned ? null : freeLayout(items);
  if (layout?.tooLarge) return;
  if (!(aligned ? items[0].palette : layout.streamed)) {
    download(board, name, compositionStatus);
    return;
  }
  exportingComposition = saveComposition.disabled = true;
  syncBatchControls();
  try {
    const encoder = globalThis.MayatnikScaleAtlasPng;
    const prepared = items.map(item => item.rotate180 ? {...item, raster: item.raster.slice().reverse(), rotate180: false} : item);
    const file = await (aligned ? encoder.compose(prepared) : encoder.composeFree(prepared, layout));
    downloadBlob(file, name);
  } catch (_) {
    compositionStatus.textContent = 'Не удалось создать PNG исходного размера.';
  } finally {
    exportingComposition = false;
    saveComposition.disabled = surface.hidden;
    syncBatchControls();
  }
}

function stopGif(message) {
  if (!gifJob) return;
  gifJob.worker.terminate();
  gifJob = null;
  gifStatus.textContent = message;
  renderSelection();
}

function startGif() {
  if (batchJob || gifJob || exportingComposition || !selection.size) return;
  const items = Array.from(selection.values());
  const fps = gifFps.valueAsNumber, strip = mode.value === 'alternate';
  try {
    if (!Number.isInteger(fps) || fps < 1 || fps > 100) throw Error('FPS — целое число от 1 до 100.');
    if (usedRasterBytes() > 64 * 1024 * 1024) throw Error('Исходные растры GIF превышают 64 МиБ. Уменьшите размер или число элементов.');
    const packed = strip ? touching(items, true) : null;
    const width = strip ? gifWidth.valueAsNumber : Math.max(...items.map(item => item.width));
    const height = packed?.height || Math.max(...items.map(item => item.height));
    const count = packed?.period || items.length;
    const area = width * height;
    if (!Number.isInteger(width) || width < 1 || width > 8192 || height > 8192 || area > 4_000_000 || count > 16_384 || area * count > 2_000_000_000 ||
        (packed && packed.period * height > 16_000_000) || usedRasterBytes() > 64 * 1024 * 1024) {
      throw Error(`GIF ${width} × ${height}, ${count} кадров: превышен предел. Уменьшите размер фаз, число элементов или ширину GIF-ленты. Ничего не обрезано.`);
    }
    saveBrowse();
    const job = {worker: new Worker('gif-worker.js?v=1')};
    gifJob = job;
    const description = strip ? `Лента, шаг 1 px; период ${count} px${packed.doubled ? ', два прохода для нечётного числа фаз' : ''}` : 'Каждый элемент — отдельный кадр';
    gifStatus.textContent = `GIF: ${width} × ${height}, ${count} кадров. ${description}. Большая лента может считаться долго; доступна отмена.`;
    job.worker.onmessage = ({data}) => {
      if (gifJob !== job) return;
      if (data.error) { stopGif(data.error); return; }
      if (data.blob) {
        downloadBlob(data.blob, strip ? 'mayatnik-lenta-faz.gif' : 'mayatnik-sborka-faz.gif');
        stopGif(`GIF готов: ${width} × ${height}, ${count} кадров, ${fps} FPS. ${description}.`);
      } else gifStatus.textContent = `GIF: ${data.progress} из ${data.count} кадров. ${description}.`;
    };
    job.worker.onerror = () => { if (gifJob === job) stopGif('Ошибка кодировщика; незавершённый GIF не сохранён.'); };
    job.worker.onmessageerror = () => { if (gifJob === job) stopGif('Ошибка передачи GIF; незавершённый файл не сохранён.'); };
    job.worker.postMessage({items: items.map(({width, height, raster, palette}) => ({width, height, raster, palette})), fps, strip, width});
    renderSelection();
  } catch (error) { if (gifJob) stopGif(error.message); else gifStatus.textContent = error.message; }
}

worker.onmessage = ({data}) => {
  busyRequest = false;
  const waiting = queuedRequest;
  queuedRequest = null;
  if (waiting?.id === requestNumber) sendPageRequest(waiting);
  if (data.id !== requestNumber || !collection) return;
  if (data.error) {
    catalogStatus.textContent = data.error;
    setPageControls(false);
    return;
  }
  plan = {...data.plan, items: data.plan.items.map(item => ({...item,
    rows: collection.rows, frame: Number(frame.value), id: `${collection.rows}:${frame.value}:${item.key}`
  }))};
  setPageControls(false);
  renderTiles();
  saveBrowse();
};
worker.onerror = () => {
  busyRequest = false;
  queuedRequest = null;
  catalogStatus.textContent = 'Не удалось запустить расчёт фаз. Обновите страницу.';
};
rows.addEventListener('change', () => loadCollection(undefined, Number(factor.value)));
frame.addEventListener('change', () => requestPage());
factor.addEventListener('change', () => requestPage());
order.addEventListener('change', () => { if (collection) selectLevels(Number(factor.value)); saveBrowse(); });
page.addEventListener('change', () => requestPage(Math.max(0, page.valueAsNumber - 1)));
previous.addEventListener('click', () => requestPage(plan.page - 1));
next.addEventListener('click', () => requestPage(plan.page + 1));
hideEmpty.addEventListener('change', () => { renderTiles(); saveBrowse(); });
mode.addEventListener('change', () => { const before = snapshot(); before.mode = committedMode; renderSelection(); remember(before); saveBrowse(); });
saveComposition.addEventListener('click', downloadComposition);
byId('save-phase').addEventListener('click', () => {
  if (!previewItem) return;
  const canvas = previewItem.palette ? bitmap(previewItem) : previewCanvas;
  download(canvas, filename(previewItem), byId('preview-title'));
});
preview.addEventListener('close', () => {
  previewItem = null;
  previewCanvas.width = previewCanvas.height = 0;
});

function saveBrowse() {
  if (!plan || !collection) return;
  try {
    localStorage.setItem(preferencesKey, JSON.stringify({rows: rows.value, frame: Number(frame.value),
      factor: Number(factor.value), page: plan.page, order: order.value, hideEmpty: hideEmpty.checked,
      batchStep: batchStep.valueAsNumber, batchPhase: batchPhase.valueAsNumber,
      gifFps: gifFps.valueAsNumber, gifWidth: gifWidth.valueAsNumber, mode: mode.value}));
  } catch (_) { /* Browsing also works without local storage. */ }
}

clearSelection.addEventListener('click', () => {
  if (batchJob || gifJob || exportingComposition || !selection.size) return;
  const before = snapshot(); selection.clear(); renderSelection(); syncSelectionButtons(); remember(before);
});
undoSelection.addEventListener('click', () => restoreHistory(past, future));
redoSelection.addEventListener('click', () => restoreHistory(future, past));
saveGif.addEventListener('click', startGif);
cancelGif.addEventListener('click', () => stopGif('GIF отменён; незавершённый файл не сохранён.'));
gifFps.addEventListener('change', saveBrowse);
gifWidth.addEventListener('change', saveBrowse);
everyPhase.addEventListener('click', () => startBatch('phases'));
everyFrame.addEventListener('click', () => startBatch('frames'));
cancelBatch.addEventListener('click', () => stopBatch());
batchStep.addEventListener('change', saveBrowse);
batchPhase.addEventListener('change', saveBrowse);
surface.addEventListener('scroll', paintNativeWindow, {passive: true});
new ResizeObserver(paintNativeWindow).observe(surface);
for (const control of document.querySelectorAll('button')) {
  caption(control, control.textContent);
  control.addEventListener('pointerleave', () => { delete control.dataset.off; });
}
const params = new URLSearchParams(location.search);
let preferences = {};
try { preferences = JSON.parse(localStorage.getItem(preferencesKey) || '{}') || {}; } catch (_) {}
const initialRows = params.get('rows') || preferences.rows;
if (Array.from(rows.options).some(option => option.value === initialRows)) rows.value = initialRows;
if (preferences.order === 'small') order.value = 'small';
if (preferences.hideEmpty === false) hideEmpty.checked = false;
if (preferences.mode === 'alternate') mode.value = 'alternate';
committedMode = mode.value;
if (Number.isInteger(preferences.gifFps) && preferences.gifFps >= 1 && preferences.gifFps <= 100) gifFps.value = preferences.gifFps;
if (Number.isInteger(preferences.gifWidth) && preferences.gifWidth >= 1 && preferences.gifWidth <= 8192) gifWidth.value = preferences.gifWidth;
if (Number.isSafeInteger(preferences.batchStep) && preferences.batchStep > 0 && preferences.batchStep <= 1_000_000_000) batchStep.value = preferences.batchStep;
if (Number.isSafeInteger(preferences.batchPhase) && preferences.batchPhase > 0) batchPhase.value = preferences.batchPhase;
loadCollection(Number(params.get('frame') ?? preferences.frame), Number(params.get('factor') ?? preferences.factor),
  params.has('rows') ? 0 : preferences.page);
