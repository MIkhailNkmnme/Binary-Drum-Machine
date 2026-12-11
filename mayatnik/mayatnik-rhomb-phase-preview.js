/* The current frame and the advancing field share one phase clock. */
(() => {
  "use strict";

  function phasePath(id, factor) {
    let x = id % factor, y = Math.floor(id / factor);
    const path = [];
    // Each successive selection samples the even/odd coordinates left by its parent.
    for (let scale = factor; scale >= 2; scale /= 2) {
      path.push(1 + (x % 2) + 2 * (y % 2));
      x = Math.floor(x / 2);
      y = Math.floor(y / 2);
    }
    return path.join(".");
  }

  function mount(root, {open}) {
    const views = [...root.querySelectorAll("figure")].map(figure => {
      const canvas = figure.querySelector("canvas");
      return {canvas, context:canvas.getContext("2d"), label:figure.querySelector("output")};
    });
    let scene = null, sequence = null, following = null, notice = "";
    let slot = 0, orderKey = "", timer = 0;
    let onScreen = !("IntersectionObserver" in window);

    function visible() {
      return scene && onScreen && !document.hidden && !root.hidden;
    }

    function draw(view, image, frame, path, suffix = "") {
      if (!image || !view.context) {
        view.label.textContent = "Изображение фазы недоступно";
        view.context?.clearRect(0, 0, view.canvas.width, view.canvas.height);
        return;
      }
      if (view.canvas.width !== image.width) view.canvas.width = image.width;
      if (view.canvas.height !== image.height) view.canvas.height = image.height;
      view.context.putImageData(image, 0, 0);
      view.label.textContent = "Кадр " + frame + " · фаза " + path + suffix;
    }

    function imageAt(source, phase) {
      return source.getImage ? source.getImage(phase) : source.tiles?.[phase]?.image;
    }

    function paint() {
      const phase = scene.order.at(slot);
      const path = phasePath(phase, scene.window?.factor ?? 2);
      // Pin the private run before the live transport advances past the selected frame.
      if (!sequence && !notice) {
        try {
          sequence = open(scene);
          if (scene.moving) following = sequence.current();
        } catch (error) {
          notice = " · " + (error?.message || "Не удалось открыть общий цикл");
        }
      }
      let image;
      try {
        image = imageAt(scene, phase);
        draw(views[0], image, scene.frame, path);
      } catch {
        draw(views[0], null, scene.frame, path);
      }
      if (!following) {
        draw(views[1], image, scene.frame, path, notice);
        return;
      }
      try {
        draw(views[1], imageAt(following, phase), following.frame, path, notice);
      } catch {
        draw(views[1], null, following.frame, path);
      }
    }

    function schedule() {
      timer = window.setTimeout(tick, Math.max(16, scene.delay));
    }

    function tick() {
      timer = 0;
      if (!visible()) return;
      slot = (slot + 1) % scene.order.length;
      if (slot === 0 && !notice) {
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
      window.clearTimeout(timer);
      timer = 0;
      if (!visible()) return;
      paint();
      schedule();
    }

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([entry]) => {
        onScreen = entry.isIntersecting;
        refresh();
      }).observe(root);
    }
    document.addEventListener("visibilitychange", refresh);

    function update(next) {
      if (!next.order.length) return clear();
      // Large orders can expose only length, at(slot) and a stable key.
      const order = next.order.key ?? (Array.isArray(next.order) && next.order.length <= 64 ? next.order.join(",") : next.order);
      const restart = !scene || scene.key !== next.key || order !== orderKey ||
        scene.moving !== next.moving || (!next.moving && scene.frame !== next.frame);
      const speedChanged = scene?.delay !== next.delay;
      scene = next;
      root.hidden = false;
      if (restart) {
        orderKey = order;
        sequence = following = null;
        notice = "";
        slot = 0;
      }
      if (restart || speedChanged || !timer) refresh();
    }

    function clear() {
      if (!scene) return;
      scene = sequence = following = null;
      root.hidden = true;
      refresh();
    }

    return {update, clear};
  }

  window.MayatnikRhombPhasePreview = {mount};
})();
