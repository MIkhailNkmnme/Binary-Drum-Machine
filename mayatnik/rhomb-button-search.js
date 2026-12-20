/* Live lookup of the original controls in standalone Romb-2. */
(() => {
  "use strict";

  const clean = value => value.trim().replace(/\s+/g, " ");
  const normalize = value => clean(value).toLowerCase().replace(/ё/g, "е");
  function describe(button) {
    const face = button.querySelector(".gz-nm,.zgh-title") || button;
    const text = clean(face.textContent);
    const name = button.getAttribute("aria-label") || button.dataset.hubTip || button.title || "";
    const label = /[а-яёa-z0-9]/i.test(text) ? text : name || text;
    const group = button.closest(".romb-foldable");
    const title = group?.querySelector(":scope > .zgh-head .zgh-title")?.textContent;
    return {button, group, label, title, terms:[normalize(text), normalize(name)]};
  }

  function mount({root, trigger, previewGroups, dockTabPanel}) {
    const controls = root.querySelector("#romb-controls");
    const bar = document.createElement("div");
    bar.id = "romb-find-panel";
    bar.hidden = true;
    bar.setAttribute("role", "search");
    bar.setAttribute("aria-label", "Поиск кнопок");
    bar.innerHTML = '<input type="text" aria-label="Название кнопки" placeholder="Найти кнопку" autocomplete="off" spellcheck="false">' +
      '<button type="button" aria-label="Предыдущее совпадение">↑</button>' +
      '<button type="button" aria-label="Следующее совпадение">↓</button>' +
      '<button type="button" aria-label="Закрыть поиск">×</button>' +
      '<div role="status" aria-live="polite"></div>';
    root.append(bar);
    const input = bar.querySelector("input");
    const [prev, next, exit] = bar.querySelectorAll("button");
    const status = bar.querySelector("[role=status]");
    trigger.setAttribute("aria-controls", bar.id);
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-keyshortcuts", "Ё " + trigger.getAttribute("aria-keyshortcuts"));

    let results = [], index = 0, frame = 0;
    const menus = new Set();
    const sections = new Set();
    function position() {
      if (bar.hidden) return;
      const w = bar.offsetWidth, h = bar.offsetHeight;
      const pos = dockTabPanel(trigger, w, h);
      // Prefer the normal dock, then a nearby free slot. On a crowded
      // screen prioritise the current match so the arrows can reach every hit.
      const boxes = results.map(({button}) => button.getBoundingClientRect());
      const overlaps = (box, x, y) => box.width && box.height &&
        box.right > x && box.left < x+w && box.bottom > y && box.top < y+h;
      if (boxes.some(box => overlaps(box, pos.x, pos.y))) {
        const current = boxes[index];
        let best = Infinity;
        const origin = {...pos};
        const xs = [origin.x, Math.max(0, (innerWidth-w)/2), 0, Math.max(0, innerWidth-w)];
        const ys = new Set([origin.y, 0, innerHeight-h, current.bottom+2, current.top-h-2]);
        for (let y = 0; y+h <= innerHeight; y += h) ys.add(y);
        for (const x of xs) for (const y of ys) {
          if (y < 0 || y+h > innerHeight) continue;
          let count = overlaps(current, x, y) ? boxes.length+1 : 0;
          for (const rect of boxes) if (overlaps(rect, x, y)) count++;
          const score = count * (innerWidth+innerHeight+1) + Math.abs(x-origin.x) + Math.abs(y-origin.y);
          if (score < best) { best = score; pos.x = x; pos.y = y; }
        }
      }
      bar.style.left = pos.x + "px";
      bar.style.top = pos.y + "px";
    }
    controls.addEventListener("romb-top-tabs-moved", position);
    controls.addEventListener("romb-tab-layout", position);
    new ResizeObserver(position).observe(bar);

    // Keep every matching path open until the query changes. Do not click commands.
    function revealAll() {
      const path = new Set();
      for (const {button} of results) {
        const summary = button.closest("summary");
        for (let el = button.parentElement; el && el !== root; el = el.parentElement) {
          if (el.matches("details") && el !== summary?.parentElement) path.add(el);
        }
      }
      for (const menu of menus) {
        if (path.has(menu)) continue;
        menu.open = false;
        menu.removeAttribute("data-find-open");
        menus.delete(menu);
      }
      for (const menu of path) {
        if (menu.open) continue;
        menus.add(menu);
        menu.setAttribute("data-find-open", "");
        menu.open = true;
      }
    }

    function select(delta) {
      cancelAnimationFrame(frame);
      const count = results.length;
      prev.disabled = next.disabled = count < 2;
      if (count) index = (index + delta + count) % count;
      const current = results[index];
      for (const {button} of results) button.dataset.rombHit = button === current.button ? "current" : "match";
      root.toggleAttribute("data-find-results", count > 0);
      if (!current) {
        status.textContent = clean(input.value) ? "Совпадений нет" : "↑ ↓  Выбор     Esc  Закрыть";
        position();
        return;
      }
      const {button, title, label} = current;
      const route = title && title !== label ? title + " › " + label : label;
      status.textContent = (index+1) + " из " + count + " · " + route;
      // Wait for the group grid and any native details popup to lay out.
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          button.scrollIntoView({block:"nearest", inline:"nearest", behavior:"instant"});
          position();
        });
      });
    }

    function search() {
      for (const {button} of results) button.removeAttribute("data-romb-hit");
      results = [];
      index = 0;
      const query = normalize(input.value);
      if (query) {
        const candidates = root.querySelectorAll("button,summary,.zgh-head");
        for (const button of candidates) {
          if (bar.contains(button) || button === trigger ||
              button.closest("dialog:not([open]),[inert],[hidden]:not(.romb-group-panel,.level-branch > section)")) continue;
          if (!button.closest(".romb-foldable,details") && !button.getClientRects().length) continue;
          const result = describe(button);
          const ranks = result.terms.map(term => term === query ? 0 : term.startsWith(query) ? 1 : term.includes(query) ? 2 : 3);
          result.rank = Math.min(...ranks);
          if (result.rank < 3) results.push(result);
        }
        results.sort((a,b) => a.rank - b.rank);
      }
      const groups = new Set(results.map(result => result.group).filter(Boolean));
      previewGroups(groups);
      for (const section of sections) {
        if (groups.has(section.parentElement)) continue;
        if (section.parentElement.querySelector(".zgh-pin[aria-pressed=true]")) {
          sections.delete(section);
          continue;
        }
        section.hidden = true;
        section.parentElement.querySelector(".zgh-head").setAttribute("aria-expanded","false");
        sections.delete(section);
      }
      for (const group of groups) {
        const section = group.querySelector(":scope.level-branch > section[hidden]");
        if (!section) continue;
        sections.add(section);
        section.hidden = false;
        group.querySelector(".zgh-head").setAttribute("aria-expanded","true");
      }
      revealAll();
      select(0);
    }

    function setOpen(open) {
      bar.hidden = !open;
      trigger.setAttribute("aria-expanded", String(open));
      input.value = "";
      search();
      if (open) input.focus({preventScroll:true});
      else trigger.focus({preventScroll:true});
    }
    trigger.addEventListener("click", () => setOpen(bar.hidden));
    exit.addEventListener("click", () => setOpen(false));
    bar.addEventListener("pointerdown", event => event.stopPropagation());
    input.addEventListener("input", search);
    for (const [button, step] of [[prev,-1], [next,1]]) {
      button.addEventListener("click", () => {
        select(step);
        input.focus({preventScroll:true});
      });
    }
    window.addEventListener("keydown", event => {
      if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.altKey || event.metaKey ||
          document.querySelector("dialog[open]")) return;
      const target = event.target;
      if (event.key === "Escape" && !bar.hidden && (bar.contains(target) || !target.closest?.("input,textarea,select,[contenteditable]"))) {
        event.preventDefault();
        event.stopImmediatePropagation();
        setOpen(false);
      } else if (target === input) {
        event.stopPropagation();
        if (["ArrowUp","ArrowDown","Enter"].includes(event.key)) {
          event.preventDefault();
          select(event.key === "ArrowUp" || (event.key === "Enter" && event.shiftKey) ? -1 : 1);
        }
      } else if (!event.repeat && (event.code === "Backquote" || event.key.toLowerCase() === "ё") &&
          !target.closest?.("input,textarea,select,[contenteditable],[role=textbox]") &&
          !root.matches(".romb-zen:not(.romb-zen-controls)")) {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (bar.hidden) setOpen(true);
        else { input.focus({preventScroll:true}); input.select(); }
      }
    }, true);
  }

  window.RhombButtonSearch = {mount};
})();
