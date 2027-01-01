/* Центр. Компактные рейки сохраняют исходные ссылки и обработчики сцен. */
window.mountHubCompactRail = function(rail,icons) {
  "use strict";
  const key="hub.compact.1";
  const read=()=>{try{return JSON.parse(localStorage.getItem(key))||{}}catch{return {}}};
  const saved=read();
  const panels=["pnDraft","pnSign","pnMain","pnKvadrotron"].map(id=>rail.querySelector("#"+id)).filter(Boolean);
  const intervals=panels.length-1;
  const forms=["lower","strip","split"];
  const state={
    form:forms.includes(saved.form)?saved.form:"split", upper:saved.upper===true,
    alternate:saved.alternate===true, heads:saved.visible===undefined||saved.heads!==false,
    visible:saved.visible!==false,
    positions:Array.isArray(saved.positions)&&[3,panels.length].includes(saved.positions.length)&&saved.positions.every(Number.isFinite)?saved.positions:null,
    pins:new Set(Array.isArray(saved.pins)?saved.pins:[])
  };
  function save(){
    try{localStorage.setItem(key,JSON.stringify({...state,pins:[...state.pins]}))}catch{}
  }
  const host=rail.parentElement;
  if(state.pins.delete("Спираль"))state.pins.add("Спирали");
  if(state.pins.delete("Квадротрон"))state.pins.add("Каталог Квадротрона");
  const controls=document.createElement("div");
  controls.className="crTools";
  controls.setAttribute("data-user-label","");
  controls.setAttribute("data-no-tooltips","");
  controls.innerHTML=`
    <button type="button" data-act="show" aria-expanded="false" aria-controls="crField">▸ Рейки</button>
    <button type="button" data-act="settings" aria-expanded="false" aria-controls="crSettings" aria-label="Настройки реек" hidden>≡</button>
    <div id="crSettings" hidden>
      <div><button data-act="all" aria-pressed="false">Все подписи</button><button data-act="hide">Скрыть рейки</button></div>
      <div>Форма подписи</div>
      <div><button data-form="lower">1 · Снизу</button><button data-form="strip">2 · По центру</button><button data-form="split">3 · С линией</button></div>
      <div class="crHalf">Одна строка <button data-act="lower">Снизу</button><button data-act="upper">Сверху</button></div>
      <div>Наведение <button data-act="one">По одной</button><button data-act="alternate">Через одну</button></div>
      <div><button data-act="heads">Треугольники</button><button data-act="clear">Открепить все</button></div>
      <label>Между рейками <input type="range" aria-label="Между рейками" min="0" step="1"><output></output></label>
      <div><button data-act="reset">К левому краю</button><a class="crLegacy" target="_blank" rel="noopener">Спиральное меню ↗</a></div>
    </div>`;
  const legacy=new URL(location.href);
  legacy.searchParams.set("rail","spiral");
  controls.querySelector(".crLegacy").href=legacy.href;
  const act=name=>controls.querySelector('[data-act="'+name+'"]');
  const settings=controls.querySelector("#crSettings"), range=controls.querySelector("input");
  controls.insertBefore(rail.querySelector(".ver"),settings);
  const field=document.createElement("div");
  field.id="crField";
  field.hidden=true;
  rail.append(controls,field);
  const svgNS="http://www.w3.org/2000/svg";
  const makeSVG=tag=>document.createElementNS(svgNS,tag);
  const entries=[];
  let all=false,drag=null,block=null,front=null,positions=[],width=0;
  // По возможности делим длинное имя на две близкие по длине строки.
  function lines(name){
    if(name.length<=14)return [name];
    const gaps=Array.from(name.matchAll(/\s+/g),m=>m.index);
    if(!gaps.length)return [name];
    const cut=gaps.sort((a,b)=>Math.abs(a-name.length/2)-Math.abs(b-name.length/2))[0];
    return [name.slice(0,cut),name.slice(cut).trim()];
  }
  panels.forEach((panel,index)=>{
    const head=panel.querySelector("summary");
    panel.open=true;
    field.append(panel);
    const links=[...panel.querySelectorAll("a.hubPg:not([hidden])")];
    head.dataset.count=links.length;
    head.setAttribute("aria-description","Потяните в сторону или нажмите, чтобы свернуть группу");
    const sections=panel.querySelectorAll(".kvGroup");
    for(const section of sections){
      section.style.setProperty("--rows",section.querySelectorAll("a.hubPg:not([hidden])").length);
    }
    links.forEach((link,i)=>{
      const section=link.closest(".kvGroup");
      const row=section?[...section.querySelectorAll("a.hubPg:not([hidden])")].indexOf(link):i;
      const name=link.dataset.ru||link.getAttribute("aria-label");
      const icon=link.querySelector(".hubPgIcon path");
      if(icon&&icons[name])icon.setAttribute("d",icons[name]);
      const face=makeSVG("svg"),outline=makeSVG("path"),divider=makeSVG("path");
      face.classList.add("crFace");
      face.setAttribute("aria-hidden","true");
      outline.classList.add("crOutline");
      divider.classList.add("crRule");
      const bridge=makeSVG("path");
      bridge.classList.add("crBridge");
      face.append(outline,divider,bridge);
      const title=document.createElement("span");
      title.setAttribute("data-user-label","");
      title.setAttribute("aria-hidden","true");
      title.className="crName";
      link.append(face,title);
      link.classList.toggle("crLeft",row%2===1);
      link.style.setProperty("--row",row);
      link.setAttribute("aria-description","Первый клик закрепляет название. Повторный клик открывает страницу.");
      entries.push({index,row,link,name,pin:link.dataset.pin||name,section,face,outline,divider,bridge,title});
    });
    panel.style.setProperty("--rows",links.length);
    panel.addEventListener("toggle",()=>{if(!panel.open) preview(null)});
  });

  // У всех контуров одна и та же левая вершина и центр значка (29,29).
  const diamond="M0 29L29 0 58 29 29 58Z";
  const measure=document.createElement("canvas").getContext("2d");
  function draw(entry){
    const {name,face,outline,divider,bridge,title,link}=entry;
    const drawKey=[width,state.form,state.upper].join("/");
    if(entry.drawKey===drawKey)return;
    entry.drawKey=drawKey;
    const parts=state.form==="split"?lines(name):[name];
    const longest=Math.max(...parts.map(p=>p.length));
    // У шрифта Хаба кириллица разной ширины. Оставляем поля у скосов подписи.
    let em=.61*longest;
    if(entry.section){
      measure.font='bold 100px "BitByte Operator", monospace';
      em=Math.max(...parts.map(text=>measure.measureText(text).width))/100+.24;
    }
    const maxSize=Math.min(15,(width-90)/em);
    const length=Math.ceil(em*maxSize);
    const w=Math.max(126,88+length);
    const x=w-29;
    let path,rule="",y=29;
    if(parts.length===2){
      path="M0 29L29 0H"+x+"L"+w+" 29  "+x+" 58H29Z";
      rule="M29 0L58 29 29 58M58 29H"+w;
    }else if(state.form==="strip"){
      path="M0 29L29 0 43 14H"+(w-15)+"L"+w+" 29 "+(w-15)+" 44H43L29 58Z";
    }else if(state.form==="split"&&state.upper){
      path="M0 29L29 0H"+x+"L"+w+" 29H58L29 58Z";
      y=14.5;
    }else{
      path="M0 29L29 0 58 29H"+w+"L"+x+" 58H29Z";
      y=43.5;
    }
    title.textContent=parts.join("\n");
    title.style.top=y+"px";
    title.style.fontSize=maxSize+"px";
    title.style.width=(w-88)+"px";
    title.style.left=(parts.length===2?59:56)+"px";
    face.setAttribute("width",w);
    face.setAttribute("height",58);
    divider.setAttribute("d",rule);
    bridge.setAttribute("d","M28 29H"+(w-8));
    entry.path=path;
    link.classList.toggle("crTwo",parts.length===2);
    outline.setAttribute("d",entry.open?path:diamond);
  }
  function paint(){
    const selected=front||rail.querySelector("a.hubPg:focus-visible,summary:focus-visible");
    const row=entries.find(e=>e.link===selected);
    const group=selected?.closest("details");
    for(const e of entries){
      const pinned=state.pins.has(e.pin);
      const inGroup=state.alternate&&panels[e.index]===group&&(!row||row.section===e.section)&&e.row%2===(row?.row||0)%2;
      const open=!!(all||pinned||e.link===selected||inGroup);
      e.link.toggleAttribute("data-pinned",pinned);
      e.link.toggleAttribute("data-current",e.link===selected);
      if(e.open===open)continue;
      e.open=open;
      e.link.toggleAttribute("data-reveal",open);
      e.outline.setAttribute("d",open?e.path:diamond);
    }
  }
  function preview(el){front=el;paint()}

  function layout(){
    if(field.hidden||!field.clientWidth)return;
    const view=field.clientWidth;
    const compact=Math.max(0,Math.min(72,Math.floor((view-186)/intervals)));
    const gap=all?Math.min(295,Math.max(260,Math.floor((view-48)/panels.length))):compact;
    // Запас справа нужен для самой длинной подписи текущего режима.
    const longest=Math.max(...entries.map(e=>state.form==="split"?Math.max(...lines(e.name).map(p=>p.length)):e.name.length));
    width=Math.min(90+longest*9.15,all?gap-34:Math.max(176,view-intervals*gap-25));
    const right=Math.max(16,view-width-6);
    // Extend an old three-rail layout without moving its existing anchors.
    if(!all&&state.positions?.length===3&&panels.length===4){
      const xs=state.positions.map(x=>Math.max(16,Math.min(right,x)));
      const free=[16,...xs,right].sort((a,b)=>a-b);
      let next=Math.max(...xs)+gap;
      if(next>right){
        const distance=x=>Math.min(...xs.map(y=>Math.abs(x-y)));
        next=free.slice(1).map((x,i)=>(x+free[i])/2).concat(16,right)
          .sort((a,b)=>distance(b)-distance(a))[0];
      }
      state.positions.push(next);
    }
    positions=panels.map((panel,i)=>{
      const x=all?58+i*gap:Math.max(16,Math.min(right,state.positions?.[i]??16+i*gap));
      panel.style.left=(x-58)+"px";
      return x;
    });
    controls.style.left=(all?0:Math.min(view-98,Math.max(...positions)+52))+"px";
    const gaps=positions.slice(1).map((x,i)=>Math.round(Math.abs(x-positions[i])));
    range.max=Math.floor((right-16)/intervals);
    range.value=gaps.reduce((sum,n)=>sum+n,0)/intervals;
    range.disabled=all;
    controls.querySelector("output").textContent=gaps.every(n=>n===gaps[0])?gaps[0]+" пкс":gaps.join(" / ");
    rail.classList.toggle("crWide",Math.min(...gaps)>158);
    rail.classList.toggle("crAll",all);
    rail.classList.toggle("crNoHeads",!state.heads);
    for(const entry of entries)draw(entry);
    layoutGroups(view);
    paint();
  }
  function layoutGroups(view){
    const menu=panels.find(p=>p.id==="pnKvadrotron");
    if(!menu)return;
    const groups=[...menu.querySelectorAll(".kvGroup")];
    if(!groups.length)return;
    // Каждой группе оставляем ширину её самой длинной закреплённой подписи.
    const start=positions[panels.indexOf(menu)]-10;
    const widths=groups.map(group=>{
      let size=112;
      for(const e of entries)if(e.section===group&&state.pins.has(e.pin)){
        size=Math.max(size,(e.row%2?13:45)+e.face.width.baseVal.value+4);
      }
      group.style.width=size+"px";
      return size;
    });
    const room=view-start-width-49;
    const cols=all?1:room>=widths[0]+widths[1]+widths[2]?4:room>=Math.max(widths[0],widths[2])?2:1;
    menu.style.setProperty("--kv-cols",cols);
    for(const e of entries)if(e.section){
      const left=start+e.section.offsetLeft+(e.row%2?13:45);
      e.link.toggleAttribute("data-left-label",!all&&left+e.face.width.baseVal.value>view-4&&left>view/2-29);
    }
  }
  function refresh(){
    const press=(name,value)=>act(name).setAttribute("aria-pressed",String(value));
    for(const b of controls.querySelectorAll("[data-form]"))b.setAttribute("aria-pressed",String(b.dataset.form===state.form));
    settings.querySelector(".crHalf").hidden=state.form!=="split";
    press("all",all);press("upper",state.upper);press("lower",!state.upper);
    press("alternate",state.alternate);press("one",!state.alternate);press("heads",state.heads);
    layout();
  }
  function showSettings(on){
    if(on)settings.style.setProperty("--cr-anchor",(controls.offsetLeft+4)+"px");
    settings.hidden=!on;
    act("settings").setAttribute("aria-expanded",String(on));
  }
  function show(on){
    field.hidden=!on;
    state.visible=on;
    act("show").hidden=on;
    if(!on)controls.style.left="0px";
    act("show").setAttribute("aria-expanded",String(on));
    act("settings").hidden=!on;
    if(!on){showSettings(false);preview(null)}
    refresh();
  }
  controls.addEventListener("click",event=>{
    const b=event.target.closest("button");
    if(!b)return;
    if(b.dataset.form)state.form=b.dataset.form;
    switch(b.dataset.act){
      case "show":show(true);save();act("settings").focus();return;
      case "hide":show(false);save();act("show").focus();return;
      case "settings":showSettings(settings.hidden);return;
      case "all":showSettings(false);all=!all;field.scrollTo(0,0);if(all)panels.forEach(p=>p.open=true);break;
      case "lower":case "upper":state.upper=b.dataset.act==="upper";break;
      case "one":case "alternate":state.alternate=b.dataset.act==="alternate";break;
      case "heads":state.heads=!state.heads;panels.forEach(p=>p.open=true);break;
      case "clear":state.pins.clear();break;
      case "reset":all=false;state.heads=true;state.positions=null;field.scrollTo(0,0);panels.forEach(p=>p.open=true);break;
    }
    refresh();save();
  });
  range.oninput=()=>{
    const d=Number(range.value);
    state.positions=panels.map((_,i)=>16+i*d);layout();save();
  };
  document.addEventListener("pointerdown",e=>{
    if(!controls.contains(e.target))showSettings(false);
  },true);
  document.addEventListener("keydown",e=>{
    if(e.key!=="Escape"||field.hidden)return;
    if(drag){finish(true);return}
    if(!settings.hidden){showSettings(false);act("settings").focus();return}
    show(false);act("show").focus();
  });
  field.addEventListener("pointerover",e=>{
    if(!drag&&e.pointerType!=="touch")preview(e.target.closest("a.hubPg,summary"));
  });
  field.addEventListener("pointerout",e=>{
    if(!drag&&front&&!front.contains(e.relatedTarget))preview(null);
  });
  field.addEventListener("focusin",()=>paint());
  field.addEventListener("focusout",()=>requestAnimationFrame(paint));
  field.addEventListener("click",e=>{
    if(block&&e.detail){block=false;e.preventDefault();e.stopImmediatePropagation();return}
    const link=e.target.closest("a.hubPg");
    if(!link||e.ctrlKey||e.shiftKey||e.metaKey||e.altKey)return;
    const entry=entries.find(x=>x.link===link);
    if(!entry||all||state.pins.has(entry.pin))return;
    // Только первый клик на самом значке закрепляет подпись. Клик по
    // тексту и повторный клик идут в штатный обработчик исходной ссылки.
    const box=link.getBoundingClientRect();
    if(e.detail&&(e.clientX>box.right||e.clientX<box.left))return;
    e.preventDefault();e.stopPropagation();
    state.pins.add(entry.pin);save();layout();
  },true);
  field.addEventListener("keydown",e=>{
    if(e.key==="Enter"&&e.repeat)e.preventDefault();
    if(all||!e.target.matches("summary")||!["ArrowLeft","ArrowRight"].includes(e.key))return;
    e.preventDefault();
    const i=panels.indexOf(e.target.parentElement);
    state.positions=positions.slice();
    state.positions[i]+=(e.key==="ArrowLeft"?-1:1)*(e.shiftKey?10:1);
    layout();state.positions=positions.slice();save();
  });
  field.addEventListener("dragstart",e=>e.preventDefault());
  field.addEventListener("selectstart",e=>e.preventDefault());
  field.addEventListener("pointerdown",e=>{
    if(drag||e.button!==0||!e.isPrimary)return;
    block=false;
    if(all)return;
    const target=e.target.closest("a.hubPg,summary");
    if(!target)return;
    const index=panels.indexOf(target.closest("details"));
    if(index<0)return;
    target.setPointerCapture(e.pointerId);
    drag={target,index,id:e.pointerId,x:e.clientX,old:state.positions,start:positions.slice()};
  });
  field.addEventListener("pointermove",e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x;
    if(!drag.moved&&Math.abs(dx)<4)return;
    drag.moved=true;
    rail.classList.add("crDragging");
    state.positions=drag.start.slice();
    state.positions[drag.index]+=dx;
    layout();
  });
  function finish(cancel){
    const d=drag;
    if(!d)return;
    drag=null;
    rail.classList.remove("crDragging");
    if(d.moved){
      block=true;
      state.positions=cancel?d.old:positions.slice();
      front=null;layout();save();
    }
    if(d.target.hasPointerCapture(d.id))d.target.releasePointerCapture(d.id);
  }
  for(const type of ["pointerup","pointercancel","lostpointercapture"]){
    field.addEventListener(type,e=>{if(drag?.id===e.pointerId)finish(type!=="pointerup")});
  }
  window.addEventListener("blur",()=>{finish(true);preview(null)});
  host.classList.add("hubRailCompact");
  document.fonts.ready.then(()=>{
    for(const entry of entries)if(entry.section)entry.drawKey=null;
    layout();
  });
  new ResizeObserver(layout).observe(field);
  show(state.visible);
};
