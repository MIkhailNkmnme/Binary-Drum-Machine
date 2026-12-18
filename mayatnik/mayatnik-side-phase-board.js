/* СтороныЧерёд. A separate, pannable surface for the marked passes. */
(() => {
  "use strict";
  const storage="zerkalius.side.phaseBoard.v1";
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  const colors=["#6ff0df","#ffc67a","#b3a3ff","#ff93bb"];
  function parse(text,max,capacity) {
    const values=new Set();
    const list=text.trim().replace(/\s*[-–—…]\s*/g,"-").split(/[\s,;]+/).filter(Boolean);
    for (const item of list) {
      if (!/^\d+(-\d+)?$/.test(item)) throw Error("Укажите номера и диапазоны, например 1, 3, 7–11.");
      const [a,b=a]=item.split("-").map(Number);
      if (Math.max(a,b)>max) throw Error("Доступны кадры от 0 до "+max+".");
      for(let i=Math.min(a,b);i<=Math.max(a,b);i++){
        values.add(i);
        if(values.size>capacity)throw Error("Для этого размера выберите не больше "+capacity+" кадров за раз.");
      }
    }
    return [...values].sort((a,b)=>a-b);
  }
  function ranges(numbers) {
    const parts=[];
    for (let i=0;i<numbers.length;i++) {
      let end=i;
      while (numbers[end+1]===numbers[end]+1) end++;
      parts.push(numbers[i]+(end>i?"–"+numbers[end]:""));
      i=end;
    }
    return parts.join(", ");
  }
  function mount(api) {
    const modal=document.createElement("dialog");
    modal.id="romb-marked-phases";
    modal.setAttribute("aria-label","Фазы отмеченных кадров");
    modal.innerHTML=`
      <header><strong>СтороныЧерёд <span>· Фазы кадров</span></strong><output id="sp-status" role="status"></output><div id="sp-exit"></div></header>
      <div class="sp-tools" id="sp-frames">
        <label>Кадры <input type="text" id="sp-input" autocomplete="off" spellcheck="false" placeholder="1, 3, 7–11"></label>
      </div>
      <div class="sp-tools" id="sp-edit">
        <label>Двигать <select id="sp-scope"><option value="tile">Фазу</option><option value="rhomb">Ромб</option><option value="frame">Кадр</option></select></label>
        <label>Найти <select id="sp-focus" aria-label="Показать один кадр крупно"><option value="">Все</option></select></label>
      </div>
      <div class="sp-stage"><canvas tabindex="0" aria-label="Перетащите фазу или перемещайте её стрелками. Колесо меняет масштаб."></canvas></div>
      <footer><output id="sp-info"></output><span>Рамка — выделить · Ctrl — добавить или убрать · Alt — сдвиг поля · Колесо — масштаб</span></footer>`;
    document.body.append(modal);
    const get=id=>modal.querySelector("#sp-"+id);
    const input=get("input"),status=get("status"),info=get("info"),focus=get("focus"),scope=get("scope");
    const canvas=modal.querySelector("canvas"),ctx=canvas.getContext("2d");
    const stage=canvas.parentElement;
    let prefs={};
    try { prefs=JSON.parse(localStorage.getItem(storage))||{}; } catch {}
    let marked=Array.isArray(prefs.frames)?prefs.frames.filter(n=>Number.isSafeInteger(n)&&n>=0):[];
    let factor=prefs.factor===4?4:2, saved=prefs.layout||{};
    let tiles=[],groups=[],selection=null,hover=null,task=null,drag=null,pinch=null,raf=0;
    let W=0,H=0,ratio=1,scale=1,x0=0,y0=0,layoutKey="";
    const pointers=new Map(),undo=[],redo=[],picked=new Set();
    if(["frame","rhomb","tile"].includes(prefs.scope))scope.value=prefs.scope;
    scope.onchange=()=>save();
    const counts=api.mark.querySelector(".gz-ic")||api.mark.appendChild(document.createElement("span"));
    function save() {
      counts.textContent=marked.length?String(marked.length):"";
      api.open.title="Показать фазы отмеченных кадров"+(marked.length?" · "+ranges(marked):"");
      try {localStorage.setItem(storage,JSON.stringify({frames:marked,factor,scope:scope.value,layout:saved}));} catch {}
    }
    function button(parent,label,title,action) {
      const node=document.createElement("button"),face=document.createElement("span");
      node.type="button";node.className="gz-hx";node.title=title;
      node.setAttribute("aria-label",title);face.className="gz-nm";face.dataset.userLabel="";
      face.textContent=window.HubButtonText?.shortCaption(label)??label;
      node.append(face);node.addEventListener("click",action);get(parent).append(node);return node;
    }
    function say(text,error=false){status.textContent=text;status.toggleAttribute("data-error",error);}
    function cancel(){if(task)task.cancelled=true;task=null;}
    function addCurrent(inBoard){
      if(!inBoard)api.pause();
      try{
        const values=inBoard?parse(input.value,api.limit(),api.capacity()):marked;
        marked=[...new Set([...values,api.current()])].sort((a,b)=>a-b);
        input.value=ranges(marked);
        save();
        if(inBoard)build(factor);
      }catch(e){say(e.message,true);}
    }
    button("exit","Закрыть ×","Вернуться к исходной сборке",()=>modal.close());
    const add=button("frames","+ Кадр","Добавить текущий кадр",()=>addCurrent(true));
    button("frames","0–32","Выбрать кадры с 0 по 32",()=>{input.value="0–32";build(factor);});
    button("frames","Очистить","Снять все отметки",()=>{
      cancel();marked=[];tiles=[];groups=[];selection=hover=drag=null;picked.clear();undo.length=redo.length=0;
      input.value="";focus.options.length=1;save();say("Введите номера кадров.");draw();input.focus();
    });
    const four=button("frames","4 фазы","Показать все отмеченные кадры с 4 фазами на ромб",()=>build(2));
    const sixteen=button("frames","16 фаз","Показать все отмеченные кадры с 16 фазами на ромб",()=>build(4));
    button("frames","Показать","Разложить фазы отмеченных кадров на одном поле",()=>build(factor));
    button("edit","Всё поле","Уместить все фазы в окне",()=>{focus.value="";fit(tiles);});
    button("edit","Масштаб 1:1","Одна клетка на физический пиксель",()=>zoom(1/ratio,W/2,H/2));
    button("edit","↻ 90°","Повернуть выделение по часовой стрелке",()=>modify(3));
    button("edit","↔ Зеркало","Отразить выделение слева направо",()=>modify(1));
    const back=button("edit","↶ Отмена","Отменить перемещение или поворот",()=>travel(undo,redo));
    const forward=button("edit","↷ Повтор","Повторить изменение",()=>travel(redo,undo));
    button("edit","Разложить","Вернуть фазы на исходные места",()=>{
      if(!tiles.length)return;
      remember(tiles);
      for(const t of tiles)Object.assign(t,{x:t.homeX,y:t.homeY,turn:0,flip:false});
      persist();focus.value="";fit(tiles);
    });
    function sync(){
      four.setAttribute("aria-pressed",String(factor===2));
      sixteen.setAttribute("aria-pressed",String(factor===4));
      back.disabled=!undo.length;forward.disabled=!redo.length;
    }
    function persist(){
      if(!tiles.length)return;
      const edits=saved[factor]?.key===layoutKey?{...saved[factor].edits}:{};
      for(const t of tiles){
        if(t.x!==t.homeX||t.y!==t.homeY||t.turn||t.flip)
          edits[t.key]=[t.x-t.homeX,t.y-t.homeY,t.turn,Number(t.flip)];
        else delete edits[t.key];
      }
      saved[factor]={key:layoutKey,edits};
      save();sync();
    }
    function coords(t){return {t,x:t.x,y:t.y,turn:t.turn,flip:t.flip};}
    function remember(list){
      undo.push(list.map(coords));if(undo.length>60)undo.shift();
      redo.length=0;sync();
    }
    function travel(from,to){
      if(!from.length||drag)return;
      const step=from.pop();to.push(step.map(({t})=>coords(t)));
      for(const {t,x,y,turn,flip} of step)Object.assign(t,{x,y,turn,flip});
      persist();draw();
    }
    function modify(mask){
      if(!selection||drag)return;
      const list=picked.size ? [...picked] : [selection];
      const boxes=list.map(t=>{
        const [w,h]=dimensions(t);
        return [t.x,t.y,t.x+w,t.y+h];
      });
      const origins=window.MayatnikRhombFreePhases.groupOrigins(boxes,mask);
      remember(list);
      list.forEach((t,i)=>{
        [t.x,t.y]=origins[i];
        if(mask===3)t.turn=(t.turn+1)%4;
        else {
          // Painting applies a local flip before the screen rotation.
          t.turn=(4-t.turn)%4;
          t.flip=!t.flip;
        }
      });
      persist();draw();canvas.focus();
    }
    async function build(nextFactor){
      cancel();endDrag();pinch=null;pointers.clear();
      let ids;
      try {
        ids=parse(input.value,api.limit(),api.capacity());
        if(!ids.length)throw Error("Укажите кадры или нажмите «+ Кадр».");
      }catch(e){say(e.message,true);return;}
      const job=task={cancelled:false},parts=[];
      const f=nextFactor;
      say("Подготовка · "+ids.length+" кадр.");
      try {
        await api.collect(ids,f,job,({frame,index,tiles:images,width,height})=>{
          const atlas=document.createElement("canvas");
          atlas.width=f*width;atlas.height=f*height;
          const g=atlas.getContext("2d");
          const samples=images.map(({words,dx,dy},i)=>{
            const sx=i%f*width, sy=Math.floor(i/f)*height;
            g.putImageData(new ImageData(new Uint8ClampedArray(words.buffer),width,height),sx,sy);
            return {dx,dy,sx,sy};
          });
          parts.push({frame,index,atlas,samples,width,height});
          if(!index)say("Расчёт · кадр "+frame+" из "+ids.at(-1));
        });
        if(job.cancelled)return;
        endDrag();marked=ids;factor=f;input.value=ranges(ids);tiles=[];groups=[];selection=hover=null;picked.clear();
        undo.length=redo.length=0;focus.options.length=1;
        const sw=Math.max(...parts.map(p=>p.width)),sh=Math.max(...parts.map(p=>p.height));
        const cell=Math.max(sw,sh), gap=Math.max(2,Math.round(cell*.12)), band=Math.max(6,Math.ceil(cell*.52));
        const rw=f*(sw+gap)+band, rh=f*(sh+gap)+band;
        const columns=Math.max(1,Math.min(ids.length,Math.round(Math.sqrt(ids.length*W/Math.max(H,1)*rh/rw))));
        const rows=new Map(ids.map((id,i)=>[id,i]));
        layoutKey=[sw,sh].join("/");
        const existing=saved[f]?.key===layoutKey?saved[f].edits:null;
        for(const id of ids)focus.add(new Option("Кадр "+id,String(id)));
        focus.value="";
        for(const p of parts){
          const n=rows.get(p.frame);
          const left=n%columns*(2*rw+band)+(p.index%2)*rw;
          const top=Math.floor(n/columns)*(2*rh+band)+Math.floor(p.index/2)*rh;
          const group={frame:p.frame,index:p.index,color:colors[p.index],tiles:[]};
          groups.push(group);
          p.samples.forEach(({dx,dy,sx,sy},i)=>{
            const key=[p.frame,p.index,i].join(":");
            const homeX=left+(i%f)*(sw+gap),homeY=top+Math.floor(i/f)*(sh+gap);
            const adj=existing?.[key];
            const [mx,my,turn,flip]=Array.isArray(adj)&&adj.length===4&&adj.every(Number.isFinite)?adj:[0,0,0,0];
            const t={key,group,homeX,homeY,x:homeX+mx,y:homeY+my,turn,flip:!!flip,atlas:p.atlas,
              w:p.width,h:p.height,dx,dy,sx,sy,i};
            tiles.push(t);group.tiles.push(t);
          });
        }
        save();sync();fit(tiles);canvas.focus({preventScroll:true});
        say("Кадров "+ids.length+" · ромбов "+groups.length+" · фаз "+tiles.length+(ids.includes(0)?" · 0 пуст":""));
      }catch(e){if(!job.cancelled)say(e.message||"Не удалось получить фазы",true);}
      finally{if(task===job)task=null;}
    }
    function dimensions(t){return t.turn%2?[t.h,t.w]:[t.w,t.h];}
    function fit(items){
      if(!items.length)return;
      let x=Infinity,y=Infinity,right=-Infinity,bottom=-Infinity;
      for(const t of items){
        const [w,h]=dimensions(t);
        x=Math.min(x,t.x);y=Math.min(y,t.y);
        right=Math.max(right,t.x+w);bottom=Math.max(bottom,t.y+h);
      }
      scale=Math.max(.00001,Math.min((W-40)/(right-x),(H-56)/(bottom-y),32));
      x0=(W-(x+right)*scale)/2;y0=(H-(y+bottom)*scale)/2+7;
      draw();
    }
    function zoom(value,u,v){
      const old=scale;scale=clamp(value,.00001,96);
      x0=u-(u-x0)*scale/old;y0=v-(v-y0)*scale/old;
      draw();
    }
    function size(){
      const oldW=W,oldH=H;
      W=stage.clientWidth;H=stage.clientHeight;
      ratio=devicePixelRatio||1;
      canvas.width=Math.max(1,Math.round(W*ratio));canvas.height=Math.max(1,Math.round(H*ratio));
      if(oldW&&oldH){x0+=(W-oldW)/2;y0+=(H-oldH)/2;}
      draw();
    }
    function paintTile(t){
      const [w,h]=dimensions(t),x=x0+t.x*scale,y=y0+t.y*scale,a=w*scale,b=h*scale;
      if(x>W||y>H||x+a<0||y+b<0)return;
      const chosen=picked.has(t)||t===selection||t===hover;
      ctx.save();
      ctx.translate(x+a/2,y+b/2);ctx.rotate(t.turn*Math.PI/2);
      ctx.scale(t.flip?-scale:scale,scale);
      ctx.drawImage(t.atlas,t.sx,t.sy,t.w,t.h,-t.w/2,-t.h/2,t.w,t.h);
      ctx.restore();
      if(picked.has(t)){ctx.fillStyle="#ffda661f";ctx.fillRect(x,y,a,b);}
      ctx.strokeStyle=chosen?"#fff0a5":t.group.color;
      ctx.globalAlpha=chosen?1:.42;ctx.lineWidth=chosen?2:1;
      ctx.strokeRect(x,y,a,b);ctx.globalAlpha=1;
      if(a>=46&&b>=42){
        ctx.font="12px monospace";ctx.fillStyle="#06131fcc";
        ctx.fillRect(x+2,y+2,21,15);ctx.fillStyle=t.group.color;
        ctx.fillText(String(t.i+1),x+5,y+14);
      }
    }
    function draw(){
      if(raf||!modal.open)return;
      raf=requestAnimationFrame(()=>{
        raf=0;if(!modal.open)return;
        ctx.setTransform(ratio,0,0,ratio,0,0);ctx.imageSmoothingEnabled=false;
        ctx.clearRect(0,0,W,H);
        for(const t of tiles)if(t!==selection)paintTile(t);
        if(selection)paintTile(selection);
        ctx.font="bold 12px monospace";
        for(const g of groups){
          const first=g.tiles[0],size=first.w*scale*factor;
          if(size<38)continue;
          const anchor=g.tiles.find(t=>t.x===t.homeX&&t.y===t.homeY)||first;
          const x=x0+(first.homeX+anchor.x-anchor.homeX)*scale, y=y0+(first.homeY+anchor.y-anchor.homeY)*scale-5;
          if(x>W||y>H||x+size<0||y<10)continue;
          const text=(size>=105?"Кадр "+g.frame+" · № ":"К"+g.frame+"·")+(g.index+1);
          if(ctx.measureText(text).width>size+3)continue;
          ctx.fillStyle="#091924eb";ctx.fillRect(x-1,y-12,ctx.measureText(text).width+4,15);
          ctx.fillStyle=g.color;ctx.fillText(text,x,y);
        }
        if(drag?.rect){
          ctx.save();
          ctx.fillStyle="#64deff22";ctx.strokeStyle="#87e9ff";ctx.lineWidth=1;
          ctx.fillRect(...drag.rect);ctx.strokeRect(...drag.rect);
          ctx.restore();
        }
        const t=hover||selection;
        info.textContent=(picked.size?"Выбрано "+picked.size+" · ":"")+(t?"Кадр "+t.group.frame+" · ромб "+(t.group.index+1)+" · фаза "+(t.i+1)+
          " ("+t.dx+", "+t.dy+") · X "+t.x+" · Y "+t.y+" · ":"")+Math.round(scale*ratio*100)+" %";
      });
    }
    function locate(e){
      const r=canvas.getBoundingClientRect();
      return [e.clientX-r.left,e.clientY-r.top];
    }
    function hit([x,y]){
      const u=(x-x0)/scale,v=(y-y0)/scale;
      for(let i=tiles.length-1;i>=0;i--){
        const t=tiles[i],[w,h]=dimensions(t);
        if(u>=t.x&&v>=t.y&&u<t.x+w&&v<t.y+h)return t;
      }
      return null;
    }
    function moving(t,shift){
      if(picked.has(t))return [...picked];
      if(scope.value==="frame")return tiles.filter(p=>p.group.frame===t.group.frame);
      return shift||scope.value==="rhomb"?t.group.tiles:[t];
    }
    function endDrag(accept=false){
      if(drag?.moved&&drag.items)persist();
      if(drag?.box){
        if(!accept){picked.clear();for(const t of drag.before)picked.add(t);}
        selection=accept ? picked.values().next().value||null : drag.previous;
      }
      drag=null;canvas.style.cursor="grab";draw();
    }
    function sweep([x,y]){
      const [u,v]=drag.p;
      const left=Math.min(u,x),top=Math.min(v,y),right=Math.max(u,x),bottom=Math.max(v,y);
      drag.rect=[left,top,right-left,bottom-top];
      picked.clear();
      if(drag.add)for(const t of drag.before)picked.add(t);
      for(const t of tiles){
        const [w,h]=dimensions(t);
        const a=x0+t.x*scale,b=y0+t.y*scale;
        if(a<right&&a+w*scale>left&&b<bottom&&b+h*scale>top)picked.add(t);
      }
    }
    canvas.addEventListener("pointerdown",e=>{
      if(e.button!==0&&e.button!==1)return;
      e.preventDefault();canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
      const p=locate(e);pointers.set(e.pointerId,p);
      if(pointers.size>1){
        endDrag();
        const [[a,b],[u,v]]=pointers.values();
        pinch={x:(a+u)/2,y:(b+v)/2,d:Math.max(1,Math.hypot(u-a,v-b)),scale,x0,y0};
        return;
      }
      const pan=e.button===1||e.altKey,add=e.ctrlKey||e.metaKey;
      const t=pan?null:hit(p);
      hover=null;
      if(t&&add){
        if(!picked.size&&selection)picked.add(selection);
        if(picked.has(t))picked.delete(t);else picked.add(t);
        selection=picked.has(t)?t:picked.values().next().value||null;
        draw();return;
      }
      const box=!pan&&!t;
      drag={pointer:e.pointerId,p,x0,y0,box,add,previous:selection,before:box?[...picked]:null};
      if(t){
        if(!picked.has(t))picked.clear();
        selection=t;
        tiles.splice(tiles.indexOf(t),1);tiles.push(t);
        drag.items=moving(t,e.shiftKey).map(coords);
      }else if(box){
        if(!add)picked.clear();
        selection=null;
      }
      canvas.style.cursor=box?"crosshair":"grabbing";draw();
    });
    canvas.addEventListener("pointermove",e=>{
      const p=locate(e);
      if(pointers.has(e.pointerId))pointers.set(e.pointerId,p);
      if(pinch&&pointers.size>=2){
        const [[a,b],[u,v]]=pointers.values();
        scale=clamp(pinch.scale*Math.hypot(u-a,v-b)/pinch.d,.00001,96);
        x0=(a+u)/2-(pinch.x-pinch.x0)*scale/pinch.scale;
        y0=(b+v)/2-(pinch.y-pinch.y0)*scale/pinch.scale;
        draw();return;
      }
      if(!drag){
        hover=hit(p);canvas.style.cursor=hover?"move":"grab";draw();return;
      }
      if(e.pointerId!==drag.pointer)return;
      const dx=p[0]-drag.p[0],dy=p[1]-drag.p[1];
      if(drag.box){
        if(drag.rect||Math.hypot(dx,dy)>4)sweep(p);
      }else if(drag.items){
        const mx=Math.round(dx/scale),my=Math.round(dy/scale);
        if(!drag.moved&&(mx||my)){remember(drag.items.map(c=>c.t));drag.moved=true;}
        for(const {t,x,y} of drag.items){t.x=x+mx;t.y=y+my;}
      }else{x0=drag.x0+dx;y0=drag.y0+dy;}
      draw();
    });
    for(const type of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(type,e=>{
      pointers.delete(e.pointerId);
      if(pointers.size<2)pinch=null;
      if(drag?.pointer===e.pointerId)endDrag(type==="pointerup");
    });
    canvas.addEventListener("pointerleave",()=>{hover=null;draw();});
    canvas.addEventListener("wheel",e=>{
      e.preventDefault();
      if(!drag)zoom(scale*Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-160,160)*.002),...locate(e));
    },{passive:false});
    modal.addEventListener("keydown",e=>{
      e.stopPropagation();
      if(e.target===input){if(e.key==="Enter"){e.preventDefault();build(factor);}return;}
      if(e.target!==canvas||drag)return;
      if((e.ctrlKey||e.metaKey)&&e.code==="KeyZ"){
        e.preventDefault();if(e.shiftKey)travel(redo,undo);else travel(undo,redo);return;
      }
      const delta={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(selection&&delta){
        e.preventDefault();const list=moving(selection,e.shiftKey);remember(list);
        for(const t of list){t.x+=delta[0];t.y+=delta[1];}
        persist();draw();
      }
    });
    scope.onchange=()=>{picked.clear();draw();};
    focus.onchange=()=>fit(focus.value===""?tiles:tiles.filter(t=>t.group.frame===Number(focus.value)));
    new ResizeObserver(()=>{if(modal.open)size();}).observe(stage);
    modal.onclose=()=>{
      cancel();endDrag();pinch=null;pointers.clear();
      undo.length=redo.length=0;selection=hover=null;picked.clear();tiles=[];groups=[];
      ctx.clearRect(0,0,W,H);
    };
    api.mark.addEventListener("click",()=>addCurrent(false));
    api.open.addEventListener("click",()=>{
      api.pause();
      input.value=ranges(marked.length?marked:[api.current()]);
      add.title="Добавить текущий кадр "+api.current();
      add.querySelector("span").textContent=(window.HubButtonText?.shortCaption("+ Кадр")??"+ Кадр")+" "+api.current();
      modal.showModal();size();sync();build(factor);
    });
    save();
  }
  window.MayatnikSidePhaseBoard={mount};
})();

