// Serp Micro atlas. A bit string is stored once per code point, not per shape.
(() => {
  "use strict";
  const panel = document.getElementById("serp-micro");
  const list = document.getElementById("micro-list");
  const select = document.getElementById("micro-set");
  const masks = window.AzbukSerpMicro;
  const ru = "абвгдеёжзийклмнопрстуфхцчшщъыьэюя";
  const en = "abcdefghijklmnopqrstuvwxyz";
  const alphabet = ru + ru.toUpperCase() + en + en.toUpperCase() + "0123456789";
  const all = Object.keys(masks);
  const groups = [
    ["Русские строчные", Array.from(ru)],
    ["Русские прописные", Array.from(ru.toUpperCase())],
    ["Цифры", Array.from("0123456789")],
    ["Латинские строчные", Array.from(en).filter(ch => masks[ch])],
    ["Латинские прописные", Array.from(en.toUpperCase())],
    ["Знаки и пробелы", all.filter(ch => !alphabet.includes(ch))]
  ];
  const spaces = {" ": "пробел", " ": "неразрывный пробел", " ": "узкий неразрывный пробел"};
  select.add(new Option("Все знаки · " + all.length, "all"));
  groups.forEach(([name, chars], i) => select.add(new Option(name + " · " + chars.length, String(i))));
  const width = document.getElementById("micro-width");
  const bitCounts = [...new Set(all.map(ch => masks[ch].length))].sort((a,b) => a-b);
  for (const n of bitCounts) width.add(new Option(n/3 + " × 3 · " + n + " бит", String(n)));

  function element(tag, text, cls) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }

  function pixels(bits, zoom) {
    const cols = bits.length / 3;
    const canvas = element("canvas");
    canvas.width = cols * 2 * zoom;
    canvas.height = 6 * zoom;
    if (zoom === 1) {
      canvas.style.width = canvas.width / devicePixelRatio + "px";
      canvas.style.height = canvas.height / devicePixelRatio + "px";
    }
    canvas.setAttribute("aria-hidden", "true");
    const ctx = canvas.getContext("2d");
    const square = zoom === 1 ? 1 : zoom - 1;
    for (let y = 0; y < 6; y++) for (let x = 0; x < cols * 2; x++) {
      const bit = bits[(y >> 1) * cols + (x >> 1)];
      if (bit === "0" && zoom === 1) continue;
      ctx.fillStyle = bit === "0" ? "#112837" : (x ^ y) & 1 ? "rgba(131,231,250,.5)" : "#83e7fa";
      ctx.fillRect(x * zoom, y * zoom, square, square);
    }
    return canvas;
  }

  function glyph(ch) {
    const bits = masks[ch], cols = bits.length / 3;
    const fig = element("figure");
    const caption = element("figcaption");
    const point = "U+" + ch.codePointAt(0).toString(16).toUpperCase().padStart(4,"0");
    caption.append(element("b", spaces[ch] ? "␣" : ch), element("span", point),
      element("small", cols + "×3 → " + cols*2 + "×6"), pixels(bits, 1));
    const pair = element("div", null, "micro-pair");
    const grid = element("div", null, "micro-matrix");
    grid.style.setProperty("--cols",cols);
    grid.setAttribute("aria-hidden","true");
    for (const bit of bits) grid.append(element("span",bit,bit === "1" ? "one" : ""));
    pair.append(grid, pixels(bits, 7));
    const size = element("div",cols + " × 3 = " + bits.length + " бит", "micro-size");
    fig.append(caption, pair, size, element("code",bits));
    if (spaces[ch]) fig.append(element("small",spaces[ch]));
    return fig;
  }

  let previous = "";
  function render() {
    if (!panel.open) return;
    const key = select.value + "/" + width.value + "/" + devicePixelRatio;
    if (key === previous) return;
    previous = key;
    const fragment = document.createDocumentFragment();
    const entries = [];
    groups.forEach(([name, chars], index) => {
      if (select.value !== "all" && select.value !== String(index)) return;
      if (width.value !== "all") chars = chars.filter(ch => masks[ch].length === Number(width.value));
      if (!chars.length) return;
      const grid = element("div", null, "micro-grid");
      for (const ch of chars) {
        entries.push(masks[ch]);
        grid.append(glyph(ch));
      }
      fragment.append(element("h3",name + " · " + chars.length),grid);
    });
    if (!entries.length) fragment.append(element("p","В этой группе нет знаков такого размера."));
    list.replaceChildren(fragment);
    const bits = entries.join("");
    const ones = bits.split("1").length - 1;
    document.getElementById("micro-counts").textContent =
      "Символов " + entries.length + " · разных рисунков " + new Set(entries).size +
      " · битов " + bits.length + " · единиц " + ones + " · нулей " + (bits.length-ones);
  }
  function openLinked() {
    if (location.hash === "#serp-micro-ru-upper") {
      select.value = "1";
      width.value = "all";
    } else if (location.hash !== "#serp-micro") return;
    panel.open = true;
    render();
    panel.scrollIntoView({block:"start"});
  }
  panel.addEventListener("toggle", render);
  select.addEventListener("change", render);
  width.addEventListener("change", render);
  panel.querySelector('a[href="#serp-micro-ru-upper"]').addEventListener("click", event => {
    if (event.currentTarget.hash === location.hash) openLinked();
  });
  window.addEventListener("resize", render);
  window.addEventListener("hashchange", openLinked);
  openLinked();
})();
