/* Ромбовая Аниматрица: экспорт полного набора результирующих полей v0.001. */
(function (root) {
  'use strict';
  const MAX_PIXELS = 32 * 1024 * 1024;
  const abortError = () => new DOMException('Экспорт Аниматрицы отменён.', 'AbortError');
  const yieldTask = () => new Promise(resolve => setTimeout(resolve, 0));

  function positiveInteger(value, name) {
    if (!Number.isSafeInteger(value) || value < 1) throw Error(`${name}: требуется положительное целое число.`);
    return value;
  }
  function range(snapshot, options, kind) {
    const scale = positiveInteger(options.scale ?? 1, 'Масштаб');
    const first = kind === 'png' ? snapshot.position : options.first ?? snapshot.position;
    const last = kind === 'png' ? first : options.last ?? first;
    const step = kind === 'png' ? 1 : positiveInteger(options.step ?? snapshot.step ?? 1, 'Шаг');
    if (![first, last].every(value => Number.isSafeInteger(value) && value >= 0) || last < first) {
      throw Error('Диапазон экспорта должен содержать целые кадры от начального до конечного.');
    }
    const fps = options.fps ?? (1000 / (snapshot.delay || 100));
    if (!Number.isFinite(fps) || fps <= 0 || fps > (kind === 'gif' ? 100 : 1000)) {
      throw Error(kind === 'gif' ? 'Скорость GIF должна быть больше 0 и не больше 100 кадров/с.' :
        'Скорость должна быть больше 0 и не больше 1000 кадров/с.');
    }
    if (kind === 'gif' && 100 / fps > 65535) throw Error('Длительность кадра превышает предел GIF (655,35 с).');
    const frames = Math.ceil((last - first) / step) + 1;
    if (!Number.isSafeInteger(frames)) throw Error('Диапазон содержит слишком много кадров.');
    return {first, last, requestedLast:last, step, scale, fps, frames};
  }
  function dimensions(canvas) {
    const {width, height} = canvas;
    if (![width, height].every(value => Number.isSafeInteger(value) && value > 0 && value <= 32768) ||
        width * height > MAX_PIXELS) throw Error(`Кадр ${width} × ${height} превышает предел холста (32768 по стороне, 32 МиПкс). Уменьшите число блоков или целый масштаб.`);
    return {width, height};
  }
  function cropBounds(value) {
    if (value == null) return null;
    if (!['left', 'top', 'right', 'bottom'].every(key => Number.isFinite(value[key]))) {
      throw Error('Недопустимая область экспорта Аниматрицы.');
    }
    const bounds = {left:Math.floor(value.left), top:Math.floor(value.top),
      right:Math.ceil(value.right), bottom:Math.ceil(value.bottom)};
    if (!Object.values(bounds).every(Number.isSafeInteger) || bounds.right <= bounds.left || bounds.bottom <= bounds.top) {
      throw Error('Область экспорта Аниматрицы должна иметь положительные целые размеры.');
    }
    return bounds;
  }
  function png(canvas) {
    if (typeof canvas.convertToBlob === 'function') return canvas.convertToBlob({type:'image/png'});
    return new Promise((resolve, reject) => canvas.toBlob(blob => blob?.size ? resolve(blob) :
      reject(Error('Браузер не смог создать PNG.')), 'image/png'));
  }
  function copyCanvas(source, alpha) {
    const size = dimensions(source), canvas = document.createElement('canvas');
    canvas.width = size.width; canvas.height = size.height;
    const context = canvas.getContext('2d', {alpha, willReadFrequently:true});
    if (!context) throw Error('Браузер не смог создать холст экспорта Аниматрицы.');
    context.imageSmoothingEnabled = false;
    return {canvas, context, ...size};
  }
  function exportBackground(snapshot, kind) {
    if (kind === 'png') return null;
    const supplied = snapshot.background?.[kind] ?? (typeof snapshot.background === 'string' ? snapshot.background : null);
    if (typeof supplied === 'string' && supplied) return supplied;
    const choice = snapshot.scene.settings?.fieldBackground;
    if (choice === 'white') return '#ffffff';
    if (choice === 'black') return '#000000';
    // The existing GIF encoder reads RGB from empty zeroed pixels (black).
    // The existing video compositor explicitly fills its opaque canvas blue.
    return kind === 'gif' ? '#000000' : '#0b1620';
  }

  function create(host) {
    let active = null;
    async function execute(kind, options = {}) {
      if (active) throw Error('Экспорт Аниматрицы уже выполняется.');
      const controller = new AbortController();
      const task = {controller};
      active = task;
      const forwardAbort = () => controller.abort();
      const check = () => { if (controller.signal.aborted) throw abortError(); };
      options.signal?.addEventListener('abort', forwardAbort, {once:true});
      if (options.signal?.aborted) controller.abort();
      let snapshot, plan, job, encoder, sink, completedSink, locked = false, finalized = false;
      const report = (phase, complete, extra = {}) => options.onProgress?.({phase, complete,
        total:plan?.frames ?? 1, ...extra});
      try {
        check();
        // capture must reject pending targets; only complete live fields are eligible.
        snapshot = host.capture();
        if (!snapshot?.scene || !Number.isSafeInteger(snapshot.position)) throw Error('Нет готовой сцены Аниматрицы для экспорта.');
        if (!['pass', 'source'].includes(snapshot.mode) || (snapshot.mode === 'source' &&
            (!Number.isSafeInteger(snapshot.sourceIndex) || snapshot.sourceIndex < 0 ||
             snapshot.sourceIndex >= (snapshot.scene.animatrix?.sources?.length ?? 0)))) {
          throw Error('Не определён источник управления Аниматрицей.');
        }
        plan = range(snapshot, options, kind);
        locked = true;
        await host.lock(true);
        await host.pause();
        check();
        const bounds = cropBounds(options.bounds === undefined ? snapshot.bounds : options.bounds);
        if (bounds) dimensions({width:(bounds.right - bounds.left) * plan.scale,
          height:(bounds.bottom - bounds.top) * plan.scale});
        const renderOptions = {scale:plan.scale, full:true, bounds, layout:snapshot.layout};
        report('prepare', 0);
        if (kind !== 'png' || !host.current) job = await host.createRun(snapshot);
        check();
        const completeResult = (result, target) => {
          if (!Array.isArray(result?.blocks) || !result.blocks.length) throw Error('Расчёт не вернул полный набор полей Аниматрицы.');
          const sources = snapshot.scene.animatrix?.sources;
          if (!Array.isArray(sources) || result.blocks.length !== sources.length ||
              !Array.isArray(result.positions) || result.positions.length !== sources.length) {
            throw Error('Расчёт вернул неполный набор блоков Аниматрицы.');
          }
          const sourceMode = snapshot.mode === 'source';
          if (result.pass !== (sourceMode ? snapshot.pass : target) || sources.some((source, index) => {
            const position = result.positions[index];
            return !position || position.frame !== (sourceMode && index === snapshot.sourceIndex ? target : source.frame) ||
              (!(sourceMode && index === snapshot.sourceIndex) && position.lap !== source.lap);
          })) throw Error('Полученное поле не соответствует запрошенному проходу или исходным кадрам. Экспорт остановлен.');
          return result;
        };
        const seek = async target => {
          check();
          const result = await job.seek(target, {signal:controller.signal,
            onProgress:progress => report('compute', 0, {target, progress})});
          check();
          return completeResult(result, target);
        };
        const firstResult = kind === 'png' && host.current ? completeResult(await host.current(snapshot), plan.first) : await seek(plan.first);
        check();
        const firstCanvas = await host.render(firstResult, renderOptions);
        check();
        if (bounds && (firstCanvas.width !== (bounds.right - bounds.left) * plan.scale ||
            firstCanvas.height !== (bounds.bottom - bounds.top) * plan.scale)) {
          throw Error('Рендерер не вернул запрошенную область Аниматрицы.');
        }
        const background = exportBackground(snapshot, kind);
        const target = copyCanvas(firstCanvas, kind === 'png');
        const paint = canvas => {
          const size = dimensions(canvas);
          if (size.width !== target.width || size.height !== target.height) {
            throw Error('Размер результирующих полей изменился в диапазоне. Экспорт остановлен без обрезки и уменьшения.');
          }
          target.context.clearRect(0, 0, target.width, target.height);
          if (background !== null) {
            target.context.fillStyle = background;
            target.context.fillRect(0, 0, target.width, target.height);
          }
          target.context.drawImage(canvas, 0, 0);
        };
        paint(firstCanvas);
        let blob, extension = kind, duration = 0, codec;
        if (kind === 'png') {
          blob = await png(target.canvas);
        } else if (kind === 'gif') {
          if (!root.MayatnikGif?.batch || !root.MayatnikGif?.squareSink) throw Error('Кодировщик GIF не загружен.');
          // The existing sink writes arbitrary GIF byte streams; its historical name
          // refers to its first caller and does not impose square dimensions.
          sink = await root.MayatnikGif.squareSink([target.width]);
          check();
          encoder = await root.MayatnikGif.batch([{width:target.width, height:target.height}], {stream:true});
        } else {
          if (options.lossless) {
            if (!root.MayatnikLosslessVideo) throw Error('Кодировщик PNG/MOV не загружен.');
            codec = await root.MayatnikLosslessVideo.codec(target.width, target.height);
            check();
            encoder = await root.MayatnikLosslessVideo.create(target.canvas);
          } else {
            if (!root.MayatnikVideoRender) throw Error('Кодировщик видео не загружен.');
            codec = await root.MayatnikVideoRender.canvasCodec(target.width, target.height);
            check();
            encoder = await root.MayatnikVideoRender.recordCanvas(target.canvas, codec);
          }
          extension = codec.extension;
        }
        for (let index = 0; kind !== 'png' && index < plan.frames; index++) {
          check();
          const frame = Math.min(plan.first + index * plan.step, plan.last);
          if (index) paint(await host.render(await seek(frame), renderOptions));
          check();
          if (kind === 'gif') {
            // GIF timestamps use centiseconds. Round cumulative time, avoiding
            // systematic drift at rates such as 24/30/60 fps.
            const ticks = Math.round((index + 1) * 100 / plan.fps) - Math.round(index * 100 / plan.fps);
            const pixels = target.context.getImageData(0, 0, target.width, target.height).data;
            const encoded = await encoder.add([pixels], ticks);
            check();
            await sink.append(encoded.blobs);
            duration += ticks / 100;
          } else {
            await encoder.add(index / plan.fps, 1 / plan.fps);
            duration = (index + 1) / plan.fps;
          }
          check();
          report('encode', index + 1, {target:frame});
          await yieldTask();
        }
        check();
        if (kind === 'gif') {
          await sink.append(await encoder.finish());
          check();
          [blob] = await sink.finish();
        } else if (kind === 'video') blob = await encoder.finish();
        finalized = true;
        check();
        if (!blob?.size) throw Error('Экспорт не создал файл.');
        const count = firstResult.blocks.length;
        const mode = snapshot.mode === 'source' ? `source-${snapshot.sourceIndex + 1}` : 'pass';
        const filename = `animatrix-${count}-${mode}-${plan.first}${plan.frames > 1 ? '-' + plan.last : ''}-${plan.scale}x.${extension}`;
        const metadata = {format:extension, algorithm:'codeWave', mode:snapshot.mode, sourceIndex:snapshot.sourceIndex,
          fixedPass:snapshot.mode === 'source' ? snapshot.pass : null, first:plan.first, last:plan.last,
          requestedLast:plan.requestedLast, step:plan.step, frames:plan.frames, fps:plan.fps, duration,
          scale:plan.scale, width:target.width, height:target.height, blocks:count, bounds,
          ...(bounds ? {layout:snapshot.layout} : {}),
          sequence:{first:plan.first, last:plan.last, step:plan.step, includeLast:true},
          scene:snapshot.scene, audio:false, background, alpha:kind === 'png', codec:codec?.video ?? kind,
          source:'mayatnik-rhomb-wave-export.js', lossless:kind !== 'video' || options.lossless === true,
          ...(kind === 'gif' ? {palette:'exact-per-frame', paletteLimit:256} : {})};
        report('done', plan.frames);
        // OPFS File snapshots remain backed by their temporary file. The caller
        // releases it after the download URL is revoked, as the Pendulum does.
        completedSink = sink;
        sink = null;
        let released = false;
        const dispose = async () => {
          if (released) return;
          released = true;
          await completedSink?.dispose();
        };
        return {blob, filename, width:target.width, height:target.height, frames:plan.frames, fps:plan.fps, metadata, dispose};
      } finally {
        options.signal?.removeEventListener('abort', forwardAbort);
        // Cleanup must not skip restoring transport after a codec or storage failure.
        try {
          try {
            if (encoder && !finalized) await encoder.cancel();
          } finally {
            try { await sink?.dispose(); }
            finally {
              try { await job?.close(); }
              finally {
                try { if (locked) await host.restore(snapshot); }
                finally { if (locked) await host.lock(false); }
              }
            }
          }
        } catch (error) {
          // A restore failure rejects the successful return too; there is then no
          // caller to own dispose(), so release the completed temporary file here.
          try { await completedSink?.dispose(); } catch { /* Preserve the restore/cleanup error. */ }
          throw error;
        } finally { if (active === task) active = null; }
      }
    }
    return {
      png:options => execute('png', options), gif:options => execute('gif', options),
      video:options => execute('video', options),
      cancel() { active?.controller.abort(); }, get busy() { return active !== null; }
    };
  }
  root.MayatnikRhombWaveExport = {create};
})(globalThis);
