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
  function mount({pad,hint,stop,redraw,position,photo,download}) {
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
    const shots=[];
    let start=null,closed=false,busy=false;
    const toggle=button(pad,"toggle","Рамка","Удерживать ромб на месте и снимать пройденные участки через высоту ромба",()=>{
      if (start) return off();
      const p=position();
      if (!p) return;
      start=p; closed=false; controls();
      status.textContent="";
      sync(p);
      redraw();
    });
    toggle.style.gridColumn="1 / -1";
    pad.insertBefore(toggle,hint);
    const rail=make("section",document.body);
    rail.id="romb-manual-film";rail.setAttribute("aria-label","Лента ромбов");
    const info=make("div",rail);
    const count=make("strong",info);
    const status=make("small",info);
    count.title="Снимки хранятся до обновления или закрытия страницы. Нажмите на ромб для PNG или ↓ ZIP для всей ленты.";
    const track=make("div",rail);
    track.className="rf-frames";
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
    const actions=make("div",rail);
    actions.className="rf-actions";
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
    const fold=button(rail,"fold","−","Свернуть или показать ленту ромбов",()=>{
      closed=!closed;controls();
    });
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
      start=null;controls();redraw();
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
    return {get active(){return !!start;},get anchor(){return start;},step,off};
  }
  return {mount};
})();
