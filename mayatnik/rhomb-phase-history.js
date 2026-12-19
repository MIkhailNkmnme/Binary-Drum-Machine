// Rolling view of real Pendulum frames. Only rows in the viewport own pixel buffers.
window.RhombPhaseHistory = (() => {
  "use strict";

  function path(id, factor) {
    if (factor === 1) return "Ориг.";
    const x = id % factor, y = Math.floor(id / factor), parts = [];
    for (let bit = 1; bit < factor; bit *= 2)
      parts.push(1 + Number(!!(x & bit)) + 2*Number(!!(y & bit)));
    return parts.join("·");
  }

  function mount({menu, before, enter, change, seek, maxFrame}) {
    const button = document.createElement("button");
    button.type = "button";
    button.id = "romb-history-toggle";
    button.className = "gz-hx";
    button.title = "Лента фаз текущего и предыдущих кадров";
    button.setAttribute("aria-label", button.title);
    button.setAttribute("aria-controls","romb-phase-history");
    button.innerHTML = '<span class="gz-ic" aria-hidden="true">☷</span><span class="gz-nm">Лента</span>';
    menu.after(button);
    const root = document.createElement("div");
    root.id = "romb-phase-history";
    root.hidden = true;
    root.setAttribute("role","region");
    root.setAttribute("aria-label","Лента фаз по кадрам");
    root.innerHTML = `
      <div class="ph-bar">
        <button type="button" class="gz-hx" data-ph="close" title="Закрыть ленту и вернуться к раскладке фаз" aria-label="Закрыть ленту"><span class="gz-nm">× Лента</span></button>
        <div class="gz-hx gz-pair gz-split romb-pattern-pair">
          <button type="button" class="gz-half gz-h0" data-ph="one" title="Текущий кадр и один предыдущий"><span class="gz-nm">−1</span></button>
          <button type="button" class="gz-half gz-h1" data-ph="two" title="Текущий кадр и два предыдущих"><span class="gz-nm">−2</span></button>
        </div>
        <label class="gz-hx romb-phase-input" title="Число предыдущих кадров без текущего">
          <span class="gz-nm">Назад</span><input type="number" min="1" step="1" required aria-label="Число предыдущих кадров">
        </label>
        <button type="button" class="gz-hx" data-ph="all" title="Все кадры с первого до текущего. Повторное нажатие вернёт последние N."><span class="gz-nm">Все с 1</span></button>
        <button type="button" class="gz-hx" data-ph="end" title="Перейти к текущему кадру и следовать за плеером"><span class="gz-nm">↓ Кадр</span></button>
        <button type="button" class="gz-hx" data-ph="auto" title="Собирать фазы в каждой строке, накладывая только одинаковые биты на границе"><span class="gz-nm">Автосборка</span></button>
        <div class="ph-levels" role="group" aria-label="Число фаз для сборки"></div>
        <output></output>
      </div>
      <div class="ph-scroll" tabindex="0" role="region" aria-label="Кадры сверху вниз, фазы слева направо">
        <div class="ph-sheet"><div class="ph-head"><span>Кадр</span></div></div>
      </div>
      <div class="ph-foot"><span></span><div class="ph-jumps" role="group" aria-label="Перейти к столбцам уровня"></div><span></span></div>`;
    before.before(root);
    const find = sel => root.querySelector(sel), action = name => find('[data-ph="'+name+'"]');
    const view = find(".ph-scroll"), sheet = find(".ph-sheet"), head = find(".ph-head");
    const number = find("input"), status = find("output"), info = find(".ph-foot span"), hint = find(".ph-foot span:last-child");
    number.max = maxFrame;
    const jumps=find(".ph-jumps");
    const rows = new Map();
    const labelWidth = 76, headerHeight = 34;
    let enabled=false, all=false, back=2, scale=1, scene, shape, columns, rowHeight, first, last;
    let ticket=0, reader, follow=true, topScale=1, drawQueued=0, error="";
    let assembly=false, fitLevel=2;
    // Keep one source level per assembly. The original and its other samplings
    // remain separate, so no bit is fed into the same assembly twice.
    const fitter=window.RhombPhaseFit();
    const shortcut=button.cloneNode(true);
    shortcut.id="romb-history-assemble";
    shortcut.title="Автосборка фаз каждого кадра в ленте с первого кадра";
    shortcut.setAttribute("aria-label",shortcut.title);
    shortcut.querySelector(".gz-nm").textContent="Автосборка";
    button.after(shortcut);
    function toggleAssembly(fromMenu) {
      if (fromMenu && (!enabled || !assembly)) {
        all=true;
        follow=true;
      }
      if (!enabled) {
        assembly=true;
        select(true);
      } else {
        assembly=!assembly;
        sync();
        change();
      }
    }
    shortcut.onclick=()=>toggleAssembly(true);
    action("auto").onclick=()=>toggleAssembly(false);
    const sizes=find(".ph-levels");
    for (const level of [2,4,8]) {
      const choice=document.createElement("button");
      choice.type="button";
      choice.className="gz-hx";
      choice.dataset.fitLevel=level;
      choice.title="Собрать "+level*level+" фаз каждого кадра";
      choice.innerHTML='<span class="gz-nm">'+level*level+'</span>';
      choice.onclick=()=>{fitLevel=level; sync(); change();};
      sizes.append(choice);
    }
    const dialog=document.createElement("dialog");
    dialog.id="romb-fit-details";
    dialog.innerHTML=`<header><b></b><button type="button" class="gz-hx" data-mark aria-pressed="false"><span class="gz-nm">Стыки</span></button>
      <button type="button" class="gz-hx" data-close><span class="gz-nm">Закрыть</span></button></header>
      <div><canvas></canvas></div><p></p>`;
    document.body.append(dialog);
    dialog.querySelector("[data-close]").onclick=()=>dialog.close();
    dialog.onclose=()=>{ dialog.querySelector("[data-mark]").onclick=null; };
    function pixels(result,canvas,colors,mark) {
      canvas.width=result.w;
      canvas.height=result.h;
      const image=new ImageData(result.w,result.h);
      const words=new Uint32Array(image.data.buffer);
      for (let i=0;i<words.length;i++) {
        const v=result.bits[i];
        if (v) words[i]=mark && (v&4) ? (v===6 ? 0xff60d3ff : 0xffe1d254) :
          result.zeroInk?.[i] || colors[(v&3)-1];
      }
      canvas.getContext("2d").putImageData(image,0,0);
    }
    function inspect(result,colors,title,detail) {
      const mark=dialog.querySelector("[data-mark]"), canvas=dialog.querySelector("canvas");
      dialog.querySelector("b").textContent=title;
      dialog.querySelector("p").textContent=detail+" · Стыки 0/0 бирюзовые, 1/1 золотые.";
      const zoom=Math.max(1,Math.min(8,Math.floor(Math.min((innerWidth-60)/result.w,(innerHeight-154)/result.h))));
      canvas.style.width=result.w*zoom+"px";
      canvas.style.height=result.h*zoom+"px";
      function show(on) {
        pixels(result,canvas,colors,on);
        mark.setAttribute("aria-pressed",String(on));
      }
      mark.onclick=()=>show(mark.getAttribute("aria-pressed")!=="true");
      show(true);
      dialog.showModal();
    }
    function assemble(row,c) {
      const block=document.createElement("div");
      block.className="ph-assembly";
      block.style.left=c.left+"px";
      block.style.width=c.stride+"px";
      row.tiles.set(c,block);
      row.node.append(block);
      if (scene.windowed) {
        block.textContent="Нужно полное поле";
        return;
      }
      const f=c.factor,count=f*f,order=scene.order(f);
      const tiles=Array.from({length:count},(_,index)=>{
        const id=order.at(index);
        return {id,dx:id%f,dy:Math.floor(id/f),pitch:c.pitch,factor:f,words:new Uint32Array(c.pitch*c.h)};
      });
      const colors=scene.paint(tiles);
      block.textContent="Сборка…";
      const sources=tiles.map(({id,width,height,pitch,freeCells})=>({id,width,height,pitch,freeCells}));
      fitter.start(block,sources,({result,error})=>{
        if (!result) {block.textContent=error || "Нет битов";return;}
        const {w,h,places,zeros,ones,skips}=result;
        if (scene.gray) {
          // Preserve the freshest zero at a shared position, in source cells.
          const ink=result.zeroInk=new Uint32Array(w*h);
          for (const place of places) {
            const tile=tiles.find(t=>t.id===place.id);
            for (let y=0;y<tile.height;y++) for (let x=0;x<tile.width;x++) {
              const src=y*tile.pitch+x;
              if ((tile.freeCells[src]&15)!==1) continue;
              const dst=(place.y+y)*w+place.x+x;
              ink[dst]=Math.max(ink[dst],tile.words[src]);
            }
          }
        }
        const title="Кадр "+row.frame+" · "+places.length+" из "+count+" фаз";
        const detail="Общих клеток "+(zeros+ones)+" · 0/0 — "+zeros+" · 1/1 — "+ones+
          " · Без стыка добавлено "+skips+" · "+w+" × "+h;
        const preview=document.createElement("button"), canvas=document.createElement("canvas");
        preview.type="button";
        preview.title=title+". "+detail+". Открыть стыки";
        preview.setAttribute("aria-label",preview.title);
        preview.onclick=()=>inspect(result,colors,title,detail);
        pixels(result,canvas,colors,false);
        const k=Math.min(scale/scene.ratio,(c.stride-8)/w,(rowHeight-26)/h);
        canvas.style.width=w*k+"px";
        canvas.style.height=h*k+"px";
        const label=document.createElement("span");
        label.textContent=places.length+"/"+count+" · "+(zeros+ones)+" общ."+(skips ? " · "+skips+" отд." : "");
        preview.append(canvas,label);
        block.replaceChildren(preview);
      });
    }
    function remove(row) {
      for (const [key,node] of row.tiles) if (key.fit) fitter.cancel(node);
      row.node.remove();
    }
    function sync() {
      shortcut.setAttribute("aria-pressed",String(assembly && enabled));
      action("auto").setAttribute("aria-pressed",String(assembly));
      sizes.hidden=!assembly;
      for (const item of sizes.children)
        item.setAttribute("aria-pressed",String(+item.dataset.fitLevel===fitLevel));
      button.setAttribute("aria-pressed",String(enabled));
      action("one").setAttribute("aria-pressed",String(!all && back===1));
      action("two").setAttribute("aria-pressed",String(!all && back===2));
      action("all").setAttribute("aria-pressed",String(all));
      number.value=back;
    }
    function discard() {
      cancelAnimationFrame(ticket);
      ticket=0;
      reader=null;
      error="";
      fitter.clear();
      for (const r of rows.values()) r.node.remove();
      rows.clear();
    }
    function hide() {
      if (!root.hidden) {
        if (dialog.open) dialog.close();
        root.hidden=true;
        discard();
        scene=shape=null;
        follow=true;
      }
    }
    function select(value) {
      enabled=value;
      if (enabled) enter();
      else hide();
      sync();
      change();
    }
    function range(value) {
      if (value) back=value;
      all=!value;
      follow=true;
      sync();
      change();
    }
    button.onclick=()=>select(!enabled);
    action("close").onclick=()=>select(false);
    action("one").onclick=()=>range(1);
    action("two").onclick=()=>range(2);
    action("all").onclick=()=>range(all ? back : 0);
    number.onchange=()=>{
      if (number.validity.valid) range(number.valueAsNumber);
      else number.value=back;
    };
    number.onkeydown=e=>{
      if (e.key==="Enter") { e.preventDefault(); number.blur(); }
    };
    function zoom(direction) {
      const next=direction ? Math.min(8,Math.max(1,scale+direction)) : 1;
      if (next===scale) return false;
      scale=next;
      change();
      return true;
    }
    view.addEventListener("wheel", e=>{
      if (!e.ctrlKey) return;
      e.preventDefault();
      e.stopPropagation();
      zoom(-Math.sign(e.deltaY));
    }, {passive:false});
    function layout(fitWidth) {
      const {width,height,factors,order,ratio}=scene;
      const pixel=scale/ratio;
      columns=[];
      jumps.replaceChildren();
      let left=labelWidth, tallest=0;
      head.replaceChildren(head.firstElementChild);
      if (assembly) {
        const f=fitLevel,pitch=Math.ceil(width/f),h=Math.ceil(height/f);
        const stride=fitWidth;
        tallest=Math.max(112,Math.min(450,Math.ceil(height*pixel)+20));
        const caption=document.createElement("span");
        caption.textContent="Сборка · "+(f*f);
        caption.title="Фазы "+(f*f)+" · нажмите на сборку, чтобы увидеть общие биты";
        caption.style.left=left+"px";
        caption.style.width=stride+"px";
        head.append(caption);
        columns.push({fit:true,left,factor:f,pitch,h,stride});
        left+=stride;
        const home=document.createElement("button");
        home.type="button";
        home.className="gz-hx";
        home.title="К столбцу автосборки";
        home.innerHTML='<span class="gz-nm">Сборка</span>';
        home.onclick=()=>{view.scrollLeft=0;};
        jumps.append(home);
      }
      for (const factor of factors) {
        const pitch=Math.ceil(width/factor), h=Math.ceil(height/factor);
        const stride=Math.max(24+12*Math.log2(factor),Math.ceil(pitch*pixel)+8);
        tallest=Math.max(tallest,Math.ceil(h*pixel));
        const sequence=order(factor);
        const jump=document.createElement("button"), start=left-labelWidth;
        jump.type="button";
        jump.className="gz-hx";
        jump.title=factor===1 ? "К столбцу оригинала" : "К столбцам 1/"+factor;
        jump.innerHTML='<span class="gz-nm">'+(factor===1 ? "Ориг." : "1/"+factor)+'</span>';
        jump.onclick=()=>{view.scrollLeft=start;};
        jumps.append(jump);
        for (let slot=0;slot<factor*factor;slot++) {
          const id=sequence.at(slot), name=path(id,factor);
          const caption=document.createElement("span");
          caption.textContent=name;
          caption.title=factor===1 ? "Оригинал" : "Фаза "+name+" · 1/"+factor+" · X "+id%factor+" Y "+Math.floor(id/factor);
          caption.style.left=left+"px";
          caption.style.width=stride+"px";
          caption.dataset.factor=factor;
          head.append(caption);
          columns.push({factor,id,left,stride,pitch,h,name});
          left+=stride;
        }
      }
      sheet.style.width=left+"px";
      rowHeight=Math.max(38,tallest+10);
      sheet.style.setProperty("--ph-height",rowHeight+"px");
    }
    function makeRow(frame) {
      const node=document.createElement("div");
      node.className="ph-row";
      node.dataset.frame=frame;
      const link=document.createElement("button");
      link.type="button";
      link.textContent=frame;
      link.title="Открыть кадр "+frame+" в плеере";
      link.onclick=()=>{ follow=true; seek(frame); };
      node.append(link);
      const after=rows.get(frame+1);
      if (after) after.node.before(node);
      else sheet.append(node);
      return {node,link,frame,tiles:new Map()};
    }
    function draw(row, missing) {
      const assemblyColumn=missing.find(c=>c.fit);
      if (assemblyColumn) assemble(row,assemblyColumn);
      const tiles=missing.filter(c=>!c.fit).map(c=>{
        const {factor,id,pitch,h}=c;
        const image=new ImageData(pitch,h);
        return {dx:id%factor,dy:Math.floor(id/factor),factor,image,words:new Uint32Array(image.data.buffer),column:c};
      });
      if (tiles.length) scene.paint(tiles);
      for (const tile of tiles) {
        const c=tile.column;
        const canvas=document.createElement("canvas");
        canvas.width=tile.width;
        canvas.height=tile.height;
        if (canvas.width && canvas.height) canvas.getContext("2d").putImageData(tile.image,0,0);
        canvas.style.width=canvas.width*scale/scene.ratio+"px";
        canvas.style.height=canvas.height*scale/scene.ratio+"px";
        canvas.style.left=c.left+c.stride/2+"px";
        canvas.title="Кадр "+row.frame+" · "+(c.factor===1 ? "Оригинал" : "Фаза "+c.name);
        canvas.dataset.factor=c.factor;
        canvas.dataset.phase=c.id;
        row.tiles.set(c,canvas);
        row.node.append(canvas);
      }
      row.link.textContent=row.frame;
    }
    function render() {
      ticket=0;
      if (!scene || root.hidden || error) return;
      const top=view.scrollTop*topScale;
      const start=first+Math.floor(top/rowHeight);
      const end=Math.min(last,first+Math.ceil((top+view.clientHeight-headerHeight)/rowHeight)-1);
      const left=view.scrollLeft+labelWidth, right=view.scrollLeft+view.clientWidth;
      const visible=columns.filter(c=>c.left+c.stride>left && c.left<right);
      for (const [n,row] of rows) {
        if (n<start || n>end) {remove(row);rows.delete(n);}
      }
      const work=[];
      for (let n=start;n<=end;n++) {
        let row=rows.get(n);
        if (!row) { row=makeRow(n); rows.set(n,row); }
        row.node.style.top=(headerHeight+(n-first)*rowHeight+view.scrollTop-top)+"px";
        row.node.toggleAttribute("data-current",n===last);
        for (const [key,canvas] of row.tiles) {
          if (!visible.includes(key)) {if (key.fit) fitter.cancel(canvas);canvas.remove();row.tiles.delete(key);}
        }
        const missing=visible.filter(c=>!row.tiles.has(c));
        if (missing.length) {
          if (n===last) draw(row,missing);
          else work.push({row,missing});
        }
      }
      const until=performance.now()+9;
      for (const {row,missing} of work) {
        if (!reader || reader.at()>row.frame) reader=scene.reader(row.frame);
        if (!reader.read(row.frame,until,()=>draw(row,missing))) break;
        if (performance.now()>=until) break;
      }
      if (work.some(({row,missing})=>!row.tiles.has(missing[0]))) {
        hint.textContent="Рассчитываются предыдущие кадры…";
        ticket=requestAnimationFrame(run);
      } else {
        reader=null;
        hint.textContent=last<2 ? "История начнётся со второго кадра" : "Номер строки открывает кадр";
      }
    }
    function run() {
      try { render(); }
      catch (e) {
        reader=null;
        error=e.message;
        hint.textContent="Ошибка ленты · "+error;
        console.error(e);
      }
    }
    // Mouse drag pans both axes. Touch and trackpads keep native scrolling.
    let drag;
    view.addEventListener("pointerdown",e=>{
      if (e.pointerType!=="mouse" || e.button || e.target.closest("button")) return;
      const box=view.getBoundingClientRect();
      if (e.clientX-box.left>=view.clientWidth || e.clientY-box.top>=view.clientHeight) return;
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:view.scrollLeft,top:view.scrollTop};
      view.setPointerCapture(e.pointerId);
      view.toggleAttribute("data-dragging",true);
    });
    view.addEventListener("pointermove",e=>{
      if (drag?.id!==e.pointerId) return;
      view.scrollTo(drag.left+drag.x-e.clientX,drag.top+drag.y-e.clientY);
    });
    view.addEventListener("lostpointercapture",()=>{drag=null;view.removeAttribute("data-dragging");});
    function queue() {
      if (!ticket && scene) ticket=requestAnimationFrame(run);
    }
    view.onscroll=()=>{
      follow=view.scrollTop+view.clientHeight>=view.scrollHeight-2 ||
        (rowHeight>view.clientHeight-headerHeight && view.scrollTop*topScale>=(last-first)*rowHeight);
      queue();
    };
    action("end").onclick=()=>{
      follow=true;
      const available=view.clientHeight-headerHeight;
      view.scrollTop=rowHeight<=available ? view.scrollHeight : ((last-first)*rowHeight+(rowHeight-available)/2)/topScale;
      queue();
    };
    const resize=new ResizeObserver(()=>{if (scene && !drawQueued) drawQueued=requestAnimationFrame(()=>{
      drawQueued=0;
      if (scene) update(scene);
    });});
    resize.observe(view);
    // On narrow screens the menu occupies a variable number of lines above the field.
    resize.observe(menu.closest("#romb-controls") || menu);

    function update(value) {
      root.hidden=false;
      const top = Math.max(0,root.getBoundingClientRect().top)+"px";
      if (root.style.getPropertyValue("--ph-offset")!==top) root.style.setProperty("--ph-offset",top);
      const fitWidth=assembly ? Math.max(136,Math.min(640,view.clientWidth-labelWidth,
        Math.max(168,Math.ceil(value.width*scale/value.ratio)+8))) : 0;
      const key=[value.width,value.height,value.ratio,value.factors.join(),value.orderKey,scale,fitWidth,fitLevel].join("/");
      const rebuild=key!==shape;
      const keepFrame=rebuild && !follow && scene && first+Math.floor(view.scrollTop*topScale/rowHeight);
      if (rebuild || value.paintKey!==scene?.paintKey || value.frame<last) discard();
      const previousFrame=scene?.frame;
      scene=value;
      if (rebuild) {
        shape=key;
        layout(fitWidth);
        view.scrollLeft=0;
        follow=!keepFrame;
      }
      last=value.frame;
      first=last===0 ? 0 : all ? 1 : Math.max(1,last-back);
      const body=(last-first+1)*rowHeight, available=Math.max(1,view.clientHeight-headerHeight);
      // Keep even a million-frame run within browser scroll limits.
      const scrollHeight=Math.min(8000000,body);
      topScale=body<=scrollHeight ? 1 : (body-available)/(scrollHeight-available);
      sheet.style.height=headerHeight+scrollHeight+"px";
      status.textContent="Кадры "+(first===last ? last : first+" – "+last);
      info.textContent="Столбцов "+columns.length+" · "+(value.windowed ? "окно " : "")+value.width+" × "+value.height+" · "+scale+"/1";
      if (keepFrame) view.scrollTop=(keepFrame-first)*rowHeight/topScale;
      else if (follow && rowHeight<=available) view.scrollTop=view.scrollHeight;
      else if (follow && (rebuild || value.frame!==previousFrame))
        view.scrollTop=((last-first)*rowHeight+(rowHeight-available)/2)/topScale;
      cancelAnimationFrame(ticket);
      run();
    }
    sync();
    return {update,hide,zoom,
      reset(){ discard();scene=null;follow=true; },
      get enabled(){return enabled;}, get scale(){return scale;},
      available(yes){button.hidden=shortcut.hidden=!yes; if(!yes)hide();},
      exit(){enabled=false;hide();sync();},
      capture(){return {enabled,all,back,scale,assembly,fitLevel};},
      restore(v){
        hide();
        enabled=v?.enabled===true;
        assembly=v?.assembly===true;
        fitLevel=[2,4,8].includes(v?.fitLevel)?v.fitLevel:2;
        all=v?.all===true;
        back=Number.isSafeInteger(v?.back) && v.back>0 && v.back<=maxFrame ? v.back : 2;
        scale=Number.isInteger(v?.scale) && v.scale>0 && v.scale<=8 ? v.scale : 1;
        sync();
      }};
  }
  return {mount};
})();
