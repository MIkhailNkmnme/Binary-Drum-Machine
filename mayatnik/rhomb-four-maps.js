// Two compact tables of diagrams beside the editable four-figure scene.
window.RhombFourMaps=function mountFourMaps({root,menu,tips,core,choose,redraw,stop,assign}) {
  const cw="→↓←↑",ccw="←↑→↓",out="↑→↓←",inside="↓←↑→";
  const preset=(name,moves,extra={})=>({name,moves,layout:"full",forms:"TTTT",pace:"together",order:"1234",...extra});
  const basics=[
    preset("Наружу",out),preset("К центру",inside),
    preset("По часовой",cw),preset("Против",ccw),
    preset("Вправо","→→→→"),preset("Влево","←←←←"),
    preset("Вверх","↑↑↑↑"),preset("Вниз","↓↓↓↓"),
    preset("Через центр",inside,{pace:"through"}),preset("Вбок",cw,{pace:"through"}),
    preset("1 2 3 4",inside,{pace:"turns"}),preset("1 3 2 4",inside,{pace:"turns",order:"1324"}),
    ...[["Наружу",out],["К центру",inside],["По часовой",cw],["Против",ccw]].map(([name,moves])=>preset(name,moves,{layout:"pin"})),
    ...[["А ↻ Б ↺",cw,ccw],["А ↺ Б ↻",ccw,cw],["Врозь",out,inside],["Встреча",inside,out]]
      .map(([name,moves,other])=>preset(name,moves,{layout:"pair",other})),
    preset("Ромбы",out,{forms:"DDDD"}),preset("Ромбы ↻",cw,{forms:"DDDD"}),
    preset("△ ◇ △ ◇",cw,{forms:"TDTD"}),preset("◇ △ ◇ △",ccw,{forms:"DTDT"})
  ];
  const all=Array.from({length:256},(_,i)=>[6,4,2,0].map(bit=>tips.arrows[(i>>bit)&3]).join(""));
  // Each side has the same three groups. Bits from high to low follow
  // top, right, bottom, left, so opposite cards differ only by the flip.
  const patterns=[false,true].flatMap(flip=>["full","pin","pair"].flatMap(layout=>
    Array.from({length:16},(_,mask)=>({
      layout,flip,moves:out,forms:[8,4,2,1].map(bit=>mask&bit ? "D" : "T").join("")
    }))));
  const bar=document.createElement("div");
  bar.className="rb-map-tabs";
  bar.setAttribute("role","group");
  bar.setAttribute("aria-label","Миникарты построений");
  menu.append(bar);
  const tables=[0,1].map(i=>{
    const box=document.createElement("div");
    box.className="rb-map-table";
    box.setAttribute("role","group");
    box.setAttribute("aria-label",i ? "Миникарты справа" : "Миникарты слева");
    box.hidden=true;
    root.append(box);
    return box;
  });
  const requested=new URLSearchParams(location.search).get("maps");
  let mode=["basic","patterns","all"].includes(requested) ? requested : "all";
  if(!requested) try {
    const saved=localStorage.getItem("romb-four-maps-mode");
    if(["basic","patterns","all","off"].includes(saved)) mode=saved;
  } catch {}
  let lastGrid="",lastSelection="",lastPosition="",buttons=[],selected=null;
  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
  const gripHeight=24, layouts=new Map();
  const key=(i)=>"romb-four-maps-1-"+mode+"-"+i;
  function layout(i) {
    const name=key(i);
    if(!layouts.has(name)) {
      let value;
      try { value=JSON.parse(localStorage.getItem(name)); } catch {}
      layouts.set(name,value && typeof value==="object" && !Array.isArray(value) ? value : {});
    }
    return layouts.get(name);
  }
  function remember(i) {
    try {localStorage.setItem(key(i),JSON.stringify(layout(i)));} catch {}
  }
  function change(i,values) {
    layouts.set(key(i),values);
    remember(i);
    lastPosition="";
    redraw();
  }
  let fieldView,transfer;
  const preview=document.createElement("canvas");
  preview.setAttribute("aria-hidden","true");
  preview.style.cssText="position:fixed;inset:0;z-index:2147483646;pointer-events:none;width:100%;height:100%;";
  const pen=preview.getContext("2d");
  function sector(button,event) {
    const rect=button.querySelector("canvas").getBoundingClientRect();
    const x=event.clientX-rect.left-rect.width/2,y=event.clientY-rect.top-rect.height/2;
    if(Math.abs(y)>rect.height/2 || Math.abs(x)>rect.width/2) return null;
    const side=Math.abs(x)>Math.abs(y)?(x>0?1:3):(y>0?2:0);
    const item=buttons.find(entry=>entry.b===button).item;
    const second=item.other && [x,y,-x,-y][side]>0;
    return {side,arrow:(second?item.other:item.moves)[side]};
  }
  function highlight(event) {
    const x=event.clientX,y=event.clientY;
    const {arrow,side}=transfer;
    const w=document.documentElement.clientWidth,h=innerHeight;
    if(preview.width!==w || preview.height!==h) {preview.width=w;preview.height=h;}
    pen.clearRect(0,0,w,h);
    const under=document.elementFromPoint(x,y);
    const label=under?.closest("[data-motion-side]");
    let target=null,best=Infinity;
    if(fieldView && (label || under===fieldView.canvas || under?.closest("#romb-construction-editor"))) {
      const {canvas,parts,bank,originX,originY,unit}=fieldView;
      const rect=canvas.getBoundingClientRect();
      for(const [i,{points}] of parts().entries()) {
        const route=i%4,group=Math.floor(i/4);
        const path=new Path2D();
        let mx=0,my=0;
        for(const [u,v] of points) {
          const px=rect.left+originX+u*unit,py=rect.top+originY+v*unit;
          path.lineTo(px,py);
          mx+=px;my+=py;
        }
        path.closePath();
        if(label ? group!==bank||route!==Number(label.dataset.motionSide) : !pen.isPointInPath(path,x,y)) continue;
        const score=Math.hypot(mx/points.length-x,my/points.length-y)+(bank===group?0:1);
        if(score<best) {target={route,group,path};best=score;}
      }
      if(target) {
        pen.save();pen.beginPath();pen.rect(rect.left,rect.top,rect.width,rect.height);pen.clip();
        pen.fillStyle=tips.colors[target.route]+"44";pen.strokeStyle=tips.colors[target.route];
        pen.lineWidth=2;pen.fill(target.path);pen.stroke(target.path);pen.restore();
      }
    }
    const px=clamp(x,33,w-33),py=y>58?y-32:y+32;
    pen.save();pen.translate(px,py);pen.rotate(side*Math.PI/2);
    pen.beginPath();pen.moveTo(-23,-17);pen.lineTo(23,-17);pen.lineTo(0,22);pen.closePath();
    pen.fillStyle="#071a27";pen.fill();pen.strokeStyle=tips.colors[side];pen.lineWidth=2;pen.stroke();pen.restore();
    pen.fillStyle=tips.colors[side];pen.font="bold 19px system-ui";pen.textAlign="center";pen.textBaseline="middle";
    pen.fillText(arrow,px,py);
    if(target) {
      const name=(fieldView.pair?(target.group?"Б":"А"):"")+(target.route+1);
      const tx=clamp(px+28,14,w-14);
      pen.fillStyle=tips.colors[target.route];pen.fillRect(tx-13,py-11,26,22);
      pen.fillStyle="#071a27";pen.font="bold 13px system-ui";pen.fillText(name,tx,py);
    }
    return target;
  }
  function cancelTransfer() {
    if(!transfer)return;
    const old=transfer;transfer=null;
    preview.remove();
    if(old.button.hasPointerCapture(old.id)) old.button.releasePointerCapture(old.id);
  }
  window.addEventListener("blur",cancelTransfer);
  window.addEventListener("keydown",e=>{
    if(transfer && e.key==="Escape"){e.preventDefault();e.stopPropagation();transfer.block();cancelTransfer();}
  },true);
  const handles=tables.map((box,i)=>{
    const head=document.createElement("div"),grip=document.createElement("button"),reset=document.createElement("button");
    head.className="rb-map-head";
    grip.type=reset.type="button";
    const side=i ? "правую" : "левую";
    grip.className="rb-map-grip";
    grip.title="Переместить "+side+" панель · нажатие сворачивает · двойное возвращает на место";
    grip.setAttribute("aria-label",grip.title);
    reset.title="Вернуть "+side+" панель на место";
    reset.setAttribute("aria-label",reset.title);
    reset.textContent="↺";
    head.append(grip,reset);
    const home=()=>change(i,{});
    reset.onclick=home;
    let toggleTimer;
    grip.ondblclick=()=>{clearTimeout(toggleTimer);home();};
    const move=(x,y)=>{
      const dx=Math.max(0,document.documentElement.clientWidth-box.offsetWidth-4);
      const dy=Math.max(0,innerHeight-box.offsetHeight-4);
      x=clamp(Math.round(x)-2,0,dx);y=clamp(Math.round(y)-2,0,dy);
      Object.assign(box.style,{left:(x+2)+"px",top:(y+2)+"px"});
      Object.assign(layout(i),{x:dx ? x/dx : 0,y:dy ? y/dy : 0,fold:box.hasAttribute("data-folded")});
      box.toggleAttribute("data-manual",true);
    };
    let drag=null,blockClick=false;
    box.addEventListener("pointerdown",e=>{
      if(e.button!==0 || !e.isPrimary || e.target===reset) return;
      blockClick=false;
      if(e.target!==grip) {
        const button=e.target.closest(".rb-map");
        if(!button || mode==="patterns" || transfer || !fieldView) return;
        const source=sector(button,e);
        if(!source)return;
        e.stopPropagation();
        transfer={...source,id:e.pointerId,x:e.clientX,y:e.clientY,button,block:()=>{blockClick=true;}};
        button.setPointerCapture(e.pointerId);
        return;
      }
      const rect=box.getBoundingClientRect();
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:rect.left,top:rect.top,old:{...layout(i)},mode};
      grip.setPointerCapture(e.pointerId);
    });
    box.addEventListener("pointermove",e=>{
      if(transfer?.id===e.pointerId) {
        if(!transfer.moved) {
          if(Math.hypot(e.clientX-transfer.x,e.clientY-transfer.y)<5) return;
          transfer.moved=blockClick=true;
          stop();
          if(!transfer)return;
          document.body.append(preview);
        }
        highlight(e);
        return;
      }
      if(!drag || drag.id!==e.pointerId || drag.mode!==mode || !e.buttons) return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(!drag.moved && Math.hypot(dx,dy)<5) return;
      if(!drag.moved) {
        drag.moved=blockClick=true;
        box.toggleAttribute("data-moving",true);
      }
      move(drag.left+dx,drag.top+dy);
    });
    function end(e) {
      if(transfer?.id===e.pointerId) {
        const {arrow,moved}=transfer;
        const target=moved && e.type==="pointerup" && highlight(e);
        cancelTransfer();
        if(target) assign(target.route,arrow,target.group);
        return;
      }
      if(!drag || drag.id!==e.pointerId) return;
      const old=drag;drag=null;
      box.removeAttribute("data-moving");
      if(!old.moved || mode!==old.mode) return;
      if(e.type==="pointercancel") change(i,old.old);
      else remember(i);
    }
    for(const event of ["pointerup","pointercancel","lostpointercapture"]) box.addEventListener(event,end);
    box.addEventListener("click",e=>{
      if(blockClick && e.detail){e.stopImmediatePropagation();e.preventDefault();blockClick=false;}
    },true);
    grip.onclick=e=>{
      clearTimeout(toggleTimer);
      const group=mode;
      const toggle=()=>{
        if(mode===group && !box.hidden) change(i,{...layout(i),fold:!box.hasAttribute("data-folded")});
      };
      // Do not move the grip out from under the second click.
      if(e.detail===0) toggle();
      else if(e.detail===1) toggleTimer=setTimeout(toggle,320);
    };
    grip.onkeydown=e=>{
      const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(!dir && e.key!=="Home") return;
      e.preventDefault();e.stopPropagation();
      if(!dir) return home();
      const rect=box.getBoundingClientRect(),step=e.shiftKey?1:10;
      move(rect.left+step*dir[0],rect.top+step*dir[1]);
      remember(i);
    };
    return {head,grip,reset};
  });
  for (const [id,text] of [["all","256 ходов"],["patterns","Узоры"],["basic","24 карты"],["off","Скрыть"]]) {
    const b=document.createElement("button");
    b.type="button";
    b.className="gz-hx";
    b.dataset.maps=id;
    if (id==="patterns") {
      b.title="96 сочетаний узора, формы и переворота";
      b.setAttribute("aria-label","Узоры · 96 сочетаний");
    }
    const span=document.createElement("span");
    span.className="gz-nm";
    span.textContent=text;
    b.append(span);
    b.setAttribute("aria-pressed",String(mode===id));
    b.addEventListener("click",()=>{
      cancelTransfer();
      mode=id;
      try {localStorage.setItem("romb-four-maps-mode",mode);} catch {}
      for(const tab of bar.children) tab.setAttribute("aria-pressed",String(tab===b));
      if (mode==="off") hide();
      redraw();
    });
    bar.append(b);
  }
  // Each miniature uses an isolated first frame from the same Pascal generator.
  function sample(item) {
    const n=16,L=n-1,opt={vertexRoute:"construction",fourLayout:item.layout,
      fourForms:item.forms,fourRebuild:"tip",fourDirections:item.moves,fourPace:"together",
      fourPath:"vertical",buildMode:"xor",fourFlip:item.flip,fourB:{directions:item.other||item.moves,travel:L}};
    const {columns,height}=tips.dimensions(n,L,item.moves,opt);
    const f=core.field(columns,height,"empty");
    f.fourTravel=L;
    tips.advance(f,0,opt,null,core.accumulateBit,n);
    const size=2*n-1,img=document.createElement("canvas");
    img.width=img.height=size;
    const ctx=img.getContext("2d");
    for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
      const bit=f.val[(y+(height-size)/2)*columns+x+(columns-size)/2];
      if(bit<0) continue;
      const side=Math.abs(x-L)>Math.abs(y-L) ? (x>L ? 1 : 3) : (y>L ? 2 : 0);
      ctx.fillStyle=tips.colors[side]+(mode==="patterns" ? (bit ? "ff" : "30") : (bit ? "af" : "21"));
      ctx.fillRect(x,y,1,1);
    }
    return img;
  }
  function diagram(item,images) {
    if (mode==="patterns") {
      const image=sample(item);
      image.setAttribute("aria-hidden","true");
      return image;
    }
    const key=item.layout+item.forms+!!item.flip;
    if(!images.has(key)) images.set(key,sample(item));
    const icon=document.createElement("canvas");
    icon.width=icon.height=96;
    icon.setAttribute("aria-hidden","true");
    const ctx=icon.getContext("2d");
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(images.get(key),1,1,94,94);
    const vectors=[[0,-1],[1,0],[0,1],[-1,0]];
    for(const [bank,moves] of (item.other ? [item.moves,item.other] : [item.moves]).entries()) {
      for(let i=0;i<4;i++) {
        const [dx,dy]=vectors[i],offset=item.other ? (bank?15:-15) : 0;
        ctx.save();
        ctx.translate(48+dx*30-dy*offset,48+dy*30+dx*offset);
        const factor=item.other ? .55 : item.name ? .72 : 1;
        ctx.scale(factor,factor);
        ctx.rotate(tips.arrows.indexOf(moves[i])*Math.PI/2);
        ctx.beginPath(); ctx.moveTo(0,13); ctx.lineTo(0,-13);
        ctx.moveTo(-10,-3);ctx.lineTo(0,-13);ctx.lineTo(10,-3);
        ctx.lineJoin=ctx.lineCap="round";
        ctx.lineWidth=11;ctx.strokeStyle="#040e16";ctx.stroke();
        ctx.lineWidth=6;ctx.strokeStyle=tips.colors[i];ctx.stroke();
        ctx.restore();
      }
    }
    return icon;
  }
  function build(items) {
    buttons=[];selected=null;lastSelection="";
    const images=new Map();
    for(const [index,box] of tables.entries()) {
      const count=items.length/2;
      box.classList.toggle("rb-all-maps",mode!=="basic");
      box.classList.toggle("rb-patterns",mode==="patterns");
      box.scrollTop=0;
      const fragment=document.createDocumentFragment();
      for(const item of items.slice(index*count,(index+1)*count)) {
        const b=document.createElement("button");
        const type=item.layout==="pair" ? "2 × 4" : item.layout==="pin" ? "Вертушка" : "Серп";
        b.type="button";b.className="rb-map";
        if (mode==="patterns") {
          const orientation=item.flip ? "Перевёрнутый" : "Исходный";
          if (item.forms==="TTTT") {
            const head=document.createElement("div");
            head.className="rb-pattern-title";
            head.textContent=type+" · "+(item.flip ? "Переворот" : "Исходный");
            fragment.append(head);
          }
          const sides=["Сверху","справа","снизу","слева"];
          const figures=Array.from(item.forms,(form,i)=>sides[i]+(form==="D" ? " ромб" : " треугольник"));
          b.title=[type,orientation+" узор",figures.join(", ")].join(" · ");
        } else b.title=[type,item.name,item.moves,item.other].filter(Boolean).join(" · ");
        if(mode!=="patterns") {
          b.dataset.motionCard="";
          b.title+=" · Потяните треугольник со стрелкой на фигуру поля, чтобы задать ей направление";
        }
        b.setAttribute("aria-label",b.title);
        b.setAttribute("aria-pressed","false");
        b.append(diagram(item,images));
        if (item.name) {
          const caption=document.createElement("span");
          caption.textContent=item.name;
          b.append(caption);
        }
        b.addEventListener("click",()=>choose(item,mode));
        fragment.append(b);
        buttons.push({b,item});
      }
      box.replaceChildren(handles[index].head,fragment);
    }
  }
  function hide() {
    fieldView=null;
    cancelTransfer();
    for(const box of tables) if(!box.hidden) box.hidden=true;
  }
  const panel=menu.closest("#romb-builder-tools");
  // Размеры панелей зависят от окна, а не от положения и масштаба поля.
  function panelRoom(width) {
    const target=mode==="basic"?160:mode==="patterns"?148:208;
    return Math.min(target,Math.max(mode==="basic"?42:28,Math.floor(width*.18)));
  }
  function available() {
    if (mode==="off" || !panel || panel.hidden ||
        !root.classList.contains("rb-focus")) return null;
    const width=document.documentElement.clientWidth;
    const box=panel.getBoundingClientRect();
    const above=box.height>0 && box.top<innerHeight/3 && box.left<width*.55 && box.right>width*.45;
    const start=above ? Math.max(72,Math.ceil(box.bottom)+6) : 72;
    const end=innerHeight-84;
    if(end-start<115) return null;
    return {start,end,width:Math.max(80,width-2*(panelRoom(width)+12))};
  }
  function paint(options,bank,scene) {
    if(mode==="off" || !panel || !root.classList.contains("rb-focus")) return hide();
    fieldView={...scene,bank,pair:tips.paired(options)};
    const moves=tips.movement(options,bank);
    const grid=mode!=="all" ? mode : [mode,options.fourLayout,options.fourForms,options.fourFlip].join("/");
    if(lastGrid!==grid) {
      build(mode==="patterns" ? patterns : mode==="basic" ? basics : all.map(moves=>({moves,layout:options.fourLayout,
        forms:options.fourForms,flip:options.fourFlip})));
      lastGrid=grid;
    }
    const current=[grid,moves,options.fourPace,options.fourOrder,options.fourForms,options.fourLayout,
      options.fourB?.directions,options.fourFlip,!!options.fourSource,bank].join("/");
    const changed=lastSelection!==current;
    if(changed) {
      selected?.setAttribute("aria-pressed","false");
      selected=buttons.find(({item})=>mode==="all" ? item.moves===moves :
        mode==="patterns" ? !options.fourSource && item.layout===options.fourLayout &&
          item.forms===options.fourForms && item.flip===!!options.fourFlip :
        !options.fourFlip && !options.fourSource && item.moves===tips.movement(options) &&
        item.layout===options.fourLayout && item.forms===options.fourForms &&
        item.pace===options.fourPace && (item.pace!=="turns" || item.order===options.fourOrder) &&
        (!item.other || item.other===options.fourB?.directions))?.b;
      selected?.setAttribute("aria-pressed","true");
      lastSelection=current;
    }
    const width=document.documentElement.clientWidth,h=innerHeight;
    const pos=[width,h,mode].join("/");
    const moved=lastPosition!==pos;
    if(moved) {
      lastPosition=pos;
      const tools=panel.getBoundingClientRect();
      const gap=width<760 ? 3 : 8;
      const dock=document.getElementById("romb-builder-exit")?.getBoundingClientRect();
      const top=Math.max(40,Math.ceil(dock?.bottom<h/3 ? dock.bottom+6 : 0));
      const rail=root.querySelector("#romb-view-group .romb-zoom-rail");
      const zoom=rail && getComputedStyle(rail).visibility!=="hidden" ? rail.getBoundingClientRect() : null;
      const lens=zoom?.width && document.getElementById("romb-current-average")?.getBoundingClientRect();
      const railLeft=lens?.width ? Math.min(lens.left,zoom.left) : zoom?.left;
      const full=mode==="all",pattern=mode==="patterns";
      const minCard=full ? 24 : pattern ? 26 : 42, count=buttons.length/2, label=mode==="basic" ? 17 : 0;
      const headings=pattern ? 3*16 : 0;
      for(const [i,box] of tables.entries()) {
        const state=layout(i),manual=Number.isFinite(state.x) && Number.isFinite(state.y);
        const room=panelRoom(width);
        const folded=state.fold ?? (width<480 && !manual);
        const reserve=i && zoom?.width && railLeft>width/2 ? Math.ceil(width-railLeft)+gap : 0;
        const inset=reserve+room<width/3 ? reserve : 0;
        const edge=i ? width-gap-inset-room : gap;
        let start=top,end=Math.max(top+gripHeight+minCard+label,h-76);
        if(!manual && reserve && !inset) {
          if(zoom.top-start>end-zoom.bottom) end=zoom.top-gap;
          else start=zoom.bottom+gap;
        }
        if(!manual && tools.width && edge<tools.right+gap && edge+room>tools.left-gap &&
           tools.bottom>start && tools.top<end) {
          if(tools.top-start>end-tools.bottom) end=tools.top-gap;
          else start=tools.bottom+gap;
        }
        const tight=end-start<gripHeight+minCard+label;
        if(tight){start=top;end=h-42;}
        const height=Math.max(minCard+label,Math.floor(end-start-gripHeight));
        let cols=1,cell=minCard,visible=0;
        if(pattern) {
          cols=room>=4*minCard ? 4 : room>=2*minCard ? 2 : 1;
          cell=Math.max(minCard,Math.min(80,Math.floor(room/cols),Math.floor((height-headings)*cols/count)));
        } else for(let n=1;n<=(full?16:4);n++) {
          const size=Math.min(full?52:84,Math.floor(room/n));
          if(size<minCard) break;
          const fit=Math.min(size,Math.floor(height/Math.ceil(count/n))-label);
          const shown=Math.min(count,Math.floor(height/(minCard+label))*n);
          if(shown>visible || (shown===visible && fit>cell)) {
            cols=n;cell=Math.max(minCard,fit);visible=shown;
          }
        }
        if(full && room>=8*minCard && height>=16*minCard) {
          cols=8;cell=Math.min(52,Math.floor(room/cols),Math.floor(height/16));
        }
        const block=Math.min(Math.max(1,width-4),folded?56:cols*cell);
        const contentHeight=Math.ceil(count/cols)*(cell+label)+headings;
        const tall=Math.min(Math.max(1,h-4),gripHeight+(folded ? 0 : Math.min(height,contentHeight)));
        const x=manual ? 2+state.x*(width-block-4) : i ? width-block-gap-inset : gap;
        const y=manual ? 2+state.y*(h-tall-4) : folded ? start : (start+end-tall)/2;
        box.style.cssText="--cells:"+cols+";--card:"+cell+"px;width:"+block+"px;height:"+tall+
          "px;left:"+clamp(Math.round(x),2,width-block-2)+"px;top:"+clamp(Math.round(y),2,h-tall-2)+"px";
        box.classList.toggle("rb-map-dock",tall<contentHeight+gripHeight);
        box.toggleAttribute("data-folded",folded);
        box.toggleAttribute("data-manual",manual);
        const {grip,reset}=handles[i];
        grip.setAttribute("aria-expanded",String(!folded));
        reset.hidden=block<60;
        if(folded) box.scrollTop=0;
      }
    }
    for(const box of tables) if(box.hidden) box.hidden=false;
    if(selected && (changed || moved)) {
      const parent=selected.parentElement;
      if (parent.hasAttribute("data-folded")) return;
      if (selected.offsetTop<parent.scrollTop+gripHeight || selected.offsetTop+selected.offsetHeight>parent.scrollTop+parent.clientHeight)
        parent.scrollTop=selected.offsetTop-gripHeight;
    }
  }
  window.addEventListener("resize",()=>{
    if(tables.some(box=>!box.hidden)) redraw();
  });
  return {paint,hide,available};
};
