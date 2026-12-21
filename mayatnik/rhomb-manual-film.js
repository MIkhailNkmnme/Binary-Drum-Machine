// Неподвижное окно и съёмка прошедших участков ручного пути.
window.RhombManualFilm=(()=>{
  "use strict";
  // PNG уже сжаты. В ZIP храним их без перекодирования, по порядку съёмки.
  const table=Uint32Array.from({length:256},(_,i)=>{
    for (let n=0;n<8;n++) i=(i>>>1)^((i&1)?0xedb88320:0);
    return i;
  });
  async function archive(items) {
    if (items.length>=65535) throw Error("Слишком много снимков для одного ZIP");
    const entries=[],directory=[];
    let offset=0,length=0;
    for (const {file,name} of items) {
      const label=new TextEncoder().encode(name);
      let crc=-1;
      for (const b of new Uint8Array(await file.arrayBuffer())) crc=(crc>>>8)^table[(crc^b)&255];
      const local=new Uint8Array(30), header=new DataView(local.buffer);
      header.setUint32(0,0x04034b50,true);
      header.setUint16(4,20,true);
      header.setUint16(12,33,true);
      header.setUint32(14,~crc,true);
      header.setUint32(18,file.size,true);
      header.setUint32(22,file.size,true);
      header.setUint16(26,label.length,true);
      const central=new Uint8Array(46), record=new DataView(central.buffer);
      record.setUint32(0,0x02014b50,true);
      record.setUint16(4,20,true);
      central.set(local.subarray(4),6);
      record.setUint32(42,offset,true);
      entries.push(local,label,file);
      directory.push(central,label);
      offset+=local.length+label.length+file.size;
      length+=central.length+label.length;
      if (offset+length>=0xffffffff) throw Error("Архив больше 4 ГБ");
    }
    const end=new DataView(new ArrayBuffer(22));
    end.setUint32(0,0x06054b50,true);
    end.setUint16(8,items.length,true);
    end.setUint16(10,items.length,true);
    end.setUint32(12,length,true);
    end.setUint32(16,offset,true);
    return new Blob([...entries,...directory,end],{type:"application/zip"});
  }
  function mount({pad,hint,stop,canvas,redraw,position,photo,download}) {
    const make=(tag,parent,caption)=>{
      const el=document.createElement(tag);
      if (caption) el.textContent=caption;
      parent.append(el);
      return el;
    };
    function button(parent,id,caption,title,fn) {
      const b=make("button",parent);
      b.type="button";b.id="romb-film-"+id;b.className="gz-hx";b.title=title;
      b.setAttribute("aria-label",title);
      const label=make("span",b,caption);
      label.className="gz-nm";label.dataset.userLabel="";
      b.onclick=fn;
      return b;
    }
    // The centre is in viewport pixels. The PNG strip still uses field coordinates.
    const pinKey="romb-film-screen-center";
    let pin=null,drag=null,box=null;
    try {
      const p=JSON.parse(localStorage.getItem(pinKey));
      if (Number.isFinite(p?.x) && Number.isFinite(p?.y)) pin=p;
    } catch {}
    function savePin() {
      try {
        if (pin) localStorage.setItem(pinKey,JSON.stringify(pin));
        else localStorage.removeItem(pinKey);
      } catch {}
    }
    function place(rect,w,h,offset,fw,fh) {
      const sx=rect.width/w,sy=rect.height/h;
      const baseX=Math.round((w-fw)/2),baseY=Math.round((h-fh)/2+offset);
      const fit=(v,lo,hi)=>Math.round(hi<lo?(lo+hi)/2:Math.max(lo,Math.min(hi,v)));
      const fx=fit(pin?(pin.x-rect.left)/sx-fw/2:baseX,
        3+Math.max(0,-rect.left)/sx,w-fw-3-Math.max(0,rect.right-innerWidth)/sx);
      const fy=fit(pin?(pin.y-rect.top)/sy-fh/2:baseY,
        3+Math.max(0,-rect.top)/sy,h-fh-3-Math.max(0,rect.bottom-innerHeight)/sy);
      box={x:rect.left+(fx+fw/2)*sx,y:rect.top+(fy+fh/2)*sy,w:fw*sx,h:fh*sy};
      return {fx,fy,fw,fh,dx:fx-baseX,dy:fy-baseY};
    }
    function hit(e) {
      const extra=e.pointerType==="touch"?14:6;
      return start && box && Math.abs(e.clientX-box.x)<=box.w/2+extra && Math.abs(e.clientY-box.y)<=box.h/2+extra;
    }
    canvas.addEventListener("pointerdown",e=>{
      if (drag || !e.isPrimary || e.button!==0 || !hit(e)) return;
      e.preventDefault();e.stopImmediatePropagation();
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,from:box,old:pin};
      canvas.setPointerCapture(e.pointerId);
      canvas.dataset.filmDrag="";
    },true);
    canvas.addEventListener("pointermove",e=>{
      if (!start) return;
      canvas.toggleAttribute("data-film-grab",!!hit(e));
      if (drag?.id!==e.pointerId) return;
      e.stopImmediatePropagation();
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if (!drag.moved && Math.hypot(dx,dy)<3) return;
      drag.moved=true;
      pin={x:drag.from.x+dx,y:drag.from.y+dy};
      redraw();
    },true);
    function finish(commit) {
      if (!drag) return;
      const {id,moved,old}=drag;
      drag=null;
      delete canvas.dataset.filmDrag;
      if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
      if (!moved) return;
      if (commit) {pin={x:box.x,y:box.y};savePin();}
      else pin=old;
      redraw();
    }
    for (const type of ["pointerup","pointercancel","lostpointercapture"]) {
      canvas.addEventListener(type,e=>{if(e.pointerId===drag?.id)finish(type==="pointerup");},true);
    }
    canvas.addEventListener("dblclick",e=>{
      if (!hit(e)) return;
      e.preventDefault();e.stopImmediatePropagation();
      pin=null;savePin();redraw();
    },true);
    const shots=[];
    let start=null,closed=false,busy=false;
    const toggle=button(pad,"toggle","Рамка","Удерживать ромб на месте и снимать пройденные участки через высоту ромба",()=>{
      if (start) return off();
      const p=position();
      if (!p) return;
      start=p; closed=false; controls();
      status.textContent="";
      sync(p);
      const rect=canvas.getBoundingClientRect();
      if (rect.top>=innerHeight || rect.bottom<=0) canvas.scrollIntoView({block:"start",behavior:"instant"});
      redraw();
    });
    toggle.title+=". Перетащите рамку мышью или пальцем, двойной щелчок вернёт её в центр.";
    toggle.style.gridColumn="1 / -1";
    pad.insertBefore(toggle,hint);
    const rail=document.createElement("section");
    rail.id="romb-manual-film";rail.setAttribute("aria-label","Лента ромбов");
    const count=make("strong",rail);
    count.title="Снимки хранятся до обновления или закрытия страницы. Нажмите на ромб для PNG или ↓ ZIP для всей ленты.";
    const fold=button(rail,"fold","−","Свернуть или показать ленту ромбов",()=>{
      closed=!closed;controls();
      if (!closed) track.scrollLeft=track.scrollWidth;
    });
    const status=make("small",rail);
    const actions=make("div",rail);
    actions.className="rf-actions gz-hx gz-pair gz-split romb-step-pair";
    actions.setAttribute("role","group");
    actions.setAttribute("aria-label","Управление съёмкой");
    const zip=button(rail,"zip","↓ ZIP","Скачать ленту ромбов одним архивом",async()=>{
      if (busy || !shots.length) return;
      stop();busy=true;controls();
      try {
        const batch=shots.slice();
        const file=await archive(batch);
        const url=download(file,"romb-"+batch[0].frame+"-"+batch.at(-1).frame+".zip");
        setTimeout(()=>URL.revokeObjectURL(url),60000);
      } catch (e) {status.textContent=e.message;}
      finally {busy=false;controls();}
    });
    const track=make("div",rail);
    track.className="rf-frames";
    track.id="romb-film-frames";
    fold.setAttribute("aria-controls",track.id+" "+zip.id);
    const halt=button(actions,"stop","Стоп","Выключить рамку и остановить съёмку, сохранив снимки",off);
    const reset=button(actions,"reset","Сброс","Отключить рамку, удалить снимки и закрыть ленту",()=>{
      if (busy || (shots.length && !confirm("Удалить все снимки из ленты и выключить рамку? Запись ходов и построение сохранятся."))) return;
      start=null;
      closed=false;
      for (const shot of shots) if (shot.url) URL.revokeObjectURL(shot.url);
      shots.length=0;
      track.replaceChildren();
      status.textContent="";
      controls();redraw();
    });
    halt.className="gz-half gz-h0";
    reset.className="gz-half gz-h1";
    function controls() {
      rail.hidden=!start && !shots.length;
      halt.disabled=!start;
      reset.disabled=busy;
      rail.classList.toggle("rf-folded",closed);
      toggle.setAttribute("aria-pressed",String(!!start));
      count.textContent="Ромбы · "+shots.length;
      fold.firstChild.textContent=closed?"▴":"−";
      fold.setAttribute("aria-expanded",String(!closed));
      zip.disabled=busy || !shots.length || shots.some(s=>!s.file);
      if (!start && shots.length) status.textContent="Скачайте до F5";
    }
    function off() {
      if (!start) return;
      start=null;box=null;
      delete canvas.dataset.filmGrab;
      finish(false);controls();redraw();
    }
    function sync(p) {
      if (start) status.textContent="↓ "+Math.max(0,p.y-start.y)+" / "+p.height;
    }
    function fail(e) {
      stop();off();
      rail.hidden=false;status.textContent=e.message;
    }
    function capture(area) {
      const image=photo(area);
      const index=shots.length+1;
      const shot={frame:area.frame,name:"romb-"+String(index).padStart(5,"0")+"-f"+area.frame+".png"};
      const a=make("a",track);
      a.download=shot.name;
      a.title="Скачать PNG · кадр "+area.frame+" · Y "+area.y+"…"+(area.y+area.height-1);
      a.dataset.y=area.y;
      const img=make("img",a);
      img.alt="Ромб "+index;
      img.loading="lazy";
      make("span",a,String(area.frame));
      shots.push(shot);controls();
      track.scrollLeft=track.scrollWidth;
      image.toBlob(file=>{
        if (a.parentNode!==track) return;
        if (!file) {
          shots.splice(shots.indexOf(shot),1);a.remove();
          return fail(Error("Не удалось создать PNG"));
        }
        shot.file=file;
        a.href=img.src=shot.url=URL.createObjectURL(file);
        controls();
      },"image/png");
    }
    function step() {
      if (!start) return;
      const p=position();
      if (!p) return off();
      if (p.height!==start.height || p.width!==start.width || p.frame!==start.frame+1) start=p;
      else if (p.y-start.y>=p.height) {
        try {capture({...start,frame:p.frame});}
        catch (e) {fail(e);return;}
        start=p;
      } else start.frame=p.frame;
      sync(p);
    }
    controls();
    return {rail,get active(){return !!start;},get anchor(){return start;},place,step,off};
  }
  return {mount};
})();
