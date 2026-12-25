// Shared by the regular level strip and its focused player.
(() => {
  "use strict";
  const dedicated=new URLSearchParams(location.search).get("player")==="ranks";
  if ((parent!==window && !dedicated) ||
      !document.documentElement.classList.contains("romb-draft-two")) return;
  const el=(tag,props={})=>Object.assign(document.createElement(tag),props);
  const pressed=(node,on)=>node.setAttribute("aria-pressed",String(!!on));
  const button=(text,label,click)=>{
    const b=el("button",{type:"button",className:"rank-mix gz-hx",textContent:text,onclick:click});
    b.setAttribute("aria-label",label);
    return b;
  };
  const layers=[];
  let motionStep=0;
  let controls,engine,source,scratch,tape,xor=false,armed=false,solo=false,opening=false;
  const prefKey="zerk.ranks."+ (dedicated?"player":"main");
  let prefs={};
  try {prefs=JSON.parse(localStorage.getItem(prefKey)) || {};} catch {}
  function savePrefs(){
    try {localStorage.setItem(prefKey,JSON.stringify({speed:speed.valueAsNumber,direction,fixed:controls.lock.getAttribute("aria-pressed")==="true"}));} catch {}
  }
  let pin,xorButton,at,note,rail,layerBar,openButton;
  const wrap=(n,size)=>((n%size)+size)%size;
  const directions=[[1,0,"→"],[0,1,"↓"],[-1,0,"←"],[0,-1,"↑"]];
  let moving,layerChoice,direction=0,speed,scrollButton,home,dx=0,dy=0,raf=0,last=0,fraction=0;
  const layerName=p=>(p.side?"н":"ч")+p.depth+(p.frame==null?"":" · "+p.frame);
  function stopScroll(){
    cancelAnimationFrame(raf);
    raf=0;
    pressed(scrollButton,false);
  }
  function center(){
    stopScroll();
    tape?.center();
    dx=dy=fraction=0;
    home.textContent="В центр";
  }
  function tick(now){
    if (!engine.visible() || (!moving && !tape.active) || !source) return stopScroll();
    const rate=Math.min(512,Math.max(1,speed.valueAsNumber || 1));
    fraction+=Math.min(250,now-last)*rate/1000;
    last=now;
    const cells=Math.floor(fraction);
    if (cells>0) {
      motionStep++;
      fraction-=cells;
      const [x,y]=directions[direction];
      if (tape.active) {
        if (!tape.canMove) return stopScroll();
        home.textContent=tape.advance(cells*x,cells*y)+" ↺";
      } else {
        dx=(dx+cells*x)%source.field.W;
        dy=(dy+cells*y)%source.field.H;
        home.textContent=dx+" · "+dy+" ↺";
      }
      engine.redraw();
    }
    raf=requestAnimationFrame(tick);
  }
  function chooseLayer(p){
    if (!tape?.active) center();
    moving=p;
    layerChoice.textContent=p ? "Слой "+layerName(p) : "Выбрать слой";
  }
  function available(o){
    const list=[];
    for (const side of [1,0]) {
      const mask=o.rankMix.masks[side];
      for(let i=0;i<32;i++) if ((mask>>>i)&1) list.push({side,depth:i+1});
    }
    return list.concat(layers);
  }
  function same(a,b){
    return !!a && !!b && a.side===b.side && a.depth===b.depth && a.frame===b.frame;
  }
  function mountScroll(){
    const row=el("div",{className:"rank-commands"});
    layerChoice=button("Выбрать слой","Следующий слой для прокрутки",()=>{
      selectMix();
      const list=available(controls.options());
      if (!list.length) return say("Выберите миниатюру");
      chooseLayer(list[(list.findIndex(p=>same(moving,p))+1)%list.length]);
      engine.redraw();
    });
    const arrowText=()=>["Направо","Вниз","Налево","Вверх"][direction]+" "+directions[direction][2];
    if (Number.isInteger(prefs.direction) && directions[prefs.direction]) direction=prefs.direction;
    const arrow=button(arrowText(),"Сменить направление сдвига",()=>{
      direction=(direction+1)%4;
      arrow.textContent=arrowText();savePrefs();
    });
    speed=el("input",{type:"number",value:12,min:1,max:512,step:1,inputMode:"numeric"});
    speed.setAttribute("aria-label","Скорость сдвига в клетках в секунду");
    if (prefs.speed>=1 && prefs.speed<=512) speed.value=prefs.speed;
    speed.onchange=()=>{speed.value=Math.min(512,Math.max(1,Math.round(speed.valueAsNumber || 1)));savePrefs();};
    speed.onkeydown=e=>{e.stopPropagation();if(e.key==="Enter")speed.blur();};
    const rate=el("label",{className:"rank-mix gz-hx"});
    rate.append(speed," кл/с");
    scrollButton=button("Прокрутка","Начать или остановить сдвиг выбранного слоя",()=>{
      if (raf) return stopScroll();
      if (!engine.visible() || !source || source.busy) return say("Дождитесь кадра на поле");
      selectMix();
      const list=available(controls.options());
      if (tape.active && !tape.canMove) return say("Добавьте движущуюся часть");
      if (!tape.active && !list.length) return say("Выберите миниатюру");
      if (!tape.active && !list.some(p=>same(p,moving))) chooseLayer(list[0]);
      engine.stop();disarm();
      last=performance.now();
      pressed(scrollButton,true);
      raf=requestAnimationFrame(tick);
    });
    pressed(scrollButton,false);
    home=button("В центр","Остановить прокрутку и обнулить сдвиг",()=>{center();engine.redraw();});
    row.append(layerChoice,scrollButton,arrow,rate,home);
    rail.append(row);
  }
  function say(text) {note.textContent=text;}
  function disarm(){
    armed=false;
    pressed(pin,false);
    say("");
  }
  function chips(){
    layerBar.replaceChildren();
    layers.forEach((p,i)=>{
      const name=layerName(p);
      layerBar.append(button(name+" ×","Убрать слой "+name,()=>{
        layers.splice(i,1);
        chips();
        engine.redraw();
      }));
    });
    layerBar.hidden=!layers.length;
  }
  function selectMix(){
    const o=controls.options();
    if (o.mixing) return;
    const masks=[0,0],part=o.parityOnly;
    if (part) masks[part.side]=(1<<(part.depth-1))>>>0;
    controls.setMix(masks,true);
  }
  function mount(api){
    controls=api;
    if (typeof prefs.fixed==="boolean") pressed(api.lock,prefs.fixed);
    api.lock.addEventListener("click",savePrefs);
    const {levelRail,tools}=api;
    rail=levelRail;
    xorButton=button("XOR","Сложить биты выбранных разрядов по XOR",()=>{
      xor=!xor;
      pressed(xorButton,xor);
      if (xor) selectMix();
      engine.redraw();
    });
    pressed(xorButton,false);
    tools.append(xorButton);
    const actions=el("div",{className:"rank-commands"});
    at=el("input",{type:"number",min:0,step:1,inputMode:"numeric",value:0});
    at.setAttribute("aria-label","Перейти к кадру");
    at.onfocus=()=>{engine.stop();engine.redraw();at.select();};
    at.onchange=()=>{
      if (at.value!=="" && at.checkValidity()) {
        disarm();
        engine.seek(at.valueAsNumber);
      } else at.value=source?.frame || 0;
    };
    at.onkeydown=e=>{e.stopPropagation();if(e.key==="Enter") at.blur();};
    const field=el("label",{className:"rank-mix gz-hx",textContent:"кадр "});
    field.append(at);
    pin=button("Закрепить","Закрепить один разряд на текущем кадре",()=>{
      if (armed) return disarm();
      if (!engine.visible() || !source || source.busy) return say("Дождитесь кадра на поле");
      engine.stop();stopScroll();
      if (solo) toggleGallery();
      armed=true;
      pressed(pin,true);
      say("Выберите миниатюру для кадра "+source.frame);
    });
    pressed(pin,false);
    openButton=button("Открыть","Открыть ссылку или заготовку Ромба-2",openScene);
    actions.append(button("Обычное поле","Выйти из разрядов в обычное поле Ромба-2 на текущем кадре",leave));
    actions.append(dedicated ? openButton : api.openRanks,field,pin,button("Сброс","Убрать закреплённые слои и вернуть первый нечётный разряд",()=>{
      disarm();
      tape.clear();layers.length=0;chips();chooseLayer(null);
      xor=false;pressed(xorButton,false);
      controls.setMix([0,1],true);
      engine.redraw();
    }));
    note=el("output",{className:"rank-note"});
    note.setAttribute("aria-live","polite");
    layerBar=el("div",{className:"rank-pins",hidden:true});
    rail.append(actions);
    mountScroll();
    tape=window.RhombRankTape.create({rail,button,pressed,say,resetMotion:center,
      read:()=>({source,part:moving}),redraw:()=>engine?.redraw(),stop:stopScroll,
      prepare(){
        if (!engine.visible() || !source || source.busy) {say("Дождитесь кадра на поле");return false;}
        engine.stop();stopScroll();disarm();selectMix();
        const list=available(controls.options());
        if (!list.length) {say("Выберите миниатюру");return false;}
        if (!list.some(p=>same(p,moving))) chooseLayer(list[0]);
        return true;
      }
    });
    rail.append(layerBar,note);
  }
  function leave(){
    stopScroll();
    tape?.cancel();
    disarm();
    solo=false;
    document.documentElement.classList.remove("romb-rank-player","rank-palette-hidden");
    engine.plain();
  }
  function toggleGallery(){
    solo=!solo;
    controls.refresh();
    document.getElementById("romb-parity-launcher")?.setAttribute("aria-pressed",String(!solo));
  }
  function openScene(){
    engine.stop();stopScroll();
    disarm();
    const dialog=el("dialog",{className:"rank-open"});
    const form=el("form",{method:"dialog"});
    const combo=el("select");
    combo.setAttribute("aria-label","Заготовки Ромба-2");
    combo.append(new Option("Заготовки Ромба-2",""));
    combo.append(new Option("Скейтборды · кадр 8460","skate-8460"));
    for(const {id,name} of engine.presets) combo.append(new Option(name,id));
    const url=el("textarea",{rows:3,placeholder:"Вставьте ссылку из Ромба-2"});
    url.setAttribute("aria-label",url.placeholder);
    const feedback=el("output");
    const go=button("Открыть","Открыть выбранную сцену",()=>{
      const hash=url.value.trim().match(/#(?:romb=[A-Za-z0-9_-]+|preset=[A-Za-z0-9_-]+)/)?.[0] ||
        (combo.value && "#preset="+combo.value);
      if (!hash) {feedback.textContent="Нужна ссылка или заготовка";return;}
      const dest=new URL("razryady.html",location.href);
      dest.hash=hash;
      if (parent===window || window.frameElement?.id!=="rankStage") location.assign(dest);
      else if (parent.location.hash===hash) parent.location.reload();
      else parent.location.assign(dest);
    });
    const original=button("В Ромб-2 ↗","Открыть обычное поле с этим кадром в новой вкладке",()=>{
      try { window.open("romb-2.html"+engine.link(),"_blank","noopener"); }
      catch(e){ feedback.textContent=e.message; }
    });
    const row=el("div",{className:"rank-commands"});
    row.append(go,original,button("Закрыть","Закрыть выбор сцены",()=>dialog.close()));
    form.append(combo,url,row,feedback);
    dialog.append(form);
    document.getElementById("rhomb-pendulum").append(dialog);
    dialog.onclose=()=>dialog.remove();
    dialog.showModal();
  }
  function take(part){
    if (!armed) return false;
    if (!part || !source || source.busy) {say("Выберите нечётный или чётный разряд");return true;}
    const {depth,side}=part;
    const {field:f,frame,ox,oy}=source;
    const {W,H}=f;
    if (layers.some(p=>p.depth===depth && p.side===side && p.frame===frame)) {
      say("Этот слой уже закреплён");
      return true;
    }
    // Keep native cell data, so changing a palette recolours a held layer too.
    let left=W,top=H,right=-1,bottom=-1;
    for (let k=0;k<f.val.length;k++) {
      if (f.val[k]<0 || ((f.ink[k]>>>(depth-1))&1)!==side) continue;
      const x=k%W,y=Math.floor(k/W);
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
    if (right<0) {say("На этом кадре разряд пуст");return true;}
    const w=right-left+1,h=bottom-top+1;
    if (layers.reduce((n,p)=>n+p.val.length,w*h)>32000000) {
      say("Для нового слоя удалите один из закреплённых");return true;
    }
    const val=new Int8Array(w*h).fill(-1),ink=new Uint32Array(w*h),flags=new Uint8Array(w*h);
    for (let y=0;y<h;y++) for (let x=0,k=(y+top)*W+left,j=y*w;x<w;x++,k++,j++){
      if (f.val[k]<0 || ((f.ink[k]>>>(depth-1))&1)!==side) continue;
      val[j]=f.val[k];ink[j]=f.ink[k];flags[j]=f.inkInput?.[k] || 0;
    }
    layers.push({val,ink,flags,depth,side,frame,w,h,x:left-ox,y:top-oy});
    // Replace only this moving layer. All other selections still follow the player.
    selectMix();
    const masks=controls.options().rankMix.masks.slice();
    masks[side]=(masks[side]&~(1<<(depth-1)))>>>0;
    controls.setMix(masks,true);
    chips();disarm();engine.redraw();
    return true;
  }
  function odd(x){
    x^=x>>>16;x^=x>>>8;x^=x>>>4;
    return (0x6996>>>(x&15))&1;
  }
  function compose(f,frame,ox,oy,target){
    if (!controls || !engine) return f;
    if (armed && source?.frame!==frame) disarm();
    source={field:f,frame,ox,oy,busy:target!=null && target!==frame};
    if (!source.busy) opening=false;
    if (document.activeElement!==at && at.value!==String(frame)) at.value=frame;
    const o=controls.options();
    if (o.monochrome || o.queueLevel!=null || !o.mixing) {
      if (raf) stopScroll();
      return f;
    }
    if (!moving || (moving.frame==null ? !(o.rankMix.masks[moving.side] & (1<<(moving.depth-1))) : !layers.includes(moving))) {
      const first=available(o)[0];
      if (first || moving) chooseLayer(first);
    }
    const shift=moving && (dx || dy);
    if (!layers.length && !xor && !shift) return f;
    const {W,H}=f;
    if (scratch?.val.length!==f.val.length) scratch={
      val:new Int8Array(f.val.length),ink:new Uint32Array(f.val.length),inkInput:new Uint32Array(f.val.length)
    };
    const {val,ink,inkInput}=scratch;
    const masks=o.rankMix.masks.slice();
    const live=shift && moving.frame==null;
    if (live) masks[moving.side]&=~(1<<(moving.depth-1));
    const [even,uneven]=masks;
    for(let k=0;k<val.length;k++){
      const level=f.ink[k], hits=(level&uneven)|(~level&even);
      if (!hits || f.val[k]<0) {val[k]=-1;continue;}
      // OR takes a live cell once. XOR cancels an even number of copies.
      const cancel=xor && !odd(hits);
      val[k]=cancel?0:f.val[k];
      ink[k]=cancel?0:level;
      inkInput[k]=cancel?0:f.inkInput?.[k] || 0;
    }
    const passes=live ? [...layers,{...moving,val:f.val,ink:f.ink,flags:f.inkInput,x:-ox,y:-oy,w:W,h:H}] : layers;
    for (const p of passes){
      const sx=p.x+ox,sy=p.y+oy,scroll=shift && same(p,moving);
      const x0=Math.max(0,-sx),x1=Math.min(p.w,W-sx);
      for(let y=Math.max(0,-sy);y<Math.min(p.h,H-sy);y++){
        const row=(scroll ? wrap(y+sy+dy,H) : y+sy)*W;
        for(let x=x0,j=y*p.w+x;x<x1;x++,j++){
          const bit=p.val[j];
          if (bit<0 || (p.frame==null && ((p.ink[j]>>>(p.depth-1))&1)!==p.side)) continue;
          const k=row+(scroll ? wrap(x+sx+dx,W) : x+sx);
          if (val[k]>=0 && xor) {
            val[k]^=bit;
            // XOR acts on bits. Level and age belong to the visible bit.
            if (bit) {ink[k]=val[k]?p.ink[j]:0;inkInput[k]=val[k]?p.flags?.[j] || 0:0;}
          } else if (val[k]<0 || bit>val[k]) {
            val[k]=bit;ink[k]=p.ink[j];inkInput[k]=p.flags?.[j] || 0;
          }
        }
      }
    }
    return {...f,...scratch,rankComposite:true};
  }
  function error(text){
    const message=el("div",{className:"rank-error",textContent:String(text)});
    message.append(el("a",{href:"razryady.html",target:"_top",textContent:"Открыть пример"}));
    document.getElementById("rhomb-pendulum").append(message);
  }
  window.RhombRanks={dedicated,mount,compose,take,toggleGallery,error,leave,
    get focused(){return dedicated && document.documentElement.classList.contains("romb-rank-player");},
    get pinning(){return armed;},
    cancelPin:disarm,
    progress(frame){
      if (at && document.activeElement!==at) at.value=frame;
      // A shared scene can paint a single seed row before reaching its
      // requested frame. Lock the grid at that frame, not at the seed.
      if (opening) controls?.resetGeometry();
      if (source) source.busy=true;
    },
    paintTape(camera,ctx,colour){tape?.paint(camera,ctx,colour,xor);},
    tapeBit:(u,v)=>tape?.bitAt(u,v),
    get motionStep(){return motionStep;},
    clearScene(){
      source=scratch=null;
      if (!controls) return;
      opening=true;
      controls.resetGeometry();
      tape.clear();layers.length=0;chips();disarm();chooseLayer(null);
      xor=false;pressed(xorButton,false);
    },
    get fixed(){return controls?.lock.getAttribute("aria-pressed")==="true";},
    get solo(){return solo;},
    get tapeActive(){return !!tape?.active;},
    connect(api){
      if (!controls) return;
      engine=api;
      api.sound?.bindStrip(rail,button);
      at.max=api.maxFrame;
      document.addEventListener("keydown",e=>{if(e.key==="Escape" && armed) disarm();});
    }
  };
})();
