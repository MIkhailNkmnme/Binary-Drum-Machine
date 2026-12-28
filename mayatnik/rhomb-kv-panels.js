// Два независимых пульта Кватроскопа в Черновике 2.
window.RhombKvPanels = function(host){
  "use strict";
  const {sizes,saved,selection,corner}=host;
  const walks={together:"Вместе",alternate:"По очереди",first:"Только 1",second:"Только 2",opposite:"Встречный",anti:"Антиход"};
  const query=new URLSearchParams(location.search);
  const preset=host.demo?query.get("kvplay")?.split("."):[];
  const state=saved?.play||{};
  const play={
    walk:state.walk||preset?.[0]||"together",step:Number(state.step??preset?.[1])||0,
    range:Number(state.range??preset?.[2])===8?8:4,
    moving:state.moving??preset?.[3]==="1",solid:state.solid??preset?.[4]==="1",
    fixed:state.fixed??preset?.[5]!=="0",marks:state.marks??preset?.[6]==="1",
    muted:state.muted??preset?.[7]==="1"
  };
  if(!Object.hasOwn(walks,play.walk))play.walk="together";
  if(!Number.isInteger(play.step)||play.step<0||play.step>7)play.step=0;
  const range=()=>play.walk==="alternate"?8:play.range;
  const offset=()=>range()===4&&play.step>=4?4:0;
  const next=()=>play.step===7?8-range():play.step+1;
  let timer=0,height=0,period="",anchor=1,lastLevels="";
  const root=document.createElement("div");
  root.id="romb-kv-panels";
  const dock=()=> (document.fullscreenElement||document.body).append(root);
  dock();document.addEventListener("fullscreenchange",dock);
  const view=root.attachShadow({mode:"open"});
  view.innerHTML=`<style>
    :host{all:initial;position:fixed;inset:0;pointer-events:none;z-index:10020;color-scheme:dark}
    *{box-sizing:border-box} [hidden]{display:none!important}
    section{position:absolute;top:0;left:0;width:min(392px,calc(100vw - 8px));pointer-events:auto;
      font:600 11px/1.1 monospace;color:#e7eff7;user-select:none;--h:31px;--edge:#426079;--lit:#8bc4ee}
    main{background:#08131eee;border:1px solid var(--edge);box-shadow:0 4px 12px #0006}
    button,input,output,.board,.track{margin:0;padding:0;min-width:0;border:0;border-radius:0;color:inherit;
      box-shadow:inset 0 0 0 .5px var(--edge);background:#0e1b28;font:inherit;height:var(--h);text-align:center;
      display:grid;place-items:center;white-space:nowrap;touch-action:manipulation}
    button,.track{cursor:pointer}
    button[aria-pressed=true]{color:#061320;background:var(--lit)}
    button[aria-pressed=mixed]{background:linear-gradient(135deg,var(--lit) 50%,#172939 51%)}
    button:disabled{opacity:.4;cursor:default}
    button:hover:enabled,button:focus-visible,input:focus-visible,.track:focus-visible{outline:1px solid #ffe59a;outline-offset:-2px;z-index:1}
    .grip{height:29px;width:var(--h);cursor:move;touch-action:none;font-size:17px;color:var(--lit);border:1px solid var(--edge);box-shadow:none}
    .grip:after{content:"";position:absolute;top:28px;left:calc(var(--h) - 4px);width:5px;height:5px;border-right:1px solid var(--edge)}
    main{margin-left:calc(var(--h) - 2px)}
    #levels main{display:grid;grid-template-columns:repeat(11,minmax(0,1fr));grid-auto-rows:var(--h)}
    #count{font-size:10px;color:#ffda71}#count,#current{background:#0a1320}
    .track{display:grid;grid-column:3/11;grid-row:1/3;height:100%;gap:0;touch-action:none;cursor:crosshair}
    .track i{background:#223243;width:100%;height:100%;border-right:1px solid #081320;border-bottom:1px solid #081320}
    .track i.on{background:var(--lit)}.track i:nth-child(even).on{background:#84e7db}
    .track i.focus{background:#ffd06d}
    input{appearance:textfield;color:#8cd7ff;width:100%}input::-webkit-inner-spin-button{display:none}
    #solid{grid-column:1;grid-row:2;font-size:18px}
    #levels .level{grid-row:3/5;height:100%;background:linear-gradient(#101824 49%,#536574 49% 51%,#101824 51%)}
    #levels .level[aria-pressed=true]{background:linear-gradient(var(--tone) 49%,#31404d 49% 51%,var(--tone) 51%)}
    #levels .level[aria-pressed=mixed]{background:linear-gradient(var(--tone) 49%,#31404d 49% 51%,#101824 51%)}
    .level span{padding:3px 1px;min-width:17px;color:#fff0aa;font-size:10px;background:#0b1420;border:1px solid #c9a151}
    #levels .level[aria-pressed=mixed] span{background:linear-gradient(135deg,#0b1420 50%,#6d5335 51%)}
    #player{--lit:#8bd5b4;width:min(370px,calc(100vw - 8px))}
    #player main>div{display:grid}
    #transport{grid-template-columns:repeat(5,1fr) 4fr 1fr 1fr}
    #transport>button:nth-child(-n+5){font:17px sans-serif}
    #steps{display:grid;grid-auto-flow:column;grid-auto-columns:1fr}
    #steps button{background:#152535;color:#bad1e8}
    #steps button[aria-pressed=true]{background:var(--lit);color:#071822}
    #walk{grid-template-columns:1fr 1.38fr 1.05fr 1.05fr 1.22fr 1fr;font-size:10px}
    #info{grid-template-columns:2.55fr 2.55fr 1fr 1fr 2.9fr 1fr}
    .board{display:flex;justify-content:space-evenly;color:#ffbf61;background:#07111b}
    .board+.board{color:#65e0ff}.board b{display:grid;grid-template-columns:1fr 1fr}
    .board i{font:700 10px/14px monospace;text-align:center;width:14px;background:#152433}
    .board i.on{color:#07131e;background:#ffbf61}.board+.board i.on{background:#65e0ff}
    #link,#fixed{font-size:15px}
    @media(max-width:389px){section{--h:28px;font-size:10px}#walk,.level span,#count{font-size:9px}}
    @media(max-width:350px){#walk,.level span,#count,#steps button,#period{font-size:8px}}
    @media(max-height:380px){section{--h:24px}.board i{line-height:11px}}
  </style>
  <section id="levels" aria-label="Уровни Кватроскопа" hidden>
    <button class="grip" title="Уровни · Перетянуть или свернуть">⏏</button>
    <main><output id="count" title="Выбрано рядов"></output><button id="all" title="Показать все ряды">Все</button>
    <div class="track" role="listbox" aria-multiselectable="true" aria-label="Ряды сетки" tabindex="0"></div>
    <input id="height" type="number" min="1" inputmode="numeric" aria-label="Высота сетки в рядах">
    <button id="solid" title="Только единицы · Закрасить единицы и скрыть нули">⠑</button></main>
  </section>
  <section id="player" aria-label="Кадры Кватроскопа" hidden>
    <button class="grip" title="Кадры · Перетянуть или свернуть">▷</button>
    <main><div id="transport">
      <button id="reset" title="Вернуть исходную сетку">↶</button><button id="prev" title="Предыдущий кадр">⏮</button>
      <button id="run" title="Пуск">▶</button><button id="next" title="Следующий кадр">⏭</button>
      <button id="strobe" title="Кадропускатор · Шаг по четвертям">◩</button><div id="steps"></div>
      <button id="four" title="Повторять четыре положения">4</button><button id="eight" title="Восемь шагов с начала">8</button>
    </div>
    <div id="walk"></div>
    <div id="info"><div class="board">Неч<b></b></div><div class="board">Чёт<b></b></div>
      <button id="fixed" title="Неподвижные рамки в режиме «Только единицы»">⊞</button>
      <button id="measure" title="Вычислить период видимых битов">Т</button><output id="period">Период</output>
      <button id="link" title="Копировать ссылку на сетку и шаг Кватроскопа">🔗</button>
    </div></main>
  </section>`;
  const el=id=>view.getElementById(id);
  const track=view.querySelector(".track");
  const press=(b,v)=>b.setAttribute("aria-pressed",String(v));
  function button(parent,label,title,action){
    const b=document.createElement("button");b.textContent=label;b.title=title;b.onclick=action;
    parent.append(b);return b;
  }
  function stop(){clearInterval(timer);timer=0}
  function edit(){
    period="";host.changed();
  }
  const panels=[el("levels"),el("player")];
  const opened=host.demo&&query.get("kvpanels")==="both";
  const positions={};
  function place(p,x,y){
    const left=Math.max(2,Math.min(innerWidth-p.offsetWidth-3,x));
    const top=Math.max(2,Math.min(innerHeight-p.offsetHeight-3,y));
    p.style.left=left+"px";p.style.top=top+"px";
  }
  function arrange(){
    for(const p of panels)if(!p.hidden){
      const pos=positions[p.id];
      const y=innerWidth<640&&innerHeight>560?innerHeight-355:Math.min(80,Math.max(4,(innerHeight-335)/2));
      place(p,pos?.x??Math.min(40,innerWidth*.03),pos?.y??(p.id==="levels"?y:y+160));
    }
  }
  function raise(p){for(const other of panels)other.style.zIndex=other===p?2:1}
  function toggle(id){
    const p=el(id);p.hidden=!p.hidden;
    if(!p.hidden){arrange();raise(p);layoutRows()}
  }
  for(const p of panels){
    const id=p.id;
    const pos=saved?.positions?.[id];
    if(Number.isFinite(pos?.x)&&Number.isFinite(pos?.y))positions[id]=pos;
    p.hidden=!(saved?.[id]??opened);
    const grip=p.querySelector(".grip");
    let drag;
    p.onpointerdown=()=>raise(p);
    grip.onpointerdown=e=>{
      if(e.button||!e.isPrimary)return;
      grip.setPointerCapture(e.pointerId);
      drag={x:e.clientX,y:e.clientY,left:p.offsetLeft,top:p.offsetTop};
    };
    grip.onpointermove=e=>{
      if(!drag||!grip.hasPointerCapture(e.pointerId))return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(!drag.moved&&Math.hypot(dx,dy)<4)return;
      drag.moved=true;place(p,drag.left+dx,drag.top+dy);
    };
    grip.onpointerup=()=>{
      if(!drag?.moved)return;
      positions[id]={x:p.offsetLeft,y:p.offsetTop};host.store();
    };
    grip.onclick=e=>{
      if(drag?.moved&&e.detail)return;
      toggle(id);host.changed();
    };
    for(const type of ["pointerdown","mousedown","touchstart","click","dblclick","wheel","keydown"])
      p.addEventListener(type,e=>e.stopPropagation());
  }
  window.addEventListener("resize",arrange);
  arrange();

  let columns=1,drag,cursor=1;
  function layoutRows(){
    if(!track.clientWidth)return;
    const lines=Math.ceil(height/Math.max(1,Math.floor(track.clientWidth/2)));
    columns=Math.ceil(height/lines);
    track.style.gridTemplateColumns="repeat("+columns+",1fr)";
    track.style.gridTemplateRows="repeat("+lines+",1fr)";
  }
  new ResizeObserver(layoutRows).observe(track);
  function showRows(rows){
    let count=0;
    for(let i=0;i<height;i++){
      const on=!rows||rows.has(i+1),slot=track.children[i];
      if(on)count++;
      slot.classList.toggle("on",on);
      slot.setAttribute("aria-selected",on);
    }
    el("count").value=count;press(el("all"),count===height);
  }
  function highlight(r){
    track.children[cursor-1]?.classList.remove("focus");cursor=r;
    track.children[r-1]?.classList.add("focus");
    track.setAttribute("aria-activedescendant","row-"+r);
  }
  const clamp=n=>Math.max(1,Math.min(n,height));
  function hit(e){
    const r=track.getBoundingClientRect();
    const x=Math.max(0,Math.min(columns-1,Math.floor((e.clientX-r.left)/r.width*columns)));
    const y=Math.floor((e.clientY-r.top)/r.height*Math.ceil(height/columns));
    return clamp(y*columns+x+1);
  }
  function selectionFor(a,b,add){
    const rows=new Set(add||a===b?host.rows:null);
    if(a===b&&rows.has(a))rows.delete(a);
    else for(let i=Math.min(a,b);i<=Math.max(a,b);i++)rows.add(i);
    return rows.size&&rows.size<height?rows:null;
  }
  function preview(e){
    if(!drag)return;
    const r=hit(e);
    drag.rows=selectionFor(drag.start,r,drag.add);showRows(drag.rows);highlight(r);
    el("count").value=r;
  }
  track.onpointerdown=e=>{
    if(e.button||!e.isPrimary)return;
    track.setPointerCapture(e.pointerId);
    if(!e.shiftKey)anchor=hit(e);
    drag={start:anchor,add:e.ctrlKey||e.metaKey};preview(e);
  };
  track.onpointermove=preview;
  track.onpointerup=e=>{
    if(!drag)return;
    preview(e);host.rows=drag.rows;drag=null;edit();
  };
  track.onlostpointercapture=()=>{if(drag){drag=null;showRows(host.rows)}};
  track.onkeydown=e=>{
    const dx={ArrowRight:1,ArrowLeft:-1,ArrowDown:columns,ArrowUp:-columns};
    if(dx[e.key]){
      highlight(clamp(cursor+dx[e.key]));el("count").value=cursor;
    }else if(e.key==="Enter"||e.key===" "){
      host.rows=selectionFor(e.shiftKey?anchor:cursor,cursor,e.ctrlKey||e.metaKey);
      anchor=cursor;edit();
    }else return;
    e.preventDefault();
  };
  track.onblur=()=>{track.children[cursor-1]?.classList.remove("focus");showRows(host.rows)};
  const input=el("height");
  input.onfocus=()=>input.select();
  input.onkeydown=e=>{if(e.key==="Escape")input.value=height;if(["Enter","Escape"].includes(e.key))input.blur()};
  input.onchange=()=>{
    const n=Math.max(1,Math.min(host.maxRows(),Math.round(input.valueAsNumber)||height));
    input.value=n;if(n===height)return;
    host.limit=n;host.rows=null;edit();
  };
  el("all").onclick=()=>{host.rows=null;edit()};
  el("solid").onclick=()=>{play.solid=!play.solid;edit()};
  el("fixed").onclick=()=>{play.fixed=!play.fixed;edit()};
  const levels=el("levels").querySelector("main");
  function level(label,title,fn,hue){
    const b=button(levels,"",title,fn);b.className="level";
    const span=document.createElement("span");span.textContent=label;b.append(span);
    b.style.setProperty("--tone",hue);return b;
  }
  const both=level("1/2","Включить обе шахматки или скрыть их",()=>{
    if(play.muted)play.muted=false;
    else if(host.masks.some(m=>m===1||m===2))host.masks.forEach((m,i)=>{if(m)host.masks[i]=3});
    else if(!host.masks.some(Boolean))host.masks.fill(3);
    else play.muted=true;
    edit();
  },"#80b8ee");
  const marks=level("0","Центры обеих шахматок · Shift для показа только центров",e=>{
    if(e.shiftKey){play.muted=!(play.muted&&play.marks);play.marks=play.muted}
    else play.marks=!play.marks;
    edit();
  },"#ddcf9b");
  const hues=[0,26,50,91,146,178,201,229,273];
  const buttons=sizes.map((s,i)=>level(s,"Рамки "+s+"×"+s+" обеих шахматок · Shift оставляет один уровень",e=>{
    const on=host.masks[i]===3&&!play.muted;
    if(e.shiftKey)host.masks.fill(0);
    host.masks[i]=e.shiftKey||!on?3:0;play.muted=false;edit();
  },"hsl("+hues[i]+" 78% 69%)"));

  function seek(k){
    stop();play.moving=true;play.step=k;host.changed();
  }
  function reset(){
    stop();play.moving=false;play.step=0;period="";
  }
  el("reset").onclick=()=>{reset();host.changed()};
  el("prev").onclick=()=>seek(offset()+(play.step+range()-1)%range());
  el("strobe").onclick=el("next").onclick=()=>seek(next());
  el("run").onclick=()=>{
    if(timer)stop();
    else{
      play.moving=true;
      timer=setInterval(()=>{
        if(document.hidden)return;
        play.step=next();syncPlayer();host.invalidate();host.redraw();
      },500);
    }
    host.changed();
  };
  for(const [id,r] of [["four",4],["eight",8]])el(id).onclick=()=>{play.range=r;edit()};
  for(const [key,name] of Object.entries(walks)){
    const b=button(el("walk"),name,"Ход шахматок · "+name,()=>{
      if(play.walk===key)return;
      play.walk=key;play.step=0;play.moving=true;edit();
    });
    b.dataset.walk=key;
  }
  const boards=Array.from(view.querySelectorAll(".board"));
  for(const b of boards)b.querySelector("b").innerHTML="<i>4</i><i>2</i><i>1</i><i>3</i>";
  function syncPlayer(){
    const steps=el("steps");
    if(steps.children.length!==range()){
      steps.replaceChildren();
      for(let i=0;i<range();i++)button(steps,i+1,"Кадр "+(i+1),()=>seek(offset()+i));
    }
    for(const b of steps.children)press(b,Number(b.textContent)===play.step-offset()+1);
    for(const b of el("walk").children)press(b,b.dataset.walk===play.walk);
    press(el("four"),range()===4);press(el("eight"),range()===8);
    el("four").disabled=play.walk==="alternate";
    el("reset").disabled=!play.moving;
    el("run").textContent=timer?"Ⅱ":"▶";
    el("run").title=timer?"Пауза":"Пуск · Два кадра в секунду";press(el("run"),!!timer);
    el("fixed").disabled=!play.solid;
    press(el("fixed"),play.fixed);press(el("strobe"),play.moving);
    el("period").value=period||"Период";
    const which=play.walk==="second"||play.walk==="alternate"&&play.step%2?2:1;
    el("strobe").textContent=["◱","◳","◲","◰"][play.moving?corner(play.walk,which,play.step):0];
    boards.forEach((b,i)=>{
      const q=play.moving?corner(play.walk,i+1,play.step):0;
      b.title=(i?"Чётная":"Нечётная")+" шахматка · Четверть "+(q+1);
      for(const cell of b.querySelectorAll("i"))cell.classList.toggle("on",Number(cell.textContent)===q+1);
    });
  }

  // Точное сравнение позиции, уровня, шахматки и бита без считывания пикселей.
  function signature(step){
    const grid=host.build(height,{...play,moving:true,step});
    return grid.layers.map(({rows,span,pitch})=>{
      const entries=[];
      for(const {low,start,board,bits} of rows){
        if(host.rows&&!host.rows.has(Math.floor(low+span/2)+1))continue;
        for(let i=0;i<bits.length;i++){
          if(!bits[i]&&play.solid)continue;
          entries.push((low*2*4096+2*(start+i*pitch))*8+board*2+bits[i]);
        }
      }
      return Uint32Array.from(entries).sort();
    });
  }
  el("measure").onclick=()=>{
    stop();
    const frames=Array.from({length:8},(_,i)=>signature(i)),begin=8-range();
    const same=(i,j)=>frames[i].every((a,k)=>{
      const b=frames[j][k];return a.length===b.length&&a.every((v,n)=>v===b[n]);
    });
    const length=[1,2,4,8].find(n=>frames.slice(begin).every((_,k)=>same(begin+k,begin+(k+n)%range())));
    let lead=0;
    for(let i=0;i<begin;i++)if(!same(i,i+4))lead=i+1;
    period=frames.some(f=>f.some(a=>a.length))?(length===1?"Без изм.":length+"к · "+length/2+"с")+(lead?" с "+(lead+1):""):"Пусто";
    syncPlayer();host.store();
  };
  el("link").onclick=async()=>{
    const url=new URL("romb-2.html",location.href),q=url.searchParams;
    q.set("v","1264");q.set("kvgrid",host.mode==="Сетка"?"grid":host.mode.toLowerCase());
    q.set("kvrows",height);q.set("kvlevels",host.masks.join(""));q.set("kvpanels","both");
    if(host.getFrame()===0)q.set("kvframe","0");
    if(host.rows)q.set("kvselect",[...host.rows].join("."));
    for(const k of ["kvsize","kvstep"])if(selection&&query.has(k))q.set(k,query.get(k));
    q.set("kvplay",[play.walk,play.step,play.range,+play.moving,+play.solid,+play.fixed,+play.marks,+play.muted].join("."));
    try{await navigator.clipboard.writeText(url.href);el("link").textContent="✓"}
    catch{window.prompt("Ссылка на сетку Кватроскопа",url.href)}
    setTimeout(()=>{el("link").textContent="🔗"},1400);
  };
  function sync(active){
    if(!active)stop();
    const n=host.countRows();
    const levels=host.masks.join("")+"/"+[...(host.rows||[])].join(",");
    if(lastLevels!==levels){period="";lastLevels=levels}
    if(height!==n){
      height=n;cursor=clamp(cursor);anchor=clamp(anchor);period="";
      track.replaceChildren();
      for(let r=1;r<=height;r++){
        const slot=document.createElement("i");
        slot.setAttribute("role","option");slot.setAttribute("aria-label","Ряд "+r);
        slot.id="row-"+r;slot.title="Ряд "+r;track.append(slot);
      }
      layoutRows();
    }
    input.max=host.maxRows();input.title="Рядов в сетке · От 1 до "+input.max+" в текущем поле";
    if(view.activeElement!==input)input.value=height;
    showRows(host.rows);
    press(el("solid"),play.solid);press(marks,play.marks);
    press(both,play.muted||!host.masks.some(Boolean)?false:host.masks.some(m=>m===1||m===2)?"mixed":true);
    buttons.forEach((b,i)=>{
      b.disabled=sizes[i]>height&&sizes[i]!==2;
      const mask=play.muted?0:host.masks[i];
      press(b,mask===3?true:mask?"mixed":false);
    });
    syncPlayer();
  }
  window.addEventListener("pagehide",()=>{if(timer)host.store()});
  return {play,sync,reset,toggle,open:id=>!el(id).hidden,get height(){return height},
    close(){stop();for(const p of panels)p.hidden=true},
    save:()=>({play,positions,levels:!el("levels").hidden,player:!el("player").hidden})};
};
