/* Shared by the standalone Rhomb and its same-origin Hub iframe, v0.004. No engine state lives here. */
(function () {
  'use strict';
  const MAGIC = [90, 69, 82, 75, 70, 82, 77, 0]; // ZERKFRM\0
  const HEADER = 24;
  const MAX_JSON = 32 * 1024 * 1024;
  const MAX_CELLS = 32767 * 32767;
  const MAX_AXIS = 4 * 1048576;
  const DB_NAME = 'zerkalius-rhomb-frames';
  const fallback = new Map();
  let dbPromise;
  let serial = 0;

  function message(error) {
    return error && error.message ? error.message : String(error);
  }

  function checkMetadata(metadata, validate) {
    if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
      throw new Error('Нет настроек кадра.');
    }
    if (!['hub', 'rhomb'].includes(metadata.source) ||
        typeof metadata.fieldKey !== 'string' || !metadata.fieldKey || metadata.fieldKey.length > 2048 ||
        typeof metadata.fieldLabel !== 'string' || !metadata.fieldLabel || metadata.fieldLabel.length > 2048) {
      throw new Error('Некорректное обозначение поля.');
    }
    const { width, height, scene } = metadata;
    if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1 ||
        width > MAX_AXIS || height > MAX_AXIS || width * height > MAX_CELLS) {
      throw new Error('Недопустимый размер битового поля.');
    }
    if (!scene || !Number.isSafeInteger(scene.frame) || scene.frame < 0 ||
        !Number.isSafeInteger(scene.lap) || scene.lap < 0 ||
        !scene.settings || typeof scene.settings !== 'object' || Array.isArray(scene.settings)) {
      throw new Error('Некорректный номер кадра, круга или настройки поля.');
    }
    if (metadata.referenceLength !== undefined &&
        (!Number.isSafeInteger(metadata.referenceLength) || metadata.referenceLength < 0 ||
          metadata.referenceLength > Math.ceil(width * height / 8))) {
      throw new Error('Некорректная длина исходного поля цикла.');
    }
    validate(metadata);
    return width * height;
  }

  function encode(metadata, bits, reference, validate) {
    const cells = checkMetadata(metadata, validate);
    if (!(bits instanceof Int8Array) || bits.length !== cells) throw new Error('Размер битового поля не совпадает с настройками.');
    const json = new TextEncoder().encode(JSON.stringify(metadata));
    if (json.length > MAX_JSON) throw new Error('Настройки кадра превышают 32 МиБ.');
    const referenceLength = metadata.referenceLength || 0;
    if (!(reference instanceof Uint8Array) || reference.length !== referenceLength) {
      throw new Error('Длина исходного поля цикла не совпадает с настройками.');
    }
    const packed = new Uint8Array(Math.ceil(cells / 4));
    for (let i = 0; i < cells; i++) {
      const value = bits[i];
      if (value !== -1 && value !== 0 && value !== 1) throw new Error('Поле содержит значение, отличное от −1, 0 и 1.');
      packed[i >> 2] |= (value + 1) << ((i & 3) * 2);
    }
    const header = new Uint8Array(HEADER);
    header.set(MAGIC);
    const view = new DataView(header.buffer);
    view.setUint16(8, 1, true);
    view.setUint16(10, 2, true); // Two bits per cell: 00 empty, 01 zero, 10 one; 11 forbidden.
    view.setUint32(12, json.length, true);
    view.setUint32(16, cells, true);
    view.setUint32(20, packed.length, true);
    return new Blob([header, json, packed, reference], { type: 'application/octet-stream' });
  }

  async function decode(blob, validate, unpack) {
    if (!(blob instanceof Blob) || blob.size < HEADER || blob.size > HEADER + MAX_JSON + Math.ceil(MAX_CELLS / 4) + Math.ceil(MAX_CELLS / 8)) {
      throw new Error('Недопустимый размер файла .zerkframe.');
    }
    const header = new Uint8Array(await blob.slice(0, HEADER).arrayBuffer());
    if (MAGIC.some((value, index) => header[index] !== value)) throw new Error('Это не файл кадра Zerkalius.');
    const view = new DataView(header.buffer);
    if (view.getUint16(8, true) !== 1 || view.getUint16(10, true) !== 2) throw new Error('Версия файла кадра не поддерживается.');
    const length = view.getUint32(12, true);
    const cells = view.getUint32(16, true);
    const packedLength = view.getUint32(20, true);
    if (!length || length > MAX_JSON || !cells || cells > MAX_CELLS ||
        packedLength !== Math.ceil(cells / 4) || blob.size < HEADER + length + packedLength) {
      throw new Error('Повреждённая длина данных кадра.');
    }
    let metadata;
    try {
      metadata = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await blob.slice(HEADER, HEADER + length).arrayBuffer()));
    } catch (_) {
      throw new Error('Не удалось прочитать настройки кадра.');
    }
    if (checkMetadata(metadata, validate) !== cells) throw new Error('Размер поля не соответствует битовым данным.');
    const referenceLength = metadata.referenceLength || 0;
    const referenceOffset = HEADER + length + packedLength;
    if (blob.size !== referenceOffset + referenceLength) throw new Error('Повреждённая длина исходного поля цикла.');
    const packed = new Uint8Array(await blob.slice(HEADER + length, referenceOffset).arrayBuffer());
    const bits = unpack ? new Int8Array(cells) : null;
    for (let i = 0; i < packed.length; i++) {
      const byte = packed[i];
      for (let shift = 0; shift < 4; shift++) {
        const index = i * 4 + shift;
        const value = (byte >> (shift * 2)) & 3;
        if ((index < cells && value === 3) || (index >= cells && value !== 0)) {
          throw new Error('Повреждённые битовые данные кадра.');
        }
        if (bits && index < cells) bits[index] = value - 1;
      }
    }
    const reference = unpack ? new Uint8Array(await blob.slice(referenceOffset).arrayBuffer()) : null;
    return { metadata, bits, reference };
  }

  function database() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        if (!window.indexedDB) { reject(new Error('IndexedDB недоступна.')); return; }
        const request = indexedDB.open(DB_NAME, 1);
        let settled = false;
        const timer = setTimeout(() => {
          settled = true;
          reject(new Error('Хранилище библиотеки не ответило.'));
        }, 5000);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains('frames')) db.createObjectStore('frames', { keyPath: 'id' });
        };
        request.onsuccess = () => {
          clearTimeout(timer);
          if (settled) { request.result.close(); return; }
          settled = true;
          const db = request.result;
          db.onversionchange = () => { db.close(); dbPromise = null; };
          resolve(db);
        };
        request.onerror = () => {
          clearTimeout(timer);
          settled = true;
          reject(request.error || new Error('Не удалось открыть библиотеку.'));
        };
      }).catch(error => { dbPromise = null; throw error; });
    }
    return dbPromise;
  }

  async function transaction(mode, action) {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('frames', mode);
      const request = action(tx.objectStore('frames'));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = tx.onerror = () => reject(tx.error || request.error || new Error('Ошибка хранения библиотеки.'));
    });
  }

  function download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    try { link.click(); } finally {
      link.remove();
      // A delayed release also supports browsers that begin the download asynchronously.
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
  }

  function filename(metadata) {
    const name = metadata.fieldLabel.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').slice(0, 80);
    if (metadata.scene.animatrix) return `${name}-pass-${metadata.scene.animatrix.pass}.zerkframe`;
    return `${name}-frame-${metadata.scene.frame}-lap-${metadata.scene.lap}.zerkframe`;
  }

  function describeFrame(metadata) {
    const {scene, width, height} = metadata;
    const mode = {off:'выкл.', sync:'синхронно', pendulum:'маятник', inward:'навстречу', double:'два хода'};
    const onOff = value => value ? 'да' : 'нет';
    const settings = scene.settings;
    const lines = [
      scene.animatrix ? `Аниматрица · ${scene.animatrix.sources?.length || 1} блоков · проход ${scene.animatrix.pass} · ${scene.animatrix.mode}\nИсходные кадры: ${(scene.animatrix.sources || [{frame:scene.frame}]).map(source=>source.frame).join(', ')}` :
        `Кадр ${scene.frame} · ${width} × ${height}${scene.lap ? ' · круг ' + scene.lap : ''}`,
      `Ход по горизонтали — ${mode[settings.horizontalMotion]}; по вертикали — ${mode[settings.verticalMotion]}`,
      `Замыкание краёв по горизонтали — ${onOff(settings.wrap)}; по вертикали — ${onOff(settings.wrapY)}`,
      `Построение — ${settings.buildMode.toUpperCase()} · шаг ${settings.step}`
    ];
    return lines.join('\n');
  }

  function mount({ saveButton, loadButton, capture, validate, restore, onChange = () => {} }) {
    if (!saveButton || !loadButton || typeof capture !== 'function' || typeof validate !== 'function' || typeof restore !== 'function') {
      throw new Error('Не заданы команды библиотеки кадров.');
    }
    let destroyed = false;
    let busy = false;
    let records = [];
    let selected = null;
    let storageWarning = '';
    let refreshSerial = 0;
    const uid = `rhomb-library-${++serial}`;
    const dialog = document.createElement('dialog');
    dialog.className = 'rhomb-library';
    dialog.setAttribute('aria-labelledby', `${uid}-title`);
    const head = document.createElement('div');
    head.className = 'rhomb-library__head';
    const title = document.createElement('h2');
    title.className = 'rhomb-library__title';
    title.id = `${uid}-title`;
    title.textContent = 'Библиотека опорных кадров';
    const actions = document.createElement('div');
    actions.className = 'rhomb-library__actions';
    const status = document.createElement('p');
    status.className = 'rhomb-library__status';
    status.setAttribute('role', 'status');
    const list = document.createElement('div');
    list.className = 'rhomb-library__list';
    list.setAttribute('aria-label', 'Сохранённые поля и кадры');
    const details = document.createElement('pre');
    details.className = 'rhomb-library__details';
    const footer = document.createElement('div');
    footer.className = 'rhomb-library__footer';
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = '.zerkframe';
    input.hidden = true;

    function button(label, full, icon) {
      const node = document.createElement('button');
      node.type = 'button';
      node.className = 'gz-hx';
      node.title = full;
      node.setAttribute('aria-label', full);
      const glyph = document.createElement('span');
      glyph.className = 'gz-ic';
      glyph.setAttribute('aria-hidden', 'true');
      glyph.textContent = icon;
      const text = document.createElement('span');
      text.className = 'gz-nm';
      text.textContent = label;
      node.append(glyph, text);
      return node;
    }
    const importButton = button('Файлы', 'Загрузить один или несколько файлов кадров .zerkframe в библиотеку', '↑');
    const openButton = button('Открыть', 'Открыть выбранный опорный кадр вместе с настройками его поля', '↗');
    const exportButton = button('Скачать', 'Скачать выбранный кадр вместе с настройками в файл .zerkframe', '↓');
    const closeButton = button('Закрыть', 'Закрыть библиотеку опорных кадров', '×');
    actions.append(importButton, exportButton);
    head.append(title, closeButton);
    footer.append(openButton);
    dialog.append(head, actions, status, list, details, footer, input);
    document.body.append(dialog);
    let channel;
    try { channel = new BroadcastChannel(DB_NAME); } catch (_) { /* Refresh on focus remains available. */ }

    function report(text) {
      if (!destroyed) status.textContent = [text, storageWarning].filter(Boolean).join(' ');
    }
    function setBusy(value) {
      busy = value;
      saveButton.disabled = value;
      importButton.disabled = value;
      openButton.disabled = value || !selected;
      exportButton.disabled = value || !selected;
      list.querySelectorAll('button').forEach(node => { node.disabled = value; });
    }
    function select(record, row) {
      selected = record;
      list.querySelectorAll('.rhomb-library__row').forEach(node => {
        const active = node === row;
        node.classList.toggle('is-selected', active);
        node.setAttribute('aria-pressed', String(active));
      });
      const m = record.metadata;
      details.textContent = describeFrame(m);
      setBusy(busy);
    }
    function render() {
      const selectedId = selected && selected.id;
      selected = null;
      list.replaceChildren();
      details.textContent = '';
      const groups = new Map();
      for (const record of records) {
        try { checkMetadata(record.metadata, validate); } catch (_) { continue; }
        const m = record.metadata;
        const key = JSON.stringify([m.source, m.fieldKey]);
        if (!groups.has(key)) {
          const group = document.createElement('section');
          group.className = 'rhomb-library__group';
          const heading = document.createElement('h3');
          heading.className = 'rhomb-library__group-title';
          heading.textContent = m.fieldLabel;
          group.append(heading);
          list.append(group);
          groups.set(key, group);
        }
        const full = `${m.fieldLabel}, кадр ${m.scene.frame}, круг ${m.scene.lap}, ${m.width} × ${m.height}. ${record.name}`;
        const row = button(m.scene.animatrix ? 'Проход ' + m.scene.animatrix.pass : String(m.scene.frame), full, '▦');
        row.classList.add('rhomb-library__row');
        row.setAttribute('aria-pressed', 'false');
        row.addEventListener('click', () => select(record, row));
        const caption = document.createElement('span');
        caption.className = 'rhomb-library__caption';
        caption.textContent = m.scene.animatrix ? `${m.scene.animatrix.sources?.length || 1} блоков · ${record.name}` :
          `${m.width} × ${m.height}${m.scene.lap ? ' · круг ' + m.scene.lap : ''} · ${record.name}`;
        const entry = document.createElement('div');
        entry.className = 'rhomb-library__entry';
        const remove = button('', `Удалить кадр ${m.scene.frame} из библиотеки`, '×');
        remove.classList.add('rhomb-library__delete');
        remove.addEventListener('click', () => removeRecord(record));
        entry.append(row, caption, remove);
        groups.get(key).append(entry);
        if (record.id === selectedId) select(record, row);
      }
      if (!groups.size) {
        const empty = document.createElement('p');
        empty.className = 'rhomb-library__empty';
        empty.textContent = 'Кадров пока нет. Сохраните текущий кадр или загрузите файлы .zerkframe.';
        list.append(empty);
      }
      setBusy(busy);
    }
    async function refresh() {
      const revision = ++refreshSerial;
      let stored = [];
      try {
        stored = await transaction('readonly', store => store.getAll());
        storageWarning = fallback.size ? 'Часть кадров хранится только до закрытия этой страницы; скачайте их в файлы.' : '';
      } catch (error) {
        storageWarning = `Общее хранилище недоступно: ${message(error)} Кадры этой страницы доступны временно; сохраняйте файлы. Хаб и отдельный Ромб используют общую библиотеку только на одном адресе сайта (origin).`;
      }
      if (destroyed || revision !== refreshSerial) return;
      const merged = new Map(stored.map(record => [record.id, { ...record, persisted: true }]));
      fallback.forEach((record, id) => merged.set(id, record));
      records = [...merged.values()].sort((a, b) => b.savedAt - a.savedAt);
      render();
      onChange(records.flatMap(record => {
        try { checkMetadata(record.metadata, validate); return [{...record.metadata, libraryId:record.id}]; } catch (_) { return []; }
      }));
    }
    async function removeRecord(record) {
      if (busy || destroyed) return;
      setBusy(true);
      try {
        if (record.persisted) await transaction('readwrite', store => store.delete(record.id));
        fallback.delete(record.id);
        if (selected?.id === record.id) selected = null;
        try { channel?.postMessage('changed'); } catch (_) { /* Local deletion succeeded. */ }
        await refresh();
        report(`Кадр ${record.metadata.scene.frame} удалён из библиотеки. Скачанный файл сохранён.`);
      } catch (error) { report(`Не удалось удалить кадр: ${message(error)}`); }
      finally { if (!destroyed) setBusy(false); }
    }
    async function remember(metadata, blob, name) {
      const id = window.crypto && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const record = { id, metadata, blob, name, savedAt: Date.now(), persisted: true };
      try {
        await transaction('readwrite', store => store.put(record));
        try { if (channel) channel.postMessage('changed'); } catch (_) { /* Saved successfully. */ }
      } catch (error) {
        record.persisted = false;
        fallback.set(id, record);
        storageWarning = `Кадр хранится только до закрытия этой страницы: ${message(error)} Скачайте файл, чтобы сохранить его.`;
      }
      return record;
    }
    function show() {
      if (!dialog.open) dialog.showModal();
    }
    async function save() {
      if (busy || destroyed) return;
      setBusy(true);
      try {
        const snapshot = await capture();
        if (destroyed) return;
        const blob = encode(snapshot.metadata, snapshot.bits, snapshot.reference || new Uint8Array(0), validate);
        // Keep the portable copy independent of IndexedDB availability.
        download(blob, filename(snapshot.metadata));
        const metadata = JSON.parse(JSON.stringify(snapshot.metadata));
        const record = await remember(metadata, blob, filename(metadata));
        if (destroyed) return;
        selected = record;
        await refresh();
        show();
        report('Кадр добавлен в библиотеку; файл передан браузеру для скачивания.');
      } catch (error) {
        if (!destroyed) { show(); report(`Не удалось сохранить кадр: ${message(error)}`); }
      } finally { if (!destroyed) setBusy(false); }
    }
    async function showLibrary() {
      if (destroyed) return;
      show();
      report('Чтение библиотеки…');
      await refresh();
      report('Выберите кадр и нажмите «Открыть». Файлы и настройки сохраняются в библиотеке этого адреса сайта.');
    }
    async function importFiles() {
      const files = Array.from(input.files || []);
      input.value = '';
      if (!files.length || busy || destroyed) return;
      setBusy(true);
      let count = 0;
      const errors = [];
      try {
        for (const file of files) {
          if (destroyed) break;
          try {
            const { metadata } = await decode(file, validate, false);
            const record = await remember(metadata, file, file.name);
            selected = record;
            count++;
          } catch (error) { errors.push(`${file.name}: ${message(error)}`); }
        }
        if (!destroyed) {
          await refresh();
          report(`Загружено кадров: ${count}.${errors.length ? ` Не загружено: ${errors.join('; ')}` : ' Выберите кадр и нажмите «Открыть».'}`);
        }
      } finally { if (!destroyed) setBusy(false); }
    }
    async function openRecord(record) {
      if (busy || !record || destroyed) return false;
      setBusy(true);
      report('Открытие кадра…');
      try {
        const { metadata, bits, reference } = await decode(record.blob, validate, true);
        if (destroyed) return false;
        await restore(metadata, bits, { id: record.id, persisted: record.persisted === true }, reference);
        if (!destroyed && dialog.open) dialog.close();
        return true;
      } catch (error) {
        if (!destroyed) { show(); report(`Не удалось открыть кадр: ${message(error)}`); }
        return false;
      }
      finally { if (!destroyed) setBusy(false); }
    }
    function openSelected() { return openRecord(selected); }
    async function open(id) {
      if (busy || destroyed) return false;
      await refresh();
      if (destroyed) return false;
      const record = records.find(entry => entry.id === id);
      if (!record) {
        show();
        report('Кадр не найден в библиотеке этого адреса сайта. Загрузите его файл .zerkframe.');
        return false;
      }
      return openRecord(record);
    }
    function exportSelected() {
      if (!busy && selected) download(selected.blob, filename(selected.metadata));
    }
    function chooseFiles() { if (!busy) input.click(); }
    function close() { dialog.close(); }
    function onCancel(event) {
      // Do not let Escape reach the field's transport or clear its reference frame.
      event.stopPropagation();
    }
    function onKeydown(event) { event.stopPropagation(); }
    async function onFocus() {
      if (!busy) { await refresh(); if (dialog.open) report('Выберите кадр и нажмите «Открыть».'); }
    }
    function onVisibility() { if (!document.hidden) onFocus(); }
    if (channel) channel.onmessage = onFocus;
    saveButton.addEventListener('click', save);
    loadButton.addEventListener('click', showLibrary);
    importButton.addEventListener('click', chooseFiles);
    input.addEventListener('change', importFiles);
    openButton.addEventListener('click', openSelected);
    exportButton.addEventListener('click', exportSelected);
    closeButton.addEventListener('click', close);
    dialog.addEventListener('cancel', onCancel);
    dialog.addEventListener('keydown', onKeydown);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    setBusy(false);
    refresh();
    return {
      open,
      async openFile(file) {
        const { metadata, bits, reference } = await decode(file, validate, true);
        await restore(metadata, bits, { persisted:false }, reference);
      },
      destroy() {
        destroyed = true;
        refreshSerial++;
        saveButton.removeEventListener('click', save);
        loadButton.removeEventListener('click', showLibrary);
        window.removeEventListener('focus', onFocus);
        document.removeEventListener('visibilitychange', onVisibility);
        if (channel) channel.close();
        if (dialog.open) dialog.close();
        dialog.remove();
        saveButton.disabled = false;
      }
    };
  }

  window.MayatnikRhombFrameLibrary = Object.freeze({ mount });
})();
