// Each master has its own drawing. Native samples share the font's advance,
// while the enlarged bit and pixel diagrams omit the two side bearings.
(() => {
  "use strict";
  const panel = document.getElementById("serp-sizes");
  const get = name => document.getElementById("size-" + name);
  const group = get("group"), compare = get("compare"), weak = get("weak"), word = get("word");
  const faces = [...serpFaces.values()];
  let current;
  const visibleFaces = () => compare.checked ? faces : [current];
  const ru = "абвгдеёжзийклмнопрстуфхцчшщъыьэюя", en = "abcdefghijklmnopqrstuvwxyz";
  const letters = ru + ru.toUpperCase() + en + en.toUpperCase();
  const digits = "0123456789";
  function updateGroups() {
    const previous = group.value;
    const keys = [...new Set(visibleFaces().flatMap(f => Object.keys(f.data)))];
    const present = chars => Array.from(chars).filter(ch => keys.includes(ch)).join("");
    const symbols = keys.filter(ch => !(letters+digits).includes(ch)).join("");
    const sets = [
      ["Все знаки", letters+digits+symbols], ["Все буквы", letters],
      ["Русские строчные", ru], ["Русские прописные", ru.toUpperCase()],
      ["Латинские строчные", en], ["Латинские прописные", en.toUpperCase()],
      ["Цифры", digits], ["Знаки и пробелы", symbols]
    ];
    group.replaceChildren(...sets.map(([title,chars],i) => {
      const available = present(chars);
      const opt = new Option(title+" · "+available.length,i);
      opt.dataset.chars = available;
      return opt;
    }));
    group.value = previous || "0";
  }
  const variants = [["оригинал",2,2], ["½ высоты",2,1], ["½ ширины",1,2], ["½ обеих",1,1]];
  const dim = (w,h) => w+"×"+h;
  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }
  function surface(width,height,native) {
    const canvas = el("canvas");
    canvas.width = width;
    canvas.height = height;
    if (native) {
      canvas.style.width = width/devicePixelRatio+"px";
      canvas.style.height = height/devicePixelRatio+"px";
    }
    canvas.setAttribute("aria-hidden","true");
    return canvas.getContext("2d");
  }
  function matrix(f,ch) {
    const [cols,...rows] = f.data[ch];
    while (rows.length < f.height) rows.push(0);
    return {cols, rows, bits:rows.map(row => row.toString(2).padStart(cols,"0")).join("")};
  }

  // Coordinates start at (0,0) in the upper left. Folding is local to each
  // 2×2 cell. The x bearing becomes 0 at half width and 1 at full width.
  function samples(f,chars) {
    const block = el("div");
    if (!chars.length) return block;
    const absent = [...new Set(chars.filter(ch => !f.data[ch]))];
    if (absent.length) return el("div","нет знака · "+absent.join(" "),"size-info");
    const glyphs = chars.map(ch => matrix(f,ch));
    const advance = glyphs.reduce((w,g) => w+g.cols+1,0);
    const height = Math.max(...glyphs.map(g => g.rows.length));
    for (const [name,sx,sy] of variants) {
      const ctx = surface(advance*sx,height*sy,true);
      let origin = sx-1;
      for (const {cols,bits} of glyphs) {
        for (let i=0;i<bits.length;i++) {
          if (bits[i] === "0") continue;
          const x = origin + (i%cols)*sx, y = Math.floor(i/cols)*sy;
          ctx.fillStyle = "#ffe2a6";
          if (sx === 2 && sy === 2) {
            ctx.fillRect(x,y,1,1);
            ctx.fillRect(x+1,y+1,1,1);
            if (weak.checked) {
              ctx.fillStyle = "rgba(255,226,166,.5)";
              ctx.fillRect(x+1,y,1,1);
              ctx.fillRect(x,y+1,1,1);
            }
          } else ctx.fillRect(x,y,sx,sy);
        }
        origin += (cols+1)*sx;
      }
      const line = el("div",null,"size-line");
      const view = el("span");
      view.append(ctx.canvas);
      line.append(el("span",name),view,el("small",dim(ctx.canvas.width,ctx.canvas.height)));
      block.append(line);
    }
    return block;
  }
  function diagram({cols,rows,bits},pixels) {
    const ctx = surface(cols*12,rows.length*12,false);
    ctx.font = "10px monospace";
    ctx.textAlign = "center";
    for (let i=0;i<bits.length;i++) {
      const x = i%cols*12, y = Math.floor(i/cols)*12, on = bits[i] === "1";
      if (pixels) {
        for (let dy=0;dy<2;dy++) for (let dx=0;dx<2;dx++) {
          ctx.fillStyle = !on || (dx!==dy && !weak.checked) ? "#112837" :
            dx===dy ? "#83e7fa" : "rgba(131,231,250,.5)";
          ctx.fillRect(x+dx*6,y+dy*6,5,5);
        }
      } else {
        ctx.fillStyle = on ? "#83e7fa" : "#112837";
        ctx.fillRect(x,y,11,11);
        ctx.fillStyle = on ? "#04131e" : "#87bacb";
        ctx.fillText(bits[i],x+5.5,y+9);
      }
    }
    const scale = pixels ? 2 : 1;
    const fig = el("figure");
    const label = pixels ? dim(cols*scale,rows.length*scale)+" px" : dim(cols,rows.length)+" = "+bits.length+" бит";
    fig.append(ctx.canvas,el("figcaption",label));
    return fig;
  }
  function preview() {
    const chars = Array.from(word.value.normalize("NFC"));
    get("words").replaceChildren(...visibleFaces().map(f => {
      const box = el("article");
      box.append(el("strong",f.name),samples(f,chars));
      return box;
    }));
  }
  let last;
  function render() {
    if (!panel.open || panel.hidden) return;
    const key = [group.value,current.id,compare.checked,weak.checked,devicePixelRatio].join("/");
    if (key === last) return;
    preview();
    const visible = visibleFaces();
    const chars = group.selectedOptions[0].dataset.chars;
    get("head").replaceChildren(...["Знак", ...visible.map(f => f.name)].map(label => {
      const th = el("th",label);
      th.scope = "col";
      return th;
    }));
    const fragment = document.createDocumentFragment();
    const spaces = {" ":"обычный"," ":"неразрывный"," ":"узкий"};
    for (const ch of chars) {
      const tr = el("tr"), th = el("th",spaces[ch] ? "␣" : ch);
      th.scope = "row";
      th.append(el("small","U+"+ch.codePointAt(0).toString(16).toUpperCase().padStart(4,"0")));
      if (spaces[ch]) th.append(el("small",spaces[ch]));
      tr.append(th);
      for (const f of visible) {
        const cell = el("td");
        if (!f.data[ch]) cell.append(el("span","нет знака","size-info"));
        else {
          const glyph = matrix(f,ch);
          const shape = el("div",null,"size-shape");
          shape.append(diagram(glyph,false),diagram(glyph,true),samples(f,[ch]));
          cell.append(shape,el("code",glyph.bits));
        }
        tr.append(cell);
      }
      fragment.append(tr);
    }
    get("body").replaceChildren(fragment);
    get("count").textContent = "Строк "+chars.length+" · "+visible.map(f =>
      f.name+" "+Array.from(chars).filter(ch => f.data[ch]).length).join(" · ");
    last = key;
  }
  function follow() {
    if (location.hash !== "#serp-sizes") return;
    panel.open = true;
    render();
    panel.scrollIntoView({block:"start"});
  }
  word.addEventListener("input",preview);
  onSerpFace(face => {
    current = face;
    compare.checked = false;
    updateGroups();
    const {cols,rows,bits} = matrix(face,"А");
    const codes = rows.map(row => row.toString(16).padStart(2,"0")).join(" ");
    get("example").textContent = "У «А» в шрифте «"+face.name+"» код "+codes+" даёт строку битов "+bits+".";
    get("pixels").textContent = "Для «А» из матрицы "+dim(cols,rows.length)+" получаем "+dim(2*cols,2*rows.length)+" пикселей.";
    get("bearing").textContent = "С полями «А» занимает "+dim(2*cols+2,2*rows.length)+" пикселей.";
    render();
  });
  for (const control of [weak,compare,group]) control.addEventListener("change",() => {
    if (control === compare) updateGroups();
    render();
    if (control !== weak) get("scroll").scrollTo(0,0);
  });
  panel.addEventListener("toggle",render);
  window.addEventListener("resize",render);
  window.addEventListener("hashchange",follow);
  follow();
})();
