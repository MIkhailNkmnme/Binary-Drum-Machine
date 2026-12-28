// Впрямление «Лево». Ось стыка лежит между столбцами −1 и 0.
// На расстоянии d от стыка читаем x=−1−d слева, x=d справа.
// Никаких преобразований исходного поля и его истории.
window.RhombMirrorJoin=(()=>{
  "use strict";
  const modes=["same","previous","both"];
  const pixel=(r,g,b)=>new Uint32Array(new Uint8Array([r,g,b,255]).buffer)[0];
  const normal=[pixel(6,11,17),pixel(28,48,65),pixel(86,158,206)];
  const marked=[normal[0],pixel(238,98,113),pixel(255,206,103)];
  const lone=pixel(206,151,255);

  function align({W,H,val},at) {
    // The first written site is x=0 even when it is zero. Move each
    // complete row once. Leading empty sites become trailing empty sites.
    const origin=new Uint32Array(H);
    let cut=W,occupied=0;
    for(let y=0;y<H;y++){
      const row=y*W;
      let first=0;
      while(first<W&&val[row+first]<0)first++;
      origin[y]=first;
      for(let x=first;x<W;x++){
        const bit=val[row+x];
        if(bit>=0)occupied++;
        if(bit===0&&x-first<cut)cut=x-first;
      }
    }
    // An all-one field has no boundary marked by a zero.
    if(cut===W)cut=0;
    return {W,H,at,cut,occupied,origin,val};
  }
  const buffers=new WeakMap();
  function plane(canvas,w,h){
    const saved=buffers.get(canvas);
    if(saved&&canvas.width===w&&canvas.height===h){
      saved.pixels.fill(normal[0]);saved.sites.fill(0);
      return saved;
    }
    if(canvas.width!==w)canvas.width=w;
    if(canvas.height!==h)canvas.height=h;
    const ctx=canvas.getContext("2d");
    const data=ctx.createImageData(w,h),pixels=new Uint32Array(data.data.buffer);
    pixels.fill(normal[0]);
    // Store the three states separately from the display pixels.
    const layer={pixels,sites:new Uint8Array(w*h),show:()=>ctx.putImageData(data,0,0)};
    buffers.set(canvas,layer);
    return layer;
  }
  function compose(card,left,right,keep,diff){
    const a=keep?0:left.cut,b=keep?0:right.cut;
    const l=left.W-a,r=right.W-b,w=l+r,h=Math.max(left.H,right.H);
    const dyL=(h-left.H)/2,dyR=(h-right.H)/2;
    if(!Number.isInteger(dyL+dyR))throw Error("Центры кадров расходятся на половину строки. Стык без сдвига невозможен.");
    const grid=plane(card.main,w,h),bands=a+b?plane(card.strip,a+b,h):null;
    const paired=[0,0],changed=[0,0];
    let only=0,seam=0,edgeDiff=0,first=-1;
    const code=(s,row,x)=>row<0||row>=s.H||x>=s.W||s.origin[row]+x>=s.W?-1:s.val[row*s.W+s.origin[row]+x];
    for(let y=0;y<h;y++){
      const ly=y-dyL,ry=y-dyR,axis=y*w+l;
      for(let d=0;d<Math.max(l,r);d++){
        const u=code(left,ly,a+d),v=code(right,ry,b+d);
        if(u<0&&v<0)continue;
        const single=u<0||v<0,delta=u!==v;
        if(single)only++;
        else{
          paired[d&1]++;
          if(delta){changed[d&1]++;if(first<0)first=y}
          if(!d){seam++;if(delta)edgeDiff++}
        }
        const ink=diff&&delta?marked:normal;
        if(u>=0){
          grid.sites[axis-1-d]=u+1;
          grid.pixels[axis-1-d]=single&&diff?lone:ink[u+1];
        }
        if(v>=0){
          grid.sites[axis+d]=v+1;
          grid.pixels[axis+d]=single&&diff?lone:ink[v+1];
        }
      }
      if(bands){
        const k=y*(a+b)+a;
        for(let x=0;x<a;x++){
          bands.sites[k-1-x]=1+code(left,ly,x);
          bands.pixels[k-1-x]=normal[bands.sites[k-1-x]];
        }
        for(let x=0;x<b;x++){
          bands.sites[k+x]=1+code(right,ry,x);
          bands.pixels[k+x]=normal[bands.sites[k+x]];
        }
      }
    }
    // Reconstruct each source independently from the joined and detached sites.
    let restored=0;
    for(const [s,start,dy,mirror] of [[left,a,dyL,true],[right,b,dyR,false]]){
      for(let row=0;row<s.H;row++)for(let col=0;col<s.W;col++){
        const value=s.val[row*s.W+col];
        const x=col>=s.origin[row]?col-s.origin[row]:col+s.W-s.origin[row];
        const cut=x<start,at=cut?x:x-start;
        const width=cut?a+b:w,edge=cut?a:l;
        const dest=(row+dy)*width+edge+(mirror?-1-at:at);
        const back=(cut?bands:grid).sites[dest]-1;
        if(back!==value)throw Error("Не совпала обратная сборка строки "+(row+1));
        if(back>=0)restored++;
      }
    }
    if(restored!==left.occupied+right.occupied)throw Error("Не совпало число битов.");
    grid.show();bands?.show();
    card.main.parentNode.style.setProperty("--axis",100*l/w+"%");
    card.bands.hidden=!bands;
    if(bands){
      card.strip.parentNode.style.setProperty("--axis",100*a/(a+b)+"%");
      card.strip.parentNode.style.width=Math.max(1,48*(a+b)/h)+"px";
      card.bandText.textContent="Полосы отдельно · "+a+" и "+b+" столбцов";
    }
    card.label.textContent="↤ "+left.at+"  │  "+right.at+" →";
    const n=paired[0]+paired[1],m=changed[0]+changed[1];
    card.count.textContent="Совпало "+(n-m)+" из "+n+" · Различий "+m+(only?" · Без пары "+only:"");
    card.info.textContent="У стыка "+(seam-edgeDiff)+" из "+seam+
      " · Различия по столбцам от 0  ·  чётные "+changed[0]+" из "+paired[0]+
      "  ·  нечётные "+changed[1]+" из "+paired[1]+(first<0?"":"  ·  первая строка с различием "+(first+1));
    card.info.title="Слева отражение. Ближайшие к стыку столбцы имеют номер 0. Строки считаются с 1. Битов с двух сторон вместе с полосами "+restored+".";
  }

  function mount({anchor,storageKey,query,redraw,preparePrevious}){
    if(!anchor)return null;
    const group=document.createElement("div");
    group.className="romb-control-group romb-view-group";
    group.id="romb-join-group";
    group.dataset.rombGroup="mirror-join";
    group.setAttribute("role","group");
    group.setAttribute("aria-label","Стык · Зеркальные впрямления");
    group.innerHTML='<div class="romb-group-title" data-icon="⋈">Стык</div>';
    anchor.after(group);
    const key=storageKey+".join";
    let saved={};
    try{saved=JSON.parse(localStorage.getItem(key))||{}}catch{}
    let mode=modes.includes(query.get("joinView"))?query.get("joinView"):"";
    let sample=!!mode&&query.has("joinFrame");
    let keep=mode?query.get("joinOnes")==="1":!!saved.keep;
    let diff=mode?query.get("joinDiff")==="1":!!saved.diff;
    let example=null;
    const host=document.createElement("div");
    host.id="romb-join-panel";
    const dock=()=> (document.fullscreenElement||document.body).append(host);
    dock();document.addEventListener("fullscreenchange",dock);
    const shadow=host.attachShadow({mode:"open"});
    shadow.innerHTML=`
      <style>
        :host{all:initial;position:fixed;z-index:10019;top:9vh;left:4vw;width:min(65vw,1040px);
          min-width:min(310px,95vw);max-width:calc(100vw - 10px);max-height:78dvh;box-sizing:border-box;
          color:#dff1ff;background:#09131c;border:1px solid #48738a;box-shadow:0 10px 38px #000a;
          font:13px/1.35 system-ui,sans-serif;font-variant-numeric:tabular-nums;resize:both;overflow:auto;color-scheme:dark}
        :host([hidden]),[hidden]{display:none!important}
        header,nav,section,footer,aside{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
        header{position:sticky;top:0;z-index:2;padding:5px 10px;background:#122737;cursor:move;touch-action:none;user-select:none}
        header b,section b{color:#80efc8;font-size:14px}
        header button{margin-left:auto}
        button{border:1px solid #51809b;color:#a0e4ff;background:#102332;padding:1px 9px;cursor:pointer;font:600 16px/1.3 system-ui}
        button:hover,button:focus-visible{background:#214359}
        nav,footer{padding:6px 10px;color:#a9c2d5}
        .tools{display:flex;flex-wrap:wrap;gap:2px;padding:5px 10px 0}
        .tools button{font:600 12px/24px system-ui;min-width:80px;flex:auto;border:0;color:#b6dcf2;padding:0 8px;
          clip-path:polygon(6px 0,calc(100% - 6px) 0,100% 50%,calc(100% - 6px) 100%,6px 100%,0 50%)}
        .tools button[aria-pressed=true]{color:#80efc8;background:#174740}
        nav input{flex:1;min-width:80px;accent-color:#80efc8}
        article{padding:6px 10px 9px;border-top:1px solid #294555}
        section{justify-content:space-between;color:#ffdc83}
        .plot{position:relative;margin:7px auto;max-width:100%}
        .plot::before,.plot::after{position:absolute;content:"";left:var(--axis);width:0;height:0;transform:translateX(-50%);border:5px solid transparent}
        .plot::before{top:-9px;border-top-color:#ffd581}
        .plot::after{bottom:-9px;border-bottom-color:#ffd581}
        canvas{width:100%;height:auto;display:block;image-rendering:pixelated;background:#060b11}
        aside{justify-content:center;color:#9ec1dc}
        aside .plot{margin:7px 0}
        p{margin:3px 0 0;color:#abc9dc;font-size:12px}
        .error{padding:10px;color:#ffd581}
        footer{border-top:1px solid #294555;font-size:12px}
        @media(max-width:690px){:host{left:5px;top:48px;width:calc(100vw - 10px)}}
      </style>
      <header><b>Стык · Лево</b><span></span><button aria-label="Закрыть стык" title="Закрыть стык">×</button></header>
      <div class="tools" role="group" aria-label="Варианты стыка"></div>
      <nav><button aria-label="Предыдущий кадр Маятника">‹</button><input type="range" min="1" max="64" aria-label="Кадр Маятника"><button aria-label="Следующий кадр Маятника">›</button></nav>
      <div class="error" hidden></div>
      <footer>Слева зеркало · Справа текущий кадр <span>· Синий 1 · Тёмный 0</span></footer>`;
    const q=s=>shadow.querySelector(s),header=q("header"),slider=q("input"),notice=q(".error");
    slider.value=String(Number(query.get("joinFrame"))||64);
    function makeCard(description){
      const el=document.createElement("article");
      el.innerHTML='<section><b></b><span></span></section><div class="plot"><canvas></canvas></div><p></p>'+
        '<aside><span></span><div class="plot"><canvas aria-label="Отложенные полосы единиц"></canvas></div></aside>';
      q("footer").before(el);
      const find=s=>el.querySelector(s);
      find("canvas").setAttribute("aria-label",description);
      return {el,main:find("canvas"),strip:find("aside canvas"),bands:find("aside"),bandText:find("aside span"),
        label:find("b"),count:find("section span"),info:find("p")};
    }
    const same=makeCard("Зеркальный стык одного кадра"),previous=makeCard("Отражение предыдущего кадра и текущий кадр");
    function show(field,at,before){
      same.el.hidden=previous.el.hidden=notice.hidden=true;
      header.querySelector("span").textContent=(sample?"Маятник 64":"Ромб‑2")+" · "+(keep?"С полосами 1":"По узору");
      const message=text=>{notice.textContent=text;notice.hidden=false};
      if(!field||!at)return message("Перейдите на кадр от 1 или выберите «Маятник 64».");
      if(!field.val)return message("Текущее поле не содержит исходных битов.");
      try{
        const current=align(field,at);
        if(mode!=="previous"){
          compose(same,current,current,keep,diff);
          same.el.hidden=false;
        }
        if(mode!=="same"){
          if(!before)return message("Нет предыдущего кадра. Перейдите на следующий шаг.");
          compose(previous,align(before,at-1),current,keep,diff);
          previous.el.hidden=false;
        }
      }catch(e){message("Стык не построен. "+e.message)}
    }
    function drawSample(){
      const at=+slider.value;
      example??=kvFour.pendulum(64,64,"pend");
      show(example(at),at,at>1?example(at-1):null);
    }
    const controls=[];
    function add(label,title,isOn,action){
      const b=document.createElement("button");
      b.type="button";b.className="gz-hx";b.setAttribute("data-user-label","");
      b.setAttribute("aria-label",title);b.setAttribute("aria-controls",host.id);b.title=title;
      const span=document.createElement("span");span.className="gz-nm";span.textContent=label;
      b.append(span);group.append(b);
      b.onclick=()=>{action();sync(true)};
      if(isOn){
        const shortcut=document.createElement("button");
        shortcut.type="button";shortcut.textContent=label;shortcut.title=title;
        shortcut.onclick=b.onclick;q(".tools").append(shortcut);
        controls.push({b,isOn},{b:shortcut,isOn});
      }
    }
    const enable=()=>{if(!mode)mode="both"};
    add("Этот кадр","Отразить текущий кадр и соединить с ним же",()=>mode==="same",()=>{mode="same"});
    add("Прошлый","Слева отражение предыдущего кадра, справа текущий",()=>mode==="previous",()=>{mode="previous"});
    add("Оба стыка","Показать оба варианта друг под другом",()=>mode==="both",()=>{mode="both"});
    add("Полосы 1","Оставить полосы единиц в стыке. Повторно — показать их отдельно",()=>keep,()=>{keep=!keep;enable()});
    add("Различия","Подсветить несовпавшие биты и позиции без пары",()=>diff,()=>{diff=!diff;enable()});
    add("Маятник 64","Пример из Впрямления на 64 рядах. Повторно — вернуться к текущему полю Ромба‑2",()=>sample&&!!mode,()=>{sample=!sample;enable()});
    add("Закрыть","Убрать окно стыка",null,()=>{mode=""});
    function link(){
      const url=new URL(location.href);
      for(const [name,value] of Object.entries({joinView:mode,joinFrame:mode&&sample&&slider.value,
          joinDiff:mode&&diff&&"1",joinOnes:mode&&keep&&"1"})){
        if(value)url.searchParams.set(name,value);else url.searchParams.delete(name);
      }
      history.replaceState(history.state,"",url);
    }
    function sync(update){
      if(!mode){
        sample=false;
        for(const canvas of shadow.querySelectorAll("canvas")){
          buffers.delete(canvas);canvas.width=canvas.height=1;
        }
      }
      host.hidden=!mode;
      q("nav").hidden=!sample;
      q("footer span").innerHTML=diff?'<span style="color:#ffce67">■ 1</span> · <span style="color:#ee6271">■ 0</span> различаются · <span style="color:#ce97ff">■ без пары</span>':"· Синий 1 · Тёмный 0";
      for(const {b,isOn} of controls)if(isOn)b.setAttribute("aria-pressed",String(isOn()));
      if(update){
        link();
        try{localStorage.setItem(key,JSON.stringify({keep,diff}))}catch{}
      }
      if(sample)drawSample();
      else if(update&&mode&&mode!=="same")preparePrevious();
      else if(update)redraw();
    }
    q("header button").onclick=()=>{mode="";sync(true)};
    slider.oninput=()=>{drawSample();link()};
    q("nav button").onclick=()=>{slider.stepDown();slider.oninput()};
    q("nav button:last-child").onclick=()=>{slider.stepUp();slider.oninput()};
    host.addEventListener("keydown",e=>e.stopPropagation());
    let drag=null;
    function place(x,y){
      host.style.left=Math.max(0,Math.min(x,innerWidth-host.offsetWidth))+"px";
      host.style.top=Math.max(0,Math.min(y,innerHeight-48))+"px";
    }
    header.onpointerdown=e=>{
      if(!e.isPrimary||e.button||e.target.closest("button"))return;
      const rect=host.getBoundingClientRect();drag=[e.clientX-rect.left,e.clientY-rect.top];
      header.setPointerCapture(e.pointerId);
    };
    header.onpointermove=e=>{if(drag)place(e.clientX-drag[0],e.clientY-drag[1])};
    header.onlostpointercapture=()=>{drag=null};
    window.addEventListener("resize",()=>{if(!host.hidden)place(host.offsetLeft,host.offsetTop)});
    sync(false);
    if(mode&&!sample&&mode!=="same")requestAnimationFrame(()=>{
      if(mode&&!sample&&mode!=="same")preparePrevious();
    });
    return {
      get needsPrevious(){return !sample&&(mode==="both"||mode==="previous")},
      paint(field,at,prior){
        if(!mode||sample)return;
        show(field,at,prior?{W:prior.width,H:prior.height,val:prior.bits}:null);
      }
    };
  }
  return {mount};
})();
