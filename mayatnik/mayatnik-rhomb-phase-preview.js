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

  function mount(root, {open, download}) {
    const views = [...root.querySelectorAll("figure")].map(figure => {
      const canvas = figure.querySelector("canvas");
      return {canvas, context:canvas.getContext("2d"), label:figure.querySelector("output")};
    });
    const playButton = root.querySelector("[data-phase-preview-play]");
    const stopButton = root.querySelector("[data-phase-preview-stop]");
    const speed = root.querySelector("[data-phase-preview-speed]");
    const gifButton = root.querySelector("#romb-manual-phase-gif");
    const gifStatus = root.querySelector("[data-phase-gif-status]");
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
    let slot = 0, orderKey = "", timer = 0, deadline = 0, progress = 0;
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
      playButton?.setAttribute("aria-pressed", String(playing));
      stopButton?.setAttribute("aria-pressed", String(!playing));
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

    function draw(view, image, frame, path, suffix = "") {
      if (!image || !view.context) {
        view.label.textContent = "Изображение фазы недоступно";
        view.context?.clearRect(0, 0, view.canvas.width, view.canvas.height);
        return;
      }
      if (view.canvas.width !== image.width) view.canvas.width = image.width;
      if (view.canvas.height !== image.height) view.canvas.height = image.height;
      view.canvas.style.setProperty("--phase-original-width", image.width * scene.window.factor / (devicePixelRatio || 1) + "px");
      view.context.putImageData(image, 0, 0);
      view.label.textContent = "Кадр " + frame + " · фаза " + path + suffix;
    }

    function imageAt(source, phase) {
      return source.getImage ? source.getImage(phase) : source.tiles?.[phase]?.image;
    }

    function paint() {
      if (!scene) return;
      if (sourceChanged && (playing || !heldCurrent)) {
        sequence = following = null;
        notice = "";
        sourceChanged = false;
      }
      const phase = scene.order.at(slot);
      const path = phasePath(phase, scene.window?.factor ?? 2);
      // Pin a private run when playback starts. Main-field paints can replace
      // the current sample without resetting this run or its phase clock.
      if (playing && !sequence && !notice) {
        try {
          sequence = (scene.openSequence ?? open)(scene);
          following = sequence.current();
        } catch (error) {
          notice = " · " + (error?.message || "Не удалось открыть общий цикл");
        }
      }
      if (!playing && !heldCurrent) {
        try {
          heldCurrent = scene.freeze ? scene.freeze() : open(scene).current();
          heldFollowing = following?.freeze ? following.freeze() : following;
        } catch {
          heldCurrent ??= scene;
          heldFollowing ??= following;
        }
      }
      const current = heldCurrent ?? scene, next = heldFollowing ?? following;
      let image;
      try {
        image = imageAt(current, phase);
        draw(views[0], image, current.frame, path);
      } catch {
        draw(views[0], null, current.frame, path);
      }
      if (!next) draw(views[1], image, current.frame, path, notice);
      else {
        try { draw(views[1], imageAt(next, phase), next.frame, path, notice); }
        catch { draw(views[1], null, next.frame, path); }
      }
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
      if (timer || !playing || !visible()) return;
      const wait = Math.max(1, delay() * (1 - progress));
      deadline = performance.now() + wait;
      timer = window.setTimeout(tick, wait);
    }

    function tick() {
      timer = 0;
      progress = 0;
      if (!playing || !visible()) { wasVisible = false; return; }
      // Apply pending source changes before advancing a retained phase index.
      if (sourceChanged || !sequence && !notice) paint();
      slot = (slot + 1) % scene.order.length;
      if (slot === 0 && sequence && !notice) {
        try {
          const next = sequence.next();
          if (next) following = next;
          else notice = " · последний кадр";
        } catch (error) {
          notice = " · " + (error?.message || "Не удалось построить следующий кадр");
          sequence = null;
        }
      }
      paint();
      schedule();
    }

    function refresh() {
      const shown = visible();
      if (!shown || !playing) suspend();
      if (shown && (!painted || playing && !wasVisible)) paint();
      wasVisible = shown;
      if (shown && playing) schedule();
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

    async function saveSelectedGif() {
      if (!scene?.manual || !scene.order.length || exporting) return;
      const order = Array.from(scene.order);
      const {factor, width, height} = scene.window;
      const centiseconds = 100 / rate;
      exporting = true;
      gifButton.disabled = true;
      gifStatus.textContent = "Сохранение GIF…";
      let writer, sink;
      try {
        const first = firstInput.valueAsNumber, last = lastInput.valueAsNumber;
        if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last) || first < (scene.minFrame ?? 0) ||
            last < first || last > scene.maxFrame) throw Error("Проверьте начало и конец диапазона.");
        const run = await scene.openRange(scene, first);
        let source = run.current(), index = 0;
        const gif = window.MayatnikGif;
        sink = await gif.squareSink([width]);
        writer = await gif.batch([{width, height}], {stream:true});
        for (let n = first; n <= last; n++) {
          if (n !== first) source = run.next();
          if (!source) throw Error("Следующий кадр недоступен.");
          for (const id of order) {
            const rgba = source.getImage(id).data.slice();
            const duration = Math.round((index + 1) * centiseconds) - Math.round(index * centiseconds);
            const {blobs} = await writer.add([rgba], duration);
            await sink.append(blobs);
            index++;
          }
          gifStatus.textContent = `Сохранение GIF · ${n - first + 1} из ${last - first + 1}`;
        }
        await sink.append(await writer.finish());
        writer = null;
        const [file] = await sink.finish();
        const url = download(file, `romb-phases-${first}-${last}-1x${factor}.gif`);
        const completed = sink;
        sink = null;
        setTimeout(() => { URL.revokeObjectURL(url); completed.dispose(); }, 60000);
        gifStatus.textContent = `GIF сохранён · изображений: ${index}`;
      } catch (error) {
        gifStatus.textContent = "Ошибка сохранения GIF. " + (error?.message || error);
      } finally {
        writer?.cancel();
        exporting = false;
        gifButton.disabled = false;
        await sink?.dispose();
      }
    }

    function toggleSize() {
      originalSize = !originalSize;
      syncControls();
      save();
    }
    sizeButton.addEventListener("click", toggleSize);
    gifButton?.addEventListener("click", saveSelectedGif);
    playButton?.addEventListener("click", play);
    stopButton?.addEventListener("click", stop);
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
      if (!next?.order?.length) return clear();
      // Large orders can expose only length, at(slot) and a stable key.
      const order = next.order.key ?? (Array.isArray(next.order) && next.order.length <= 64 ? next.order.join(",") : next.order);
      const newOrder = !scene || order !== orderKey;
      const newLayout = !scene || scene.layout !== next.layout;
      const restart = newLayout || newOrder || scene.key !== next.key || scene.source !== next.source ||
        (!next.moving && scene.frame !== next.frame);
      if (scene?.paintKey !== next.paintKey) painted = false;
      scene = next;
      if (gifButton) gifButton.hidden = !next.manual;
      rangeBox.hidden = !next.manual;
      if (next.manual) {
        const kind = next.rangeKind ?? "Кадры GIF";
        if (kind !== rangeKind || Number(lastInput.max) !== next.maxFrame) {
          rangeKind = kind;
          rangeBox.querySelector("legend").textContent = kind;
          firstInput.min = lastInput.min = next.minFrame ?? 0;
          firstInput.max = lastInput.max = next.maxFrame;
          firstInput.value = next.range[0];
          lastInput.value = next.range[1];
        }
      }
      if (!next.manual && gifStatus) gifStatus.textContent = "";
      root.hidden = false;
      if (newOrder || newLayout) {
        heldCurrent = heldFollowing = null;
        painted = false; slot = 0; progress = 0; orderKey = order;
      }
      if (restart) sourceChanged = true;
      // Stopped samples remain frozen while the main transport keeps painting.
      // A running source update never postpones an already scheduled phase.
      if (restart && playing && visible()) paint();
      refresh();
    }

    function clear() {
      suspend();
      scene = sequence = following = heldCurrent = heldFollowing = null;
      sourceChanged = painted = wasVisible = false;
      notice = "";
      slot = progress = 0;
      orderKey = "";
      root.hidden = true;
      if (gifButton) gifButton.hidden = true;
      if (gifStatus) gifStatus.textContent = "";
    }

    function destroy() {
      clear();
      destroyed = true;
      intersection?.disconnect();
      visibilityObserver.disconnect();
      sizeButton.removeEventListener("click", toggleSize);
      gifButton?.removeEventListener("click", saveSelectedGif);
      playButton?.removeEventListener("click", play);
      stopButton?.removeEventListener("click", stop);
      speed?.removeEventListener("change", changeSpeed);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pagehide", pageHide);
      window.removeEventListener("pageshow", pageShow);
      window.removeEventListener("scroll", refresh, true);
      window.removeEventListener("resize", refresh);
    }

    return {update, clear, destroy, togglePlayback() { if (playing) stop(); else play(); }, get rate() { return rate; }, get delay() { return delay(); }};
  }

  window.MayatnikRhombPhasePreview = {mount};
})();
