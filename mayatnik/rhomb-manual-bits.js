// One shared clock. Each column produces one displacement, including a rest.
window.RhombManualBits=(()=>{
  "use strict";
  const valid=rows=>Array.isArray(rows) && rows.length===4 &&
    rows.every(row=>typeof row==="string" && /^[01]{8}$/.test(row));
  const column=(loop,frame)=>Math.max(0,frame-(loop.bitStart??loop.first))%8;
  function motion(loop,frame) {
    const i=column(loop,frame);
    const [up,right,down,left]=loop.bits;
    return [right[i]-left[i],down[i]-up[i]];
  }
  function mount(pad,{toggle,edit,step}) {
    const key="zerk.romb.manual.bits";
    const group=document.createElement("div");
    group.id="romb-manual-bits";
    group.setAttribute("role","group");
    group.setAttribute("aria-label","Четыре направления по восемь бит");
    const names=["Вверх","Вправо","Вниз","Влево"];
    const inputs=Array.from("↑→↓←",(icon,i)=>{
      const label=document.createElement("label");
      label.className="gz-hx";
      label.title=names[i]+". Восемь бит слева направо. 1 — шаг, 0 — пауза.";
      const arrow=document.createElement("span");
      arrow.textContent=icon;
      const input=document.createElement("input");
      input.type="text";
      input.id="romb-bits-"+["up","right","down","left"][i];
      input.setAttribute("aria-label",names[i]+", 8 бит");
      input.inputMode="numeric";
      input.autocomplete="off";
      input.spellcheck=false;
      input.maxLength=8;
      input.pattern="[01]{8}";
      input.addEventListener("focus",()=>input.select());
      input.addEventListener("input",()=>{
        const digits=input.value.replace(/[^01]/g,"").slice(0,8);
        if (digits!==input.value) input.value=digits;
        const rows=read();
        edit(rows);
        remember(rows);
      });
      input.addEventListener("blur",()=>{input.value=input.value.padEnd(8,"0");});
      input.addEventListener("keydown",e=>{
        if (e.key==="Enter") {e.preventDefault(); input.blur();}
        if (/^[01]$/.test(e.key) && input.value.length===8 && input.selectionStart===input.selectionEnd) {
          const pos=Math.min(7,input.selectionStart);
          input.setSelectionRange(pos,pos+1);
        }
      });
      label.append(arrow,input);
      group.append(label);
      return input;
    });
    const read=()=>inputs.map(input=>input.value.padEnd(8,"0"));
    let previous;
    function remember(rows) {
      previous=rows;
      try { localStorage.setItem(key,JSON.stringify(rows)); } catch {}
    }
    function restore(rows,persist=false) {
      inputs.forEach((input,i)=>{input.value=rows[i];});
      previous=rows;
      if (persist) remember(rows);
    }
    let saved;
    try { saved=JSON.parse(localStorage.getItem(key)); } catch {}
    restore(valid(saved)?saved:["00000011","11000000","00110000","00001100"]);
    const bar=document.createElement("div");
    bar.className="gz-hx gz-pair gz-split romb-step-pair";
    bar.innerHTML='<button type="button" id="romb-bits-cycle" class="gz-half gz-h0" data-user-label aria-pressed="false">↻ 4×8</button>'+
      '<button type="button" id="romb-bits-step" class="gz-half gz-h1" data-user-label>▷│</button>';
    const [cycle,once]=bar.children;
    cycle.title="Включить или выключить цикл. Для движения нажмите ▶. Одновременные команды по двум осям дают диагональ, противоположные гасят друг друга.";
    cycle.setAttribute("aria-label","Цикл четырёх строк по восемь бит");
    once.title="Прочитать один столбец из четырёх бит и остановиться";
    once.setAttribute("aria-label",once.title);
    cycle.onclick=()=>toggle(read());
    once.onclick=()=>step(read());
    group.append(bar);
    pad.append(group);
    return {restore,capture:()=>previous,sync(loop,frame){
      const active=!!loop?.bits;
      cycle.setAttribute("aria-pressed",String(active));
      const next=active?column(loop,frame):0;
      group.style.setProperty("--next-bit",next);
      group.dataset.column=String(next+1);
      once.textContent="▷ "+(next+1)+"/8";
    }};
  }
  return {mount,motion,valid};
})();
