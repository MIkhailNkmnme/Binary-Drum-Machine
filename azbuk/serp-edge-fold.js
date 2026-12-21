// The regular master has one blank column on each side. With zero-based
// coordinates its bright pixels have odd x+y. Reflecting either even-length
// axis across its midpoint changes parity, so the inverse needs no color.
(() => {
  "use strict";
  const source = window.AzbukSerpRows;
  const panel = document.getElementById("serp-edges");
  const atlas = document.getElementById("edge-atlas");
  const choice = document.getElementById("edge-set");
  const rowsMode = document.getElementById("edge-rows");
  const sidesMode = document.getElementById("edge-sides");
  const example = document.getElementById("edge-example");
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

  function fold(ch, sides) {
    const [cols, ...masks] = source[ch];
    const width = cols*2 + 2;
    const full = new Uint8Array(width*16);
    const halfWidth = sides ? width/2 : width;
    const halfHeight = sides ? 16 : 8;
    const half = new Uint8Array(halfWidth*halfHeight);
    for (const [row, mask] of masks.entries()) {
      for (let col=0; col<cols; col++) {
        if (!(mask & (1 << (cols-1-col)))) continue;
        const i = 2*row*width + 1 + 2*col;
        full[i] = full[i+width+1] = 1;
      }
    }
    let count = 0, collisions = 0, errors = 0;
    for (let y=0; y<16; y++) for (let x=0; x<width; x++) {
      if (!full[y*width+x]) continue;
      const hx = sides ? Math.min(x,width-1-x) : x;
      const hy = sides ? y : Math.min(y,15-y);
      const i = hy*halfWidth+hx;
      count++;
      collisions += half[i];
      half[i] = 1;
    }
    // Recover the source coordinates from the folded bitmap alone.
    const restored = new Uint8Array(full.length);
    for (let y=0; y<halfHeight; y++) for (let x=0; x<halfWidth; x++) {
      const reflected = (x+y)%2 === 0;
      const ox = sides && reflected ? width-1-x : x;
      const oy = !sides && reflected ? 15-y : y;
      restored[oy*width+ox] = half[y*halfWidth+x];
    }
    for (let i=0; i<full.length; i++) if (restored[i] !== full[i]) errors++;
    return {ch,width,full,half,halfWidth,halfHeight,sides,count,collisions,errors};
  }

  function element(tag, text) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    return node;
  }

  function raster(glyph, folded, step) {
    const {full,half,sides} = glyph;
    const width = folded ? glyph.halfWidth : glyph.width;
    const rows = folded ? glyph.halfHeight : 16;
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
        for (let x=0; x<width; x++) {
          const coord = sides ? x : y;
          const length = sides ? glyph.width : 16;
          const active = coord === pair || length-1-coord === pair;
          const first = folded ? (x+y)%2 === 1 : coord < length/2;
          const pixel = dots[y*width+x];
          if (pixel) ctx.fillStyle = color.checked ? (first ? upper : lower) : "#e1f2ec";
          else if (step === 1) continue;
          else ctx.fillStyle = active ? "#37566c" : "#102635";
          ctx.fillRect(x*step,y*step,side,side);
        }
      }
    }
    paint(-1);
    return {canvas,paint,width,rows};
  }

  function card(glyph) {
    const {ch,width,count,errors,sides} = glyph;
    const length = sides ? width : 16;
    const hex = ch.codePointAt(0).toString(16).padStart(4,"0");
    const fig = element("figure");
    fig.id = (sides ? "serp-edges-sides-" : "serp-edges-") + hex;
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
    function highlight(index) {
      if (active === index) return;
      active = index;
      before.paint(index);
      after.paint(index);
      check.toggleAttribute("data-pair", index >= 0);
      check.textContent = index < 0 ? message : (sides ? "столбцы " : "строки ") +
        (index+1) + " + " + (length-index) + " → " + (index+1);
    }
    for (const item of [before,after]) {
      const stack = element("span");
      stack.append(item.canvas,element("span",item.width+" × "+item.rows));
      item.canvas.addEventListener("pointermove", event => {
        const rect = item.canvas.getBoundingClientRect();
        const n = sides ? item.width : item.rows;
        const position = sides ? (event.clientX-rect.left)/rect.width : (event.clientY-rect.top)/rect.height;
        const index = Math.floor(position*n);
        if (index >= 0 && index < n) highlight(Math.min(index,length-1-index));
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
    const sides = sidesMode.checked;
    const key = [sides,choice.value,color.checked,devicePixelRatio].join("/");
    if (key === last) return;
    document.getElementById("edge-row-guide").hidden = sides;
    document.getElementById("edge-side-guide").hidden = !sides;
    example.hash = sides ? "serp-edges-sides-0440" : "serp-edges-0440";
    const fragment = document.createDocumentFragment();
    let total = 0, points = 0, overlaps = 0, differences = 0;
    groups.forEach(([title,chars],index) => {
      if (choice.value !== "all" && choice.value !== String(index)) return;
      const grid = element("div");
      grid.className = "edge-grid";
      for (const ch of chars) {
        const glyph = fold(ch,sides);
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
    const match = /^serp-edges(-sides)?(?:-([0-9a-f]{4}))?$/.exec(id);
    if (!match) return;
    panel.open = true;
    (match[1] ? sidesMode : rowsMode).checked = true;
    if (match[2]) choice.value = "all";
    render();
    (document.getElementById(id) || panel).scrollIntoView({block:match[2] ? "center" : "start"});
  }
  panel.addEventListener("toggle",render);
  for (const mode of [rowsMode,sidesMode]) mode.addEventListener("change", () => {
    render();
    history.replaceState(history.state,"",sidesMode.checked ? "#serp-edges-sides" : "#serp-edges");
  });
  choice.addEventListener("change",render);
  color.addEventListener("change",render);
  window.addEventListener("resize",render);
  window.addEventListener("hashchange",followLink);
  example.addEventListener("click", event => {
    if (location.hash === event.currentTarget.hash) followLink();
  });
  followLink();
})();
