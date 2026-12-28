/* Рейка Хаба и три образца. Сам переход выполняет исходная ссылка. */
(() => {
  "use strict";
  const icons = {
    "mayatnik/romb-2.html":"M2 14 Q6 4 12 12 T22 10 M7 18H17",
    "universal-player.html":"M2 12 12 2 22 12 12 22Z M10 8 16 12 10 16Z",
    "constructor/":"M6 3H18V21H6Z M6 9H18 M6 15H18",
    "music/":"M8 17V6L19 3V14 M8 17a3 3 0 1 1-3-3h3 M19 14a3 3 0 1 1-3-3h3"
  };
  function mount(rail) {
    const live=rail.classList.contains("hubRailScroll");
    const links=[...rail.querySelectorAll("a[href]")];
    if (!links.length) return;
    const clusters=new WeakMap();
    if (live) {
      for (const link of links) {
        const label=link.querySelector(".hubPgText");
        if (!label) continue;
        label.setAttribute("data-user-label","");
        label.textContent=link.dataset.ru || link.getAttribute("aria-label");
        const icon=icons[link.getAttribute("href")];
        if (icon) link.querySelector(".hubPgIcon path")?.setAttribute("d",icon);
        const diamond=document.createElement("span");
        diamond.className="hubRailDiamond";
        diamond.setAttribute("aria-hidden","true");
        link.append(diamond);
      }
      // Keep DOM and tab order. Start a fresh group in each colour column.
      const places=["center","nw","ne","sw","se"];
      for (const column of rail.querySelectorAll(".hubRailWindow")) {
        const pages=column.querySelectorAll("a.hubPg:not([hidden])");
        let cluster;
        pages.forEach((page,i)=>{
          if (i%5===0) cluster=[];
          cluster.push(page);
          clusters.set(page,cluster);
          const place=places[i%5];
          page.dataset.place=place;
          // The next NW/NE button is three links after the current SW/SE.
          // Leave both exposed ends and partial groups fully clickable.
          if (place[0]==="s" && pages[i+3]) page.dataset.joint="bottom";
          if (place[0]==="n" && i>=5) page.dataset.joint="top";
          page.style.gridRow=String(1+Math.floor(i/5));
        });
      }
      rail.parentElement.classList.add("hubRailReady");
    }
    let preview=null, hideTimer;
    function lift(link,attribute,on) {
      for (const peer of clusters.get(link) || []) peer.toggleAttribute(attribute,on);
    }
    // The live columns scroll independently. Keep a label attached to the
    // visible diamond even when its own column is narrower than the text.
    function placeLabel(link) {
      if (!live || !link) return;
      const label=link.querySelector(".hubPgText");
      if (!label) return;
      const box=link.getBoundingClientRect(), windowBox=link.closest(".hubRailWindow").getBoundingClientRect();
      const middle=box.top+box.height/2;
      label.toggleAttribute("data-offscreen",middle<windowBox.top || middle>windowBox.bottom);
      const right=innerWidth-box.right-8, left=box.left-8;
      // Measure before wrapping so a later scroll cannot flip the same label.
      label.style.maxWidth="";
      const flip=left>right && right<label.getBoundingClientRect().width;
      label.toggleAttribute("data-left",flip);
      label.style.maxWidth=Math.min(342,flip ? left : right)+"px";
      const size=label.getBoundingClientRect();
      label.style.left=(flip ? box.left-4-size.width : box.right+4)+"px";
      label.style.top=(middle-size.height/2)+"px";
    }
    function showPreview(link) {
      clearTimeout(hideTimer);
      lift(preview,"data-front",false);
      lift(link,"data-front",true);
      preview?.removeAttribute("data-preview");
      preview=link;
      placeLabel(preview);
      preview?.setAttribute("data-preview","");
    }
    const hint="Первое нажатие закрепляет стрелку, повторное открывает страницу";
    links.forEach(link=>link.setAttribute("aria-description",hint));
    let pinned=null;
    function pin(link) {
      if (live) showPreview(null);
      lift(pinned,"data-raised",false);
      lift(link,"data-raised",true);
      pinned?.removeAttribute("data-pinned");
      pinned?.setAttribute("aria-description",hint);
      pinned=link;
      placeLabel(pinned);
      pinned?.setAttribute("data-pinned","");
      pinned?.setAttribute("aria-description","Стрелка закреплена. Нажмите, чтобы открыть страницу");
    }
    let drag=null, suppressClick=false;
    let closeHover;
    if (live) {
      function reposition() {
        placeLabel(pinned || preview || rail.querySelector("a:focus-visible"));
      }
      rail.addEventListener("scroll",reposition,true);
      window.addEventListener("resize",reposition);
      new ResizeObserver(reposition).observe(rail);
      const columnOf=target=>target?.closest?.(".hubRailWindow");
      // Two corner buttons share a height. Reveal one name at a time and
      // leave a pinned arrow accessible across the rest of the cluster.
      rail.addEventListener("pointerover",event=>{
        if (event.pointerType==="touch" || drag || pinned) return;
        const link=event.target.closest("a.hubPg");
        if (!link) return;
        showPreview(link);
      });
      rail.addEventListener("pointerout",event=>{
        if (!event.target.closest("a.hubPg") || event.relatedTarget?.closest?.("a.hubPg")) return;
        clearTimeout(hideTimer);
        hideTimer=setTimeout(()=>showPreview(null),220);
      });
      // Bridge the transparent space between the triangle and its diamonds.
      // A click keeps the column open. Touch and keyboard use native details.
      let temporary=null, closeTimer;
      closeHover=()=>{
        clearTimeout(closeTimer);
        if (temporary && !temporary.contains(pinned)) temporary.open=false;
        temporary=null;
      };
      for (const group of rail.querySelectorAll("details")) {
        const head=group.querySelector("summary");
        head.addEventListener("pointerenter",event=>{
          if (event.pointerType!=="mouse" || event.buttons || drag) return;
          if (temporary!==group) closeHover();
          if (!group.open) { temporary=group; group.open=true; }
        });
        group.addEventListener("pointerenter",()=>{ if (temporary===group) clearTimeout(closeTimer); });
        group.addEventListener("pointerleave",()=>{
          if (temporary===group) closeTimer=setTimeout(closeHover,350);
        });
        head.addEventListener("click",event=>{
          if (temporary!==group) return;
          clearTimeout(closeTimer);
          temporary=null;
          if (event.detail && group.open) event.preventDefault();
        });
        group.addEventListener("focusin",event=>{
          if (temporary===group && event.target!==head && event.target.matches(":focus-visible")) temporary=null;
        });
        group.addEventListener("toggle",()=>{
          if (!group.open && temporary===group) temporary=null;
          if (!group.open && group.contains(pinned)) pin(null);
          if (group.contains(preview)) showPreview(null);
        });
      }
      // Wheel and touch use native scrolling. A mouse drag scrolls the
      // pressed column even if the pointer crosses its neighbour.
      rail.addEventListener("dragstart",event=>event.preventDefault());
      rail.addEventListener("pointerdown",event=>{
        suppressClick=false;
        const column=columnOf(event.target);
        if (!column || event.target.closest(".hubPgText") || event.button!==0 || event.pointerType!=="mouse" ||
            column.scrollHeight<=column.clientHeight) return;
        // Capture on the original hit target so a plain click still reaches
        // the diamond or its label when the field is a separate iframe.
        event.target.setPointerCapture(event.pointerId);
        drag={column,id:event.pointerId,y:event.clientY,top:column.scrollTop};
      });
      window.addEventListener("pointermove",event=>{
        if (!drag || drag.id!==event.pointerId) return;
        const dy=event.clientY-drag.y;
        if (!drag.moved && Math.abs(dy)<5) return;
        if (!drag.moved) {
          drag.moved=true;
          drag.column.setAttribute("data-dragging","");
        }
        drag.column.scrollTop=drag.top-dy;
      });
      function finish(event) {
        if (!drag || (event && drag.id!==event.pointerId)) return;
        suppressClick=!!drag.moved;
        drag.column.removeAttribute("data-dragging");
        drag=null;
      }
      window.addEventListener("pointerup",finish,true);
      window.addEventListener("pointercancel",finish,true);
      window.addEventListener("blur",()=>{ finish(); showPreview(null); });
      rail.addEventListener("focusin",event=>{
        if (event.target.matches(":focus-visible")) {
          lift(event.target,"data-key-group",true);
          placeLabel(event.target);
          showPreview(null);
          if (pinned && pinned!==event.target) pin(null);
        }
      });
      rail.addEventListener("focusout",event=>lift(event.target,"data-key-group",false));
    }
    function activate(event) {
      if (suppressClick && event.detail) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const link=event.target.closest("a[href]");
      if (!link || !rail.contains(link) || event.defaultPrevented) return;
      if (event.target.closest(".hubPgText,b") || link===pinned) return;
      // Intercept before the inline library action or the browser opens a tab.
      event.preventDefault();
      event.stopPropagation();
      pin(link);
    }
    rail.addEventListener("click",activate,true);
    rail.addEventListener("auxclick",event=>{ if (event.button===1) activate(event); },true);
    rail.addEventListener("keydown",event=>{
      if (event.key==="Escape") { pin(null); closeHover?.(); }
      if (event.key==="Enter" && event.repeat) event.preventDefault();
    });
    // Measure the actual typeset label, including changes after font loading.
    // The diagonal leans towards the longer row within this section.
    if (live || rail.closest(".all,.fan")) {
      const labels=links.map(a=>a.querySelector(".hubPgText,b")).filter(Boolean);
      const observer=new ResizeObserver(()=>{
        const widths=labels.map(label=>label.offsetWidth);
        for (let i=0;i<labels.length;i++) {
          const link=labels[i].parentElement;
          const next=labels[i+1]?.parentElement;
          const longer=next?.parentElement===link.parentElement && widths[i+1]>widths[i];
          link.toggleAttribute("data-flare",longer);
        }
      });
      labels.forEach(label=>observer.observe(label));
    }
  }
  // hub-pages builds the link contents again at DOMContentLoaded.
  document.addEventListener("DOMContentLoaded",()=>{
    document.querySelectorAll("[data-page-rail]").forEach(mount);
  },{once:true});
})();
