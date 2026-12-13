// Draw one compact strip per frame. The source reuses a single ImageData for all phases.
(() => {
  "use strict";

  function open(scene, last) {
    const {factor, width, height} = scene.window;
    const first = scene.minFrame ?? 0, count = factor * factor;
    const wave = scene.orderScope === "wave";
    const scale = Math.min(72 / width, 42 / height, 4);
    const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
    const stride = Math.max(28, w + 2);
    const columns = Math.min(count, 64), rows = Math.min(128, last - first + 1);
    const popup = window.open("", "_blank", "popup,resizable=yes,scrollbars=yes,width=" +
      Math.min(1160, Math.max(420, 90 + columns * stride)) + ",height=" +
      Math.min(800, Math.max(240, 105 + rows * (h + 2))));
    if (!popup) return window.alert("Разрешите открытие нового окна для таблицы фаз.");
    const doc = popup.document;
    doc.documentElement.lang = "ru";
    doc.title = "Фазы 1/" + factor + " · " + (wave ? "блоки " : "кадры ") + first + "–" + last;
    doc.head.insertAdjacentHTML("beforeend", `<meta name="viewport" content="width=device-width,initial-scale=1">
      <style>
        *{box-sizing:border-box}
        body{margin:0;height:100dvh;display:flex;flex-direction:column;background:#081820;color:#c7dfe9;
          font:12px/1.2 system-ui,sans-serif;font-variant-numeric:tabular-nums;color-scheme:dark}
        header,nav{display:flex;align-items:center;gap:5px;flex-wrap:wrap}
        header{padding:4px 7px;gap:4px 14px;background:#101e28}
        b,output{color:#73e0dd}
        input{width:5em;border:1px solid #46707e;background:#081820;color:inherit;font:inherit;text-align:center}
        button{width:24px;height:24px;border:0;clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%);
          font:18px/1 sans-serif;color:#e4ffff;background:#285e70;padding:0;cursor:pointer}
        button:is(:hover,:focus-visible){background:#168e96}button:disabled{opacity:.3;cursor:default}
        main{overflow:auto;flex:1}
        table{border-spacing:0;text-align:center;white-space:nowrap;margin:auto}
        th,td{padding:0}
        th{background:#102f3b;color:#8adedf;font-weight:500;min-width:48px;padding:1px 4px;position:sticky;left:0}
        thead{position:sticky;top:0;z-index:1}
        thead th{height:22px}
        span{display:inline-block;text-align:center}
        td{background:#09232f;color:#a0cbd7}
        tr:nth-child(even) td{background:#0c2c39}
        tr:hover td{background:#1b4751}
        canvas{display:block;image-rendering:pixelated}
      </style>`);
    doc.body.innerHTML = '<header><b></b><output role="status"></output></header><main><table><thead><tr><th></th><td></td></tr></thead><tbody></tbody></table></main>';
    const header = doc.querySelector("header"), status = doc.querySelector("output");
    const viewport = doc.querySelector("main"), body = doc.querySelector("tbody");
    const headings = doc.querySelector("thead td");
    doc.querySelector("b").textContent = doc.title + " · " + count + " фаз";
    doc.querySelector("thead th").textContent = wave ? "Блок" : "Кадр";
    const tile = doc.createElement("canvas");
    tile.width = width;
    tile.height = height;
    const brush = tile.getContext("2d");
    let generation = 0;

    function pages(name, total, size) {
      if (total <= size) return () => 0;
      const nav = doc.createElement("nav");
      const max = Math.ceil(total / size);
      nav.innerHTML = '<button type="button">‹</button><input type="number" min="1" value="1"><button type="button">›</button>';
      const [back, next] = nav.querySelectorAll("button"), input = nav.querySelector("input");
      input.max = max;
      input.setAttribute("aria-label", name + " · страница");
      back.title = name + " · предыдущая страница";
      next.title = name + " · следующая страница";
      nav.prepend(name);
      next.before(" / " + max);
      header.insertBefore(nav, status);
      let page = 1;
      back.disabled = true;
      function go(value) {
        page = Math.min(max, Math.max(1, Math.round(value) || 1));
        input.value = page;
        back.disabled = page === 1;
        next.disabled = page === max;
        render();
      }
      back.onclick = () => go(page - 1);
      next.onclick = () => go(page + 1);
      input.onchange = () => go(input.valueAsNumber);
      return () => (page - 1) * size;
    }

    const rowOffset = pages(wave ? "Блоки" : "Кадры", last - first + 1, rows);
    const columnOffset = pages("Фазы", count, columns);
    async function render() {
      const ticket = ++generation;
      const cancelled = () => popup.closed || generation !== ticket;
      const start = first + rowOffset(), end = Math.min(last, start + rows - 1);
      const from = columnOffset(), to = Math.min(count, from + columns);
      body.replaceChildren();
      headings.replaceChildren();
      viewport.scrollTop = viewport.scrollLeft = 0;
      for (let id = from; id < to; id++) {
        const label = doc.createElement("span");
        label.style.width = stride + "px";
        label.textContent = id + 1;
        label.title = "Фаза " + (id + 1) + " · (" + id % factor + ", " + Math.floor(id / factor) + ")";
        headings.append(label);
      }
      status.textContent = "Расчёт…";
      try {
        const series = await scene.openRange(scene, start, cancelled);
        let deadline = performance.now() + 12;
        for (let row = start; row <= end; row++) {
          if (cancelled()) return;
          const source = row === start ? series.current() : series.next();
          if (!source || source.frameKey !== row) throw Error("Недоступен " + (wave ? "блок " : "кадр ") + row);
          const tr = body.insertRow(), key = doc.createElement("th");
          key.scope = "row";
          key.textContent = row;
          if (wave) key.title = "Кадр " + source.frame;
          tr.append(key);
          const strip = doc.createElement("canvas");
          strip.width = stride * (to - from);
          strip.height = h + 2;
          tr.insertCell().append(strip);
          const ctx = strip.getContext("2d");
          ctx.imageSmoothingEnabled = false;
          for (let id = from; id < to; id++) {
            brush.putImageData(source.getImage(id), 0, 0);
            ctx.drawImage(tile, (id - from) * stride + Math.floor((stride - w) / 2), 1, w, h);
            if (performance.now() >= deadline) {
              status.textContent = (row - start + 1) + " / " + (end - start + 1);
              await new Promise(resolve => popup.setTimeout(resolve, 0));
              if (cancelled()) return;
              deadline = performance.now() + 12;
            }
          }
        }
        status.textContent = "";
      } catch (error) {
        if (!cancelled()) status.textContent = error.message || "Не удалось построить таблицу.";
      }
    }
    render();
  }

  window.MayatnikRhombPhaseTable = {open};
})();
