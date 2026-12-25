(() => {
  "use strict";

  // The same sample can occur several times. Only the placement belongs to a layer.
  const limit=32, cellBudget=16*1024*1024;
  function index(layer,x,y) {
    const {w,h}=layer.sample;
    x-=layer.x;
    y-=layer.y;
    if (x<0 || x>=w || y<0 || y>=h) return -1;
    return (layer.flipY ? h-1-y : y)*w+(layer.flipX ? w-1-x : x);
  }

  function nearestOne(layer,x,y,radius) {
    const {w,h,bits}=layer.sample;
    let best=null, distance=radius*radius;
    const left=Math.max(layer.x,x-radius), right=Math.min(layer.x+w-1,x+radius);
    const top=Math.max(layer.y,y-radius), bottom=Math.min(layer.y+h-1,y+radius);
    for (let j=top;j<=bottom;j++) for (let i=left;i<=right;i++) {
      const d=(i-x)**2+(j-y)**2;
      if (d>distance || bits[index(layer,i,j)]!==1) continue;
      best={x:i,y:j,d};
      if (!d) return best;
      distance=d;
    }
    return best;
  }

  function snap(layers,layer,anchor,radius) {
    const x=layer.x+anchor.x, y=layer.y+anchor.y;
    let best=null;
    for (const other of layers) {
      if (other===layer) continue;
      const hit=nearestOne(other,x,y,radius);
      if (hit && (!best || hit.d<best.d)) best=hit;
      if (best?.d===0) break;
    }
    if (best) {
      layer.x+=best.x-x;
      layer.y+=best.y-y;
    }
    return best;
  }

  function bounds(layers) {
    const x=Math.min(...layers.map(l=>l.x)), y=Math.min(...layers.map(l=>l.y));
    return {x,y,w:Math.max(...layers.map(l=>l.x+l.sample.w))-x,
      h:Math.max(...layers.map(l=>l.y+l.sample.h))-y};
  }

  // Combine operands at the same cell, even when zoomed out. The temporary raster
  // is clipped to the viewport and sampled more sparsely only for very large spans.
  function compose(layers,xor,box,buffer) {
    const {x,y,w,h}=box;
    const stride=Math.max(1,Math.ceil(Math.sqrt(w*h/4194304)),Math.ceil(Math.max(w,h)/8192));
    const width=Math.ceil(w/stride), height=Math.ceil(h/stride);
    if (buffer.width!==width || buffer.height!==height) {
      buffer.width=width;
      buffer.height=height;
    }
    const ctx=buffer.getContext("2d");
    const image=ctx.createImageData(width,height), words=new Uint32Array(image.data.buffer);
    const ones=new Uint8Array(words.length);
    for (const layer of layers) {
      const sample=layer.sample;
      const left=Math.max(0,Math.ceil((layer.x-x)/stride));
      const top=Math.max(0,Math.ceil((layer.y-y)/stride));
      const right=Math.min(width,Math.ceil((layer.x+sample.w-x)/stride));
      const bottom=Math.min(height,Math.ceil((layer.y+sample.h-y)/stride));
      if (left>=right) continue;
      for (let j=top;j<bottom;j++) {
        let src=index(layer,x+left*stride,y+j*stride);
        const step=layer.flipX ? -stride : stride;
        for (let i=left,k=j*width+left;i<right;i++,k++,src+=step) {
          const bit=sample.bits[src];
          if (bit<0 || (!bit && ones[k])) continue;
          if (bit && ones[k] && xor) {
            words[k]=sample.zero;
            ones[k]=0;
          } else {
            words[k]=sample.rgba[src];
            ones[k]=bit;
          }
        }
      }
    }
    ctx.putImageData(image,0,0);
    return stride;
  }

  function mount({root,board,toggle,position,step,maxFrame,begin,stop}) {
    const dock=document.createElement("div"), canvas=document.createElement("canvas");
    const buffer=document.createElement("canvas"), ctx=canvas.getContext("2d");
    dock.id="romb-frame-mix";
    canvas.id="romb-frame-preview";
    canvas.setAttribute("aria-label","Сборка кадров. Тяните слой мышью, колесо меняет масштаб");
    dock.hidden=canvas.hidden=true;
    toggle.setAttribute("aria-controls",dock.id);
    toggle.setAttribute("aria-expanded","false");
    function button(id,label,title=label) {
      return '<button class="gz-hx" type="button" data-act="'+id+'" title="'+title+'" aria-label="'+title+'"><span class="gz-nm">'+label+'</span></button>';
    }
    function number(id,label,value) {
      return '<label class="gz-hx"><span class="gz-nm">'+label+'</span><input type="number" step="1" value="'+value+'" aria-label="'+label+'" data-num="'+id+'"></label>';
    }
    dock.innerHTML=`
      <div class="romb-control-group" role="group" data-romb-group="frame-mix" aria-label="Сборка кадров">
        <span class="romb-group-title">Кадры</span>
        <div class="fm-body">
          ${button("auto","От текущего","Ряд от текущего кадра")}
          <div data-range>
            ${number("count","Кадров",3)}
            ${number("step","Интервал",1)}
          </div>
          ${button("manual","Вручную","Ввести номера в нужном порядке")}
          <div data-manual hidden>
            <textarea rows="3" aria-label="Номера кадров через пробел или запятую" placeholder="8460 8470 8480"></textarea>
            ${button("add","+ Текущий","Добавить текущий кадр в конец списка")}
          </div>
          <output aria-live="polite"></output>
          ${button("build","Собрать")}
          ${button("cancel","Отменить","Прервать расчёт")}
          <div data-tools hidden>
            ${button("source","К полю","Вернуться к исходному полю")}
            ${button("preview","К сборке","Показать последнюю сборку")}
            <div data-editor>
              ${button("row","В ряд","Лента слева направо")}
              ${button("column","В столбец","Лента сверху вниз")}
              ${button("overlay","Наложить","Совместить центры кадров")}
              ${button("xor","XOR","Исключающее ИЛИ вместо обычного ИЛИ")}
              <select aria-label="Выбранный слой"></select>
              ${button("flipX","↔ Отразить","Отразить слева направо")}
              ${button("flipY","↕ Отразить","Отразить сверху вниз")}
              ${button("turn","Повернуть 180°","Повернуть слой на 180 градусов")}
              ${button("magnet","Магнит","Совмещать ближайшие единичные биты. Alt временно отключает магнит")}
              ${number("x","X",0)}
              ${number("y","Y",0)}
              ${button("fit","Вместить","Показать все кадры целиком")}
            </div>
          </div>
          ${button("close","Закрыть","Скрыть сборку и группу")}
        </div>
      </div>`;
    root.append(canvas,dock);
    const get=q=>dock.querySelector(q), act=id=>get('[data-act="'+id+'"]');
    const num=id=>get('[data-num="'+id+'"]');
    const group=dock.firstElementChild, list=get("textarea"), select=get("select"), message=get("output");
    num("count").min=1;
    num("count").max=limit;
    window.MayatnikRhombGroups.mount([group],"romb-frame-mix-group",{tabGrid:true,flowTabs:true,reorderTabs:false});
    const placement=window.MayatnikRhombZenLayout.mountFloating(board,dock,get(".zgh-head"),
      "romb-position-frame-mix",null,{surface:group,ignore:".zgh-pin,.romb-group-panel"});
    new ResizeObserver(()=>{if (!dock.hidden) placement.update();}).observe(dock);

    let layers=[], selected=0, layout="row", manual=false, magnet=true, xor=false;
    let job=null, current=null, drag=null, marker=null, customStep=false;
    let zoom=1, ox=0, oy=0, scheduled=false;
    const pressed=(id,on)=>act(id).setAttribute("aria-pressed",String(on));
    function sequence() {
      const count=num("count").valueAsNumber, interval=num("step").valueAsNumber;
      let frames;
      if (manual) {
        const values=list.value.trim().split(/[\s,;]+/);
        if (values.some(v=>!/^\d+$/.test(v))) throw Error("Введите номера кадров");
        frames=values.map(Number);
      } else {
        if (!Number.isInteger(count) || count<1 || count>limit) throw Error("От 1 до "+limit+" кадров");
        if (!Number.isSafeInteger(interval)) throw Error("Нужен целый интервал");
        frames=Array.from({length:count},(_,i)=>position()+i*interval);
      }
      if (frames.length>limit) throw Error("До "+limit+" кадров");
      if (frames.some(n=>!Number.isSafeInteger(n) || n<0 || n>maxFrame)) throw Error("Кадры от 0 до "+maxFrame);
      return frames;
    }
    function describe() {
      if (job) return;
      try {
        const frames=sequence();
        message.textContent=frames.length>4 ? frames[0]+" … "+frames.at(-1)+" × "+frames.length : frames.join(" · ");
        message.title=frames.join(", ");
      } catch (e) {message.textContent=e.message;message.title="";}
    }
    function coordinates() {
      const layer=layers[selected];
      num("x").value=layer.x;
      num("y").value=layer.y;
      pressed("flipX",layer.flipX);
      pressed("flipY",layer.flipY);
      for (const id of ["row","column","overlay"]) pressed(id,layout===id);
    }
    function update() {
      pressed("manual",manual);
      pressed("auto",!manual);
      pressed("magnet",magnet);
      pressed("xor",xor);
      get("[data-range]").hidden=manual;
      get("[data-manual]").hidden=!manual;
      act("build").hidden=!!job;
      act("cancel").hidden=!job;
      get("[data-tools]").hidden=!layers.length || !!job;
      act("source").hidden=get("[data-editor]").hidden=canvas.hidden;
      act("preview").hidden=!canvas.hidden;
      for (const el of dock.querySelectorAll("input,textarea,[data-act=auto],[data-act=manual],[data-act=add]")) el.disabled=!!job;
      if (layers.length) {
        select.selectedIndex=selected;
        coordinates();
      }
      describe();
    }
    function draw() {
      scheduled=false;
      if (canvas.hidden || !layers.length) return;
      const width=canvas.clientWidth, height=canvas.clientHeight;
      if (!width || !height) return;
      if (canvas.width!==width || canvas.height!==height) {
        canvas.width=width;
        canvas.height=height;
      }
      ctx.clearRect(0,0,width,height);
      ctx.imageSmoothingEnabled=false;
      const b=bounds(layers);
      const x=Math.max(b.x,Math.floor(-ox/zoom)), y=Math.max(b.y,Math.floor(-oy/zoom));
      const w=Math.min(b.x+b.w,Math.ceil((width-ox)/zoom))-x;
      const h=Math.min(b.y+b.h,Math.ceil((height-oy)/zoom))-y;
      if (w>0 && h>0) {
        const stride=compose(layers,xor,{x,y,w,h},buffer);
        ctx.drawImage(buffer,ox+x*zoom,oy+y*zoom,buffer.width*zoom*stride,buffer.height*zoom*stride);
      }
      const layer=layers[selected];
      ctx.strokeStyle="#ffd166";
      ctx.strokeRect(Math.round(ox+layer.x*zoom)-.5,Math.round(oy+layer.y*zoom)-.5,
        Math.round(layer.sample.w*zoom)+1,Math.round(layer.sample.h*zoom)+1);
      if (marker) {
        ctx.strokeStyle="#62ffde";
        ctx.beginPath();
        ctx.arc(ox+(marker.x+.5)*zoom,oy+(marker.y+.5)*zoom,Math.max(5,zoom*.7),0,Math.PI*2);
        ctx.stroke();
      }
    }
    function redraw() {
      if (scheduled) return;
      scheduled=true;
      requestAnimationFrame(draw);
    }
    function fit() {
      if (canvas.hidden || !layers.length) return;
      const b=bounds(layers), w=canvas.clientWidth, h=canvas.clientHeight;
      const panel=dock.getBoundingClientRect();
      const left=panel.left<w/2 && panel.right<w*.55 ? panel.right : 0;
      const right=panel.left>w/2 ? panel.left : w;
      const scale=Math.min((right-left-20)/b.w,(h-20)/b.h,32);
      zoom=scale>=1 ? Math.floor(scale) : Math.max(.00001,scale);
      ox=Math.round((left+right-b.w*zoom)/2-b.x*zoom);
      oy=Math.round((h-b.h*zoom)/2-b.y*zoom);
      redraw();
    }
    function arrange(mode) {
      layout=mode;
      let x=0,y=0;
      for (const {sample} of layers) {
        if (mode!=="row") x=Math.max(x,sample.w);
        if (mode!=="column") y=Math.max(y,sample.h);
      }
      for (const layer of layers) {
        layer.x=mode==="row" ? x : Math.floor((x-layer.sample.w)/2);
        layer.y=mode==="column" ? y : Math.floor((y-layer.sample.h)/2);
        if (mode==="row") x+=layer.sample.w;
        if (mode==="column") y+=layer.sample.h;
      }
      coordinates();
      fit();
    }
    function preview(show) {
      if (show) stop();
      current=position();
      canvas.hidden=!show;
      root.classList.toggle("romb-mixing-frames",show);
      drag=marker=null;
      update();
      if (show) fit();
    }
    function open(show) {
      dock.hidden=!show;
      toggle.setAttribute("aria-expanded",String(show));
      if (!show) {
        job=null;
        preview(false);
        return;
      }
      if (!customStep) num("step").value=step();
      current=position();
      update();
      placement.update();
    }
    async function build() {
      const token={};
      try {
        const frames=sequence(), targets=[...new Set(frames)].sort((a,b)=>a-b);
        const reader=begin(targets[0]), samples=new Map();
        job=token;
        preview(false);
        let cells=0;
        for (const target of targets) {
          let reached;
          do {
            message.textContent="Расчёт "+(samples.size+1)+"/"+targets.length+" · "+(reached ?? target);
            await new Promise(requestAnimationFrame);
            if (job!==token) return;
            reached=reader.seek(target);
          } while (reached<target);
          if (reached!==target) throw Error("Кадр недоступен");
          const sample=reader.read(cellBudget-cells);
          cells+=sample.bits.length;
          samples.set(target,sample);
        }
        layers=frames.map(n=>({sample:samples.get(n),x:0,y:0,flipX:false,flipY:false}));
        select.replaceChildren(...frames.map((n,i)=>new Option((i+1)+" · "+n,i)));
        selected=0;
        job=null;
        preview(true);
        arrange(layout || "row");
      } catch (e) {
        job=null;
        update();
        message.textContent=e.message;
      }
    }
    function action(id) {
      const layer=layers[selected];
      switch (id) {
        case "close": return open(false);
        case "auto": manual=false; break;
        case "manual": manual=true; break;
        case "add": list.value=(list.value.trim()+" "+position()).trim(); break;
        case "build": return build();
        case "cancel": job=null; break;
        case "source": return preview(false);
        case "preview": return preview(true);
        case "row": case "column": case "overlay": return arrange(id);
        case "fit": return fit();
        case "xor": xor=!xor; break;
        case "magnet": magnet=!magnet; break;
        case "flipX": layer.flipX=!layer.flipX; break;
        case "flipY": layer.flipY=!layer.flipY; break;
        case "turn": layer.flipX=!layer.flipX; layer.flipY=!layer.flipY; break;
      }
      update();
      redraw();
    }
    toggle.addEventListener("click",()=>open(dock.hidden));
    dock.addEventListener("click",e=>{
      const button=e.target.closest("[data-act]");
      if (button) action(button.dataset.act);
    });
    dock.addEventListener("input",e=>{
      if (e.target===num("step")) customStep=true;
      describe();
    });
    select.addEventListener("change",()=>{
      selected=select.selectedIndex;
      coordinates();
      redraw();
    });
    for (const axis of ["x","y"]) num(axis).addEventListener("change",()=>{
      const layer=layers[selected], value=num(axis).valueAsNumber;
      if (Number.isInteger(value) && Math.abs(value)<=1000000) {
        layer[axis]=value;
        layout=null;
      }
      coordinates();
      redraw();
    });
    function point(e) {
      const r=canvas.getBoundingClientRect();
      return {x:e.clientX-r.left,y:e.clientY-r.top};
    }
    canvas.addEventListener("wheel",e=>{
      if (e.ctrlKey || drag) return;
      e.preventDefault();
      e.stopPropagation();
      const p=point(e), next=Math.max(.00001,Math.min(64,zoom*(e.deltaY<0 ? 1.25 : .8)));
      ox=p.x-(p.x-ox)*next/zoom;
      oy=p.y-(p.y-oy)*next/zoom;
      zoom=next;
      redraw();
    },{passive:false});
    canvas.addEventListener("pointerdown",e=>{
      if (drag || e.button>1) return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      const p=point(e), x=Math.floor((p.x-ox)/zoom), y=Math.floor((p.y-oy)/zoom);
      let hit=selected;
      if (index(layers[hit],x,y)<0) hit=layers.findLastIndex(l=>index(l,x,y)>=0);
      drag={id:e.pointerId,p,ox,oy};
      if (hit<0 || e.shiftKey || e.button===1) return;
      selected=hit;
      const layer=layers[hit];
      const bit=magnet && (nearestOne(layer,x,y,12) ||
        nearestOne(layer,x,y,Math.max(layer.sample.w,layer.sample.h)*2));
      const anchor=bit && {x:bit.x-layer.x,y:bit.y-layer.y};
      Object.assign(drag,{layer,x:layer.x,y:layer.y,anchor});
      select.selectedIndex=hit;
      coordinates();
      redraw();
    });
    canvas.addEventListener("pointermove",e=>{
      if (!drag || e.pointerId!==drag.id) return;
      const p=point(e), dx=p.x-drag.p.x, dy=p.y-drag.p.y;
      const {layer,anchor}=drag;
      if (!layer) {
        ox=drag.ox+dx;
        oy=drag.oy+dy;
        return redraw();
      }
      layer.x=drag.x+Math.round(dx/zoom);
      layer.y=drag.y+Math.round(dy/zoom);
      marker=magnet && !e.altKey && anchor && snap(layers,layer,anchor,Math.min(24,Math.floor(7/zoom)));
      layout=null;
      coordinates();
      redraw();
    });
    canvas.addEventListener("lostpointercapture",e=>{
      if (e.pointerId===drag?.id) {
        drag=marker=null;
        redraw();
      }
    });
    window.addEventListener("keydown",e=>{
      if (dock.hidden || e.key!=="Escape" || document.querySelector("dialog[open]")) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (job) action("cancel");
      else if (!canvas.hidden) preview(false);
      else open(false);
    },true);
    window.addEventListener("resize",()=>{
      if (dock.hidden) return;
      placement.update();
      fit();
    });
    return {
      clear() {
        layers=[];
        select.replaceChildren();
        list.value="";
        customStep=manual=false;
        layout="row";
        buffer.width=canvas.width=1;
        open(false);
      },
      sync(frame,moving) {
        if (dock.hidden || job) return;
        if (!canvas.hidden && (moving || frame!==current)) preview(false);
        if (current!==frame) {
          current=frame;
          if (!manual) describe();
        }
      }
    };
  }
  window.RhombFrameMix={mount};
})();
