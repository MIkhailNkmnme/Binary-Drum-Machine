// Обычная лупа читает холст поля. Только Shift включает захват всей вкладки.
(() => {
  "use strict";

  const scales = [2, 4, 6, 8, 10, 12, 16, 20, 24, 32];

  function mount({button, orientation}) {
    const page = document.documentElement;
    const controls = document.getElementById("rhomb-pendulum");
    const field = document.getElementById("romb-field");
    const scaleBar = document.getElementById("romb-loupe-scale");
    const [minus, plus] = scaleBar.querySelectorAll("button");
    const label = scaleBar.querySelector("output");
    const lens = document.createElement("div");
    lens.className = "romb-field-loupe";
    lens.popover = "manual";
    lens.setAttribute("aria-hidden", "true");
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", {alpha:false});
    const crosshair = document.createElement("span");
    crosshair.className = "romb-loupe-crosshair";
    lens.append(canvas, crosshair);

    // The lens and status are siblings of the captured body, even in fullscreen.
    // A manual popover keeps the lens above the page without capturing itself.
    const status = document.createElement("div");
    status.className = "romb-loupe-status";
    status.setAttribute("role", "status");
    status.hidden = true;
    const viewport = document.createElement("div");
    viewport.style.cssText = "position:fixed;inset:0;visibility:hidden;pointer-events:none";
    page.append(lens, status, viewport);
    let nativeSize, timer, session, pointer, request = 0;
    if (window.ResizeObserver && window.ResizeObserverEntry && "devicePixelContentBoxSize" in ResizeObserverEntry.prototype) {
      new ResizeObserver(([entry]) => {
        nativeSize = entry.devicePixelContentBoxSize?.[0];
        refresh();
      }).observe(viewport, {box:"device-pixel-content-box"});
    }
    let scaleIndex = scales.indexOf(8);
    function notify(message) {
      clearTimeout(timer);
      status.textContent = message;
      status.hidden = !message;
      if (message) timer = setTimeout(() => { status.hidden = true; }, 6000);
    }
    function hide() {
      if (lens.hidePopover && lens.matches(":popover-open")) lens.hidePopover();
      page.removeAttribute("data-page-loupe");
    }
    function stop(message = "") {
      const active = session;
      session = null;
      cancelAnimationFrame(request);
      request = 0;
      clearTimeout(active?.timeout);
      clearTimeout(active?.mismatch);
      active?.stream?.getTracks().forEach(track => track.stop());
      if (active?.video) {
        active.video.pause();
        active.video.srcObject = null;
      }
      hide();
      canvas.width = canvas.height = 0;
      document.body.removeAttribute("data-loupe-source");
      scaleBar.hidden = true;
      button.setAttribute("aria-pressed", "false");
      controls.toggleAttribute("data-loupe-active", false);
      button.removeAttribute("aria-busy");
      notify(message);
    }

    function paint() {
      request = 0;
      if (!pointer || !session || document.hidden) return hide();
      const {video, local} = session;
      if (!local && (!video || video.readyState < 2 || !nativeSize)) return hide();
      if (video && (nativeSize.inlineSize !== video.videoWidth || nativeSize.blockSize !== video.videoHeight)) {
        // During a resize Chrome may still deliver an old frame. Never
        // silently magnify a rescaled frame as if it were native pixels.
        hide();
        session.mismatch ??= setTimeout(() => stop("Chrome изменил размер кадра. Лупа 1:1 недоступна."), 2000);
        return;
      }
      clearTimeout(session.mismatch);
      session.mismatch = null;
      const ratio = devicePixelRatio || 1;
      const zoom = scales[scaleIndex];
      const radius = Math.floor((254 / zoom - 1) / 2);
      const cells = 2 * radius + 1, size = cells * zoom;
      // The pointer selects a discrete source pixel, including at fractional
      // browser zoom. Never resize the captured tab to make it fit the lens.
      const x = Math.floor(pointer.x * ratio), y = Math.floor(pointer.y * ratio);
      let sx = x, sy = y;
      if (local) {
        if (pointer.overTools || !field.width || !field.height || getComputedStyle(field).visibility !== "visible") return hide();
        const rect = orientation?.logicalRect() ?? field.getBoundingClientRect();
        if (!rect.width || !rect.height) return hide();
        // Sample the centre of the screen pixel, including on reversed axes.
        const point = {x:(x + .5) / ratio, y:(y + .5) / ratio};
        const p = orientation?.logicalPoint(point) ?? point;
        sx = Math.floor((p.x - rect.left) * field.width / rect.width);
        sy = Math.floor((p.y - rect.top) * field.height / rect.height);
        if (sx < 0 || sy < 0 || sx >= field.width || sy >= field.height) return hide();
      } else if (x < 0 || y < 0 || x >= video.videoWidth || y >= video.videoHeight) return hide();
      if (canvas.width !== size) {
        canvas.width = canvas.height = size;
        context.imageSmoothingEnabled = false;
      }
      context.fillStyle = "#0b1620";
      context.fillRect(0, 0, size, size);
      context.save();
      context.translate(size / 2, size / 2);
      if (local && orientation?.active) context.rotate(orientation.turns * Math.PI / 2);
      context.drawImage(local ? field : video, sx - radius, sy - radius, cells, cells,
        -size / 2, -size / 2, size, size);
      context.restore();
      lens.style.width = lens.style.height = size / ratio + "px";
      lens.style.left = (x - size / 2) / ratio + "px";
      lens.style.top = (y - size / 2) / ratio + "px";
      lens.style.setProperty("--loupe-cell", zoom / ratio + "px");
      if (!lens.matches(":popover-open")) lens.showPopover();
      page.toggleAttribute("data-page-loupe", true);
      // A running field can change without any movement of the pointer.
      if (local) refresh();
    }
    function refresh() {
      if ((session?.local || session?.video) && pointer && !request) request = requestAnimationFrame(paint);
    }
    function setScale(delta) {
      scaleIndex = Math.max(0, Math.min(scales.length - 1, scaleIndex + delta));
      label.textContent = "×" + scales[scaleIndex];
      minus.disabled = scaleIndex === 0;
      plus.disabled = scaleIndex === scales.length - 1;
      refresh();
    }

    async function toggle(event) {
      if (session) return stop();
      if (!event.shiftKey) {
        if (!lens.showPopover || !context || !field) return notify("Лупа поля недоступна в этом браузере.");
        if (field.closest("[data-live-3d]")) return notify("В 3D используйте Shift + L для лупы всей вкладки.");
        session = {local:true};
        button.setAttribute("aria-pressed", "true");
        controls.toggleAttribute("data-loupe-active", true);
        scaleBar.hidden = false;
        pointer ??= {x:innerWidth / 2, y:innerHeight / 2};
        notify("");
        setScale(0);
        return;
      }
      if (!navigator.mediaDevices?.getDisplayMedia || !window.RestrictionTarget?.fromElement ||
          !HTMLVideoElement.prototype.requestVideoFrameCallback || !lens.showPopover || !context || !nativeSize) {
        notify("Для живой лупы нужен настольный Chrome с захватом элемента.");
        return;
      }
      const active = session = {};
      notify("");
      button.setAttribute("aria-pressed", "true");
      controls.toggleAttribute("data-loupe-active", true);
      button.setAttribute("aria-busy", "true");
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({
          audio:false, preferCurrentTab:true, selfBrowserSurface:"include",
          monitorTypeSurfaces:"exclude", surfaceSwitching:"exclude",
          video:{displaySurface:"browser", cursor:"never", resizeMode:"none",
            width:{ideal:nativeSize.inlineSize},
            height:{ideal:nativeSize.blockSize}}
        });
        if (active !== session) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }
        active.stream = stream;
        const [track] = stream.getVideoTracks();
        const finish = message => { if (session === active) stop(message); };
        if (!track?.restrictTo || track.readyState !== "live" || track.getSettings().displaySurface !== "browser") {
          return finish("Для лупы выберите текущую вкладку Ромба.");
        }
        track.addEventListener("ended", () => finish(), {once:true});
        track.contentHint = "detail";
        document.body.setAttribute("data-loupe-source", "");
        active.timeout = setTimeout(() => finish("Chrome не передал кадр вкладки. Включите лупу ещё раз."), 10000);
        // restrictTo succeeds only for this tab. Never read a single frame
        // from an unrestricted stream or from a different window.
        const target = await RestrictionTarget.fromElement(document.body);
        if (active !== session) return;
        await track.restrictTo(target);
        if (active !== session) return;
        const video = document.createElement("video");
        video.muted = video.playsInline = true;
        active.video = video;
        video.srcObject = stream;
        video.addEventListener("error", () => finish("Не удалось получить изображение вкладки."), {once:true});
        function frame() {
          if (session !== active) return;
          clearTimeout(active.timeout);
          button.removeAttribute("aria-busy");
          refresh();
          video.requestVideoFrameCallback(frame);
        }
        video.requestVideoFrameCallback(frame);
        await video.play();
        if (active !== session) return;
        pointer ??= {x:innerWidth / 2, y:innerHeight / 2};
        scaleBar.hidden = false;
        setScale(0);
      } catch (error) {
        if (active === session) stop(error.name === "NotAllowedError" || error.name === "AbortError"
          ? "Доступ к вкладке не получен. Лупа выключена."
          : "Не удалось включить лупу. Выберите текущую вкладку Ромба в Chrome.");
      }
    }

    function trackPointer(event) {
      if (!event.isPrimary) return;
      const point = orientation?.physicalPoint(event) ?? {x:event.clientX, y:event.clientY};
      pointer = {x:point.x, y:point.y, overTools:button.contains(event.target) || scaleBar.contains(event.target)};
      refresh();
    }
    function leave() {
      pointer = null;
      if (session) hide();
    }
    button.addEventListener("click", toggle);
    minus.addEventListener("click", () => setScale(-1));
    plus.addEventListener("click", () => setScale(1));
    window.addEventListener("wheel", event => {
      if (!session || !event.deltaY || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setScale(event.deltaY < 0 ? 1 : -1);
    }, {passive:false, capture:true});
    window.addEventListener("keydown", event => {
      const exit = session && event.key === "Escape";
      if (!exit && event.code !== "KeyL" && !/^[lд]$/i.test(event.key)) return;
      if (!exit && event.target?.closest?.("#romb-find-panel")) return;
      if (exit) {
        event.preventDefault();
        event.stopImmediatePropagation();
        stop();
        return;
      }
      if (event.defaultPrevented || event.isComposing ||
          document.querySelector("dialog[open], [aria-modal=true]:not([hidden])")) return;
      if ((!session && button.disabled) || event.repeat || event.ctrlKey || event.metaKey || event.altKey ||
          event.target?.isContentEditable || event.target?.closest?.("input, textarea, select, [role=textbox]")) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      toggle(event);
    }, true);
    // Some field tools act on press, others on release or on a subsequent
    // click. Intercept all three before they reach the page, keeping motion
    // available to the lens and the loupe controls themselves interactive.
    function inspectOnly(event) {
      if (!session || button.contains(event.target) || scaleBar.contains(event.target) ||
          event.target.closest?.('dialog[open], [aria-modal="true"]')) return;
      if (event.type === "pointerdown" && page.contains(event.target)) trackPointer(event);
      if (event.cancelable) event.preventDefault();
      event.stopImmediatePropagation();
    }
    for (const name of ["pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchend",
                        "click", "dblclick", "auxclick", "contextmenu"]) {
      window.addEventListener(name, inspectOnly, {capture:true, passive:false});
    }
    const passive = {capture:true, passive:true};
    for (const name of ["pointerdown", "pointermove"]) page.addEventListener(name, trackPointer, passive);
    page.addEventListener("pointerleave", event => {
      if (event.target === page && event.pointerType !== "touch") leave();
    }, passive);
    page.addEventListener("pointercancel", leave, passive);
    window.addEventListener("blur", leave);
    window.addEventListener("pagehide", () => stop());
    document.addEventListener("fullscreenchange", refresh);
    document.addEventListener("visibilitychange", () => { if (document.hidden) leave(); });
    return true;
  }

  window.MayatnikRhombLoupe = {mount};
})();
