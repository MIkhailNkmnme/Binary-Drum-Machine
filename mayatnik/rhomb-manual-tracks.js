// A command is [key on the 3×3 pad, number of cells, whole-source flag].
// One press has one label, even if a precise move takes several frames.
window.RhombManualTracks=(()=>{
  "use strict";
  const key=(dx,dy)=>4+dx+dy*3;
  const cache=new WeakMap();
  function compile(path) {
    let rows=cache.get(path);
    if (!rows || rows.length>path.length) cache.set(path,rows=[]);
    for (let i=rows.length;i<path.length;i++) {
      const [k,n]=path[i], last=rows[i-1];
      const dx=k%3-1,dy=Math.floor(k/3)-1;
      rows.push({end:(last?.end||0)+n,x:(last?.x||0)+n*dx,y:(last?.y||0)+n*dy,dx,dy});
    }
    return rows;
  }
  function length(path) {return compile(path).at(-1)?.end||0;}
  function pose(item,t) {
    const {path,x,y,h}=item;
    if (t<=0 || !path.length) return {x,y,h,step:-1,dx:0,dy:0};
    const rows=compile(path), total=rows.at(-1);
    const laps=Math.floor((t-1)/total.end), at=t-laps*total.end;
    let lo=0,hi=rows.length-1;
    while(lo<hi) {
      const m=(lo+hi)>>>1;
      if (rows[m].end<at) lo=m+1; else hi=m;
    }
    const p=rows[lo], left=p.end-at;
    return {x:x+laps*total.x+p.x-left*p.dx,y:y+laps*total.y+p.y-left*p.dy,
      h,step:lo,dx:p.dx,dy:p.dy,whole:!!path[lo][2],rest:path[lo][0]===4};
  }
  function validPath(path,max) {
    return Array.isArray(path) && path.every(p=>Array.isArray(p) && p.length===3 &&
      Number.isInteger(p[0]) && p[0]>=0 && p[0]<9 && Number.isSafeInteger(p[1]) &&
      p[1]>0 && p[1]<=max && (p[2]===0 || p[2]===1)) && length(path)<=max;
  }
  function valid(group,max) {
    return Array.isArray(group?.items) && Number.isInteger(group.index) && !!group.items[group.index] &&
      (group.shared===undefined || typeof group.shared==="boolean") &&
      (group.common===undefined ? !group.shared : validPath(group.common,max)) &&
      group.items.every(p=>p && Number.isInteger(p.h) && p.h>=3 && p.h<=4096 &&
        [p.x,p.y].every(v=>Number.isSafeInteger(v)&&Math.abs(v)<=max) && validPath(p.path,max));
  }
  function mount({pad,arrows,before,onAction,max}) {
    const labels=arrows.map(button=>{
      const wrap=document.createElement("div"), marks=document.createElement("div");
      wrap.className="rm-key";
      marks.className="rm-marks";
      button.before(wrap);
      wrap.append(button,marks);
      return marks;
    });
    const box=document.createElement("div");
    box.id="romb-manual-tracks";
    box.innerHTML=`<div class="rm-tabs" role="group" aria-label="Выбор ромба"></div>
      <div class="rm-mode gz-hx gz-pair gz-split romb-step-pair" role="group" aria-label="Маршруты ромбов">
        <button type="button" id="romb-track-own" class="gz-half gz-h0" title="Каждый ромб повторяет свою запись"><span class="gz-nm" data-user-label>Свои</span></button>
        <button type="button" id="romb-track-shared" class="gz-half gz-h1" title="Все ромбы повторяют общий цикл. При первом включении берётся копия выбранного пути"><span class="gz-nm" data-user-label>Общий</span></button>
      </div>
      <div class="rm-tools"><button type="button" class="gz-hx" id="romb-track-add" title="Добавить ромб со своим циклом"><span class="gz-nm">+ Ромб</span></button>
      <button type="button" class="gz-hx" id="romb-track-remove" aria-label="Убрать выбранный ромб" title="Убрать выбранный ромб"><span class="gz-nm">−</span></button></div>
      <div class="rm-settings"><label>Высота <input aria-label="Высота ромба в строках" id="romb-track-height" type="number" min="3" max="4096"></label>
      <div><label>X<input aria-label="Начало X" id="romb-track-x" type="number"></label><label>Y<input aria-label="Начало Y" id="romb-track-y" type="number"></label></div></div>`;
    pad.insertBefore(box,before);
    const [tabs,mode,tools,settings]=box.children;
    const [own,shared]=mode.children;
    own.onclick=()=>onAction("shared",false);
    shared.onclick=()=>onAction("shared",true);
    const [add,remove]=tools.children;
    const inputs=[...settings.querySelectorAll("input")];
    for(const [i,input] of inputs.entries()) {
      if(i) {input.min=-max;input.max=max;}
      input.onkeydown=e=>{
        if(e.key==="Enter") {e.preventDefault();input.blur();}
        if(e.key==="Escape") {e.stopPropagation();input.value=input.dataset.old;input.blur();}
      };
      input.onchange=()=>{
        if(input.value==="" || !input.checkValidity()) input.value=input.dataset.old;
        else onAction(["h","x","y"][i],input.valueAsNumber);
      };
    }
    add.onclick=()=>onAction("add");
    remove.onclick=()=>onAction("remove");
    let oldPath,oldCount=-1,current,marks=[];
    function number(path,step) {
      if(oldPath!==path || oldCount!==path.length) {
        for(const l of labels) l.replaceChildren();
        marks=path.map(([dir,n],i)=>{
          const mark=document.createElement("span");
          mark.textContent=i+1;
          mark.title="Ход "+(i+1)+" · "+n+" кл.";
          labels[dir].append(mark);
          return mark;
        });
        oldPath=path;oldCount=path.length;
      }
      if(current!==marks[step]) {
        current?.removeAttribute("data-current");
        current=marks[step];
        if(current) {
          current.setAttribute("data-current","");
          const list=current.parentElement;
          if(list.scrollHeight>list.clientHeight) {
            const dy=current.getBoundingClientRect().top-list.getBoundingClientRect().top;
            if(dy<0 || dy+current.offsetHeight>list.clientHeight) list.scrollTop+=dy;
          }
        }
      }
    }
    const none=[];
    function sync(group,path,step,busy) {
      number(path||none,step);
      const items=group?.items||none, item=items[group?.index];
      box.toggleAttribute("data-multiple",!!item);
      if (tabs.childElementCount!==items.length) {
        tabs.replaceChildren();
        items.forEach((_,i)=>{
          const b=document.createElement("button");
          b.type="button"; b.className="gz-hx";
          const label=document.createElement("span");
          label.className="gz-nm";label.textContent=i+1;
          b.append(label);
          b.setAttribute("aria-label","Ромб "+(i+1));
          b.onclick=()=>onAction("select",i);
          tabs.append(b);
        });
      }
      add.disabled=busy;
      remove.disabled=busy;
      if(!item)return;
      own.disabled=shared.disabled=busy;
      own.setAttribute("aria-pressed",String(!group.shared));
      shared.setAttribute("aria-pressed",String(!!group.shared));
      items.forEach((p,i)=>{
        const b=tabs.children[i];
        b.disabled=busy;
        b.setAttribute("aria-pressed",String(group.index===i));
        b.title="Ромб "+(i+1)+" · "+p.h+" строк · "+(group.shared ? group.common : p.path).length+" ходов";
      });
      [item.h,item.x,item.y].forEach((v,i)=>{
        const input=inputs[i];
        input.disabled=busy;
        if (input.dataset.old!==String(v)) input.value=input.dataset.old=String(v);
      });
    }
    return {sync};
  }
  return {key,pose,length,valid,validPath,mount};
})();
