// Draw one compact strip per frame. The source reuses a single ImageData for all phases.
(() => {
  "use strict";

  function open(scene, last, rate = 5) {
    const {factor, width, height} = scene.window;
    const first = scene.minFrame ?? 0, count = factor * factor;
    const wave = scene.orderScope === "wave";
    const scale = Math.min(72 / width, 42 / height, 4);
    const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
    const stride = Math.max(28, w + 2);
    const columns = Math.min(count, 64), rows = Math.min(128, last - first + 1);
    const popup = window.open("", "_blank", "popup,resizable=yes,scrollbars=yes,width=" +
      Math.min(1160, Math.max(540, 218 + columns * stride)) + ",height=" +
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
        [hidden]{display:none!important}
        .tools{gap:3px}
        .tools button{width:36px;height:36px;font:bold 11px/1 system-ui}
        .tools button[aria-pressed=true]{background:#83efe1;color:#09232f}
        section{display:flex;flex:1;min-height:0}
        main{overflow:auto;flex:1;min-width:0}
        aside{width:clamp(116px,calc(var(--w) + 20px),45vw);overflow:auto;text-align:center;
          background:#0c202c;border-left:1px solid #254251;padding:9px 5px}
        aside output,aside a{display:block;margin:8px 0;overflow-wrap:anywhere}
        aside a{color:#86f4df}
        aside img,aside canvas{display:block;margin:7px auto;width:var(--w);height:var(--h);image-rendering:pixelated;background:#09232f}
        .strip{position:relative;display:flex}
        .strip canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
        .strip button{position:relative;clip-path:none;background:none;width:var(--stride);height:var(--row);
          box-shadow:inset 0 0 0 1px #173645;touch-action:manipulation}
        .strip button:is(:hover,:focus-visible){box-shadow:inset 0 0 0 1px #71d6ee}
        .strip button[aria-pressed=true]{background:#ffc54c20;box-shadow:inset 0 0 0 2px #ffd16a}
        .strip button[aria-pressed=true]::after{content:"";position:absolute;right:3px;top:3px;width:5px;height:5px;
          background:#ffd16a;transform:rotate(45deg)}
        table{border-spacing:0;text-align:center;white-space:nowrap;margin:auto}
        th,td{padding:0}
        th{background:#102f3b;color:#8adedf;font-weight:500;min-width:48px;padding:1px 4px;position:sticky;left:0}
        thead{position:sticky;top:0;z-index:1}
        thead th{height:22px}
        span{display:inline-block;text-align:center;width:var(--stride)}
        td{background:#09232f;color:#a0cbd7}
        tr:nth-child(even) td{background:#0c2c39}
        tr:hover td{background:#1b4751}
        canvas{display:block;image-rendering:pixelated}
      </style>`);
    doc.body.innerHTML = `<header><b></b><nav class="tools">
      <button id="less" title="Уменьшить вдвое">÷2</button><button id="more" title="Увеличить вдвое">×2</button>
      <output id="zoom"></output><button id="all" title="Выбрать все фазы всех кадров, включая другие страницы">Все</button>
      <button id="clear" title="Снять выделение">×</button></nav><output role="status"></output></header>
      <section><main><table><thead><tr><th></th><td></td></tr></thead><tbody></tbody></table></main>
      <aside><b>GIF</b><output id="amount"></output><canvas id="still" hidden></canvas>
      <img hidden alt="Выбранные фазы"><output id="progress" role="status"></output>
      <a hidden download>Скачать GIF</a></aside></section>`;
    const header = doc.querySelector("header"), status = doc.querySelector("header > output");
    const viewport = doc.querySelector("main"), body = doc.querySelector("tbody");
    const headings = doc.querySelector("thead td");
    doc.querySelector("b").textContent = doc.title + " · " + count + " фаз";
    doc.querySelector("thead th").textContent = wave ? "Блок" : "Кадр";
    const tile = doc.createElement("canvas");
    tile.width = width;
    tile.height = height;
    const brush = tile.getContext("2d");
    let generation = 0;
    const get = id => doc.getElementById(id);
    let zoom = 1;
    function setZoom(value) {
      const ratio = value / zoom;
      const x = viewport.scrollLeft, y = viewport.scrollTop;
      zoom = value;
      for (const [key, pixels] of Object.entries({w,h,stride,row:h+2})) {
        doc.body.style.setProperty("--"+key,pixels*zoom+"px");
      }
      get("zoom").textContent = zoom+"×";
      get("less").disabled = zoom === 1;
      get("more").disabled = zoom === 16;
      viewport.scrollLeft = x*ratio;
      viewport.scrollTop = y*ratio;
    }
    get("more").onclick = () => setZoom(zoom*2);
    get("less").onclick = () => setZoom(zoom/2);
    setZoom(1);

    // In "all" mode keep only the exceptions. A selection spans both page axes.
    const total = (last-first+1)*count, changes = new Set();
    const image = doc.querySelector("aside img"), download = doc.querySelector("aside a");
    const still = get("still"), progress = get("progress");
    const cache = new Map(), cacheSize = Math.floor(32*1048576/(width*height*4));
    let all = false, ticketGif = 0, timer, animation, active, file;
    const selected = id => changes.has(id) !== all;
    const selectionSize = () => all ? total-changes.size : changes.size;
    function* selectedIds() {
      if (!all) yield* [...changes].sort((a,b)=>a-b);
      else for (let i=0; i<total; i++) if (!changes.has(i)) yield i;
    }
    function release() {
      ticketGif++;
      popup.clearTimeout(timer);
      popup.clearInterval(animation);
      active?.cancel();
      active = null;
      if (file) {
        popup.URL.revokeObjectURL(file.url);
        file.sink.dispose();
        file = null;
      }
      image.hidden = download.hidden = still.hidden = true;
      image.removeAttribute("src");
      download.removeAttribute("href");
    }
    popup.addEventListener("pagehide", () => { generation++; release(); cache.clear(); }, {once:true});
    async function encode(ticket, size) {
      let writer, sink;
      const stale = () => ticket!==ticketGif || popup.closed;
      try {
        const gif = window.MayatnikGif;
        writer = await gif.batch([{width,height}],{stream:true});
        if (stale()) return;
        active = writer;
        sink = await gif.squareSink([width]);
        let run, source, index=0, deadline=performance.now()+14;
        for (const id of selectedIds()) {
          if (stale()) return;
          const row = first+Math.floor(id/count);
          let pixels = cache.get(id);
          if (!pixels) {
            if (!run) {
              run = await scene.openRange(scene,row,stale);
              if (stale()) return;
              source = run.current();
            }
            while (source && source.frameKey<row) {
              source = run.next();
              if (performance.now()>=deadline) {
                await new Promise(resolve=>popup.setTimeout(resolve,0));
                if (stale()) return;
                deadline=performance.now()+14;
              }
            }
            if (!source || source.frameKey!==row) throw Error("Недоступен кадр "+row);
            pixels = source.getImage(id%count).data;
          }
          const delay = Math.round((index+1)*100/rate)-Math.round(index*100/rate);
          const {blobs} = await writer.add([pixels.slice()],delay);
          if (stale()) return;
          await sink.append(blobs);
          index++;
          if (!stale() && performance.now()>=deadline) {
            progress.textContent = index+" / "+size;
            deadline = performance.now()+60;
          }
        }
        await sink.append(await writer.finish());
        const [blob] = await sink.finish();
        if (stale()) return;
        file = {url:popup.URL.createObjectURL(blob),sink};
        sink = null;
        popup.clearInterval(animation);
        still.hidden=true;
        image.src=download.href=file.url;
        download.download="phases-1x"+factor+"-"+size+".gif";
        download.hidden=image.hidden=false;
        progress.textContent=width+" × "+height+" · "+String(rate).replace(".",",")+" фаз/с";
      } catch (error) {
        if (!stale()) progress.textContent=error.message || "Ошибка GIF";
      } finally {
        if (active===writer) active=null;
        writer?.cancel();
        await sink?.dispose();
      }
    }
    function updateSelection() {
      release();
      const size=selectionSize();
      get("amount").textContent="Выбрано "+size;
      get("clear").disabled=!size;
      get("all").setAttribute("aria-pressed",String(size===total));
      const preview=[];
      for (const button of body.querySelectorAll("button[data-id]")) {
        const on=selected(Number(button.dataset.id));
        button.setAttribute("aria-pressed",String(on));
        if (on) preview.push(button);
      }
      progress.textContent=size ? "Сборка…" : "Выберите фазы";
      if (!size) return;
      // Show the selected thumbnails while the full resolution file is being encoded.
      if (preview.length) {
        let i=0;
        const paint=()=>{
          const cell=preview[i++%preview.length], strip=cell.parentElement?.firstChild;
          if (!strip || !cell.isConnected) {popup.clearInterval(animation);return;}
          const unit=strip.width/(cell.parentElement.childElementCount-1);
          const ratio=unit/stride;
          still.width=Math.round(w*ratio);
          still.height=Math.round(h*ratio);
          still.getContext("2d").drawImage(strip,Number(cell.dataset.x)*unit+Math.floor((stride-w)/2)*ratio,
            ratio,still.width,still.height,0,0,still.width,still.height);
          still.hidden=false;
        };
        paint();
        if (preview.length>1) animation=popup.setInterval(paint,1000/rate);
      }
      const ticket=ticketGif;
      timer=popup.setTimeout(()=>encode(ticket,size),80);
    }
    get("all").onclick=()=>{all=selectionSize()!==total;changes.clear();updateSelection();};
    get("clear").onclick=()=>{all=false;changes.clear();updateSelection();};
    body.addEventListener("click",event=>{
      const button=event.target.closest("button[data-id]");
      if (!button) return;
      const id=Number(button.dataset.id);
      if (!changes.delete(id)) changes.add(id);
      updateSelection();
    });
    updateSelection();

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
          const density = Math.max(1,Math.min(8,Math.floor(16384/(stride*columns)),
            Math.floor(Math.sqrt(20000000/(stride*(h+2)*columns*rows))),Math.ceil(1/scale)));
          strip.width = stride * (to - from)*density;
          strip.height = (h + 2)*density;
          const wrap=doc.createElement("div");
          wrap.className="strip";
          wrap.append(strip);
          tr.insertCell().append(wrap);
          const ctx = strip.getContext("2d");
          ctx.imageSmoothingEnabled = false;
          ctx.scale(density,density);
          for (let id = from; id < to; id++) {
            const cell=(row-first)*count+id, raw=source.getImage(id);
            if(cacheSize && !cache.has(cell)) {
              if(cache.size>=cacheSize) cache.delete(cache.keys().next().value);
              cache.set(cell,raw.data.slice());
            }
            brush.putImageData(raw, 0, 0);
            ctx.drawImage(tile, (id - from) * stride + Math.floor((stride - w) / 2), 1, w, h);
            const button=doc.createElement("button");
            button.dataset.id=cell;
            button.dataset.x=id-from;
            button.title=(wave ? "Блок " : "Кадр ")+row+" · фаза "+(id+1);
            button.setAttribute("aria-label",button.title);
            button.setAttribute("aria-pressed",String(selected(cell)));
            wrap.append(button);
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
