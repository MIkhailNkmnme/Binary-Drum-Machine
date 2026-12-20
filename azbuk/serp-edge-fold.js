// The regular master has one blank column on each side. With zero-based
// coordinates its bright pixels have odd x+y. Folding at y=7.5 reverses
// parity in the lower half, so one binary plane suffices for the inverse.
(() => {
  "use strict";
  const source = window.AzbukSerpRows;
  const panel = document.getElementById("serp-edges");
  const atlas = document.getElementById("edge-atlas");
  const choice = document.getElementById("edge-set");
  const color = document.getElementById("edge-color");
  const status = document.getElementById("edge-count");
  const ru = "абвгдеёжзийклмнопрстуфхцчшщъыьэюя";
  const en = "abcdefghijklmnopqrstuvwxyz";
  const digits = "0123456789";
  const letters = ru + ru.toUpperCase() + en + en.toUpperCase();
  const symbols = Object.keys(source).filter(ch => !(letters+digits).includes(ch));
  const groups = [
    ["Русские строчные", ru], ["Русские прописные", ru.toUpperCase()],
    ["Латинские строчные", en], ["Латинские прописные", en.toUpperCase()],
    ["Цифры", digits], ["Знаки и пробелы", symbols]
  ];
  const spaces = {" ":"пробел", " ":"неразрывный", " ":"узкий пробел"};
  const theme = getComputedStyle(panel);
  const upper = theme.getPropertyValue("--upper").trim();
  const lower = theme.getPropertyValue("--lower").trim();

  function fold(ch) {
    const [cols, ...masks] = source[ch];
    const width = cols*2 + 2;
    const full = new Uint8Array(width*16);
    const half = new Uint8Array(width*8);
    for (const [row, mask] of masks.entries()) {
      for (let col=0; col<cols; col++) {
        if (!(mask & (1 << (cols-1-col)))) continue;
        const i = 2*row*width + 1 + 2*col;
        full[i] = full[i+width+1] = 1;
      }
    }
    let count = 0, collisions = 0, errors = 0;
    for (let y=0; y<8; y++) for (let x=0; x<width; x++) {
      const i = y*width+x;
      const top = full[i], bottom = full[(15-y)*width+x];
      count += top+bottom;
      collisions += top & bottom;
      half[i] = top | bottom;
    }
    // Rebuild from the binary result alone and compare occupied and empty cells.
    const restored = new Uint8Array(full.length);
    for (let y=0; y<8; y++) for (let x=0; x<width; x++) {
      const originalY = (x+y)%2 ? y : 15-y;
      restored[originalY*width+x] = half[y*width+x];
    }
    for (let i=0; i<full.length; i++) if (restored[i] !== full[i]) errors++;
    return {ch,width,full,half,count,collisions,errors};
  }

  function element(tag, text) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    return node;
  }

  function raster(glyph, folded, step) {
    const {width,full,half} = glyph;
    const rows = folded ? 8 : 16;
    const dots = folded ? half : full;
    const canvas = element("canvas");
    canvas.width = width*step;
    canvas.height = rows*step;
    canvas.setAttribute("aria-hidden","true");
    if (step === 1) {
      canvas.style.width = width / devicePixelRatio + "px";
      canvas.style.height = rows / devicePixelRatio + "px";
    }
    const ctx = canvas.getContext("2d");
    const side = step > 1 ? step-1 : 1;
    function paint(pair) {
      for (let y=0; y<rows; y++) {
        const active = y === pair || 15-y === pair;
        for (let x=0; x<width; x++) {
          const fromTop = folded ? (x+y)%2 === 1 : y < 8;
          const pixel = dots[y*width+x];
          if (pixel) ctx.fillStyle = color.checked ? (fromTop ? upper : lower) : "#e1f2ec";
          else if (step === 1) continue;
          else ctx.fillStyle = active ? "#37566c" : "#102635";
          ctx.fillRect(x*step,y*step,side,side);
        }
      }
    }
    paint(-1);
    return {canvas,paint,rows};
  }

  function card(glyph) {
    const {ch,width,count,errors} = glyph;
    const hex = ch.codePointAt(0).toString(16).padStart(4,"0");
    const fig = element("figure");
    fig.id = "serp-edges-" + hex;
    const caption = element("figcaption");
    caption.append(element("b",spaces[ch] ? "␣" : ch),element("span","U+"+hex.toUpperCase()),
      element("small",spaces[ch] || ""),raster(glyph,false,1).canvas,raster(glyph,true,1).canvas);
    const pair = element("div");
    pair.className = "edge-glyphs";
    const check = element("span");
    check.className = "edge-check";
    const message = errors ? "расхождений " + errors : "точек " + count + " → " + count;
    check.textContent = message;
    const before = raster(glyph,false,7), after = raster(glyph,true,7);
    let active = -1;
    function highlight(y) {
      if (active === y) return;
      active = y;
      before.paint(y);
      after.paint(y);
      check.toggleAttribute("data-pair", y >= 0);
      check.textContent = y < 0 ? message : "строки " + (y+1) + " + " + (16-y) + " → " + (y+1);
    }
    for (const item of [before,after]) {
      const stack = element("span");
      stack.append(item.canvas,element("span",width+" × "+item.rows));
      item.canvas.addEventListener("pointermove", event => {
        const rect = item.canvas.getBoundingClientRect();
        const y = Math.floor((event.clientY-rect.top)*item.rows/rect.height);
        if (y >= 0 && y < item.rows) highlight(Math.min(y,15-y));
      });
      item.canvas.addEventListener("pointerleave", () => highlight(-1));
      if (item === after) pair.append(element("b","→"));
      pair.append(stack);
    }
    fig.append(caption,pair,check);
    return fig;
  }

  choice.add(new Option("Все символы · " + Object.keys(source).length,"all"));
  groups.forEach(([name,chars],i) => choice.add(new Option(name+" · "+chars.length,String(i))));
  let last = "";
  function render() {
    if (!panel.open) return;
    const key = [choice.value,color.checked,devicePixelRatio].join("/");
    if (key === last) return;
    const fragment = document.createDocumentFragment();
    let total = 0, points = 0, overlaps = 0, differences = 0;
    groups.forEach(([title,chars],index) => {
      if (choice.value !== "all" && choice.value !== String(index)) return;
      const grid = element("div");
      grid.className = "edge-grid";
      for (const ch of chars) {
        const glyph = fold(ch);
        total++;
        points += glyph.count;
        overlaps += glyph.collisions;
        differences += glyph.errors;
        grid.append(card(glyph));
      }
      fragment.append(element("h3",title+" · "+chars.length),grid);
    });
    atlas.replaceChildren(fragment);
    status.textContent = "Знаков " + total + " · точек " + points + " · наложений " + overlaps +
      " · расхождений после разворота " + differences;
    last = key;
  }

  function followLink() {
    const id = location.hash.slice(1);
    if (id !== panel.id && !/^serp-edges-[0-9a-f]{4}$/.test(id)) return;
    panel.open = true;
    choice.value = "all";
    render();
    (document.getElementById(id) || panel).scrollIntoView({block:id === panel.id ? "start" : "center"});
  }
  panel.addEventListener("toggle",render);
  choice.addEventListener("change",render);
  color.addEventListener("change",render);
  window.addEventListener("resize",render);
  window.addEventListener("hashchange",followLink);
  panel.querySelector("a").addEventListener("click", event => {
    if (location.hash === event.currentTarget.hash) followLink();
  });
  followLink();
})();
