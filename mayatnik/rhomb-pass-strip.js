// The strip is the pass library. Only completed frames have a thumbnail.
// Settings and the motion engine live in the parent, never in a popup.
window.RhombPassStrip = function mountPassStrip({group,stepSize,canvas,toggle,go,resize,loaded,maxFrame}) {
  const slot=document.createElement("span"), diamond=document.createElement("button");
  slot.className="romb-pass-slot";
  diamond.id="romb-pass-diamond";
  diamond.type="button";
  diamond.textContent="П";
  diamond.title="По прогонам";
  diamond.setAttribute("aria-label","По прогонам");
  diamond.setAttribute("aria-pressed","false");
  diamond.addEventListener("click",toggle);
  slot.append(diamond);
  stepSize.closest(".romb-step-count").append(slot);

  function setting(label,name,hint) {
    const row=document.createElement("label"),input=document.createElement("input");
    row.className="gz-hx romb-pass-setting";
    row.title=hint;
    input.type="text";
    input.autocomplete="off";
    input.spellcheck=false;
    input.maxLength=24;
    input.setAttribute("aria-label",name);
    input.addEventListener("focus",()=>input.select());
    input.addEventListener("keydown",event=>{
      event.stopPropagation();
      if (event.key==="Enter") {event.preventDefault();input.blur();}
      if (event.key==="Escape") {input.setCustomValidity("");input.value=input.defaultValue;input.blur();}
    });
    row.append(label,input);
    return input;
  }
  const length=setting("Длина","Длина прогона","Ходов за прогон. Пусто — ширина поля. Число или формула, например N*2-1. N — высота ромба");
  length.placeholder="Ширина";
  const number=setting("Прогон","Перейти к прогону по номеру","Введите номер прогона и нажмите Enter");
  number.inputMode="numeric";
  group.querySelector(".romb-group-title").after(length.parentElement,number.parentElement);

  // Parse the linear form explicitly. No expressions from links are executed.
  function parse(value,n) {
    const text=String(value??"").toUpperCase().replace(/\s/g,"").replace(/[×ХX·]/g,"*").replace(/−/g,"-");
    if (!text || text==="ШИРИНА") return {text:"",value:0};
    const m=/^(?:N(?:\*(\d+))?|(\d+)\*?N)([+-]\d+)?$/.exec(text);
    const valueAtN=m ? n*Number(m[1]??m[2]??1)+Number(m[3]??0) : /^\d+$/.test(text) ? Number(text) : NaN;
    return Number.isSafeInteger(valueAtN) && valueAtN>=1 && valueAtN<=maxFrame ? {text,value:valueAtN} : null;
  }
  let formula="",height=0,stride=0,unit=0;
  function configure(value,n) {
    const parsed=parse(value,n);
    height=n;
    formula=parsed?.text??"";
    length.value=length.defaultValue=formula;
    length.removeAttribute("aria-invalid");
    length.setCustomValidity("");
    stride=parsed?.value||0;
  }
  function steps(n,width) {
    if (height!==n) {
      height=n;
      const parsed=parse(formula,n);
      stride=parsed?.value||0;
      length.setAttribute("aria-invalid",String(!parsed));
    }
    return stride||width;
  }
  length.oninput=()=>length.setCustomValidity("");
  length.onchange=()=>{
    const parsed=parse(length.value,height);
    if (!parsed) {
      length.setCustomValidity("Укажите число ходов от 1 до "+maxFrame+" или формулу N*2-1.");
      length.reportValidity();
      return;
    }
    configure(parsed.text,height);
    resize();
  };
  number.onchange=()=>{
    const index=Number(number.value);
    if (unit && Number.isSafeInteger(index) && index>0 && index<=Math.floor(maxFrame/unit)) go(index*unit);
    else number.value=number.defaultValue;
  };

  const bar=document.createElement("section");
  bar.id="romb-pass-strip";
  bar.setAttribute("aria-label","Библиотека прогонов");
  bar.hidden=true;
  bar.addEventListener("wheel",event=>{
    if (event.ctrlKey || !event.deltaY || bar.scrollWidth<=bar.clientWidth) return;
    event.preventDefault();
    bar.scrollLeft+=event.deltaY*(event.deltaMode ? 40 : 1);
  },{passive:false});
  document.body.append(bar);

  // Bound both live checkpoints and persistent storage. The small FIFO ledger
  // avoids reading field buffers just to reclaim space across different scenes.
  const budget=64*1024*1024, limit=256, entries=new Map();
  let dbPromise,scene,persistent=false,pressed,lastUnit=0,used=0,current=0,revision=0;
  function database() {
    if (!dbPromise) dbPromise=new Promise((resolve,reject)=>{
      const request=indexedDB.open("zerk-romb-pass-library",1);
      request.onupgradeneeded=()=>{
        const db=request.result;
        const store=db.createObjectStore("frames",{autoIncrement:true});
        store.createIndex("scene","scene");
        store.createIndex("position",["scene","at"],{unique:true});
        db.createObjectStore("budget");
      };
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    }).catch(()=>null);
    return dbPromise;
  }
  async function persist(record) {
    const db=await database();
    if (!db) return;
    const tx=db.transaction(["frames","budget"],"readwrite");
    const frames=tx.objectStore("frames"),sizes=tx.objectStore("budget");
    const lookup=frames.index("position").getKey([record.scene,record.at]);
    const read=sizes.get(1);
    read.onsuccess=()=>{
      if (lookup.result!==undefined) return;
      const rows=read.result||[];
      let total=rows.reduce((sum,item)=>sum+item.bytes,record.bytes);
      while (rows.length && (rows.length>=limit || total>budget)) {
        const first=rows.shift();
        frames.delete(first.id);
        total-=first.bytes;
      }
      const add=frames.add(record);
      add.onsuccess=()=>sizes.put([...rows,{id:add.result,bytes:record.bytes}],1);
    };
    tx.onabort=()=>{diamond.title="Библиотека прогонов доступна только в этой вкладке";};
  }
  function clear() {
    revision++;
    scene=undefined;
    persistent=false;
    used=current=0;
    number.value=number.defaultValue="";
    entries.clear();
    bar.replaceChildren();
    bar.hidden=true;
  }
  function selectScene(key,cacheable) {
    if (key===scene && persistent===cacheable) return;
    clear();
    scene=key;
    persistent=cacheable;
    if (!persistent) return;
    const ticket=revision;
    database().then(db=>{
      if (!db || ticket!==revision) return;
      const read=db.transaction("frames").objectStore("frames").index("scene").getAll(key);
      read.onsuccess=()=>{
        if (ticket!==revision || !unit || !read.result.length) return;
        for (const record of read.result) if (!entries.has(record.at)) insert(record);
        center();
        loaded();
      };
    }).catch(()=>{}); // Private browsing may disallow storage.
  }
  function sync(enabled,width) {
    if (enabled===pressed && unit===width) return;
    pressed=enabled;
    diamond.setAttribute("aria-pressed",String(enabled));
    diamond.title=enabled ? "Вернуться к обычным шагам" : "По прогонам";
    number.disabled=!width;
    number.parentElement.hidden=!width;
    if (width && lastUnit!==width) {
      lastUnit=width;
      clear();
      number.title="Номер прогона от 1 до "+Math.floor(maxFrame/width)+" · "+width+" ход.";
    }
    if (!width && !entries.size) clear();
    unit=width;
    bar.hidden=!width || !entries.size;
  }
  function center() {
    const item=entries.get(current)?.button;
    if (item && !bar.hidden) bar.scrollLeft=item.offsetLeft+(item.offsetWidth-bar.clientWidth)/2;
  }
  function insert(record) {
    const {at,bytes,preview}=record;
    const button=document.createElement("button"),image=document.createElement("canvas");
    image.width=preview.width;
    image.height=preview.height;
    image.getContext("2d").putImageData(preview,0,0);
    button.type="button";
    button.dataset.frame=at;
    button.setAttribute("aria-label","Прогон "+at/unit+" · кадр "+at);
    button.setAttribute("aria-pressed",String(at===current));
    button.append(image);
    button.addEventListener("click",()=>go(at));
    const before=Array.from(bar.children).find(item=>Number(item.dataset.frame)>at);
    bar.insertBefore(button,before||null);
    entries.set(at,{button,bytes,saved:record.saved});
    used+=bytes;
    while (entries.size>limit || used>budget) {
      const keys=entries.keys();
      let first=keys.next().value;
      if (first===current && entries.size>1) first=keys.next().value;
      const old=entries.get(first);
      old.button.remove();
      used-=old.bytes;
      entries.delete(first);
    }
    bar.hidden=!unit || !entries.size;
  }
  function previewImage(bounds) {
    const box=canvas.getBoundingClientRect();
    if (!box.width || !box.height || !canvas.width || !canvas.height) return;
    const sx=canvas.width/box.width,sy=canvas.height/box.height;
    const x=bounds ? Math.max(0,Math.floor((bounds.left-box.left)*sx)) : 0;
    const y=bounds ? Math.max(0,Math.floor((bounds.top-box.top)*sy)) : 0;
    const w=bounds ? Math.min(canvas.width,Math.ceil((bounds.right-box.left)*sx))-x : canvas.width;
    const h=bounds ? Math.min(canvas.height,Math.ceil((bounds.bottom-box.top)*sy))-y : canvas.height;
    if (w<=0 || h<=0) return;
    const image=document.createElement("canvas"),k=Math.min(256/w,128/h);
    image.width=Math.max(1,Math.round(w*k));
    image.height=Math.max(1,Math.round(h*k));
    const ctx=image.getContext("2d",{willReadFrequently:true});
    ctx.drawImage(canvas,x,y,w,h,0,0,image.width,image.height);
    return ctx.getImageData(0,0,image.width,image.height);
  }
  function remember(at,preview,size,capture) {
    const overhead=preview.data.byteLength+4096+(scene?.length||0)*2;
    const saved=persistent && size+overhead<=budget ? capture() : null;
    const record={scene,at,preview,saved,bytes:overhead+(saved ? size : 0)};
    insert(record);
    if (saved) persist(record).catch(()=>{});
  }
  // A jump does not repaint the main canvas en route. Keep recent crossed
  // boundaries without forcing a full render or queuing a million snapshots.
  function crossed(at,target,field,palette,size,capture) {
    if (!unit || at%unit || !persistent || entries.has(at) || !palette || target<=at ||
        target-at>=unit*Math.min(limit,Math.floor(budget/(size+135168)))) return;
    const {W,H,val}=field,k=Math.min(256/W,128/H);
    const w=Math.max(1,Math.round(W*k)),h=Math.max(1,Math.round(H*k));
    const preview=new ImageData(w,h),words=new Uint32Array(preview.data.buffer);
    for (let y=0;y<h;y++) {
      const row=Math.floor((y+.5)*H/h)*W;
      for (let x=0;x<w;x++) {
        const bit=val[row+Math.floor((x+.5)*W/w)];
        if (bit>=0) words[y*w+x]=palette[bit];
      }
    }
    remember(at,preview,size,capture);
  }
  function show(at,bounds,size,capture) {
    if (!unit || !at || at%unit) return;
    const changed=current!==at;
    if (changed) {
      entries.get(current)?.button.setAttribute("aria-pressed","false");
      current=at;
      number.defaultValue=String(at/unit);
      if (document.activeElement!==number) number.value=number.defaultValue;
    }
    if (!entries.has(at)) {
      const preview=previewImage(bounds) || previewImage();
      if (!preview) return;
      remember(at,preview,size,capture);
    } else if (!changed) return;
    entries.get(at)?.button.setAttribute("aria-pressed","true");
    center();
  }
  function nearest(target,start) {
    if (!unit || !persistent) return null;
    let best=null;
    for (const [at,{saved}] of entries) {
      if (saved && at>start && at<=target) {best={at,saved};start=at;}
    }
    return best;
  }
  return {sync,show,crossed,clear,configure,steps,selectScene,nearest,get formula(){return formula;},get lastFrame(){return Number(bar.lastElementChild?.dataset.frame)||0;}};
};
