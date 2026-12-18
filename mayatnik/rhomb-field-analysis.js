/* Сравнение матриц одного кадра. Цвет поля и масштаб камеры здесь не участвуют. */
window.RhombFieldAnalysis=(()=>{
  "use strict";
  const format=n=>n.toLocaleString("ru-RU");
  function percent(count,total) {
    if (!total) return "—";
    const value=format(100*count/total);
    return (count && value==="0"?"< 0,001":count<total && value==="100"?"> 99,999":value)+" %";
  }
  const flags=[["salutSeed","Салют 10/01"],["zeroPairEmpty","0 на 0 → ∅"],["zeroPairOne","0 на 0 → 1"],["zeroVoidEmpty","0 на ∅ → ∅"],
    ["zeroFrontOne","1 спереди"],["zeroNeedsOne","1 сзади"],["bottomTriangle","▽ Вниз"]];
  // Индекс — пара значений в порядке ∅, 0, 1. Отличия при уменьшении
  // перекрывают совпадения, чтобы на карте оставались даже одиночные точки.
  const types=[0,3,4,3,1,5,4,5,2];
  const colors=["#071219","#162f3d","#335467","#ee82bd","#59edde","#ffbf54"];
  function compare(a,b,limit=960,maxHeight=limit/2) {
    const top=!!(a.bottomBase || b.bottomBase);
    const w=Math.min(a.w,b.w), h=top?Math.max(a.h,b.h):Math.min(a.h,b.h);
    const start=f=>(top?0:Math.floor((f.h-h)/2))*f.w+Math.floor((f.w-w)/2);
    const startA=start(a), startB=start(b), cells=w*h;
    const scale=Math.min(1,limit/w,maxHeight/h);
    const width=Math.max(1,Math.round(w*scale)), height=Math.max(1,Math.round(h*scale));
    const map=new Uint8Array(width*height), counts=Array(9).fill(0);
    const columns=new Uint32Array(w);
    for (let x=0;x<w;x++) columns[x]=Math.floor(x*width/w);
    for (let y=0;y<h;y++) {
      const row=Math.floor(y*height/h)*width;
      let ai=startA+y*a.w, bi=startB+y*b.w;
      for (let x=0;x<w;x++,ai++,bi++) {
        const code=3*(y<a.h?a.bits[ai]+1:0)+(y<b.h?b.bits[bi]+1:0);
        counts[code]++;
        const i=row+columns[x];
        if (types[code]>map[i]) map[i]=types[code];
      }
    }
    const diff=cells-counts[0]-counts[4]-counts[8];
    return {w,h,width,height,map,counts,cells,diff,ones:diff-counts[1]-counts[3],
      top,cropped:a.w!==b.w || (!top && a.h!==b.h)};
  }
  function el(tag,cls,text) {
    const node=document.createElement(tag);
    if (cls) node.className=cls;
    if (text!=null) node.textContent=text;
    return node;
  }
  function button(title,text,action) {
    const btn=el("button","gz-hx");
    btn.type="button";
    btn.title=title;
    btn.setAttribute("aria-label",title);
    const label=el("span","gz-nm",text);
    label.dataset.userLabel="";
    btn.append(label);
    btn.onclick=action;
    return btn;
  }
  function draw(canvas,result) {
    const {width,height,map}=result;
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext("2d"), img=ctx.createImageData(width,height);
    const rgb=colors.map(c=>parseInt(c.slice(1),16));
    for (let i=0;i<map.length;i++) {
      const c=rgb[map[i]], k=i*4;
      img.data[k]=c>>16;img.data[k+1]=(c>>8)&255;img.data[k+2]=c&255;img.data[k+3]=255;
    }
    ctx.putImageData(img,0,0);
  }
  function explanation(a,b,r) {
    const s=a.settings,t=b.settings;
    const gate=s.zeroFrontOne!==t.zeroFrontOne || s.zeroNeedsOne!==t.zeroNeedsOne;
    if (!r.diff && gate && [s,t].every(o=>o.buildMode==="xor" && o.zeroVoidEmpty && !o.zeroPairEmpty && !o.zeroPairOne))
      return "При XOR входящий 0 сохраняет записанный бит. С правилом «0 на ∅ → ∅» он сохраняет и пустоту. Поэтому проверка единицы спереди или сзади здесь не меняет результат.";
    if (!r.diff) return "Все сопоставленные клетки совпадают. Цвета, масштаб и поворот экрана в расчёт не входят.";
    if (!r.ones) return "Единицы совпадают. Разница только между нулём и пустотой. При одинаковом цвете их не видно.";
    return "В "+format(r.ones)+" клетках единица есть только в одном из полей. Приглушённым цветом показаны совпадения.";
  }
  // Считаем по собственным размерам поля, даже если у пары сравнивается только центр.
  function balance({bits,w,h,contour},inside) {
    let one=0,zero=0,cells=0;
    function count(start,end) {
      cells+=end-start;
      for (let i=start;i<end;i++) {
        if (bits[i]===1) one++;
        else if (bits[i]===0) zero++;
      }
    }
    if (!inside) count(0,w*h);
    else for (const [row,ranges] of contour()) {
      // Отражённые участки могут перекрываться. Каждую клетку учитываем один раз.
      let next=0;
      ranges.sort((a,b)=>a[0]-b[0]);
      for (const [left,right] of ranges) {
        if (right<next) continue;
        count(row*w+Math.max(left,next),row*w+right+1);
        next=right+1;
      }
    }
    return {one,zero,empty:cells-one-zero,cells};
  }
  function balancePanel(fields) {
    const panel=el("section","analysis-balance"), head=el("div","balance-head");
    const table=el("table"), header=table.createTHead().insertRow();
    const labels=["1 · Единицы","0 · Нули","∅ · Пустоты"];
    for (const label of ["Поле",...labels,"1 − 0"]) {
      const th=el("th","",label);
      th.scope="col";
      header.append(th);
    }
    const body=table.createTBody(), cache=new Map();
    const full=button("Считать все клетки каждого поля","Всё поле",()=>show(false));
    const shape=button("Считать только клетки внутри контура фигуры","Контур",()=>show(true));
    head.append(el("strong","","Баланс клеток"));
    if (fields.every(f=>f.contour)) head.append(full,shape);
    else head.append(el("span","","Всё поле"));
    panel.append(head,table);
    function show(inside) {
      full.setAttribute("aria-pressed",String(!inside));
      shape.setAttribute("aria-pressed",String(inside));
      table.setAttribute("aria-label",inside?"Баланс внутри контура":"Баланс по всей площади каждого поля");
      if (!cache.has(inside)) cache.set(inside,fields.map(f=>balance(f,inside)));
      body.replaceChildren();
      cache.get(inside).forEach(({one,zero,empty,cells},i)=>{
        const row=body.insertRow(), name=el("th","","Поле "+(i+1));
        name.scope="row";
        name.append(el("small","",format(cells)+" кл."));
        row.append(name);
        for (const [index,n] of [one,zero,empty].entries()) {
          const cell=row.insertCell();
          cell.dataset.label=labels[index];
          cell.append(el("b","",format(n)),el("small","",percent(n,cells)));
        }
        const diff=one-zero;
        row.insertCell().textContent=(diff>0?"+":diff<0?"−":"")+format(Math.abs(diff));
      });
    }
    show(false);
    return panel;
  }
  function render(body,fields,frame) {
    const choices=el("div","analysis-pairs"), detail=el("div","analysis-detail");
    const limit=Math.max(120,Math.min(960,body.clientWidth-12));
    const pairs=[];
    for (let i=0;i<fields.length;i++) for (let j=i+1;j<fields.length;j++) {
      const a=fields[i], b=fields[j], r=compare(a,b,limit,Math.floor(window.innerHeight*.35));
      const name=(i+1)+" ↔ "+(j+1);
      const tab=button("Поля "+(i+1)+" и "+(j+1)+" · отличий "+format(r.diff),name,()=>show(pair));
      tab.append(el("strong","","Δ "+format(r.diff)));
      const pair={i,j,r,tab,note:explanation(a,b,r)};
      choices.append(tab);pairs.push(pair);
    }
    const info=el("div","analysis-settings");
    fields.forEach(({w,h,settings:s},i)=>{
      const line=el("div");
      line.append(el("b","","Поле "+(i+1)),el("span","",format(w)+" × "+format(h)),
        el("span","",[s.buildMode.toUpperCase(),...flags.filter(([k])=>s[k]).map(([,name])=>name)].join(" · ")));
      info.append(line);
    });
    body.replaceChildren(balancePanel(fields),choices,detail,info);
    function show(pair) {
      const {i,j,r,note}=pair;
      for (const p of pairs) p.tab.setAttribute("aria-pressed",String(p===pair));
      const total=el("div","analysis-total",r.diff ?
        "Различаются "+format(r.diff)+" из "+format(r.cells)+" · "+percent(r.diff,r.cells) :
        (r.cropped?"Общая область совпадает":"Поля совпадают")+" · "+format(r.cells)+" клеток");
      const canvas=el("canvas");
      canvas.setAttribute("aria-label","Карта отличий полей "+(i+1)+" и "+(j+1)+", кадр "+frame);
      draw(canvas,r);
      const legend=el("div","analysis-legend");
      for (const [label,code,rev] of [["0 ↔ ∅",3,1],["1 ↔ ∅",6,2],["1 ↔ 0",7,5]]) {
        const cell=el("div"), [left,right]=label.split(" ↔ ");
        cell.style.setProperty("--mark",colors[types[code]]);
        cell.append(el("b","",label+" · "+format(r.counts[code]+r.counts[rev])),
          el("span","",left+" → "+right+"   "+format(r.counts[code])),
          el("span","",right+" → "+left+"   "+format(r.counts[rev])));
        legend.append(cell);
      }
      detail.replaceChildren(total,el("p","analysis-note",note),canvas,
        el("div","analysis-order","Клетки поля "+(i+1)+" → поля "+(j+1)),legend);
      if (r.top && (r.cropped || fields[i].h!==fields[j].h)) detail.prepend(el("p","analysis-warning",
        "Поля совмещены по верхней строке. Недостающие снизу клетки считаются пустыми."+(r.cropped?" Сравнены центральные "+r.w+" столбцов.":"")));
      else if (r.cropped) detail.prepend(el("p","analysis-warning","Размеры разные. Сравнён общий центр "+r.w+" × "+r.h+". Края вне него не учтены."));
    }
    show(pairs[0]);
  }
  function mount(toggle,active,pause,collect) {
    const dialog=el("dialog");
    dialog.id="romb-analysis";
    dialog.setAttribute("aria-labelledby","romb-analysis-title");
    const head=el("div","analysis-head"), title=el("strong","","Анализ полей");
    title.id="romb-analysis-title";
    head.append(title,button("Закрыть анализ","×",()=>dialog.close()));
    const body=el("div","analysis-body");
    dialog.append(head,body);
    document.body.append(dialog);
    dialog.addEventListener("keydown",e=>e.stopPropagation());
    let raf;
    dialog.onclose=()=>{cancelAnimationFrame(raf);body.replaceChildren();};
    function open() {
      if (dialog.open) return;
      pause();
      title.textContent="Анализ полей";
      body.textContent="Жду общий кадр…";
      dialog.showModal();
      const until=performance.now()+90000;
      function check() {
        if (!dialog.open) return;
        try {
          const fields=collect();
          if (!fields) {
            if (performance.now()>until) throw Error("Расчёт ещё идёт. Дождитесь общего кадра и повторите анализ.");
            raf=requestAnimationFrame(check);
            return;
          }
          title.textContent="Анализ полей · Кадр "+format(fields[0].frame);
          render(body,fields,fields[0].frame);
        } catch(e) {body.textContent=e.message;}
      }
      raf=requestAnimationFrame(check);
    }
    const text="Баланс единиц, нулей и пустот по каждому полю и сравнение пар на одном кадре";
    const menu=button(text,"Анализ",open), quick=button(text,"Анализ",open);
    menu.id="romb-stack-analysis";
    quick.id="romb-stack-quick";
    toggle.after(menu);
    active.append(quick);
    return count=>{
      menu.disabled=quick.hidden=count<2;
      menu.title=menu.disabled?"Сначала включите «+ Поле» и измените параметр":text;
    };
  }
  return {mount,compare};
})();
