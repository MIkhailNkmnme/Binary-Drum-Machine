/* Общий ход для семи независимых троичных маятников. */
window.RhombTernaryView=(()=>{
  "use strict";
  const {palette}=window.RhombTernaryPaint;
  const format=n=>n.toLocaleString("ru-RU");
  function mount({rules,storageKey,pause,getCode,getPaint,shades,onField,custom}){
    const key=storageKey+".pendulum.v1";
    let saved;
    try{saved=JSON.parse(localStorage.getItem(key))}catch{}
    const params=new URLSearchParams(location.search);
    const direct=params.get("ternary")==="pendulum";
    function value(name,max,fallback){
      const v=Number(direct&&params.has(name)?params.get(name):saved?.[name]);
      return Number.isInteger(v)&&v>0&&v<=max?v:fallback;
    }
    let H=value("height",1024,64),N=value("turns",4096,16),frame=value("step",N,N);
    let code=value("rule",2186,588),speed=value("fps",32,4);
    let all=direct&&params.has("all")?params.get("all")==="1":!!saved?.all;
    if(!rules.includes(code))code=588;
    const dialog=document.createElement("dialog");
    dialog.id="t3-pendulum";
    dialog.setAttribute("aria-labelledby","t3-title");
    dialog.innerHTML=`
      <header>
        <h2 id="t3-title">Троичный маятник</h2>
        <span id="t3-mode" class="t3-muted">Сумма конусов по модулю 3</span>
        <label class="t3-color-label">Раскраска <select id="t3-paint" aria-label="Раскраска готового поля">
          <option value="draft">Из Черновика 2</option><option value="raw">Исходная 0 1 2</option>
        </select></label>
        <div id="t3-exports" class="t3-buttons"></div>
      </header>
      <div class="t3-options">
        <div class="t3-buttons" id="t3-rules"></div>
        <div class="t3-size">
          <label>Глубина <input type="number" min="1" max="1024" id="t3-height" required></label>
          <label>Ходов <input type="number" min="1" max="4096" id="t3-turns" required></label>
        </div>
      </div>
      <section id="t3-stage" aria-label="Построения"></section>
      <div class="t3-details">
        <b id="t3-name"></b>
        <div id="t3-legend"></div>
        <output id="t3-coord"></output>
      </div>
      <div class="t3-transport">
        <div class="t3-buttons" id="t3-run"></div>
        <label><span id="t3-unit">Ход</span> <input id="t3-step" type="number" min="1" required></label>
        <input type="range" min="1" step="1" id="t3-track" aria-label="Ход маятника">
        <span id="t3-total"></span>
        <div id="t3-rate" class="t3-buttons"></div>
      </div>
      <details><summary>Как строится поле</summary>
        <p id="t3-bounds"></p>
        <p>Вершины идут от якоря по порядку 0, −1, +1, −2, +2, … Каждая начинает с единицы на нулевом фоне. Ниже складываются три соседа сверху. Сумма 0…6 выбирает цифру правила. Каждый конус растёт независимо. В общей клетке берём остаток суммы состояний всех накрывших её конусов от деления на 3.</p>
        <p>«Из Черновика 2» берёт настройки группы «Раскраска» при открытии окна. По готовым тритам ищутся оси, совпадающие фигуры, переходы и области. Цвета тритов 0, 1 и 2 задаются на основном поле в группе «Раскраска». Контур отмечает граничные клетки. Эффекты, которым нужна история ходов двоичного Маятника, не переносятся. Статистика и TXT всегда показывают исходные состояния, PNG сохраняет раскраску.</p>
        <p>Ноль внутри конуса остаётся клеткой, даже если вклады погасили друг друга. Снаружи всех конусов пусто. В TXT пустоты записаны точками, в PNG они прозрачные. Экспортируется выбранное правило. Пробел запускает и останавливает движение, стрелки меняют ход, Esc возвращает обычный кадр.</p>
      </details>`;
    document.body.append(dialog);
    const $=id=>dialog.querySelector("#t3-"+id);
    const stage=$("stage"),step=$("step"),track=$("track");
    const recipes=window.MayatnikRhombColorPresets;
    const paint=$("paint");
    for(const item of recipes)paint.add(new Option(item.name,item.id));
    paint.value=(direct&&params.get("paint"))||saved?.paint||"draft";
    if(!paint.value)paint.value="draft";
    let draft,source=null,mix=false;
    const limit=()=>source?H:N;
    const settings=()=>paint.value==="draft"?draft:recipes.find(r=>r.id===paint.value)?.settings;
    paint.onchange=()=>{draw();save()};
    const nodes=new Map(),cache=new Map();
    const buffer=document.createElement("canvas"),ctx=buffer.getContext("2d");
    let raster,timer=0,running=false,focus=null,pointer=null;
    function control(parent,id,label,title,fn){
      const b=document.createElement("button");
      b.className="gz-hx";b.type="button";b.id="t3-"+id;
      b.title=title;b.setAttribute("aria-label",title);
      const text=document.createElement("span");
      text.textContent=label;b.append(text);
      $(parent).append(b);b.onclick=fn;
      return b;
    }
    const press=(b,yes)=>{b.classList.toggle("gz-on",yes);b.setAttribute("aria-pressed",String(yes))};
    function save(){
      if(source)return;
      const state={height:H,turns:N,step:frame,rule:code,fps:speed,all,paint:paint.value};
      try{localStorage.setItem(key,JSON.stringify(state))}catch{}
      if(direct){
        const u=new URL(location.href);
        if(u.searchParams.get("ternary")!=="pendulum")return;
        for(const [name,value] of Object.entries(state)){
          if(dialog.open)u.searchParams.set(name,name==="all"?Number(value):value);
          else u.searchParams.delete(name);
        }
        if(!dialog.open)u.searchParams.set("ternary","1");
        if(u.href!==location.href)history.replaceState(history.state,"",u.href);
      }
    }
    function model(n){
      let m=cache.get(n);
      if(!m){
        const api=window.RhombTernaryPendulum;
        m=source?api.fromRows(source,n,mix):api.create(n,H,N);
        cache.set(n,m);
      }
      return m.frame===frame?m:m.seek(frame);
    }
    function render(m){
      if(!raster||buffer.width!==m.W||buffer.height!==m.H){
        buffer.width=m.W;buffer.height=m.H;
        raster=ctx.createImageData(m.W,m.H);
      }
      window.RhombTernaryPaint.render(m,settings(),raster.data,shades,custom);
    }
    function scale(){
      if(!dialog.open)return;
      for(const {box,plot} of nodes.values()){
        if(box.hidden)continue;
        const W=focus.W;
        const ratio=Math.min(plot.clientWidth/W,plot.clientHeight/H);
        const unit=ratio>=1?Math.floor(ratio):ratio;
        plot.style.setProperty("--tw",W*unit+"px");
        plot.style.setProperty("--th",H*unit+"px");
        plot.classList.toggle("reduced",ratio<1);
      }
    }
    function inspect(){
      const m=pointer?cache.get(pointer.n):focus;
      if(!m)return;
      const v=pointer?m.val[pointer.y*m.W+pointer.x]:null;
      $("coord").textContent=pointer?
        m.code+" · X "+pointer.x+" · Y "+pointer.y+" · "+(v<0?"пусто":v):
        source?"Зерно "+m.seed.length+" · "+m.W+" × "+m.H:
        "Вершина X "+m.tip+" · "+m.W+" × "+m.H;
    }
    function draw(resize=false){
      if(!dialog.open)return;
      focus=model(code);
      stage.classList.toggle("all",all);
      for(const [n,{box,canvas,plot}] of nodes){
        const active=code===n;
        press($("rule-"+n),active);
        box.hidden=!active&&!all;
        box.classList.toggle("selected",active);
        if(box.hidden)continue;
        const m=model(n);
        render(m);
        if(canvas.width!==m.W)canvas.width=m.W;
        if(canvas.height!==m.H)canvas.height=m.H;
        const context=canvas.getContext("2d");
        context.putImageData(raster,0,0);
        const start=source?m.anchor-Math.floor(source.frame/2)-frame+1:m.tip+.5;
        plot.style.setProperty("--tip",start/m.W*100+"%");
        if(source)plot.style.setProperty("--seed",m.seed.length/m.W*100+"%");
      }
      if(resize)scale();
      press($("all"),all);
      $("name").textContent="Правило "+code;
      const tones=window.RhombTernaryPaint.tones(settings(),custom);
      for(let i=0;i<3;i++)$("num-"+i).parentElement.firstChild.style.background=tones[i];
      for(const [i,v] of [...focus.counts,focus.empty].entries())$("num-"+i).textContent=format(v);
      if(document.activeElement!==step||running)step.value=frame;
      track.value=frame;
      inspect();
    }
    function setup(){
      cache.clear();pointer=null;
      $("height").value=H;$("turns").value=N;
      stage.classList.toggle("from-rows",!!source);
      $("height").disabled=$("turns").disabled=!!source;
      $("unit").textContent=source?"Строка":"Ход";
      track.setAttribute("aria-label",source?"Строка зерна":"Ход маятника");
      $("mode").textContent=source?"Источник "+source.code+" · ход "+source.frame+(mix?" · сумма по модулю 3":" · рост из строки"):"Сумма конусов по модулю 3";
      for(const [id,row,normal] of [["first","Первая строка","Первая вершина"],["prev","Предыдущая строка","Убрать последний конус"],
        ["next","Следующая строка","Добавить следующий конус"],["last","Последняя строка","Последняя вершина"]]){
        $(id).title=source?row:normal;$(id).setAttribute("aria-label",$(id).title);
      }
      track.max=step.max=limit();$("total").textContent="из "+limit();
      const m=model(code);
      $("bounds").textContent="X = 0…"+(m.W-1)+", Y = 0…"+(H-1)+". Начало слева вверху. Центр ("+
        (m.W-1)/2+", "+(H-1)/2+"). Якорь X = "+m.anchor+". Границы поля постоянны.";
      if(source)$("bounds").textContent+=" Строки считаются сверху с единицы. Все правила получают одно зерно с тритами 0, 1 и 2. Оранжевая черта отмечает его ширину."+
        (mix?" Рост прибавляется по модулю 3 только в занятых клетках исходного маятника.":"");
      draw(true);
    }
    function setRunning(on){
      clearTimeout(timer);timer=0;running=on;
      $("play").firstChild.textContent=on?"Ⅱ Пауза":"▶ Пускъ";
      press($("play"),on);
      if(on)schedule();else save();
    }
    function schedule(){
      timer=setTimeout(()=>{
        if(!running)return;
        frame=frame===limit()?1:frame+1;draw();schedule();
      },1000/speed);
    }
    function goto(k){
      frame=Math.min(limit(),Math.max(1,k));
      setRunning(false);step.value=frame;draw();
    }
    function resize(){
      const h=$("height"),n=$("turns");
      if(!h.checkValidity()||!n.checkValidity()){h.value=H;n.value=N;return}
      const end=frame===N;
      H=h.valueAsNumber;N=n.valueAsNumber;
      frame=end?N:Math.min(frame,N);
      setRunning(false);setup();
    }
    function select(n,expand=false){
      code=n;pointer=null;
      if(expand)all=false;
      draw(true);save();
    }
    function download(type){
      const name=["pendulum3",code,H,N,frame].join("-")+
        (source?"-from-"+source.code+"-"+source.frame+(mix?"-sum":"-row"):"");
      function send(blob){
        const link=document.createElement("a");link.href=URL.createObjectURL(blob);
        link.download=name+"."+type;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),10000);
      }
      if(type==="png"){
        render(focus);ctx.putImageData(raster,0,0);buffer.toBlob(send);return;
      }
      const lines=[];
      for(let i=0;i<focus.val.length;i+=focus.W)
        lines.push(focus.val.subarray(i,i+focus.W).join("").replace(/-1/g,"."));
      send(new Blob([lines.join("\n")],{type:"text/plain"}));
    }
    for(const n of rules){
      const rule=Array.from({length:7},(_,i)=>Math.floor(n/3**i)%3).join("");
      const title="Правило "+n+" · суммы 0…6 → "+rule;
      control("rules","rule-"+n,"△ "+n,title,()=>select(n));
      const box=document.createElement("div");
      box.className="t3-card";
      box.innerHTML='<div class="t3-caption"><b>'+n+'</b>　'+rule+'</div><div class="t3-plot"><div><canvas></canvas></div></div>';
      const canvas=box.querySelector("canvas"),plot=box.querySelector(".t3-plot");
      canvas.setAttribute("aria-label",title);
      box.onclick=()=>{if(all)select(n,true)};
      canvas.onpointermove=e=>{
        const r=canvas.getBoundingClientRect();
        pointer={n,x:Math.floor((e.clientX-r.left)*canvas.width/r.width),y:Math.floor((e.clientY-r.top)*canvas.height/r.height)};
        inspect();
      };
      canvas.onpointerleave=()=>{pointer=null;inspect()};
      stage.append(box);nodes.set(n,{box,canvas,plot});
    }
    control("rules","all","▦ Все 7","Сравнить семь правил на одном ходе",()=>{all=!all;pointer=null;draw(true);save()});
    for(const [i,label] of ["0","1","2","Пусто"].entries()){
      const item=document.createElement("span");
      item.innerHTML='<i></i>'+label+'　<b id="t3-num-'+i+'"></b>';
      if(i<3)item.firstChild.style.background=palette[i];
      $("legend").append(item);
    }
    control("exports","field","◇ На поле","Открыть выбранное правило на поле Ромба 2",()=>{
      dialog.close();
      onField({rule:code,height:H,turns:N,step:source?source.frame:frame,paint:paint.value,
        ...(source?{sourceRule:source.code,seedRow:frame,mix:Number(mix)}:{})});
    });
    control("exports","png","↓ PNG","Сохранить выбранное поле, пиксель на клетку",()=>download("png"));
    control("exports","txt","↓ TXT","Сохранить состояния и пустоты",()=>download("txt"));
    control("exports","close","✕ Назадъ","Вернуться к исходному полю Черновика 2",()=>dialog.close());
    control("run","first","|◀","Первая вершина",()=>goto(1));
    control("run","prev","◀","Убрать последний конус",()=>goto(frame-1));
    control("run","play","▶ Пускъ","Пуск или пауза троичного маятника",()=>setRunning(!running));
    control("run","next","▶","Добавить следующий конус",()=>goto(frame+1));
    control("run","last","▶|","Последняя вершина",()=>goto(limit()));
    control("rate","speed","◷ "+speed+" / с","Скорость в ходах за секунду",()=>{
      speed=speed>=32?1:Math.min(32,speed*2);
      $("speed").firstChild.textContent="◷ "+speed+" / с";setRunning(running);save();
    });
    track.oninput=()=>goto(track.valueAsNumber);
    step.onchange=()=>goto(step.validity.valid?step.valueAsNumber:frame);
    $("turns").onchange=$("height").onchange=resize;
    dialog.onkeydown=e=>{
      e.stopPropagation();
      if(e.target===paint)return;
      if(e.target.type==="number"){
        if(e.key==="Enter")e.target.blur();
        return;
      }
      if(e.key==="ArrowRight"||e.key==="ArrowLeft"){
        e.preventDefault();goto(frame+(e.key==="ArrowRight"?1:-1));
      }else if(e.code==="Space"){
        e.preventDefault();if(!e.repeat)setRunning(!running);
      }
    };
    const observer=new ResizeObserver(scale);
    dialog.onclose=()=>{
      if(dialog.open)return;
      setRunning(false);observer.disconnect();cache.clear();pointer=focus=raster=null;
      if(source){frame=source.frame;source=null;mix=false}
      buffer.width=0;
      for(const {canvas} of nodes.values())canvas.width=0;
    };
    window.addEventListener("pagehide",()=>{if(dialog.open)setRunning(false)});
    function open(link=false,fromField,seedSource=null){
      source=seedSource;mix=fromField?.mix===1;
      pause();
      draft=getPaint();
      if(!link){
        code=getCode();all=true;paint.value="draft";
        if(fromField){
          H=fromField.height;N=fromField.turns;frame=fromField.seedRow||fromField.step;paint.value=fromField.paint;
        }
      }
      dialog.showModal();
      observer.observe(stage);setup();setRunning(false);
      $("play").focus({preventScroll:true});
    }
    return {open};
  }
  return {mount};
})();
