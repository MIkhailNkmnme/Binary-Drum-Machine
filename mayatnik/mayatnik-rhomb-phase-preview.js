/* Both samples share a private phase clock, independent of the field transport. */
(() => {
  "use strict";

  function phasePath(id, factor) {
    let x = id % factor, y = Math.floor(id / factor);
    if (!Number.isInteger(Math.log2(factor))) return `(${x}, ${y})`;
    const path = [];
    // Each successive selection samples the even/odd coordinates left by its parent.
    for (let scale = factor; scale >= 2; scale /= 2) {
      path.push(1 + (x % 2) + 2 * (y % 2));
      x = Math.floor(x / 2);
      y = Math.floor(y / 2);
    }
    return path.join(".");
  }

  function mount(root, {open, download, onOrderChange}) {
    const views = [...root.querySelectorAll("figure")].map(figure => {
      const canvas = figure.querySelector("canvas");
      return {canvas, context:canvas.getContext("2d"), label:figure.querySelector("output")};
    });
    const playButton = root.querySelector("[data-phase-preview-play]");
    const speed = root.querySelector("[data-phase-preview-speed]");
    const gifButton = root.querySelector("#romb-manual-phase-gif");
    const gifStatus = root.querySelector("[data-phase-gif-status]");
    const openGif = root.querySelector("[data-phase-open-gif]");
    const needsFileLink = !("download" in document.createElement("a"));
    let linkedFile = null;
    function releaseLinkedFile() {
      if (!linkedFile) return;
      URL.revokeObjectURL(linkedFile.url);
      linkedFile.sink.dispose();
      linkedFile = null;
      openGif.removeAttribute("href");
      openGif.hidden = true;
    }
    const sizeButton = root.querySelector("[data-phase-original-size]");
    const rangeBox = root.querySelector("[data-phase-gif-range]");
    const firstInput = rangeBox.querySelector("[data-phase-first]");
    const lastInput = rangeBox.querySelector("[data-phase-last]");
    let originalSize = false, rangeKind = "", exporting = false;
    const rates = [.5, 1, 2, 5, 10, 20, 30, 60];
    const storageKey = "zerk_mayatnik_rhomb_phase_previews";
    let playing = true, rate = 5;
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (typeof saved?.playing === "boolean") playing = saved.playing;
      originalSize = saved?.originalSize === true;
      if (rates.includes(saved?.rate)) rate = saved.rate;
    } catch { /* Optional local preferences. */ }
    let scene = null, sequence = null, following = null, notice = "";
    let heldCurrent = null, heldFollowing = null;
    let slot = 0, followingSlot = 0, orders = null, canTick = false;
    let timer = 0, deadline = 0, progress = 0;
    const editor = window.MayatnikRhombGifOrder.mount(root.querySelector("[data-phase-gif-editor]"), {
      onChange() {
        refreshOrders();
        onOrderChange?.();
      }
    });
    let sourceChanged = false, painted = false, wasVisible = false, pageShown = true, destroyed = false;
    let onScreen = !("IntersectionObserver" in window);
    const delay = () => 1000 / rate;

    function save() {
      try { localStorage.setItem(storageKey, JSON.stringify({playing, rate, originalSize})); }
      catch { /* The controls also work when storage is unavailable. */ }
    }

    function syncControls() {
      sizeButton.setAttribute("aria-pressed", String(originalSize));
      root.toggleAttribute("data-original-size", originalSize);
      if (playButton) {
        playButton.setAttribute("aria-pressed", String(playing));
        playButton.title = playing ? "Остановить оба образца фаз" : "Продолжить оба образца фаз";
        playButton.setAttribute("aria-label", playButton.title);
        const label = playButton.querySelector(".gz-nm") ?? playButton.lastChild;
        label.textContent = playing ? "■" : "▶";
      }
      if (speed) {
        speed.value = String(rate);
        speed.title = `Скорость двух нижних образцов: ${rate} фаз/с. Скорость основного поля не меняется.`;
      }
    }

    function visible() {
      if (!scene || destroyed || !pageShown || !onScreen || document.hidden ||
          root.closest("[hidden], details:not([open])") || !root.getClientRects().length) return false;
      const style = getComputedStyle(root);
      if (style.visibility === "hidden" || style.visibility === "collapse" || style.display === "none") return false;
      if (!("IntersectionObserver" in window)) {
        const rect = root.getBoundingClientRect();
        if (rect.bottom <= 0 || rect.top >= innerHeight || rect.right <= 0 || rect.left >= innerWidth) return false;
      }
      return true;
    }

    function draw(view, source, order, position, suffix = "") {
      const frame = scene.orderScope === "wave" ? `Блок ${source.frameKey} · кадр ${source.frame}` : "Кадр " + source.frame;
      if (!order.length) {
        view.context?.clearRect(0, 0, view.canvas.width, view.canvas.height);
        view.label.textContent = frame + " · фазы не выбраны" + suffix;
        return;
      }
      const phase = order.at(position % order.length);
      const path = phasePath(phase, scene.window.factor);
      const number = String(phase + 1);
      try {
        const image = source.getImage ? source.getImage(phase) : source.tiles[phase].image;
        if (view.canvas.width !== image.width) view.canvas.width = image.width;
        if (view.canvas.height !== image.height) view.canvas.height = image.height;
        view.canvas.style.setProperty("--phase-original-width", image.width * scene.window.factor / (devicePixelRatio || 1) + "px");
        view.context.putImageData(image, 0, 0);
        view.label.textContent = frame + " · фаза " + number + (path === number ? "" : " · " + path) + suffix;
      } catch {
        view.context?.clearRect(0, 0, view.canvas.width, view.canvas.height);
        view.label.textContent = frame + " · изображение фазы недоступно" + suffix;
      }
    }

    function advanceSequence() {
      const target = orders.nextIncluded(following.frameKey + 1, scene.maxFrame);
      followingSlot = 0;
      try {
        // The field must evolve through excluded frames. Bound the work per tick.
        const end = performance.now() + 8;
        while (target !== null && following.frameKey < target) {
          const next = sequence.next();
          if (!next) break;
          following = next;
          if (following.frameKey >= target || performance.now() >= end) return;
        }
        notice = " · последний кадр";
      } catch (error) {
        notice = " · " + (error?.message || "Не удалось построить следующий кадр");
        sequence = null;
      }
    }

    function paint() {
      if (!scene) return;
      if (sourceChanged && (playing || !heldCurrent)) {
        sequence = following = null;
        followingSlot = slot;
        notice = "";
        sourceChanged = false;
      }
      // Pin a private run when playback starts. Main-field paints can replace
      // the current sample without resetting this run or its phase clock.
      if (playing && !sequence && !notice && orders.nextIncluded(scene.frameKey, scene.maxFrame) !== null) {
        try {
          sequence = (scene.openSequence ?? open)(scene);
          following = sequence.current();
        } catch (error) {
          sequence = null;
          notice = " · " + (error?.message || "Не удалось открыть общий цикл");
        }
      }
      if (playing && sequence && !notice && !orders(following.frameKey).length) advanceSequence();
      if (!playing && !heldCurrent) {
        try {
          heldCurrent = scene.freeze ? scene.freeze() : open(scene).current();
          heldFollowing = following?.freeze ? following.freeze() : following;
        } catch {
          heldCurrent ??= scene;
          heldFollowing ??= following;
        }
      }
      const current = heldCurrent ?? scene, next = heldFollowing ?? following ?? current;
      const currentOrder = orders(current.frameKey), nextOrder = orders(next.frameKey);
      draw(views[0], current, currentOrder, slot);
      draw(views[1], next, nextOrder, followingSlot, notice);
      canTick = currentOrder.length > 1 || nextOrder.length > 1 || Boolean(sequence && !notice);
      painted = true;
    }

    function suspend() {
      if (timer) {
        progress = Math.max(0, Math.min(1, 1 - (deadline - performance.now()) / delay()));
        window.clearTimeout(timer);
      }
      timer = 0;
    }

    function schedule() {
      if (timer || !playing || !canTick || !visible()) return;
      const wait = Math.max(1, delay() * (1 - progress));
      deadline = performance.now() + wait;
      timer = window.setTimeout(tick, wait);
    }

    function tick() {
      timer = 0;
      progress = 0;
      if (!playing || !visible()) { wasVisible = false; return; }
      if (sourceChanged) paint();
      const currentOrder = orders(scene.frameKey);
      slot = currentOrder.length ? (slot + 1) % currentOrder.length : 0;
      if (following) {
        const order = orders(following.frameKey);
        if (order.length) {
          followingSlot = (followingSlot + 1) % order.length;
          if (!followingSlot && sequence && !notice) advanceSequence();
        }
      } else followingSlot = slot;
      paint();
      schedule();
    }

    function refresh() {
      const shown = visible();
      if (!shown || !playing) suspend();
      if (shown && (!painted || playing && !wasVisible)) paint();
      wasVisible = shown;
      if (shown && playing && canTick) schedule();
      else if (timer) suspend();
    }

    function play() {
      if (playing || destroyed) return;
      heldCurrent = heldFollowing = null;
      playing = true;
      syncControls();
      save();
      if (visible()) paint();
      refresh();
    }

    function stop() {
      suspend();
      playing = false;
      if (visible()) paint();
      syncControls();
      save();
    }

    function changeSpeed() {
      const next = Number(speed.value);
      if (!rates.includes(next) || next === rate) return;
      // Retain elapsed phase progress, not an old millisecond deadline.
      suspend();
      rate = next;
      syncControls();
      save();
      schedule();
    }

    function updateExportControls(clearMessage = false) {
      if (!scene) return;
      const first = firstInput.valueAsNumber, last = lastInput.valueAsNumber;
      let problem = "";
      if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last) ||
          first < (scene.minFrame ?? 0) || last < first || last > scene.maxFrame) {
        problem = "Проверьте начало и конец диапазона GIF.";
      } else if (orders.nextIncluded(first, last) === null) {
        problem = "Для GIF выберите хотя бы одну фазу в указанном диапазоне.";
      }
      gifButton.disabled = exporting || Boolean(problem);
      if (!exporting && (clearMessage || problem)) gifStatus.textContent = problem;
    }

    function rangeChanged() { updateExportControls(true); }

    function refreshOrders() {
      if (!scene) return;
      orders = editor.snapshot();
      painted = false;
      notice = "";
      updateExportControls(true);
      refresh();
    }

    async function saveSelectedGif() {
      if (!scene || exporting) return;
      updateExportControls();
      if (gifButton.disabled) return;
      const first = firstInput.valueAsNumber, last = lastInput.valueAsNumber;
      const orderFor = editor.snapshot(), exportScene = scene;
      const start = orderFor.nextIncluded(first, last);
      const {factor, width, height} = exportScene.window;
      const centiseconds = 100 / rate;
      exporting = true;
      gifButton.disabled = true;
      gifStatus.textContent = "Сохранение GIF…";
      let writer, sink;
      try {
        const run = await exportScene.openRange(exportScene, start);
        let source = run.current(), index = 0;
        const gif = window.MayatnikGif;
        sink = await gif.squareSink([width]);
        writer = await gif.batch([{width, height}], {stream:true});
        while (source) {
          const order = orderFor(source.frameKey);
          for (let i = 0; i < order.length; i++) {
            const rgba = source.getImage(order.at(i)).data.slice();
            const duration = Math.round((index + 1) * centiseconds) - Math.round(index * centiseconds);
            const {blobs} = await writer.add([rgba], duration);
            await sink.append(blobs);
            index++;
          }
          gifStatus.textContent = `Сохранение GIF · ${source.frameKey - first + 1} из ${last - first + 1}`;
          const target = orderFor.nextIncluded(source.frameKey + 1, last);
          if (target === null) break;
          let yieldAt = performance.now() + 16;
          do {
            source = run.next();
            if (!source) throw Error("Следующий кадр недоступен.");
            if (performance.now() >= yieldAt) {
              await new Promise(resolve => setTimeout(resolve, 0));
              yieldAt = performance.now() + 16;
            }
          } while (source.frameKey < target);
        }
        if (!index) throw Error("Для GIF выберите хотя бы одну фазу.");
        await sink.append(await writer.finish());
        writer = null;
        const [file] = await sink.finish();
        if (needsFileLink) {
          releaseLinkedFile();
          linkedFile = {url:URL.createObjectURL(file), sink};
          openGif.href = linkedFile.url;
          openGif.hidden = false;
          gifStatus.textContent = `GIF готов · изображений: ${index}`;
        } else {
          const url = download(file, `romb-phases-${first}-${last}-1x${factor}.gif`);
          const completed = sink;
          setTimeout(() => { URL.revokeObjectURL(url); completed.dispose(); }, 60000);
          gifStatus.textContent = `GIF сохранён · изображений: ${index}`;
        }
        sink = null;
      } catch (error) {
        gifStatus.textContent = "Ошибка сохранения GIF. " + (error?.message || error);
      } finally {
        writer?.cancel();
        exporting = false;
        updateExportControls();
        await sink?.dispose();
      }
    }

    function toggleSize() {
      originalSize = !originalSize;
      syncControls();
      save();
    }
    sizeButton.addEventListener("click", toggleSize);
    rangeBox.addEventListener("input", rangeChanged);
    gifButton.addEventListener("click", saveSelectedGif);
    function togglePlayback() { if (playing) stop(); else play(); }
    playButton?.addEventListener("click", togglePlayback);
    speed?.addEventListener("change", changeSpeed);
    const intersection = "IntersectionObserver" in window ? new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      refresh();
    }) : null;
    intersection?.observe(root);
    // Ancestor hiding and closing <details> must cancel the clock immediately,
    // even while the main field is paused and no update() is being delivered.
    const visibilityObserver = new MutationObserver(refresh);
    for (let node = root; node; node = node.parentElement) {
      visibilityObserver.observe(node, {attributes:true, attributeFilter:["hidden", "open", "class", "style"]});
    }
    function pageHide() { pageShown = false; refresh(); }
    function pageShow() { pageShown = true; refresh(); }
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pagehide", pageHide);
    window.addEventListener("pageshow", pageShow);
    window.addEventListener("scroll", refresh, {passive:true, capture:true});
    window.addEventListener("resize", refresh);
    syncControls();

    function update(next) {
      if (destroyed) return;
      if (!next?.order) return clear();
      editor.update(next);
      const nextOrders = editor.snapshot();
      const newOrder = orders !== nextOrders;
      const newLayout = !scene || scene.layout !== next.layout;
      const restart = newLayout || newOrder || scene.key !== next.key || scene.source !== next.source ||
        (!next.moving && scene.frameKey !== next.frameKey);
      if (scene?.paintKey !== next.paintKey || playing && !timer && scene?.frameKey !== next.frameKey) painted = false;
      scene = next;
      orders = nextOrders;
      const kind = next.rangeKind ?? "Кадры GIF";
      const newRange = kind !== rangeKind || Number(lastInput.max) !== next.maxFrame;
      if (newRange) {
        rangeKind = kind;
        rangeBox.querySelector("legend").textContent = kind;
        firstInput.min = lastInput.min = next.minFrame ?? 0;
        firstInput.max = lastInput.max = next.maxFrame;
        firstInput.value = next.range[0];
        lastInput.value = next.range[1];
      }
      gifButton.hidden = rangeBox.hidden = root.hidden = false;
      if (newOrder || newLayout) {
        if (newLayout) heldCurrent = heldFollowing = null;
        painted = false;
        slot = followingSlot = progress = 0;
      }
      if (newOrder || newLayout || newRange) updateExportControls(true);
      if (restart) {
        sourceChanged = true;
        if (playing) painted = false;
      }
      refresh();
    }

    function clear() {
      suspend();
      if (scene) editor.update(null);
      scene = sequence = following = heldCurrent = heldFollowing = orders = null;
      canTick = sourceChanged = painted = wasVisible = false;
      notice = "";
      slot = followingSlot = progress = 0;
      rangeKind = "";
      root.hidden = true;
      if (gifButton) gifButton.hidden = true;
      if (gifStatus) gifStatus.textContent = "";
    }

    function destroy() {
      releaseLinkedFile();
      clear();
      destroyed = true;
      intersection?.disconnect();
      visibilityObserver.disconnect();
      sizeButton.removeEventListener("click", toggleSize);
      rangeBox.removeEventListener("input", rangeChanged);
      gifButton.removeEventListener("click", saveSelectedGif);
      editor.destroy?.();
      playButton?.removeEventListener("click", togglePlayback);
      speed?.removeEventListener("change", changeSpeed);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pagehide", pageHide);
      window.removeEventListener("pageshow", pageShow);
      window.removeEventListener("scroll", refresh, true);
      window.removeEventListener("resize", refresh);
    }

    return {update, clear, destroy,
      get tableScene() { return scene; },
      get originalSize() { return originalSize; },
      captureOrder:() => editor.capture(),
      restoreOrder(data) { editor.restore(data); refreshOrders(); },
      togglePlayback,
      get rate() { return rate; },
      get delay() { return delay(); }
    };
  }

  window.MayatnikRhombPhasePreview = {mount};
})();
