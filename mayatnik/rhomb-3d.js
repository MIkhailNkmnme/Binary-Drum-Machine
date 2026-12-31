/* Текущее поле Ромба‑2. Обмен с окном рельефа только внутри страницы. */
(() => {
  "use strict";
  // Повторяем проходы Аниматрицы над частной копией выбранного источника.
  function waveSource({at, wave, inkLab, replay}) {
    const settings=wave.captureReadyState(), index=settings.controlSource ?? 0;
    const original=wave.displayBlocks[index].source, run=replay();
    const base=settings.sources[index].frame, byPass=settings.controlSource===null;
    let item,pass=-1,cursor=-1;
    function advance() {
      const rewind=pass<0, up=!rewind && settings.direction==="up", loop=settings.wrapRows && pass>0;
      const {W,val,relief}=item.source, prior=val.slice();
      const paint=inkLab?.active && !inkLab.levels &&
        inkLab.waveStep(item,item.source,rewind,pass+1,up,loop,index);
      for (let c=0;c<val.length;c++) {
        const i=up ? val.length-1-c : c;
        if (rewind) {
          if (settings.mode==="pure" && val[i]===0) val[i]=1;
          if (paint) paint(i,-1,-1,val[i]);
          continue;
        }
        const j=i+(up?W:-W);
        const input=j>=0 && j<val.length ? val[j] : loop ? prior[(j+val.length)%val.length] : -1;
        const bit=window.MayatnikRhombAnimatrix.nextValue(input,prior[i],settings.rule);
        val[i]=paint ? paint(i,input,prior[i],bit) : bit;
        if (input===1) relief[i]++;
      }
      pass++;
    }
    return {
      get frame(){return cursor},
      seek(target,budget) {
        const start=byPass?base:target, goal=byPass?target:settings.pass, end=performance.now()+budget;
        if (start!==run.frame || pass>goal) {item=null;pass=-1;cursor=-1}
        if (run.seek(start,budget)!==start) return -1;
        if (!item) {
          const seed=run.read(false);
          const {W,H,val,ink}=seed;
          item={seed:{...seed,ink:seed.paint},source:{W,H,val:val.slice(),relief:ink.slice()}};
        }
        while (pass<goal) {
          advance();
          if (performance.now()>=end && pass!==goal) return -1;
        }
        cursor=target;
        return cursor;
      },
      read(){
        const {W,H,val,relief}=item.source;
        if (cursor===at && W===original.W && H===original.H)
          return {W,H,val:original.val,ink:inkLab?.levels && original.ink || relief};
        return {W,H,val,ink:relief};
      }
    };
  }
  function open(button,config) {
    const {n,at,limit,fold,wave,inkLab,replay}=config;
    const source=wave?waveSource(config):replay();
    const dialog=document.createElement("dialog"), viewer=document.createElement("iframe");
    const close=document.createElement("button");
    dialog.id="romb-relief";
    dialog.setAttribute("aria-label","Объёмное построение Ромба‑2");
    viewer.title="Маятник 3D";
    close.className="gz-hx";close.type="button";
    close.innerHTML="<span>← Ромб‑2</span>";
    close.onclick=()=>dialog.close();
    viewer.rhombView={
      n,at,first:0,last:Math.max(1,limit,at),fold,
      name:wave?"Аниматрица · "+((wave.sourceControl??0)+1):"Исходное поле",
      colors:inkLab?.capture().colors ?? {},
      xorRun(){
        const copy=wave?waveSource(config):replay();
        return {seek:(target,budget)=>copy.seek(target,budget),read:()=>copy.read(false)};
      },
      get frame(){return source.frame},
      seek:(target,budget)=>source.seek(target,budget),
      read:mode=>source.read(mode==="fold"),
      ready(){close.remove();viewer.focus()},
      close(){dialog.close()}
    };
    viewer.src="../issledovanie/pendulum-812/3d.html?from=romb&v=1260";
    dialog.addEventListener("close",()=>{
      dialog.remove();
      delete viewer.rhombView;
      button.setAttribute("aria-expanded","false");
      button.focus({preventScroll:true});
      config.close();
    },{once:true});
    dialog.append(viewer,close);
    document.body.append(dialog);
    button.setAttribute("aria-expanded","true");
    dialog.showModal();
  }
  // The parent owns the clock and the field. Only the renderer lives in the
  // frame, isolated from the main page's styles and pointer handlers.
  function mount({stage,buttons,read,transport,openViewer,report,growth,bindField}) {
    let panel,viewer,refresh,closeColor;
    const root=stage.closest("#rhomb-pendulum"),board=stage.closest("#romb-board");
    function syncZen(){
      const page=viewer.contentDocument.documentElement;
      const controls=root.classList.contains("romb-zen-controls");
      page.classList.toggle("field-only",root.classList.contains("romb-zen")&&!controls);
      const bottom=controls&&board.hasAttribute("data-zen-field")
        ? getComputedStyle(board).getPropertyValue("--romb-bottom-space") : "0px";
      page.style.setProperty("--player-space",bottom);
    }
    const layout=new MutationObserver(syncZen);
    const view=new URLSearchParams(location.search).get("view3d");
    let requested=view==="1"||view==="xor";
    function state(active){
      const label=active?"2D":"3D";
      stage.toggleAttribute("data-live-3d",active);
      for(const button of buttons){
        const title=active?"Вернуть плоское поле Маятника":"Показать Маятник в 3D прямо на поле";
        button.setAttribute("aria-pressed",String(active));
        button.setAttribute("aria-label",label+" · "+title);
        button.title=title;
        (button.querySelector(".gz-nm")||button).textContent=label;
      }
    }
    function close(){
      if(!panel)return;
      layout.disconnect();
      closeColor?.();
      closeColor=null;
      refresh=null;
      growth(0);
      panel.remove();
      panel=viewer=null;
      state(false);
    }
    function toggle(folded){
      const startRows=requested&&view==="xor";
      requested=false;
      if(panel){close();return}
      const data=read(folded);
      if(!data){report("Дождитесь готового кадра Маятника.");return}
      panel=document.createElement("div");
      panel.id="romb-live-3d";
      const frame=viewer=document.createElement("iframe");
      frame.title="Маятник · рабочее поле 3D";
      frame.rhombView={
        inline:true,startRows,first:0,last:Math.max(1,data.at),...data,
        frontRays:startRows&&new URLSearchParams(location.search).get("ray")==="0",
        rayDots:startRows&&new URLSearchParams(location.search).get("dots")==="1",
        checkerParts:startRows?Number(new URLSearchParams(location.search).get("parts")):0,
        showPositions:startRows?new URLSearchParams(location.search).get("show"):null,
        wholeChecker:startRows?new URLSearchParams(location.search).get("whole"):null,
        pauseRows(){
          if(frame===viewer&&stage.hasAttribute("data-xor-rows")&&
            document.getElementById("romb-play")?.getAttribute("aria-pressed")==="true")transport("Space");
        },
        get frame(){return this.at},
        read(){return this.field},
        seek(){return this.at},
        ready(render,handleKey,zoom){
          if(frame!==viewer)return;
          Object.assign(frame.rhombView,{handleKey,zoom});
          closeColor=bindField(frame.contentDocument);
          layout.observe(root,{attributes:true,attributeFilter:["class"]});
          layout.observe(board,{attributes:true,attributeFilter:["style","data-zen-field"]});
          syncZen();
          refresh=render;
          state(true);
          update();
        },
        transport,close,growth,
        changeMode(){stage.dispatchEvent(new Event("romb-3d-mode",{bubbles:true}))},
        openViewer(){openViewer(buttons[0])}
      };
      frame.onload=()=>{
        if(frame===viewer&&!refresh){
          close();report("Не удалось открыть поле 3D. Обновите страницу.");
        }
      };
      frame.src="../issledovanie/pendulum-812/3d.html?from=romb&inline=1&v=1297";
      panel.append(frame);
      stage.append(panel);
      const rect=stage.getBoundingClientRect();
      if(rect.top>0||rect.bottom<innerHeight-42)stage.scrollIntoView({block:"start"});
    }
    function update(folded){
      if(requested&&read(folded)){toggle(folded);return}
      if(!refresh)return;
      const next=read(folded);
      if(!next)return;
      Object.assign(viewer.rhombView,next);
      refresh();
    }
    buttons.forEach(button=>button.addEventListener("click",()=>toggle()));
    state(false);
    return {update,close,zoom:factor=>viewer?.rhombView.zoom?.(factor),handleKey:event=>viewer?.rhombView.handleKey?.(event)};
  }
  window.RhombRelief={open,mount};
})();
