/* Живая запись Маятника и Ромба v0.005 */
(() => {
  "use strict";

  function create({button, status, prepare, area, insetArea, render, decorate, changed, watermark}) {
    let mode = "idle", recorder, stream, animation, output, context, job, chunks;
    let started = 0, lastFrame = 0, failure = "";
    const label = button.querySelector(".gz-nm");
    const active = () => mode === "recording" || mode === "stopping";

    function sync() {
      label.textContent = mode === "ready" ? "Начать запись" : active() ? "Стоп записи" : "Запись";
      button.dataset.miShort = label.textContent;
      button.disabled = mode === "stopping";
      button.setAttribute("aria-pressed", String(active()));
      button.setAttribute("aria-label", mode === "ready" ? "Начать запись выбранной области"
        : active() ? "Остановить и сохранить видео" : "Показать рамку для записи видео");
      changed();
    }

    function draw(now) {
      if (mode !== "recording") return;
      if (now - lastFrame >= 1000 / 30) {
        try {
          const box = area();
          if (box.right - box.left !== job.spanX || box.bottom - box.top !== job.spanY) {
            throw Error("Размер поля изменился. Запись завершена с прежним размером кадра.");
          }
          job.bounds = {...box};
          job.x = (job.width - job.spanX * job.scale) / 2 - box.left * job.scale;
          job.y = (job.height - job.spanY * job.scale) / 2 - box.top * job.scale;
          const pixels = render(job);
          context.putImageData(new ImageData(pixels, job.width, job.height), 0, 0);
          decorate(context, job);
          const inset = insetArea();
          if (inset) {
            const insetWidth = Math.max(1, Math.round(job.width / 4));
            const insetJob = job.inset ??= {coin: false, isInset: true, width: insetWidth, height: job.height};
            insetJob.bounds = {...inset};
            insetJob.scale = Math.min(insetWidth / (inset.right - inset.left), job.height / (inset.bottom - inset.top));
            insetJob.x = (insetWidth - (inset.right - inset.left) * insetJob.scale) / 2 - inset.left * insetJob.scale;
            insetJob.y = (job.height - (inset.bottom - inset.top) * insetJob.scale) / 2 - inset.top * insetJob.scale;
            if (!insetJob.canvas) {
              insetJob.canvas = document.createElement("canvas");
              insetJob.canvas.width = insetWidth;
              insetJob.canvas.height = job.height;
              insetJob.context = insetJob.canvas.getContext("2d");
            }
            insetJob.context.putImageData(new ImageData(render(insetJob), insetWidth, job.height), 0, 0);
            decorate(insetJob.context, insetJob);
            context.clearRect(job.width - insetWidth, 0, insetWidth, job.height);
            context.drawImage(insetJob.canvas, job.width - insetWidth, 0);
          }
          // Fill empty cells without covering any of the rendered bits.
          context.globalCompositeOperation = "destination-over";
          context.fillStyle = "#121414";
          context.fillRect(0, 0, job.width, job.height);
          context.globalCompositeOperation = "source-over";
          if (watermark) {
            context.save();
            const font = Math.max(10, Math.round(Math.min(job.width / 28, job.height / 28)));
            context.font = "600 " + font + "px sans-serif";
            context.textAlign = "center";
            context.textBaseline = "bottom";
            const text = "Zerkalius · 1001100.online";
            const padding = Math.max(3, Math.round(font / 3));
            const margin = Math.max(4, Math.round(font / 2));
            const maxWidth = Math.max(1, job.width - 2 * (margin + padding));
            const textWidth = Math.min(context.measureText(text).width, maxWidth);
            const baseline = job.height - margin - padding;
            const left = (job.width - textWidth) / 2 - padding;
            const top = baseline - font - padding;
            context.fillStyle = "rgba(0,0,0,.8)";
            context.fillRect(left, top, textWidth + 2 * padding, font + 2 * padding);
            context.strokeStyle = "rgba(255,255,255,.5)";
            context.lineWidth = 1;
            context.strokeRect(left, top, textWidth + 2 * padding, font + 2 * padding);
            context.strokeStyle = "#000";
            context.lineWidth = Math.max(1.5, font / 12);
            context.lineJoin = "round";
            context.strokeText(text, job.width / 2, baseline, maxWidth);
            context.fillStyle = "#fff";
            context.fillText(text, job.width / 2, baseline, maxWidth);
            context.restore();
          }
          lastFrame = now;
          status.textContent = "Запись · " + Math.floor((now - started) / 1000) + " с · " + job.width + " × " + job.height +
            (inset ? " · рамки 1 + 2" : " · рамка 1");
        } catch (error) {
          failure = error.message || String(error);
          stop();
          return;
        }
      }
      animation = requestAnimationFrame(draw);
    }

    function stop() {
      if (mode !== "recording") return;
      mode = "stopping";
      cancelAnimationFrame(animation);
      status.textContent = "Сохранение видео…";
      sync();
      if (recorder.state !== "inactive") recorder.stop();
    }

    function start() {
      const mimeType = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"]
        .find(type => MediaRecorder.isTypeSupported(type));
      if (!mimeType) throw Error("Браузер не поддерживает запись видео с холста.");
      const box = area();
      const spanX = box.right - box.left, spanY = box.bottom - box.top;
      const scale = Math.min(1920 / spanX, 1080 / spanY);
      const width = Math.max(2, 2 * Math.floor(spanX * scale / 2));
      const height = Math.max(2, 2 * Math.floor(spanY * scale / 2));
      job = {coin: false, spanX, spanY, width, height, scale: Math.min(width / spanX, height / spanY)};
      output = document.createElement("canvas");
      output.width = width;
      output.height = height;
      context = output.getContext("2d");
      stream = output.captureStream(30);
      recorder = new MediaRecorder(stream, {mimeType, videoBitsPerSecond: 8000000});
      chunks = [];
      failure = "";
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = event => {
        failure = event.error?.message || "Ошибка записи видео";
        stop();
      };
      recorder.onstop = () => {
        cancelAnimationFrame(animation);
        stream.getTracks().forEach(track => track.stop());
        const file = new Blob(chunks, {type: recorder.mimeType});
        const extension = recorder.mimeType.includes("mp4") ? "mp4" : "webm";
        mode = "idle";
        recorder = stream = output = context = job = chunks = null;
        sync();
        if (!file.size) {
          status.textContent = failure || "Не удалось записать кадры.";
          return;
        }
        const link = document.createElement("a");
        const url = URL.createObjectURL(file);
        link.href = url;
        link.download = "Zerkalius-live-" + new Date().toISOString().replace(/[:.]/g, "-") + "." + extension;
        link.textContent = "Скачать видео";
        status.replaceChildren(failure ? failure + " " : "Видео готово. ", link);
        link.click();
        // Retain the fallback link until the next recording or page close.
        button.addEventListener("click", () => URL.revokeObjectURL(url), {once: true});
      };
      recorder.start(1000);
      mode = "recording";
      started = performance.now();
      lastFrame = -Infinity;
      sync();
      draw(started);
    }

    button.addEventListener("click", () => {
      status.hidden = false;
      if (active()) { stop(); return; }
      try {
        if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
          throw Error("Этот браузер не поддерживает живую запись. Откройте страницу в Chrome.");
        }
        prepare();
        if (mode !== "ready") {
          mode = "ready";
          status.textContent = "Задайте рамку: внутри — перенос, углы — размер. Затем нажмите «Начать запись». «Рамка 2» накладывает справа четверть кадра. Во время записи рамки только перемещаются. Видео без звука.";
          sync();
        } else start();
      } catch (error) {
        stream?.getTracks().forEach(track => track.stop());
        mode = "idle";
        status.textContent = error.message || String(error);
        sync();
      }
    });
    window.addEventListener("pagehide", stop);
    return {
      get active() { return active(); }, stop,
      dismiss() {
        if (active()) return false;
        if (mode === "ready") status.hidden = true;
        mode = "idle";
        sync();
        return true;
      }
    };
  }

  window.MayatnikLiveRecorder = {create};
})();
