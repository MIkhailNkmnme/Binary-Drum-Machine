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
      rail.parentElement.classList.add("hubRailReady");
    }
    // Keep the preview while crossing the two-pixel gaps between arrows.
    if (live) {
      let hideTimer;
      rail.addEventListener("pointerover",event=>{
        if (event.pointerType==="touch" || !event.target.closest("a.hubPg")) return;
        clearTimeout(hideTimer);
        rail.setAttribute("data-preview","");
      });
      rail.addEventListener("pointerout",event=>{
        if (!event.target.closest("a.hubPg") || event.relatedTarget?.closest?.("a.hubPg")) return;
        clearTimeout(hideTimer);
        hideTimer=setTimeout(()=>rail.removeAttribute("data-preview"),120);
      });
      window.addEventListener("blur",()=>rail.removeAttribute("data-preview"));
    }
    const hint="Первое нажатие закрепляет стрелку, повторное открывает страницу";
    links.forEach(link=>link.setAttribute("aria-description",hint));
    let pinned=null;
    function pin(link) {
      pinned?.removeAttribute("data-pinned");
      pinned?.setAttribute("aria-description",hint);
      pinned=link;
      pinned?.setAttribute("data-pinned","");
      pinned?.setAttribute("aria-description","Стрелка закреплена. Нажмите, чтобы открыть страницу");
    }
    function activate(event) {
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
      if (event.key==="Escape") pin(null);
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
