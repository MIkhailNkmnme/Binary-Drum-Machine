/* Дополнительные поля РомбоМаятника 2. Ведущий пульт один. */
window.RhombFieldStack=(()=>{
  "use strict";
  function draggable(toggle,pad) {
    const box=document.createElement("div");
    box.id="romb-handset";
    box.style.cssText="display:grid;width:120px;gap:2px;touch-action:none;user-select:none;cursor:grab";
    toggle.before(box);
    box.append(toggle,pad);
    let drag, moved=false;
    const place=(x,y)=>{
      const rect=box.getBoundingClientRect();
      box.style.left=Math.max(0,Math.min(x,innerWidth-rect.width))+"px";
      box.style.top=Math.max(0,Math.min(y,innerHeight-rect.height))+"px";
    };
    function dock() {
      if (!box.hasAttribute("popover")) return;
      if (box.matches(":popover-open")) box.hidePopover();
      box.removeAttribute("popover");
      for (const name of ["position","inset","left","top","margin","padding","border","background","box-shadow","color"])
        box.style.removeProperty(name);
    }
    box.addEventListener("pointerdown",e=>{
      moved=false;
      if (e.button!==0 || !e.isPrimary || pad.hidden) return;
      const r=box.getBoundingClientRect();
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:r.left,top:r.top};
      e.stopPropagation();
    },true);
    document.addEventListener("pointermove",e=>{
      if (!drag || drag.id!==e.pointerId) return;
      const x=e.clientX-drag.x,y=e.clientY-drag.y;
      if (!moved && Math.hypot(x,y)<5) return;
      if (!moved) {
        moved=true;
        if (!box.hasAttribute("popover")) {
          box.setAttribute("popover","manual");
          Object.assign(box.style,{position:"fixed",inset:"auto",margin:"0",padding:"0",border:"0",
            background:"#0a111a",boxShadow:"0 0 0 3px #0a111a,0 5px 20px #0009",color:"#d9efff"});
          box.showPopover();
        }
        box.setPointerCapture(e.pointerId);
        box.style.cursor="grabbing";
      }
      e.preventDefault();
      e.stopPropagation();
      place(drag.left+x,drag.top+y);
    },true);
    const finish=e=>{
      if (!drag || (e.pointerId!==undefined && e.pointerId!==drag.id)) return;
      drag=null;
      box.style.cursor="grab";
    };
    document.addEventListener("pointerup",finish,true);
    document.addEventListener("pointercancel",finish,true);
    window.addEventListener("blur",finish);
    box.addEventListener("click",e=>{
      if (moved && e.detail) { e.stopImmediatePropagation();e.preventDefault();moved=false; }
    },true);
    window.addEventListener("resize",()=>{
      if (box.matches(":popover-open")) {
        const r=box.getBoundingClientRect();
        place(r.left,r.top);
      }
    });
    new MutationObserver(()=>{if (pad.hidden) dock();}).observe(pad,{attributes:true,attributeFilter:["hidden"]});
  }

  // Кадр, камера, пуск и шаг общие. Их изменение не создаёт вариант.
  const transport=new Set(["step","speed","showOverview","showStatistics","gifRange","gifCrop",
    "coinGifCrop","gifFullCycle","videoGuides","axisSearch","sequenceSearch","contourPaletteOpen",
    "allowReducedZoom","plainReducedZoom","fixedExactZoom","phaseGifOrder","rememberedModes"]);
  function keyOf(scene) {
    const params={...scene.settings};
    for (const k of transport) delete params[k];
    return JSON.stringify([params,scene.ink]);
  }
  function mount({anchor,board,read,position,move,refresh,pause,adopt,inspect,pauseForAnalysis}) {
    const toggle=document.createElement("button");
    toggle.id="romb-stack-toggle";
    toggle.type="button";
    toggle.className="gz-hx";
    toggle.title="При изменении параметра добавить поле снизу. До трёх полей с общим плеером. Выключить — оставить последнее.";
    toggle.setAttribute("aria-label","Сравнивать до трёх полей по вертикали");
    toggle.setAttribute("aria-pressed","false");
    const caption=document.createElement("span");
    caption.className="gz-nm";caption.dataset.userLabel="";
    toggle.append(caption);
    anchor.after(toggle);
    const stack=document.createElement("div");
    stack.id="romb-stack";
    stack.hidden=true;
    board.append(stack);
    const active=document.createElement("div");
    const activeLabel=document.createElement("output");
    active.append(activeLabel);
    active.id="romb-stack-active";
    active.hidden=true;
    board.append(active);
    let baseline, signature, queued=false, wanted=0, raf=0, armed=false;
    const rows=[];
    const updateAnalysis=window.RhombFieldAnalysis.mount(toggle,active,pauseForAnalysis,()=>{
      const current=inspect();
      if (!current) return null;
      if (current.frame!==wanted) sync(current.frame);
      const fields=[];
      for (const row of rows) {
        if (row.error) throw Error(row.mark.textContent);
        if (!row.player) return null;
        const field=row.player.inspect();
        if (!field || field.frame!==current.frame) return null;
        fields.push(field);
      }
      if (!fields.length) throw Error("Для анализа нужны два поля.");
      return [...fields,current];
    });
    updateAnalysis(1);
    let adopting=false;
    function removeButton(parent,row) {
      const button=document.createElement("button");
      button.type="button";
      button.className="romb-stack-remove";
      button.textContent="×";
      button.addEventListener("pointerdown",e=>e.stopPropagation());
      button.onclick=e=>{
        e.stopPropagation();
        if (!rows.length || adopting) return;
        const index=row ? rows.indexOf(row) : rows.length-1;
        if (index<0) return;
        // Нижнее поле живёт в основном окне. Его место занимает сосед сверху.
        if (!row) {
          adopting=true;
          try {
            adopt(structuredClone(rows[index].scene),wanted);
            baseline=read();
            signature=keyOf(baseline);
          } finally { adopting=false; }
        }
        const [removed]=rows.splice(index,1);
        removed.pane.onload=null;
        removed.tile.remove();
        layout();
        follow();
      };
      parent.append(button);
      return button;
    }
    function numberButton(button,n) {
      button.title="Удалить поле "+n;
      button.setAttribute("aria-label",button.title);
    }
    const removeActive=removeButton(board,null);
    removeActive.hidden=true;
    function label() {
      caption.textContent=armed ? "Поля "+(rows.length+1)+"/3" : "+ Поле";
      toggle.setAttribute("aria-pressed",String(armed));
      activeLabel.textContent="Поле "+(rows.length+1)+" · Кадр "+wanted;
    }
    function layout() {
      const count=rows.length+1;
      stack.hidden=active.hidden=removeActive.hidden=count===1;
      updateAnalysis(count);
      numberButton(removeActive,count);
      rows.forEach((row,i)=>{
        row.number=i+1;
        row.pane.title="Поле "+row.number;
        if (!row.player && !row.error) row.mark.textContent=row.number+" · Загрузка…";
        numberButton(row.remove,row.number);
      });
      board.toggleAttribute("data-romb-stack",count>1);
      board.style.setProperty("--stack-count",count);
      label();
      refresh();
    }
    function follow() {
      if (raf) cancelAnimationFrame(raf);
      raf=0;
      let ready=true;
      for (const row of rows) {
        if (!row.player || row.error) continue;
        try {
          const result=row.player.follow(wanted);
          if (result.error) throw Error(result.error);
          row.mark.textContent="Поле "+row.number+" · Кадр "+result.frame+(result.ready?"":" …");
          if (!result.ready) ready=false;
        } catch(e) { failed(row,e); }
      }
      if (!ready) raf=requestAnimationFrame(follow);
    }
    function failed(row,e) {
      row.error=true;
      row.mark.textContent=row.number+" · "+e.message;
      row.mark.classList.add("error");
    }
    function add(scene) {
      const tile=document.createElement("div"), pane=document.createElement("iframe");
      const mark=document.createElement("output");
      const row={pane,mark,tile,scene,number:rows.length+1};
      rows.push(row);
      tile.className="romb-stack-row";
      mark.textContent=row.number+" · Загрузка…";
      pane.title="Поле "+row.number;
      pane.tabIndex=-1;
      pane.dataset.rombStackPane="";
      pane.onload=async()=>{
        if (!rows.includes(row)) return;
        try {
          const player=pane.contentWindow.RhombScenePlayer;
          if (!player?.follow) throw Error("Обновите страницу");
          if (!scene.animatrix) { scene.frame=wanted; scene.lap=0; }
          scene.scrollTop=0;
          scene.cameras=[];
          await player.open(JSON.stringify(scene));
          if (!rows.includes(row)) return;
          row.player=player;
          follow();
        } catch(e) { failed(row,e); }
      };
      pane.src="romb-2.html?player=stack&v=591";
      tile.append(pane,mark);
      row.remove=removeButton(tile,row);
      stack.append(tile);
      layout();
    }
    function sync(t) {
      if (!armed) return;
      wanted=t;
      if (!rows.length) return;
      label();
      follow();
    }
    function changed() {
      if (!armed || queued || adopting) return;
      queued=true;
      queueMicrotask(()=>{
        queued=false;
        if (!armed) return;
        const current=read(), key=keyOf(current);
        if (signature===key) return;
        const old=baseline;
        baseline=current;signature=key;
        const at=wanted;
        pause();
        if (rows.length<2) add(old);
        move(at);
        sync(at);
      });
    }
    toggle.onclick=()=>{
      armed=!armed;
      if (armed) {
        wanted=position();
        baseline=read();
        signature=keyOf(baseline);
        label();
      } else {
        cancelAnimationFrame(raf);raf=0;
        baseline=signature=null;
        rows.length=0;
        stack.replaceChildren();
        layout();
      }
    };
    label();
    return {sync,changed,get active(){return rows.length>0;},
      waiting:()=>rows.some(r=>!r.error && (!r.player || r.player.state.busy || r.player.state.target!=null))};
  }
  return {draggable,mount};
})();
