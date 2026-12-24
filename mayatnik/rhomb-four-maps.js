// Two compact tables of diagrams beside the editable four-figure scene.
window.RhombFourMaps=function mountFourMaps({root,menu,tips,core,choose,redraw}) {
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
  let mode=new URLSearchParams(location.search).get("maps")==="patterns" ? "patterns" : "all";
  let lastGrid="",lastSelection="",lastPosition="",buttons=[],selected=null;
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
      mode=id;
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
      box.replaceChildren(fragment);
    }
  }
  function hide() {
    for(const box of tables) if(!box.hidden) box.hidden=true;
  }
  const panel=menu.closest("#romb-builder-tools");
  const average=document.getElementById("romb-current-average");
  function available() {
    if (mode==="off" || !panel || panel.hidden ||
        !root.classList.contains("rb-focus")) return null;
    const width=document.documentElement.clientWidth;
    const box=panel.getBoundingClientRect();
    const above=box.height>0 && box.top<innerHeight/3 && box.left<width*.55 && box.right>width*.45;
    const start=above ? Math.ceil(box.bottom)+6 : 36;
    const end=innerHeight-84;
    if(end-start<115) return null;
    return {start,end,width:Math.max(80,width-2*Math.min(Math.floor(width*.23),248))};
  }
  function paint(options,bank,cx,cy,radius) {
    if(mode==="off" || !panel || !root.classList.contains("rb-focus")) return hide();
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
    const zoom=average?.getBoundingClientRect();
    const tools=panel.getBoundingClientRect();
    const centered=tools.width && Math.abs((tools.left+tools.right)/2-cx)<12;
    const side=centered ? Math.max(radius,tools.width/2) : radius;
    const inset=Math.max(zoom?.width && zoom.left>width/2 ? width-zoom.left+12 : 72,width>=1000 ? 212 : 72);
    const pos=[width,h,Math.round(cx),Math.round(cy),Math.ceil(side),inset,mode].join("/");
    const moved=lastPosition!==pos;
    if(moved) {
      lastPosition=pos;
      const full=mode==="all", pattern=mode==="patterns", top=36, height=Math.max(44,h-top-76);
      // The cards stay attached to the field when its centre or scale changes.
      // On tight screens the two strips scroll vertically, never across the field.
      const minCard=full ? 21 : pattern ? 25 : 60, count=buttons.length/2, label=mode==="basic" ? 17 : 0;
      const headings=pattern ? 3*16 : 0;
      const gap=width<760 ? 3 : 8;
      const free=Math.floor(width/2-side-2*gap);
      const room=Math.max(minCard,free-(free-inset>=(full?152:126) ? inset : 0));
      let cols=1,cell=minCard,visible=0;
      if (pattern) {
        // Keep the 16 shape combinations together, in identical order on each side.
        cols=room>=4*minCard ? 4 : room>=2*minCard ? 2 : 1;
        cell=Math.max(minCard,Math.min(80,Math.floor(room/cols),Math.floor((height-headings)*cols/count)));
      } else for(let n=1;n<=(full?16:4);n++) {
        const size=Math.min(full?52:84,Math.floor(room/n));
        if(size<minCard) break;
        const fit=Math.min(size,Math.floor(height/Math.ceil(count/n))-label);
        const shown=Math.min(count,Math.floor(height/(minCard+label))*n);
        if (shown>visible || (shown===visible && fit>cell)) {
          cols=n;
          cell=Math.max(minCard,fit);
          visible=shown;
        }
      }
      // Keep each group of 16 related combinations on two complete rows.
      if(full && room>=8*minCard && height>=16*minCard) {
        cols=8;
        cell=Math.min(52,Math.floor(room/cols),Math.floor(height/16));
      }
      const block=cols*cell, rows=Math.ceil(count/cols);
      const contentHeight=rows*(cell+label)+headings;
      const tall=Math.min(height,contentHeight);
      const y=Math.max(top,Math.min(top+height-tall,Math.round(cy-tall/2)));
      for(const [i,box] of tables.entries()) {
        const anchor=i ? cx+side+gap : cx-side-block-gap;
        const x=Math.max(gap,Math.min(width-block-gap,Math.round(anchor)));
        box.style.cssText="--cells:"+cols+";--card:"+cell+"px;width:"+block+"px;height:"+tall+
          "px;left:"+x+"px;top:"+y+"px";
        box.classList.toggle("rb-map-dock",tall<contentHeight);
      }
    }
    for(const box of tables) if(box.hidden) box.hidden=false;
    if(selected && (changed || moved)) {
      const parent=selected.parentElement;
      if (selected.offsetTop<parent.scrollTop || selected.offsetTop+selected.offsetHeight>parent.scrollTop+parent.clientHeight)
        parent.scrollTop=selected.offsetTop;
    }
  }
  return {paint,hide,available};
};
