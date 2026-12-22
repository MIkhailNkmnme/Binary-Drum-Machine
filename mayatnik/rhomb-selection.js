/* A manual bit mask and an independent perimeter on the live source grid. */
(() => {
  "use strict";
  const key = "romb-2.manual-mask.v1";
  const id = (x,y) => x + "/" + y;
  const bit = value => value === 0 || value === 1;
  const validColor = value => /^#[0-9a-f]{6}$/i.test(value);

  // Bound the actual construction, excluding spare space in the field buffer.
  // Keep half-cell centres exact. The four diagonal extrema give the last layer.
  function measure({W,H,val}) {
    let left = W, right = -1, top = H, bottom = -1, total=0;
    let minSum = Infinity, maxSum = -Infinity, minDiff = Infinity, maxDiff = -Infinity;
    for (let y=0; y<H; y++) {
      const row = y*W;
      let a=W, b=-1;
      for (let x=0; x<W; x++) {
        if (!bit(val[row+x])) continue;
        if (a===W) a=x;
        b=x;
        total++;
      }
      if (b<0) continue;
      left=Math.min(left,a); right=Math.max(right,b);
      top=Math.min(top,y); bottom=y;
      minSum=Math.min(minSum,a+y); maxSum=Math.max(maxSum,b+y);
      minDiff=Math.min(minDiff,a-y); maxDiff=Math.max(maxDiff,b-y);
    }
    if (right<0) return null;
    const x=(left+right)/2, y=(top+bottom)/2;
    const last=Math.ceil(Math.max(maxSum-x-y,x+y-minSum,maxDiff-x+y,x-y-minDiff));
    return {x,y,last,total,layer:-1,bits:0};
  }

  function area({x,y,layer:r}) {
    if ((x+y)%1) return 2*r*r;
    return 2*r*(r+1)+Number(Number.isInteger(x));
  }

  // Only the two ends of each row belong to this shell. If just one
  // coordinate is half-integral the allowed distances are 1/2, 3/2, ...
  function shell({x,y,layer},{W,H,val}) {
    const radius=layer-(x+y)%1;
    let bits=0;
    const first=Math.max(0,Math.ceil(y-radius)), last=Math.min(H-1,Math.floor(y+radius));
    for (let row=first; row<=last; row++) {
      const dx=radius-Math.abs(row-y);
      const a=x-dx, b=x+dx;
      if (a>=0 && a<W && bit(val[row*W+a])) bits++;
      if (b!==a && b>=0 && b<W && bit(val[row*W+b])) bits++;
    }
    return bits;
  }

  // Integer columns whose centres lie in the closed Manhattan ball.
  function span({x,y}, row, radius) {
    const reach=radius-Math.abs(row-y);
    return [Math.ceil(x-reach), Math.floor(x+reach)];
  }

  // Follow the two staircases in opposite directions, with no internal lines.
  function perimeter(ctx,center,X,Y) {
    if (!area(center)) return;
    // A centre between two columns needs half a step to reach either one.
    const radius=center.layer-(center.x%1);
    const first=Math.ceil(center.y-radius), last=Math.floor(center.y+radius);
    ctx.beginPath();
    for (let y=first; y<=last; y++) {
      const x=X(span(center,y,center.layer)[1]+1);
      if (y===first) ctx.moveTo(x,Y(y));
      else ctx.lineTo(x,Y(y));
      ctx.lineTo(x,Y(y+1));
    }
    for (let y=last; y>=first; y--) {
      const x=X(span(center,y,center.layer)[0]);
      ctx.lineTo(x,Y(y+1));
      ctx.lineTo(x,Y(y));
    }
    ctx.closePath();
    ctx.stroke();
  }

  function mount({anchor,canvas,pause,redraw}) {
    const group=document.createElement("div");
    group.className="romb-control-group romb-view-group";
    group.dataset.rombGroup="selection";
    group.setAttribute("role","group");
    group.setAttribute("aria-label","Выделение шаблона и рамка от центра");
    group.innerHTML='<div class="romb-group-title" data-icon="◇">Выделение</div>';
    anchor.after(group);

    function button(icon,label,title,click,parent=group) {
      const node=document.createElement("button");
      node.type="button";
      node.className=parent===group ? "gz-hx" : "gz-half gz-h"+parent.childElementCount;
      node.title=title;
      node.setAttribute("aria-label",title);
      node.innerHTML=(icon ? '<span class="gz-ic" aria-hidden="true">'+icon+'</span>' : '')+
        '<span class="gz-nm">'+label+'</span>';
      node.addEventListener("click",click);
      parent.append(node);
      return node;
    }
    function pair(title) {
      const p=document.createElement("div");
      p.className="gz-hx gz-pair gz-split romb-step-pair";
      p.setAttribute("role","group");
      p.setAttribute("aria-label",title);
      group.append(p);
      return p;
    }
    function output() {
      const out=document.createElement("output");
      out.style.cssText="width:100%;text-align:center;font:12px/1.4 monospace;color:var(--cyan)";
      group.append(out);
      return out;
    }
    let scene=null, center=null, stroke=null, editing=false, saved=null;
    let cells=new Map(), color="#ff619b";
    try {
      const data=JSON.parse(localStorage.getItem(key));
      if (data && validColor(data.color) && Array.isArray(data.cells) && data.cells.every(c=>
        Array.isArray(c) && c.length===3 && Number.isSafeInteger(c[0]) && Number.isSafeInteger(c[1]) && bit(c[2]))) {
        saved=data;
        if (localStorage.getItem(key+".hidden")!=="yes") cells=restore();
        color=saved.color;
      }
      const last=localStorage.getItem(key+".color");
      if (!saved && validColor(last)) color=last;
    } catch { /* Storage may be unavailable. The drawing tools still work. */ }

    function restore() {
      return new Map(saved.cells.map(c=>[id(c[0],c[1]),c]));
    }
    function hideSaved(hidden) {
      try { localStorage.setItem(key+".hidden",hidden ? "yes" : "no"); } catch { /* Session only. */ }
    }
    const manual=button("✎","Вручную","Выделять биты по одному или проведением. Повторное касание снимает выделение. Shift — сдвиг поля",()=>{
      if (!editing) pause();
      setEditing(!editing);
    });
    const tint=button("■","Цвет","Выбрать цвет ручного шаблона и рамки",()=>{
      window.ZerkColor.open(input,tint);
    });
    const input=document.createElement("input");
    input.type="hidden";
    input.setAttribute("aria-label","Цвет выделения");
    input.addEventListener("change",()=>{
      color=input.value;
      try { localStorage.setItem(key+".color",color); } catch { /* Session only. */ }
      sync();
      redraw();
    });
    group.append(input);
    const save=button("↓","Сохранить","Сохранить один шаблон с цветом в этом браузере, заменив предыдущий",()=>{
      const data={color,cells:[...cells.values()]};
      try {
        localStorage.setItem(key,JSON.stringify(data));
        hideSaved(false);
        saved=data;
        sync("Сохранено · "+cells.size);
      } catch { sync("Не сохранено"); }
    });
    const actions=pair("Ручной шаблон");
    const load=button("","Вернуть","Вернуть сохранённый шаблон и его цвет",()=>{
      cells=restore();
      hideSaved(false);
      color=saved.color;
      sync();
      redraw();
    },actions);
    const clear=button("","Снять","Убрать ручное выделение с поля, сохранив запись",()=>{
      cells.clear();
      hideSaved(true);
      sync();
      redraw();
    },actions);
    const info=output();
    const plus=button("＋","От центра","Показать центр, затем добавлять по одному слою ромба",()=>step(1));
    const edge=button("⇥","До края","Расширить рамку до последнего бита текущего построения",()=>step("end"));
    const radial=pair("Рамка от центра");
    const minus=button("","− Слой","Убрать один слой рамки",()=>step(-1),radial);
    const reset=button("","Снять","Снять рамку от центра",()=>{
      center=null;
      sync();
      redraw();
    },radial);
    const count=output();

    function setEditing(on) {
      editing=on;
      if (!on) stroke=null;
      canvas.toggleAttribute("data-mask-edit",on);
      manual.setAttribute("aria-pressed",String(on));
      sync();
    }
    function sync(message) {
      save.disabled=clear.disabled=!cells.size;
      load.disabled=!saved;
      input.value=color;
      tint.querySelector(".gz-ic").style.color=color;
      info.textContent=message || "Биты · "+cells.size;
      manual.disabled=!scene;
      edge.disabled=plus.disabled=!scene || !!center && center.layer===center.last;
      plus.setAttribute("aria-pressed",String(!!center));
      reset.disabled=minus.disabled=!center;
      if (!center) {
        count.removeAttribute("title");
        count.textContent=scene ? "◇ —" : "Нужно основное поле";
        return;
      }
      const places=area(center), bits=center.bits;
      count.textContent="◇ "+center.layer+" · "+places+(bits===places ? "" : " · "+bits+" бит");
      count.title="Слой "+center.layer+". Клеток в ромбе "+places+", записанных битов "+bits+
        ". Центр ("+(center.x-scene.origin)+", "+(center.y-scene.rowOrigin)+")";
    }
    function step(delta) {
      if (!scene) return;
      pause();
      if (!center) center=measure(scene.field);
      if (!center) { count.textContent="Поле пусто"; return; }
      if (delta==="end") {
        center.layer=center.last;
        center.bits=center.total;
      } else if (delta<0) {
        center.bits-=shell(center,scene.field);
        if (--center.layer<0) center=null;
      } else if (center.layer<center.last) {
        center.layer++;
        center.bits+=shell(center,scene.field);
      }
      sync();
      redraw();
    }

    // The viewport already converts quarter turns to logical canvas events.
    function point(event) {
      const rect=canvas.getBoundingClientRect();
      const u=((event.clientX-rect.left)*canvas.width/rect.width-scene.x)/scene.scale;
      const v=((event.clientY-rect.top)*canvas.height/rect.height-scene.y)/scene.scale;
      return scene.square ? [(u-v)*Math.SQRT1_2+scene.origin,(u+v)*Math.SQRT1_2] : [u+scene.origin,v];
    }
    function trace(event) {
      const {W,H,val}=scene.field;
      const [x,y]=point(event);
      const [a,b]=stroke.last;
      if (![x,y,a,b].every(Number.isFinite)) return;
      function visit(col,row) {
        if (col<0 || col>=W || row<0 || row>=H) return;
        const value=val[row*W+col];
        if (!bit(value)) return;
        const cx=col-scene.origin, cy=row-scene.rowOrigin;
        const name=id(cx,cy);
        stroke.remove ??= cells.get(name)?.[2]===value;
        if (stroke.remove) cells.delete(name);
        else cells.set(name,[cx,cy,value]);
      }
      // Walk through every grid crossing between pointer events. A segment
      // passing exactly through a corner enters only the diagonal cell.
      let col=Math.floor(a), row=Math.floor(b);
      const endX=Math.floor(x), endY=Math.floor(y);
      const dx=Math.sign(x-a), dy=Math.sign(y-b);
      visit(col,row);
      while (col!==endX || row!==endY) {
        const tx=col===endX ? Infinity : (col+Number(dx>0)-a)/(x-a);
        const ty=row===endY ? Infinity : (row+Number(dy>0)-b)/(y-b);
        if (tx<=ty) col+=dx;
        if (ty<=tx) row+=dy;
        visit(col,row);
      }
      stroke.last=[x,y];
      sync();
      redraw();
    }
    canvas.addEventListener("pointerdown",event=>{
      if (!scene || !editing || event.shiftKey || event.button!==0 || !event.isPrimary || stroke) return;
      event.stopImmediatePropagation();
      event.preventDefault();
      pause();
      canvas.setPointerCapture(event.pointerId);
      stroke={pointer:event.pointerId,last:point(event)};
      trace(event);
    },true);
    canvas.addEventListener("pointermove",event=>{
      if (stroke?.pointer===event.pointerId) trace(event);
    },true);
    for (const type of ["pointerup","pointercancel","lostpointercapture"]) {
      canvas.addEventListener(type,event=>{
        if (stroke?.pointer!==event.pointerId) return;
        if (type==="pointerup") trace(event);
        stroke=null;
      },true);
    }
    document.addEventListener("keydown",event=>{
      if (editing && event.key==="Escape" && !event.defaultPrevented) setEditing(false);
    });
    setEditing(false);

    function paint(ctx,next) {
      if (!next) {
        if (scene) {
          scene=center=null;
          setEditing(false);
        }
        return;
      }
      const first=!scene;
      const changed=first || scene.field.val!==next.field.val || scene.frame!==next.frame;
      scene=next;
      if (changed && (first || center || stroke)) {
        stroke=center=null;
        sync();
      }
      if (!cells.size && !center) return;
      const {field:{W,H,val},x,y,scale,square,origin,rowOrigin}=scene;
      ctx.save();
      if (square) {
        ctx.translate(x,y);
        ctx.rotate(-Math.PI/4);
      }
      const X=col=>square ? (col-origin)*scale : Math.floor(x+(col-origin)*scale)+.5;
      const Y=row=>square ? row*scale : Math.floor(y+row*scale)+.5;
      ctx.lineWidth=1;
      ctx.fillStyle=ctx.strokeStyle=color;
      ctx.globalAlpha=.58;
      for (const [cx,cy,value] of cells.values()) {
        const col=cx+origin, row=cy+rowOrigin;
        if (col>=W || row>=H || col<0 || row<0 || val[row*W+col]!==value) continue;
        ctx.fillRect((square ? 0 : x)+cx*scale,(square ? 0 : y)+row*scale,scale,scale);
      }
      ctx.globalAlpha=1;
      if (center) perimeter(ctx,center,X,Y);
      ctx.restore();
    }
    return {paint};
  }
  window.RhombSelection={mount};
})();
