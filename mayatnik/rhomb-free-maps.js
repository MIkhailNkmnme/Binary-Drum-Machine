/* Free builder. Columns are headings, rows are crops of the same first pass. */
"use strict";
window.RhombFreeMaps=function({root,panel,sample,normalize,choose}) {
  const shapes={full:"Ромб",top:"Верх",bottom:"Низ",left:"Слева",right:"Справа"};
  const headings=[[1,0,"вправо"],[0,1,"вниз"],[-1,0,"влево"],[0,-1,"вверх"],
    [1,1,"вправо вниз"],[-1,1,"влево вниз"],[-1,-1,"влево вверх"],[1,-1,"вправо вверх"]];
  const cards=[];
  const tables=["Прямые ходы","Диагональные ходы"].map((label,i)=>{
    const table=document.createElement("div");
    table.className="rb-map-table rb-all-maps rb-free-maps";
    table.setAttribute("role","group");
    table.setAttribute("aria-label",label);
    table.hidden=true;
    root.append(table);
    for(const cut of Object.keys(shapes)) for(const [x,y,name] of headings.slice(4*i,4*i+4)) {
      const b=document.createElement("button"), image=document.createElement("canvas");
      b.type="button";
      b.className="rb-map";
      image.width=image.height=72;
      image.setAttribute("aria-hidden","true");
      const item={b,image,cut,x,y,name:shapes[cut]+" · "+name};
      cards.push(item);
      b.append(image);
      b.onclick=()=>choose(item);
      table.append(b);
    }
    return table;
  });

  function diagram({image,cut,x,y},p,tile,square) {
    const ctx=image.getContext("2d"), {W,H,val}=tile;
    ctx.clearRect(0,0,72,72);
    ctx.save();
    ctx.translate(36,36);
    if(square) ctx.rotate(-Math.PI/4);
    const r=(H-1)/2, mid=Math.floor(W/2), unit=63/H;
    const sx=p.flipX ? -1 : 1, sy=p.flipY ? -1 : 1;
    for(let row=0;row<H;row++) {
      const j=(row-r)*sy, span=Math.min(row,H-1-row);
      if(cut==="top" && j>0 || cut==="bottom" && j<0) continue;
      for(let col=-span;col<=span;col++) {
        const i=col*sx;
        if(cut==="left" && i>0 || cut==="right" && i<0) continue;
        const bit=val[row*W+mid+col];
        if(bit<0) continue;
        ctx.fillStyle=bit ? "#acf5ff" : "#245a76";
        ctx.fillRect((i-.5)*unit,(j-.5)*unit,unit,unit);
      }
    }
    const outline=[[0,-32],[32,0],[0,32],[-32,0]];
    ctx.beginPath();
    for(const [a,b] of outline) {
      if(cut==="top" && b>0 || cut==="bottom" && b<0 ||
         cut==="left" && a>0 || cut==="right" && a<0) continue;
      ctx.lineTo(a,b);
    }
    ctx.closePath();
    ctx.lineWidth=1.6;ctx.strokeStyle="#64dcd7";ctx.stroke();
    ctx.rotate(Math.atan2(y,x));
    ctx.lineCap="round";ctx.lineJoin="round";
    ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(29,0);
    ctx.moveTo(19,-8);ctx.lineTo(29,0);ctx.lineTo(19,8);
    ctx.lineWidth=8;ctx.strokeStyle="#08151f";ctx.stroke();
    ctx.lineWidth=4;ctx.strokeStyle="#ff98c8";ctx.stroke();
    ctx.restore();
  }

  // Keep the two tables clear of the figure, its end handle and the tool panel.
  function layout(center,radius,obstacles,poses) {
    const w=document.documentElement.clientWidth,h=innerHeight;
    const l=6,t=40,r=w-62,b=h-74, gap=radius+16;
    const {x,y}=center;
    const xs=[x,...poses.map(q=>q.x)],ys=[y,...poses.map(q=>q.y)];
    function plan(left,top,right,bottom,edge) {
      let spaces=[[Math.max(l,left),Math.max(t,top),Math.min(r,right),Math.min(b,bottom)]];
      for(const box of obstacles) {
        if(!box.width || !box.height) continue;
        spaces=spaces.flatMap(([a,c,d,e])=>{
          if(a>=box.right || d<=box.left || c>=box.bottom || e<=box.top) return [[a,c,d,e]];
          return [[a,c,d,box.top-4],[a,box.bottom+4,d,e],[a,c,box.left-4,e],[box.right+4,c,d,e]];
        }).filter(([a,c,d,e])=>d-a>=24 && e-c>=24);
      }
      let best={size:0};
      for(const [a,c,d,e] of spaces) for(const cols of [4,5,2,10,1]) {
        const size=Math.floor(Math.min(76,(d-a)/cols,(e-c)/(20/cols)));
        if(size>best.size) best={size,cols,a,c,d,e,edge};
      }
      return best;
    }
    const across=[plan(l,t,Math.min(...xs)-gap,b,"left"),plan(Math.max(...xs)+gap,t,r,b,"right")];
    const down=[plan(l,t,r,Math.min(...ys)-gap-20,"top"),plan(l,Math.max(...ys)+gap,r,b,"bottom")];
    const score=pair=>Math.min(...pair.map(p=>p.size));
    const pair=score(across)>=score(down) ? across : down;
    const clamp=(v,min,max)=>Math.max(min,Math.min(v,max));
    for(const [i,table] of tables.entries()) {
      let {size,cols,a,c,d,e,edge}=pair[i];
      if(size<24) {
        // At high zoom keep a scrollable rail at the edge of the viewport.
        size=32;cols=1;a=i?r-size:l;d=a+size;c=t;e=b;edge=i?"right":"left";
      }
      const width=size*cols,height=Math.min(20/cols*size,Math.max(size,e-c));
      const left=edge==="left" ? d-width : edge==="right" ? a : clamp(x-width/2,a,d-width);
      const top=edge==="top" ? e-height : edge==="bottom" ? c : clamp(y-height/2,c,e-height);
      table.style.setProperty("--cells",cols);
      table.style.setProperty("--card",size+"px");
      Object.assign(table.style,{left:Math.round(left)+"px",top:Math.round(top)+"px",width:width+"px",height:height+"px"});
      table.hidden=false;
    }
  }

  let previous="",placement="";
  function hide() {
    for(const table of tables) if(!table.hidden) table.hidden=true;
    placement="";
  }
  function paint(p,field,project,unit,square,mode,poses,dock) {
    const key=[field.W,field.H,p.x,p.y,p.dx,p.dy,p.cut,p.h,p.mode,p.flipX,p.flipY,square,mode].join("/");
    if(previous!==key) {
      const tile=sample(Math.min(p.h,p.h%2 ? 63 : 64));
      for(const card of cards) {
        const {b,x,y,cut}=card;
        const n=Math.max(Math.abs(p.dx),Math.abs(p.dy)) || Math.max(1,Math.floor((p.h-1)/2));
        const route=normalize({...p,cut,dx:x*n,dy:y*n,mode:p.mode==="stop" ? "sync" : p.mode},field);
        const steps=Math.max(Math.abs(route.dx),Math.abs(route.dy))*(route.mode==="square" && (!x || !y) ? 2 : 1);
        b.disabled=!steps;
        b.title=card.name+(steps ? " · ход "+steps : " · нет места для хода");
        b.setAttribute("aria-label",b.title);
        b.setAttribute("aria-pressed",String(!!steps && p.mode!=="stop" && p.cut===cut && p.dx===x*n && p.dy===y*n));
        diagram(card,p,tile,square);
      }
      previous=key;
    }
    const center=project(p),end=project({x:p.x+p.dx,y:p.y+p.dy});
    const radius=Math.ceil(p.h*unit*(square ? Math.SQRT1_2 : 1)/2);
    const boxes=[panel.getBoundingClientRect(),dock.getBoundingClientRect(),
      new DOMRect(end.x-26,end.y-32,52,56)];
    const pos=[innerWidth,innerHeight,center.x,center.y,radius,...poses.flatMap(q=>[q.x,q.y]),
      ...boxes.flatMap(q=>[q.left,q.top,q.width,q.height])].join("/");
    if(pos!==placement) {
      layout(center,radius,boxes,poses);
      placement=pos;
    }
  }
  return {paint,hide};
};
