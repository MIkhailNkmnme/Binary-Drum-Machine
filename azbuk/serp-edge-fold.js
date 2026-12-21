// Each Serp master has one blank column on each side. With zero-based
// coordinates its bright pixels have odd x+y. Reflecting either even-length
// axis changes parity. Two reflections preserve it, so when both axes fold,
// keep the upper and lower source halves in separate bits of each cell.
(() => {
  "use strict";
  let source, height, groups;
  const panel = document.getElementById("serp-edges");
  const atlas = document.getElementById("edge-atlas");
  const choice = document.getElementById("edge-set");
  const rowsMode = document.getElementById("edge-rows");
  const sidesMode = document.getElementById("edge-sides");
  const bothMode = document.getElementById("edge-both");
  const example = document.getElementById("edge-example");
  const color = document.getElementById("edge-color");
  const status = document.getElementById("edge-count");
  const ru = "абвгдеёжзийклмнопрстуфхцчшщъыьэюя";
  const en = "abcdefghijklmnopqrstuvwxyz";
  const digits = "0123456789";
  const letters = ru + ru.toUpperCase() + en + en.toUpperCase();
  const spaces = {" ":"пробел", " ":"неразрывный", " ":"узкий пробел"};
  const theme = getComputedStyle(panel);
  const upper = theme.getPropertyValue("--upper").trim();
  const lower = theme.getPropertyValue("--lower").trim();

  const double = theme.getPropertyValue("--double").trim();
  function fold(ch, sides, rows) {
    const both = sides && rows;
    const [cols, ...masks] = source[ch];
    const width = cols*2 + 2;
    const full = new Uint8Array(width*height);
    const halfWidth = sides ? width/2 : width;
    const halfHeight = rows ? height/2 : height;
    const half = new Uint8Array(halfWidth*halfHeight);
    for (const [row, mask] of masks.entries()) {
      for (let col=0; col<cols; col++) {
        if (!(mask & (1 << (cols-1-col)))) continue;
        const i = 2*row*width + 1 + 2*col;
        full[i] = full[i+width+1] = 1;
      }
    }
    let count = 0, collisions = 0, errors = 0;
    for (let y=0; y<height; y++) for (let x=0; x<width; x++) {
      if (!full[y*width+x]) continue;
      const hx = sides ? Math.min(x,width-1-x) : x;
      const hy = rows ? Math.min(y,height-1-y) : y;
      const i = hy*halfWidth+hx;
      count++;
      if (half[i]) collisions++;
      half[i] |= both && y>=height/2 ? 2 : 1;
    }
    // An even x+y means exactly one reflection. For the lower bit the
    // vertical reflection is known, so the horizontal decision is reversed.
    const restored = new Uint8Array(full.length);
    let recovered = 0;
    for (let y=0; y<halfHeight; y++) for (let x=0; x<halfWidth; x++) {
      const code = half[y*halfWidth+x];
      const odd = (x+y)%2 === 1;
      const ox = sides && !odd ? width-1-x : x;
      const oy = !sides && !odd ? height-1-y : y;
      if (code & 1) {
        restored[oy*width+ox] = 1;
        recovered++;
      }
      if (code & 2) {
        restored[(height-1-y)*width+(width-1-ox)] = 1;
        recovered++;
      }
    }
    for (let i=0; i<full.length; i++) if (restored[i] !== full[i]) errors++;
    return {ch,width,height,full,half,halfWidth,halfHeight,sides,both,count,recovered,collisions,errors};
  }

  function element(tag, text) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    return node;
  }

  function raster(glyph, folded, step) {
    const {full,half,sides,both,height} = glyph;
    const width = folded ? glyph.halfWidth : glyph.width;
    const rows = folded ? glyph.halfHeight : height;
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
          const hx = sides ? Math.min(x,glyph.width-1-x) : 0;
          const hy = !sides || both ? Math.min(y,height-1-y) : 0;
          const active = hy*glyph.halfWidth + hx === pair;
          const pixel = dots[y*width+x];
          if (pixel) {
            const first = both ? (folded ? pixel === 1 : y < height/2) :
              (folded ? (x+y)%2 === 1 : sides ? x < glyph.width/2 : y < height/2);
            if (pixel === 3) ctx.fillStyle = color.checked ? double : "#ffffff";
            else if (color.checked) ctx.fillStyle = first ? upper : lower;
            else ctx.fillStyle = both ? (first ? "#bdbdbd" : "#787878") : "#e1f2ec";
          }
          else if (step === 1) continue;
          else ctx.fillStyle = active ? "#37566c" : "#102635";
          ctx.fillRect(x*step,y*step,side,side);
          if (active && step>1) {
            ctx.strokeStyle = "#fff";
            ctx.strokeRect(x*step+.5,y*step+.5,side-1,side-1);
          }
        }
      }
    }
    paint(-1);
    return {canvas,paint,width,rows};
  }

  function card(glyph) {
    const {ch,width,height,count,recovered,errors,sides,both,collisions} = glyph;
    const length = sides ? width : height;
    const hex = ch.codePointAt(0).toString(16).padStart(4,"0");
    const fig = element("figure");
    fig.id = (both ? "serp-edges-both-" : sides ? "serp-edges-sides-" : "serp-edges-") + hex;
    const caption = element("figcaption");
    caption.append(element("b",spaces[ch] ? "␣" : ch),element("span","U+"+hex.toUpperCase()),
      element("small",spaces[ch] || ""),raster(glyph,false,1).canvas,raster(glyph,true,1).canvas);
    const pair = element("div");
    pair.className = "edge-glyphs";
    const check = element("span");
    check.className = "edge-check";
    const message = errors ? "расхождений " + errors : "точек " + count + " → " + recovered + (both ? " · двойных " + collisions : "");
    check.textContent = message;
    const before = raster(glyph,false,7), after = raster(glyph,true,7);
    let active = -1;
    function highlight(hx,hy) {
      const index = hy*glyph.halfWidth+hx;
      if (active === index) return;
      active = index;
      before.paint(index);
      after.paint(index);
      check.toggleAttribute("data-pair", index >= 0);
      const pair = sides ? hx : hy;
      check.textContent = index < 0 ? message : both ?
        "столбцы " + (hx+1) + " + " + (width-hx) + " · строки " + (hy+1) + " + " + (height-hy) :
        (sides ? "столбцы " : "строки ") + (pair+1) + " + " + (length-pair) + " → " + (pair+1);
    }
    for (const item of [before,after]) {
      const stack = element("span");
      stack.append(item.canvas,element("span",item.width+" × "+item.rows));
      item.canvas.addEventListener("pointermove", event => {
        const rect = item.canvas.getBoundingClientRect();
        const x = Math.floor((event.clientX-rect.left)*item.width/rect.width);
        const y = Math.floor((event.clientY-rect.top)*item.rows/rect.height);
        if (x<0 || x>=item.width || y<0 || y>=item.rows) return;
        highlight(sides ? Math.min(x,width-1-x) : 0, !sides || both ? Math.min(y,height-1-y) : 0);
      });
      item.canvas.addEventListener("pointerleave", () => highlight(-1,0));
      if (item === after) pair.append(element("b","→"));
      pair.append(stack);
    }
    fig.append(caption,pair,check);
    return fig;
  }

  let last = "";
  onSerpFace(face => {
    source = face.data;
    height = face.gridHeight;
    const previous = choice.value;
    const symbols = Object.keys(source).filter(ch => !(letters+digits).includes(ch));
    groups = [
      ["Русские строчные", ru], ["Русские прописные", ru.toUpperCase()],
      ["Латинские строчные", en], ["Латинские прописные", en.toUpperCase()],
      ["Цифры", digits], ["Знаки и пробелы", symbols]
    ].map(([name,chars]) => [name,Array.from(chars).filter(ch => source[ch])]);
    choice.replaceChildren(new Option("Все символы · " + Object.keys(source).length,"all"));
    groups.forEach(([name,chars],i) => choice.add(new Option(name+" · "+chars.length,String(i))));
    choice.value = previous || "all";
    const width = 2*(source["р"][0]+1);
    document.getElementById("edge-both-size").textContent =
      "У «р» из "+width+" × "+height+" получается "+width/2+" × "+height/2+".";
    document.getElementById("edge-row-size").textContent =
      "от 1 + "+height+" до "+height/2+" + "+(height/2+1)+". Высота уменьшается вдвое.";
    document.getElementById("edge-side-size").textContent =
      "У «р» от 1 + "+width+" до "+width/2+" + "+(width/2+1)+". Высота сохраняется.";
    last = "";
    render();
  });
  function render() {
    if (!panel.open || panel.hidden) return;
    const sides = !rowsMode.checked, both = bothMode.checked;
    const key = [sides,both,choice.value,color.checked,devicePixelRatio].join("/");
    if (key === last) return;
    document.getElementById("edge-row-guide").hidden = sides;
    document.getElementById("edge-side-guide").hidden = !sidesMode.checked;
    document.getElementById("edge-both-guide").hidden = !both;
    example.hash = both ? "serp-edges-both-0440" : sides ? "serp-edges-sides-0440" : "serp-edges-0440";
    const fragment = document.createDocumentFragment();
    let total = 0, points = 0, overlaps = 0, differences = 0;
    groups.forEach(([title,chars],index) => {
      if (choice.value !== "all" && choice.value !== String(index)) return;
      const grid = element("div");
      grid.className = "edge-grid";
      for (const ch of chars) {
        const glyph = fold(ch,sides,!sides || both);
        total++;
        points += glyph.count;
        overlaps += glyph.collisions;
        differences += glyph.errors;
        grid.append(card(glyph));
      }
      fragment.append(element("h3",title+" · "+chars.length),grid);
    });
    atlas.replaceChildren(fragment);
    status.textContent = "Знаков " + total + " · точек " + points + (both ? " · двойных клеток " : " · наложений ") + overlaps +
      " · расхождений после разворота " + differences;
    last = key;
  }

  function followLink() {
    const id = location.hash.slice(1);
    const match = /^serp-edges(-sides|-both)?(?:-([0-9a-f]{4}))?$/.exec(id);
    if (!match) return;
    panel.open = true;
    (match[1] === "-both" ? bothMode : match[1] ? sidesMode : rowsMode).checked = true;
    if (match[2]) choice.value = "all";
    render();
    (document.getElementById(id) || panel).scrollIntoView({block:match[2] ? "center" : "start"});
  }
  panel.addEventListener("toggle",render);
  for (const mode of [rowsMode,sidesMode,bothMode]) mode.addEventListener("change", () => {
    render();
    history.replaceState(history.state,"",bothMode.checked ? "#serp-edges-both" : sidesMode.checked ? "#serp-edges-sides" : "#serp-edges");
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
