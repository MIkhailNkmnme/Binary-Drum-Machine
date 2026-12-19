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
  function mount({pad,arrows,before,onAction}) {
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
      <button type="button" class="gz-hx" id="romb-track-remove" aria-label="Убрать выбранный ромб" title="Убрать выбранный ромб"><span class="gz-nm">−</span></button></div>`;
    pad.insertBefore(box,before);
    const [tabs,mode,tools]=box.children;
    const [own,shared]=mode.children;
    own.onclick=()=>onAction("shared",false);
    shared.onclick=()=>onAction("shared",true);
    const [add,remove]=tools.children;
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
        b.dataset.height=p.h;
        b.setAttribute("aria-pressed",String(group.index===i));
        b.title="Ромб "+(i+1)+" · "+p.h+" строк · "+(group.shared ? group.common : p.path).length+" ходов";
      });
    }
    return {sync};
  }
  // Shapes use the builder's cell-centre coordinates. Only the preview moves
  // while dragging, so the accumulated field is replayed once on release.
  function editor(canvas,{redraw,ready,commit,menu}) {
    const {nearestMagnet,anchors}=window.MayatnikRhombBuilder;
    let scene,drag;
    function paint(ctx,data) {
      if (!data) {
        scene=drag=null;
        delete canvas.dataset.trackEdit;
        delete canvas.dataset.trackGrip;
        return;
      }
      canvas.dataset.trackEdit="";
      const {x,y,scale,ratio,square,origin,items,index}=data;
      const unit=scale/ratio;
      const project=p=>{
        const a=p.x+.5-origin,b=p.y+.5;
        return {x:x/ratio+unit*(square?(a+b)*Math.SQRT1_2:a),
          y:y/ratio+unit*(square?(b-a)*Math.SQRT1_2:b)};
      };
      const active=drag?.index??index,p=drag?.preview||items[active];
      const c=project(p),ends=anchors(p).slice(0,4).map(project);
      const handles=[0,2].map(i=>{
        const sign=i===0?-1:1;
        const r=Math.max((p.h-1)*unit/2,18)*sign*(square?Math.SQRT1_2:1);
        return {x:c.x+(square?r:0),y:c.y+r,sign};
      });
      scene={...data,unit,project,handles};
      ctx.save();ctx.setTransform(ratio,0,0,ratio,0,0);
      const cyan="#70f4ed",green="#b4ff74";
      function line(points,color,dash=[]) {
        ctx.beginPath();ctx.setLineDash(dash);
        for(const v of points)ctx.lineTo(v.x,v.y);
        ctx.lineWidth=1;ctx.strokeStyle=color;ctx.stroke();
      }
      function dot(v,size,color) {
        ctx.beginPath();ctx.setLineDash([]);
        ctx.moveTo(v.x,v.y-size);ctx.lineTo(v.x+size,v.y);
        ctx.lineTo(v.x,v.y+size);ctx.lineTo(v.x-size,v.y);ctx.closePath();
        ctx.fillStyle="#0a1420";ctx.fill();ctx.strokeStyle=color;ctx.lineWidth=1.5;ctx.stroke();
      }
      line([...ends,ends[0]],cyan,[4,3]);
      for(const v of handles) {
        line([ends[v.sign===1?2:0],v],cyan);
        dot(v,5,cyan);
        ctx.fillStyle=cyan;ctx.fillRect(Math.round(v.x)-1,Math.round(v.y)-1,2,2);
      }
      const snap=drag?.snap;
      if(snap) {
        for(const l of snap.lines||[])line(l.map(project),green,[4,4]);
        dot(project(snap),4,green);
      }
      const text=p.h+" стр."+(snap?" · "+snap.label:"");
      ctx.font="12px 'Zerk Teletype',monospace";ctx.textBaseline="middle";
      const w=ctx.measureText(text).width+10;
      const bounds=canvas.getBoundingClientRect(),panel=menu.getBoundingClientRect();
      const right=canvas.width/ratio-w;
      let left=Math.max(0,Math.min(right,c.x-w/2)),top=handles[0].y-28;
      if (top<0)top=handles[1].y+8;
      if (top+bounds.top<panel.bottom && top+bounds.top+17>panel.top &&
          left+bounds.left<panel.right && left+bounds.left+w>panel.left) {
        left=c.x+bounds.left>panel.left+panel.width/2 ? panel.right-bounds.left+2 : panel.left-bounds.left-w-2;
      }
      if (left<0 || left>right) {ctx.restore();return;}
      ctx.fillStyle="#081923e6";ctx.fillRect(left,top,w,17);
      ctx.fillStyle=snap?green:"#daf9ff";ctx.fillText(text,left+5,top+8);
      ctx.restore();
    }
    function pointer(e) {
      const r=canvas.getBoundingClientRect();
      return {x:(e.clientX-r.left)*canvas.width/r.width/scene.ratio,y:(e.clientY-r.top)*canvas.height/r.height/scene.ratio};
    }
    function hit(v,touch) {
      const {index,handles,items,project,unit,square}=scene;
      const distance=p=>Math.hypot(v.x-p.x,v.y-p.y);
      const near=handles.find(p=>distance(p)<(touch?13:9));
      if(near)return {index,kind:"size",sign:near.sign};
      for(const i of [index,...items.keys()]) {
        const p=items[i],c=project(p),dx=Math.abs(c.x-v.x),dy=Math.abs(c.y-v.y);
        if((square?Math.max(dx,dy)*Math.SQRT2:dx+dy)<=(p.h-1)*unit/2+(touch?6:3))
          return {index:i,kind:"move"};
      }
    }
    canvas.addEventListener("pointerdown",e=>{
      if(!scene || drag || !ready() || !e.isPrimary || e.button!==0)return;
      const start=pointer(e),pick=hit(start,e.pointerType==="touch");
      if(!pick)return;
      e.preventDefault();e.stopImmediatePropagation();
      canvas.setPointerCapture(e.pointerId);
      drag={...pick,id:e.pointerId,start,original:scene.items[pick.index],items:scene.items};
      redraw();
    },true);
    canvas.addEventListener("pointermove",e=>{
      if(!scene || !ready())return;
      const v=pointer(e);
      if(!drag) {
        const pick=hit(v,false);
        if(pick)canvas.dataset.trackGrip=pick.kind;else delete canvas.dataset.trackGrip;
        return;
      }
      if(e.pointerId!==drag.id)return;
      e.preventDefault();e.stopImmediatePropagation();
      const {start,original:o,items,index,sign}=drag;
      const {field,unit,square}=scene;
      const a=(v.x-start.x)/unit,b=(v.y-start.y)/unit;
      if (!drag.preview && Math.hypot(a,b)*unit<2)return;
      const dx=square?(a-b)*Math.SQRT1_2:a,dy=square?(a+b)*Math.SQRT1_2:b;
      const snap=(points,center)=>e.altKey?null:nearestMagnet({field,items,index,current:o,unit,drag},points,center);
      const p={...o};
      if(drag.kind==="move") {
        p.x+=dx;p.y+=dy;
        drag.snap=snap(anchors(p),p);
        p.x=Math.round(p.x+(drag.snap?.dx||0));
        p.y=o.y+Math.round(dy+(drag.snap?.dy||0));
      } else {
        const end=o.y+sign*(o.h-1)/2;
        drag.snap=snap([{x:o.x,y:end+dy}]);
        p.h=Math.max(3,Math.min(4096,o.h+Math.round(sign*(dy+(drag.snap?.dy||0)))));
        p.y=o.y+sign*(p.h-o.h)/2;
      }
      drag.preview=p;redraw();
    },true);
    function finish(apply) {
      const d=drag;
      drag=null;
      if(canvas.hasPointerCapture(d.id))canvas.releasePointerCapture(d.id);
      if(apply && ready()) {
        const p=d.preview||d.original,o=d.original;
        commit(d.index,p.x-o.x,Math.floor(p.y)-Math.floor(o.y),p.h);
      } else redraw();
    }
    for(const type of ["pointerup","pointercancel","lostpointercapture"])
      canvas.addEventListener(type,e=>{if(drag?.id===e.pointerId)finish(type==="pointerup");},true);
    document.addEventListener("keydown",e=>{
      if(drag && e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();finish(false);}
    },true);
    return {paint};
  }
  return {key,pose,length,valid,validPath,mount,editor};
})();
