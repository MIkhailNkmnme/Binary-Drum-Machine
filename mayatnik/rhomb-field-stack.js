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
      if (e.button!==0 || !e.isPrimary || pad.hidden || e.target.closest("input,select,label")) return;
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
  function parameters(scene) {
    const params={...scene.settings};
    for (const k of transport) delete params[k];
    return {settings:params,ink:scene.ink};
  }
  const keyOf=scene=>JSON.stringify(parameters(scene));
  // Меняем только затронутые значения, включая отдельный цвет палитры
  // или одну ось. У каждой строки остаются свои остальные настройки.
  function mergeChanges(target,before,after) {
    if (before===after) return target;
    if (!before || !after || typeof before!=="object" || typeof after!=="object" ||
        Array.isArray(before)!==Array.isArray(after) ||
        (Array.isArray(after) && before.length!==after.length)) {
      return structuredClone(after);
    }
    if (!target || typeof target!=="object" || Array.isArray(target)!==Array.isArray(after) ||
        (Array.isArray(after) && target.length!==after.length)) {
      return JSON.stringify(before)===JSON.stringify(after) ? target : structuredClone(after);
    }
    for (const key of Object.keys(before)) if (!Object.hasOwn(after,key)) delete target[key];
    for (const key of Object.keys(after)) {
      if (before[key]!==after[key]) target[key]=mergeChanges(target[key],before[key],after[key]);
    }
    return target;
  }
  // Один физический масштаб и одно смещение от центра у всех вариантов.
  function commonCamera(board,rows,active,scale,apply) {
    let camera=null, wheel=0, drag;
    function broadcast(next) {
      camera=next;
      apply(next);
      for (const row of rows) row.player?.stackCamera(next);
    }
    function zoom(factor,px=0,py=0,exact=false) {
      const old=camera?.scale ?? scale();
      const level=old>=1 ? old : 2-Math.round(1/old);
      const step=level+(factor>1?1:-1);
      const next=exact ? factor : step>=1 ? Math.min(64,step) : 1/Math.min(8192,2-step);
      if (old===next && camera) return false;
      const shift=(devicePixelRatio||1)*(1/old-1/next);
      broadcast({scale:next,x:(camera?.x||0)+px*shift,y:(camera?.y||0)+py*shift});
      return true;
    }
    const fit=document.createElement("button");
    fit.type="button";fit.id="romb-stack-fit";fit.textContent="▣";
    fit.title="Вписать все поля и вернуть центр";
    fit.setAttribute("aria-label",fit.title);
    fit.onclick=()=>broadcast(null);
    active.append(fit);
    const area=e=>rows.length && !e.target.closest("button,input,select,.romb-control-group") &&
      e.target.closest(".romb-stack-row,#romb-field-stage");
    board.addEventListener("wheel",e=>{
      const pane=area(e);
      if (!pane || !e.deltaY) return;
      e.preventDefault();e.stopPropagation();
      const rect=pane.getBoundingClientRect();
      if (Math.sign(wheel)!==Math.sign(e.deltaY)) wheel=0;
      wheel+=e.deltaY;
      if (!e.deltaMode && Math.abs(wheel)<24) return;
      zoom(wheel<0?2:.5,e.clientX-rect.left-rect.width/2,e.clientY-rect.top-rect.height/2);
      wheel=0;
    },{capture:true,passive:false});
    // Перемещение верхних полей и движение нижнего холста используют те же координаты.
    function pan(dx,dy) {
      const k=camera?.scale ?? scale();
      const ratio=(devicePixelRatio||1)/k;
      broadcast({scale:k,x:(camera?.x||0)-dx*ratio,y:(camera?.y||0)-dy*ratio});
    }
    board.addEventListener("pointerdown",e=>{
      const pane=area(e);
      if (!pane || !pane.matches(".romb-stack-row") || e.button!==0 || !e.isPrimary) return;
      e.preventDefault();pane.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,x:e.clientX,y:e.clientY};
    });
    board.addEventListener("pointermove",e=>{
      if (!drag || drag.id!==e.pointerId) return;
      pan(e.clientX-drag.x,e.clientY-drag.y);
      drag.x=e.clientX;drag.y=e.clientY;
    });
    board.addEventListener("lostpointercapture",e=>{if (drag?.id===e.pointerId) drag=null;});
    return {zoom,pan,fit:fit.onclick,get current(){return camera;}};
  }
  function mount({anchor,board,read,position,move,refresh,pause,adopt,inspect,pauseForAnalysis,applyCamera,scale}) {
    const toggle=document.createElement("button");
    toggle.id="romb-stack-toggle";
    toggle.type="button";
    toggle.className="gz-hx";
    toggle.title="При изменении параметра добавить поле снизу. До трёх полей с общим плеером. Выключить — оставить выбранное поле.";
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
      fields.splice(live,0,current);
      return fields;
    });
    updateAnalysis(1);
    // Порядок полей на экране не зависит от того, какое открыто для правки.
    let live=0, editing=false, all=false, adopting=false;
    const camera=commonCamera(board,rows,active,scale,applyCamera);
    const pins=new Map();
    const strip=document.createElement("div");
    strip.id="romb-stack-tools";
    strip.hidden=true;
    board.append(strip);
    const ordered=()=>{const list=rows.slice();list.splice(live,0,null);return list;};
    function dispose(index) {
      const [row]=rows.splice(index,1);
      row.pane.onload=null;
      row.tile.remove();
      return row;
    }
    function activate(index) {
      const t=wanted;
      adopting=true;
      try {
        adopt(structuredClone(rows[index].scene),t);
        baseline=read();
        signature=keyOf(baseline);
      } finally { adopting=false; }
      wanted=t;
      dispose(index);
    }
    function select(slot,keepAll=false) {
      if (!keepAll) { all=false; editing=true; }
      if (slot!==live) {
        const old=read(),oldIndex=live;
        activate(slot<live?slot:slot-1);
        live=slot;
        add(old,oldIndex>slot?oldIndex-1:oldIndex);
      }
      layout();
      follow();
    }
    function editPin(slot,key,value) {
      // При разных значениях переключаем от состояния нажатой строки.
      if (!all || baseline.settings[key]!==value) select(slot,all);
    }
    function remove(slot) {
      if (!rows.length || adopting) return;
      if (slot===live) {
        live=Math.max(0,live-1);
        activate(live);
      } else {
        dispose(slot<live?slot:slot-1);
        if (slot<live) live--;
      }
      if (!rows.length) editing=all=false;
      layout();
      follow();
    }
    function control(text,title,action) {
      const b=document.createElement("button");
      b.type="button";
      b.textContent=text;b.dataset.userLabel="";
      b.title=title;b.setAttribute("aria-label",title);
      b.onpointerdown=e=>e.stopPropagation();
      b.onclick=e=>{e.stopPropagation();action();};
      return b;
    }
    const known={
      salutSeed:["romb-salut-seed","Салют 10/01"],
      zeroPairEmpty:["romb-zero-empty","0 на 0 → ∅"],
      zeroPairOne:["romb-zero-one","0 на 0 → 1"],
      zeroVoidEmpty:["romb-zero-void","0 на ∅ → ∅"],
      zeroFrontOne:["romb-zero-front","1 спереди"],
      zeroNeedsOne:["romb-zero-push","1 сзади"],
      triangleOnly:["romb-triangle","Треугольник"],
      lowerPairXor:["romb-reflected-lower","Низ зерк."],
      buildMode:["romb-build-xor","XOR"],
      factor:["romb-width","Ширина"],
      heightFactor:["romb-height","Высота"],
      widthSubtractOne:["romb-width-minus-one","Ширина −1"],
      bottomTriangle:["romb-bottom-triangle","▽ Вниз"],
      horizontalMotion:["romb-horizontal-motion","Горизонталь"],
      verticalMotion:["romb-vertical-motion","Вертикаль"],
      rows:["romb-size","Строки"]
    };
    function remember(before,after) {
      for (const key of Object.keys(after)) {
        if (transport.has(key) || before[key]===after[key] || pins.has(key)) continue;
        const [id,caption]=known[key] || ["romb-"+key.replace(/[A-Z]/g,c=>"-"+c.toLowerCase())];
        const node=document.getElementById(id);
        if (key==="buildMode") {
          const group=[...document.querySelectorAll("button[data-romb-build-mode]")];
          pins.set(key,{caption,group});
        } else if (typeof after[key]==="boolean" && node?.matches("button")) {
          const name=caption || node.querySelector(".gz-nm")?.textContent.trim() || node.getAttribute("aria-label") || node.title;
          if (name) pins.set(key,{caption:name,node});
        } else if (node?.matches("select") && ["string","number"].includes(typeof after[key])) {
          pins.set(key,{caption:caption || node.getAttribute("aria-label") || "",node});
        }
      }
    }
    function renderTools() {
      strip.hidden=!rows.length;
      strip.replaceChildren();
      if (strip.hidden) return;
      ordered().forEach((row,index)=>{
        const tools=document.createElement("div"), n=index+1;
        tools.className="romb-stack-tools";
        tools.style.setProperty("--slot",index);
        tools.dataset.field=n;
        const chosen=all || (index===live && editing);
        const pick=control(chosen?"✓ Поле "+n:"✎ Поле "+n,
          all?"Изменять только поле "+n:chosen?"Завершить правку поля "+n:"Изменить поле "+n,()=>{
            if (chosen && !all) { editing=false;renderTools(); }
            else select(index);
          });
        pick.className="romb-stack-select";
        pick.setAttribute("aria-pressed",String(chosen));
        if (index===0) {
          const heading=document.createElement("div");
          heading.className="romb-stack-heading";
          const together=control(all?"✓ Все поля":"✎ Все поля",
            all?"Завершить общую правку":"Менять выбранный параметр сразу во всех полях",()=>{
              all=!all;
              renderTools();
              strip.querySelector("#romb-stack-all").focus({preventScroll:true});
            });
          together.id="romb-stack-all";
          together.className="romb-stack-select";
          together.setAttribute("aria-label","Все поля");
          together.setAttribute("aria-pressed",String(all));
          heading.append(pick,together);
          tools.append(heading);
        } else tools.append(pick);
        const settings=(row?.scene || baseline).settings;
        for (const [key,{caption,node,group}] of pins) {
          const value=settings[key];
          if (node?.matches("select")) {
            const box=document.createElement("select");
            box.dataset.setting=key;
            box.title=caption;box.setAttribute("aria-label",caption+(all?" · все поля":" · поле "+n));
            for (const opt of node.options) {
              const copy=new Option(opt.text,opt.value);
              copy.disabled=opt.disabled;
              box.add(copy);
            }
            box.value=String(value);
            box.onchange=()=>{
              editPin(index,key,value);
              node.value=box.value;
              node.dispatchEvent(new Event("change",{bubbles:true}));
            };
            tools.append(box);
            continue;
          }
          const text=group ? String(value).toUpperCase() : caption;
          const button=control(text,(all?"Все поля":"Поле "+n)+" · "+text,()=>{
            editPin(index,key,value);
            const source=group ? group[(group.findIndex(b=>b.dataset.rombBuildMode===value)+1)%group.length] : node;
            source?.click();
          });
          button.dataset.setting=key;
          if (!group) button.setAttribute("aria-pressed",String(!!value));
          tools.append(button);
        }
        strip.append(tools);
      });
    }
    function removeButton(parent,row) {
      const button=control("×","Удалить поле",()=>remove(row ? row.number-1 : live));
      button.className="romb-stack-remove";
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
      activeLabel.textContent="Поле "+(live+1)+" · Кадр "+wanted;
    }
    function layout() {
      const count=rows.length+1;
      stack.hidden=active.hidden=removeActive.hidden=count===1;
      updateAnalysis(count);
      numberButton(removeActive,live+1);
      ordered().forEach((row,i)=>{
        if (!row) return;
        row.tile.style.gridRow=i+1;
        row.number=i+1;
        row.pane.title="Поле "+row.number;
        if (!row.player && !row.error) row.mark.textContent=row.number+" · Загрузка…";
        numberButton(row.remove,row.number);
      });
      board.toggleAttribute("data-romb-stack",count>1);
      board.style.setProperty("--stack-count",count);
      board.style.setProperty("--live-slot",live);
      if (count===1) {
        camera.fit();
        board.querySelectorAll("[data-romb-stack-open]").forEach(group=>group.removeAttribute("data-romb-stack-open"));
        pins.clear();
      }
      renderTools();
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
    async function openRow(row) {
      if (!rows.includes(row)) return;
      const revision=++row.revision;
      row.player=null;
      row.error=false;
      row.mark.classList.remove("error");
      try {
        const player=row.pane.contentWindow.RhombScenePlayer;
        if (!player?.follow) throw Error("Обновите страницу");
        const scene=row.scene;
        if (!scene.animatrix) { scene.frame=wanted; scene.lap=0; }
        scene.scrollTop=0;
        scene.cameras=[];
        await player.open(JSON.stringify(scene));
        if (!rows.includes(row) || row.revision!==revision) return;
        row.player=player;
        player.stackCamera(camera.current);
        follow();
      } catch(e) {
        if (rows.includes(row) && row.revision===revision) failed(row,e);
      }
    }
    function applyToRows(before,after) {
      const from=parameters(before),to=parameters(after);
      for (const row of rows) {
        const previous=keyOf(row.scene);
        mergeChanges(row.scene,from,to);
        // На другой строке могло быть выбрано противоположное правило.
        if (to.settings.zeroPairOne && !from.settings.zeroPairOne) row.scene.settings.zeroPairEmpty=false;
        if (to.settings.zeroPairEmpty && !from.settings.zeroPairEmpty) row.scene.settings.zeroPairOne=false;
        if (row.revision && keyOf(row.scene)!==previous) openRow(row);
      }
    }
    function add(scene,index) {
      const tile=document.createElement("div"), pane=document.createElement("iframe");
      const mark=document.createElement("output");
      const row={pane,mark,tile,scene,revision:0,number:rows.length+1};
      rows.splice(index,0,row);
      tile.className="romb-stack-row";
      mark.textContent=row.number+" · Загрузка…";
      pane.title="Поле "+row.number;
      pane.tabIndex=-1;
      pane.dataset.rombStackPane="";
      pane.onload=()=>openRow(row);
      pane.src="romb-2.html?player=stack&v=604";
      tile.append(pane,mark);
      row.remove=removeButton(tile,row);
      stack.append(tile);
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
        remember(old.settings,current.settings);
        if (all) {
          applyToRows(old,current);
          renderTools();
        } else if (rows.length<2 && (!editing || !rows.length)) {
          const index=live;
          live=rows.length+1;
          add(old,index);
          layout();
        } else renderTools();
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
        live=0;editing=all=false;rows.length=0;
        stack.replaceChildren();
        layout();
      }
    };
    label();
    return {sync,changed,camera,get active(){return rows.length>0;},
      waiting:()=>rows.some(r=>!r.error && (!r.player || r.player.state.busy || r.player.state.target!=null))};
  }
  return {draggable,mount};
})();
