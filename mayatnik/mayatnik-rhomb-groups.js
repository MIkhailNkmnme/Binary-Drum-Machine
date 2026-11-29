(() => {
  "use strict";

  const layoutVersion = 2;

  function mount(groups, key) {
    let stored;
    try { stored = JSON.parse(localStorage.getItem(key)); } catch { /* Optional preferences. */ }
    const byId = new Map(groups.map(group => [group.dataset.rombGroup, group]));
    const ids = name => new Set(Array.isArray(stored?.[name]) ? stored[name].filter(id => byId.has(id)) : []);
    const pinned = ids("pinned"), shut = ids("shut"), mini = ids("mini");
    const order = [...new Set([...ids("order"), ...byId.keys()])];
    // The old order included the separate zoom group at the bottom of the page.
    if (stored && stored.version !== layoutVersion && byId.has("zoom") && byId.has("view")) {
      order.splice(order.indexOf("zoom"), 1);
      order.splice(order.indexOf("view") + 1, 0, "zoom");
    }
    let active = byId.has(stored?.active) ? stored.active : null;
    let dragged;
    let layoutRequest = 0;

    function move(group, before) {
      // Keep the Zen return marker next to its control group.
      const home = group.previousSibling;
      const destination = before?.previousSibling;
      const isHome = node => node?.nodeType === Node.COMMENT_NODE && node.nodeValue === "romb-zen-home";
      const nodes = document.createDocumentFragment();
      if (isHome(home)) nodes.append(home);
      const parent = group.parentNode;
      nodes.append(group);
      parent.insertBefore(nodes, isHome(destination) ? destination : before ?? null);
    }

    for (const id of order) {
      const group = byId.get(id);
      if (group.parentElement.matches(".romb-controls")) move(group, null);
    }

    function save() {
      try {
        localStorage.setItem(key, JSON.stringify({
          version: layoutVersion, active, pinned: [...pinned], shut: [...shut], mini: [...mini], order
        }));
      } catch { /* Optional preferences. */ }
    }

    function layout() {
      if (layoutRequest) return;
      layoutRequest = requestAnimationFrame(() => {
        layoutRequest = 0;
        for (const {view, group, body, content} of entries) {
          if (body.hidden || !view.head.getClientRects().length) continue;
          const rect = view.head.getBoundingClientRect();
          const above = rect.top - 8, below = innerHeight - rect.bottom - 8;
          const up = below < content.offsetHeight && above > below;
          group.classList.toggle("romb-group-up", up);
          body.style.maxHeight = Math.max(38, up ? above : below) + "px";
        }
      });
    }

    function sync() {
      for (const {id, group, view, body} of entries) {
        const open = id === active || (pinned.has(id) && !shut.has(id));
        if (!open && !body.hidden) {
          for (const picker of body.querySelectorAll("details[open]")) picker.open = false;
          if (body.contains(document.activeElement)) view.head.focus({preventScroll: true});
        }
        body.hidden = !open;
        group.classList.toggle("romb-group-active", id === active);
        group.classList.toggle("romb-group-mini", mini.has(id));
        view.sync({open, mini: mini.has(id), pinned: pinned.has(id)});
      }
      layout();
    }

    function update() {
      sync();
      save();
    }

    function toggle(entry) {
      const {id, body} = entry;
      if (body.hidden) {
        active = id;
        shut.delete(id);
      } else {
        if (active === id) active = null;
        if (pinned.has(id)) shut.add(id);
      }
      update();
    }

    function pin(id) {
      if (pinned.has(id)) {
        pinned.delete(id);
        shut.delete(id);
      } else {
        pinned.add(id);
        shut.delete(id);
      }
      update();
    }

    const entries = groups.map(group => {
      const id = group.dataset.rombGroup;
      const heading = group.querySelector(":scope > .romb-group-title");
      const view = ZerkGroupHeader.create({
        title: heading.textContent,
        icon: heading.dataset.icon,
        dualPins: true,
        onToggle: () => toggle(entry),
        onPin: () => pin(id)
      });
      const body = document.createElement("div");
      const content = document.createElement("div");
      body.className = "romb-group-panel";
      body.id = key + "-" + id;
      body.hidden = true;
      content.className = "romb-group-content";
      heading.remove();
      content.append(...group.childNodes);
      body.append(content);
      group.append(view.head, body);
      group.classList.add("romb-foldable");
      view.head.setAttribute("aria-controls", body.id);
      view.head.title = group.getAttribute("aria-label") || heading.textContent;
      view.head.setAttribute("aria-label", view.head.title);
      const entry = {id, group, view, body, content};

      view.head.addEventListener("contextmenu", event => {
        if (event.target.closest(".zgh-pin")) return;
        event.preventDefault();
        if (!mini.delete(id)) mini.add(id);
        update();
      });
      group.addEventListener("keydown", event => {
        if (event.key !== "Escape" || event.defaultPrevented || body.hidden ||
            event.target.closest(".romb-route-picker[open]")) return;
        event.preventDefault();
        toggle(entry);
        view.head.focus({preventScroll: true});
      });
      view.head.draggable = true;
      view.head.addEventListener("dragstart", event => {
        if (!group.parentElement.matches(".romb-controls") || event.target.closest(".zgh-pin")) {
          event.preventDefault();
          return;
        }
        dragged = entry;
        event.dataTransfer.setData("text/plain", id);
        event.dataTransfer.effectAllowed = "move";
      });
      view.head.addEventListener("dragend", () => { dragged = null; });
      view.head.addEventListener("dragover", event => {
        if (dragged && dragged !== entry && dragged.group.parentNode === group.parentNode) {
          event.preventDefault();
          event.dataTransfer.dropEffect = "move";
        }
      });
      view.head.addEventListener("drop", event => {
        if (!dragged || dragged === entry || dragged.group.parentNode !== group.parentNode) return;
        event.preventDefault();
        const sibling = dragged.group;
        const follows = Boolean(sibling.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING);
        move(sibling, follows ? group.nextElementSibling : group);
        order.splice(order.indexOf(dragged.id), 1);
        order.splice(order.indexOf(id) + Number(follows), 0, dragged.id);
        dragged = null;
        update();
      });
      return entry;
    });

    const observer = new ResizeObserver(layout);
    for (const {content} of entries) observer.observe(content);
    window.addEventListener("resize", layout);
    window.addEventListener("scroll", layout, {passive: true});
    sync();
  }

  window.MayatnikRhombGroups = {mount};
})();
