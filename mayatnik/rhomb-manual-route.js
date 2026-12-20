/* Клетки считаем включительно, ход измеряем от центра до центра. */
window.RhombManualRoute=(()=>{
  "use strict";
  // Рёбра, на которых лежит данная клетка. Общая средняя строка
  // принадлежит обеим половинам, двойная даёт два соседних основания.
  function edges(x,y,n,h) {
    const r=((y%h)+h)%h;
    const d=Math.min(r,h-1-r);
    const reach=h===n?r:d;
    if (Math.abs(x)>reach) return 0;
    if (h!==n && reach===n-1)
      return (r===n-1?1:32) | (x===-reach?10:0) | (x===reach?20:0);
    const bottom=h!==n && r>=n;
    return (reach===n-1?1:0) | (x===-reach?(bottom?8:2):0) | (x===reach?(bottom?16:4):0);
  }
  function distance(x,y,dx,dy,n,h) {
    let last=edges(x,y,n,h);
    // Вертикаль периодична. Наклонный луч за пределами полосы
    // треугольников может войти в неё только с одной стороны.
    const first=dx?Math.max(1,-dx*x-n+1):1;
    const end=dx?n-1-dx*x:h;
    if (first>1) last=0;
    for (let i=first;i<=end;i++) {
      const mask=edges(x+dx*i,y+dy*i,n,h);
      if ((mask & ~last) || (mask && dy && x+dx*i===0 && (mask&30))) return i;
      last=mask;
    }
    return 0;
  }
  function mount({pad,hint,arrows,read,redraw,showGuides,beforeChange}) {
    let origin=null;
    const toggle=document.createElement("button");
    toggle.id="romb-manual-precise";toggle.type="button";toggle.className="gz-hx";
    toggle.style.gridColumn="1 / -1";
    toggle.title="Закрепить разметку. Задайте длину и нажмите стрелку. Каждый шаг даёт один кадр.";
    toggle.setAttribute("aria-label",toggle.title);
    toggle.setAttribute("aria-controls","romb-precise");
    toggle.innerHTML='<span class="gz-nm" data-user-label>Точный ход</span>';
    const box=document.createElement("div");
    box.id="romb-precise";
    box.innerHTML=`<select id="romb-length-mode" aria-label="Длина хода" title="До следующей стороны или угла по направлению стрелки">
      <option value="edge">До границы</option>
      <option value="steps">Число шагов</option>
      <option value="height">На высоту</option>
      <option value="width">На ширину</option>
      <option value="side">Вдоль ската</option>
      <option value="tile">Вся фигура</option>
    </select><label>Шагов <input id="romb-length" type="number" min="1" step="1" value="1" inputmode="numeric" aria-label="Число шагов"></label>
    <small title="Стрелки показывают число шагов до следующей границы. Прочерк означает, что луч не встречает её.">Шаги на стрелках</small>`;
    const mode=box.querySelector("select"), input=box.querySelector("input");
    const names=arrows.map(b=>b.title);
    const icons=arrows.map(b=>b.firstChild.textContent);
    pad.insertBefore(toggle,hint);pad.insertBefore(box,hint);
    function count(dx,dy,p=read()) {
      if (!origin) return 1;
      if (!p) return 0;
      const n=(p.width+1)/2;
      const a=p.anchor||origin;
      switch(mode.value) {
        case "edge":return distance(p.x-a.x,p.y-a.y,dx,dy,n,p.height);
        case "height":return n;
        case "width":return p.width;
        case "side":return n-1;
        case "tile":return p.height;
        default:return input.validity.valid && input.valueAsNumber>0?input.valueAsNumber:0;
      }
    }
    let wasActive=false;
    function sync() {
      if (!origin && !wasActive && toggle.hasAttribute("aria-pressed")) return;
      wasActive=!!origin;
      const p=origin && read();
      box.hidden=!p;
      toggle.setAttribute("aria-pressed",String(!!origin));
      toggle.setAttribute("aria-expanded",String(!!p));
      if (p) {
        const n=(p.width+1)/2;
        input.max=String(p.left);
        box.querySelector("label").hidden=mode.value!=="steps";
        box.querySelector("small").hidden=mode.value!=="edge";
        for (const [i,name,k] of [[2,"Высота",n],[3,"Ширина",p.width],[4,"Скат",n-1],[5,"Фигура",p.height]]) {
          const text=name+" · "+k;
          if (mode.options[i].text!==text) mode.options[i].text=text;
        }
        mode.options[5].hidden=p.height===n || p.height===p.width;
      }
      arrows.forEach((b,i)=>{
        if (i===4) return;
        const dx=i%3-1,dy=Math.floor(i/3)-1;
        const k=p?count(dx,dy,p):1;
        const outside=p && k>p.left;
        b.disabled=!k || !!outside || !!p?.busy;
        const text=icons[i]+(p && mode.value==="edge"?(b.disabled?"–":k):"");
        const face=b.firstChild;
        if (face.textContent!==text) face.textContent=text;
        face.style.fontSize=text.length>4?"9px":text.length>2?"11px":p && mode.value==="edge"?"13px":"17px";
        const label=!p?names[i]:names[i].split(" · ").pop()+" · "+(outside?"Достигнут предел кадров":
          k?k+" ш. → X "+(p.x+k*dx)+" · Y "+(p.y+k*dy):mode.value==="edge"?"Нет пересечения":"Введите целое число шагов");
        b.title=label;b.setAttribute("aria-label",label);
      });
    }
    function restore(value) {origin=value||null;sync();}
    toggle.onclick=()=>{
      const p=read();
      if (!p) return;
      beforeChange?.();
      if (!origin) showGuides();
      restore(origin?null:{x:p.anchor?.x??p.x,y:p.anchor?.y??0});
      redraw();
    };
    mode.onchange=sync;input.oninput=sync;
    return {get origin(){return origin;},sync,restore,count};
  }

  function dimensions(ctx,{project,cx,at,n,radius,middle,scale,ratio,w,h}) {
    const apex=project(cx,at), left=project(cx-radius,middle),right=project(cx+radius,middle);
    const base=project(cx,middle);
    const up=[(apex[0]-base[0])/(middle-at)/scale,(apex[1]-base[1])/(middle-at)/scale];
    const across=[-up[1],up[0]];
    const offset=(p,v,k)=>[p[0]+v[0]*k,p[1]+v[1]*k];
    const top=offset(apex,across,-radius*scale);
    const shift=15*ratio;
    const width=2*n-1;
    ctx.save();
    ctx.setLineDash([]);
    ctx.font=document.documentElement.classList.contains("romb-draft-two") ? (12*ratio)+"px 'Zerk Teletype',monospace" : "bold "+(12*ratio)+"px monospace";
    ctx.textAlign="center";ctx.textBaseline="middle";
    ctx.lineWidth=ratio;
    function badge(p,angle,text) {
      const span=ctx.measureText(text).width+9*ratio;
      ctx.save();
      ctx.translate(...p);ctx.rotate(angle);
      ctx.fillStyle="#061722";
      ctx.fillRect(-span/2,-9*ratio,span,18*ratio);
      ctx.fillStyle="#ffd493";
      ctx.fillText(text,0,ratio);
      ctx.restore();
    }
    function size(a,b,v,text) {
      const p=offset(a,v,shift),q=offset(b,v,shift);
      const t=Math.atan2(q[1]-p[1],q[0]-p[0]);
      const unit=[Math.cos(t),Math.sin(t)];
      ctx.strokeStyle="#89e4e7";ctx.beginPath();
      ctx.moveTo(...p);ctx.lineTo(...q);
      for(const [start,end,k] of [[a,p,1],[b,q,-1]]) {
        ctx.moveTo(...start);ctx.lineTo(...offset(end,v,4*ratio));
        const tip=offset(end,unit,k*5*ratio);
        ctx.moveTo(...offset(tip,v,2*ratio));ctx.lineTo(...end);ctx.lineTo(...offset(tip,v,-2*ratio));
      }
      ctx.stroke();
      badge([(p[0]+q[0])/2,(p[1]+q[1])/2],t,text);
    }
    if(n*scale<108*ratio) {
      const k=119*ratio;
      badge([Math.max(k,Math.min(w-k,base[0])),Math.max(12*ratio,Math.min(h-12*ratio,Math.max(left[1],right[1])+shift))],0,
        "↕ "+n+" кл.  ↔ "+width+" кл.  ↘ "+(n-1)+" ш.");
    } else {
      size(top,left,across.map(t=>-t),n+" кл.");
      size(left,right,up.map(t=>-t),width+" кл.");
      const side=[right[1]-apex[1],apex[0]-right[0]];
      const len=Math.hypot(...side);
      size(apex,right,side.map(t=>t/len),(n-1)+" шаг.");
    }
    ctx.restore();
  }
  return {mount,dimensions};
})();
