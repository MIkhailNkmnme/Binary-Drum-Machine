// Four oriented Pascal cones. Positions and tracks are expressed in field cells.
(() => {
  "use strict";
  const paths = {vertical:"маятник", out:"от центра", in:"к центру", sides:"по сторонам"};
  const normals = [[0,-1], [1,0], [0,1], [-1,0]];
  const arrows = "↑→↓←";
  const colors = ["#79d6ff","#e892ef","#ffcc78","#74e6be"];
  const directions = value => typeof value==="string" && /^[↑→↓←]{4}$/.test(value) ? value : "↑↑↑↑";
  const validOrder = value => typeof value==="string" && /^[1-4]{4}$/.test(value) && new Set(value).size===4;
  const work = new WeakMap();

  function dimensions(rows, travel = 0, moves) {
    // Reserve both margins of each used axis to keep the apex in the
    // middle cell. The initial square has exactly 2N-1 cells per side.
    const axes=directions(moves), side=2*rows-1;
    const columns = travel ? side+(/[←→]/.test(axes) ? 2*travel : 0) : 4*rows-3;
    const height = travel ? side+(/[↑↓]/.test(axes) ? 2*travel : 0) : columns;
    return {rows, columns, height, openWidth:false, openHeight:false,
      widthError:"", heightError:"", error:""};
  }

  // 0,1,...,r,r-1,...,1. Each turning point occurs exactly once.
  function swing(t, r) {
    return r - Math.abs(t % (2*r) - r);
  }

  function distance(rows,{W,H}) {
    return (Math.max(W,H)-(2*rows-1))/2;
  }

  function period(rows, {fourPath, fourPace}, field) {
    if (fourPath === "vertical") return distance(rows,field) * (fourPace==="together" ? 2 : 8);
    return (rows-1) * (fourPath === "sides" ? 4 : 2) * (fourPace === "turns" ? 4 : 1);
  }

  function phase(rows, frame, options, field) {
    return frame ? (frame-1) % period(rows, options, field) : -1;
  }

  function placement(r, side, tick, options) {
    const [dx,dy] = normals[side];
    const sign = options.fourSpin === "ccw" ? -1 : 1;
    const radial = options.fourPath === "sides" ? 0 :
      options.fourPath === "in" ? r-swing(tick,r) : swing(tick,r);
    const along = options.fourPath === "sides" ? sign*(swing(tick+r,2*r)-r) : 0;
    return {dx, dy, along, x:2*r+dx*radial-dy*along, y:2*r+dy*radial+dx*along};
  }

  // n=0 is the common initial construction. The last step back to the
  // centre still belongs to the moving triangle, never to its neighbour.
  function positions(r, n, options, field) {
    if (options.fourPath === "vertical") {
      const travel = distance(r+1,field);
      const moves = directions(options.fourDirections);
      const order = validOrder(options.fourOrder) ? options.fourOrder : "1234";
      const active = !n || options.fourPace==="together" ? -1 : Number(order[Math.floor((n-1)/(2*travel))%4])-1;
      return normals.map(([dx,dy],side) => {
        const flash = active===-1 || side===active;
        const [mx,my] = normals[arrows.indexOf(moves[side])];
        const shift = flash ? swing(n,travel) : 0;
        // Translation and the orientation of the cone are independent.
        return {x:(field.W-1)/2+mx*shift, y:(field.H-1)/2+my*shift,
          dx,dy,along:(dx*my-dy*mx)*shift,flash};
      });
    }
    const turns = options.fourPace === "turns";
    return normals.map((_,side) => {
      const order = options.fourSpin === "ccw" ? (4-side)%4 : side;
      const tick = turns ? Math.floor((n+3-order)/4) : n;
      return {...placement(r,side,tick,options),flash:!turns || !n || (n-1)%4 === order};
    });
  }

  function shapes(rows, frame, options, field, centers = false) {
    if (!frame) return [];
    const r = rows-1;
    return positions(r,frame-1,options,field).map(({x,y,dx,dy,flash},side) => {
      const point = (down,across) => [x+0.5+dx*down-dy*across, y+0.5+dy*down+dx*across];
      const edge = centers ? 0 : .5, d = r+edge;
      return {points:[point(-edge,0),point(d,-d),point(d,d)], side:side%2, flash};
    });
  }

  // Frame storage and the centre cell never move. Only the camera drops
  // unused margins. Linear translations reach each extremum at an endpoint.
  function trackBounds(rows,options,field) {
    const r=rows-1, cx=(field.W-1)/2, cy=(field.H-1)/2;
    let left=cx-r, right=cx+r, top=cy-r, bottom=cy+r;
    const end=positions(r,distance(rows,field),{...options,fourPace:"together"},field);
    for (const {x,y,dx,dy} of end) {
      left=Math.min(left,x-(dx===1 ? 0 : r));
      right=Math.max(right,x+(dx===-1 ? 0 : r));
      top=Math.min(top,y-(dy===1 ? 0 : r));
      bottom=Math.max(bottom,y+(dy===-1 ? 0 : r));
    }
    return {left,right:right+1,top,bottom:bottom+1};
  }

  function drawGrid(ctx,rows,options,field,x,y,scale,ratio) {
    const box=trackBounds(rows,options,field);
    const cx=field.W/2, cy=field.H/2;
    // Subdivide N only at integral rows. Zooming in exposes single cells.
    let step=rows;
    while (step%2===0 && step*scale>=36*ratio) step/=2;
    const sx=x+cx*scale, sy=y+cy*scale;
    const x0=Math.max(0,x+box.left*scale), x1=Math.min(ctx.canvas.width,x+box.right*scale);
    const y0=Math.max(0,y+box.top*scale), y1=Math.min(ctx.canvas.height,y+box.bottom*scale);
    function grid(spacing,ink) {
      const d=spacing*scale;
      if (d<4*ratio) return;
      ctx.beginPath();
      for (let i=Math.ceil((x0-sx)/d);sx+i*d<=x1;i++) {
        ctx.moveTo(sx+i*d,y0);ctx.lineTo(sx+i*d,y1);
      }
      for (let i=Math.ceil((y0-sy)/d);sy+i*d<=y1;i++) {
        ctx.moveTo(x0,sy+i*d);ctx.lineTo(x1,sy+i*d);
      }
      ctx.lineWidth=ratio;
      ctx.strokeStyle=ink;
      ctx.stroke();
    }
    if (step!==1) grid(1,"#102831");
    grid(step,"#183743");
    if (step!==rows) grid(rows,"#285161");
  }

  function createEditor(layer,canvas,menu,{stop,redraw,apply}) {
    const form=layer.querySelector(".tip-edit");
    const height=layer.querySelector("[data-rows]"), length=layer.querySelector("[data-travel]");
    const keys=["ArrowUp","ArrowRight","ArrowDown","ArrowLeft"];
    let selected=0, state, drag;
    function select(side) {
      selected=side;
      for (const [i,row] of Array.from(menu.children).entries()) row.toggleAttribute("data-selected",i===side);
      redraw();
    }
    function hide() {
      layer.hidden=true;
      state=drag=null;
    }
    function locate(node,x,y) {
      node.style.left=x+"px";
      node.style.top=y+"px";
    }
    for (const [input,key] of [[height,"rows"],[length,"travel"]]) {
      input.addEventListener("focus",()=>{stop();input.select();});
      input.addEventListener("keydown",event=>{
        event.stopPropagation();
        if (event.key==="Escape" && state) input.value=state[key];
        if (event.key==="Enter" || event.key==="Escape") {
          event.preventDefault();input.blur();
        }
      });
      input.addEventListener("blur",()=>{
        if (!state) return;
        const value=/^[0-9]+$/.test(input.value.trim()) ? Number(input.value) : NaN;
        input.value=state[key];
        if (value!==state[key]) apply({[key]:value});
        redraw();
      });
    }

    function handle(i,end) {
      const button=document.createElement("button");
      button.type="button";
      if (end) button.dataset.end=arrows[i];
      layer.append(button);
      button.addEventListener("keydown",event=>{
        event.stopPropagation();
        const dir=keys.indexOf(event.key);
        if (!state || dir===-1) return;
        event.preventDefault();
        const side=end ? state.groups[i].side : i;
        select(side);
        apply({side,arrow:arrows[dir]});
      });
      button.addEventListener("click",event=>{
        if (event.detail===0 && state) {stop();select(end ? state.groups[i].side : i);}
      });
      button.addEventListener("pointerdown",event=>{
        if (!state || drag || event.button!==0) return;
        event.stopPropagation();
        stop();
        const side=end ? state.groups[i].side : i;
        select(side);
        button.setPointerCapture(event.pointerId);
        drag={side,id:event.pointerId,x:event.clientX,y:event.clientY};
      });
      button.addEventListener("pointermove",event=>{
        if (!state || drag?.id!==event.pointerId) return;
        if (!drag.move && Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<3) return;
        const rect=layer.getBoundingClientRect();
        const dx=(event.clientX-rect.left-state.cx)/state.cell;
        const dy=(event.clientY-rect.top-state.cy)/state.cell;
        const horizontal=Math.abs(dx)>Math.abs(dy);
        const arrow=horizontal ? (dx<0 ? "←" : "→") : (dy<0 ? "↑" : "↓");
        // Pointer snapping selects an integer cell. Model coordinates are never rounded.
        const travel=Math.max(1,Math.round(Math.abs(horizontal ? dx : dy)));
        drag.move={side:drag.side,arrow,travel};
        redraw();
      });
      function release(event) {
        if (drag?.id!==event.pointerId) return;
        const move=drag.move;
        drag=null;
        if (move && event.type==="pointerup") apply(move);
        redraw();
      }
      for (const type of ["pointerup","pointercancel","lostpointercapture"]) button.addEventListener(type,release);
      return button;
    }
    const labels=normals.map((_,i)=>handle(i,false));
    const ends=normals.map((_,i)=>handle(i,true));

    function paint(ctx,rows,options,field,x,y,scale,ratio,parts) {
      const travel=distance(rows,field), cell=scale/ratio;
      const cx=(x+field.W/2*scale)/ratio, cy=(y+field.H/2*scale)/ratio;
      const moves=Array.from(directions(options.fourDirections));
      const preview=drag?.move;
      if (preview) moves[preview.side]=preview.arrow;
      const span=preview?.travel ?? travel;
      layer.hidden=false;
      locate(layer,canvas.offsetLeft,canvas.offsetTop);
      const width=canvas.width/ratio, h=canvas.height/ratio;
      layer.style.width=width+"px";
      layer.style.height=h+"px";
      const groups=normals.map(()=>({ids:[]}));
      state={rows,travel,cx,cy,cell,groups};
      if (document.activeElement!==height) height.value=rows;
      if (document.activeElement!==length) length.value=span;
      const box=trackBounds(rows,options,field);
      const right=(x+box.right*scale)/ratio, left=(x+box.left*scale)/ratio;
      const top=(y+box.top*scale)/ratio, panel=form.offsetWidth;
      // Keep the two editors beside the drawing whenever the viewport allows it.
      const edge=right+panel+16<width ? right+10 : left>panel+16 ? left-panel-10 : 4;
      locate(form,edge,Math.max(4,Math.min(h-34,top-(edge===4 ? 34 : 0))));

      ctx.save();
      ctx.setTransform(ratio,0,0,ratio,0,0);
      ctx.lineCap="round";
      ctx.lineJoin="round";
      // Dashed destination is the same oriented cone at the exact turning cell.
      const [mx,my]=normals[arrows.indexOf(moves[selected])];
      const [nx,ny]=normals[selected];
      const ex=cx+mx*span*cell, ey=cy+my*span*cell, radius=(rows-1)*cell;
      ctx.save();
      ctx.strokeStyle=colors[selected];
      ctx.fillStyle=colors[selected]+"0c";
      ctx.setLineDash([5,4]);
      ctx.beginPath();
      ctx.moveTo(ex,ey);
      ctx.lineTo(ex+(nx+ny)*radius,ey+(ny-nx)*radius);
      ctx.lineTo(ex+(nx-ny)*radius,ey+(ny+nx)*radius);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha=.55;
      ctx.stroke();
      ctx.restore();
      for (const [i,label] of labels.entries()) {
        const [p,a,b]=parts[i].points;
        // A point inside the triangle, off its altitude so the arrow remains free.
        const at=k=>(2*p[k]+a[k]+2*b[k])/5;
        locate(label,(x+at(0)*scale)/ratio,(y+at(1)*scale)/ratio);
        label.style.setProperty("--tip-color",colors[i]);
        const name=(i+1)+" "+moves[i];
        if (label.textContent!==name) label.textContent=name;
        label.title="Треугольник "+(i+1)+" · "+moves[i]+" "+span+" клеток. Перетащите к конечной клетке или нажмите стрелку на клавиатуре.";
        label.setAttribute("aria-pressed",String(i===selected));
        const group=groups[arrows.indexOf(moves[i])];
        group.ids.push(i+1);
        if (group.side===undefined || i===selected) group.side=i;
      }
      for (const [i,button] of ends.entries()) {
        const {side,ids}=groups[i], [dx,dy]=normals[i];
        // Keep pointer capture even when a drag changes the active axis.
        if (drag?.id!=null && button.hasPointerCapture(drag.id)) button.hidden=false;
        else button.hidden=side===undefined;
        if (side===undefined) continue;
        const tx=cx+dx*span*cell, ty=cy+dy*span*cell;
        locate(button,tx,ty);
        const title=ids.join(", ")+" · "+arrows[i]+" "+span+" клеток. Перетащите конец стрелки треугольника "+(side+1)+".";
        button.title=title;
        button.setAttribute("aria-label",title);
        const head=Math.min(11,span*cell*.5), half=head*.54;
        ctx.strokeStyle=colors[side];
        ctx.lineWidth=side===selected ? 2.5 : 1.5;
        ctx.beginPath();
        ctx.moveTo(cx,cy);
        ctx.lineTo(tx,ty);
        ctx.moveTo(tx-dx*head+dy*half,ty-dy*head-dx*half);
        ctx.lineTo(tx,ty);
        ctx.lineTo(tx-dx*head-dy*half,ty-dy*head+dx*half);
        ctx.stroke();
        ctx.fillStyle=colors[side];
        ctx.beginPath();ctx.arc(tx,ty,3,0,2*Math.PI);ctx.fill();
      }
      ctx.fillStyle="#fff";
      ctx.beginPath();ctx.arc(cx,cy,3,0,2*Math.PI);ctx.fill();
      ctx.restore();
    }
    return {paint,hide,select};
  }

  // Boundary mode uses the centres of the real apex and base cells.
  // A shared apex gets one marker, even when all four cones meet.
  function drawBounds(ctx,rows,frame,options,field,x,y,scale,ratio,editor) {
    const parts = shapes(rows,Math.max(1,frame),options,field,true);
    const tips = new Map();
    ctx.save();
    ctx.setTransform(1,0,0,1,0,0);
    ctx.fillStyle = "#081922";
    ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);
    drawGrid(ctx,rows,options,field,x,y,scale,ratio);
    ctx.lineJoin = "round";
    for (const active of [false,true]) parts.forEach(({points,flash},i) => {
      if (flash!==active) return;
      const [[u,v]] = points;
      tips.set(u+","+v,[u,v]);
      ctx.beginPath();
      for (const [a,b] of points) ctx.lineTo(x+a*scale,y+b*scale);
      ctx.closePath();
      ctx.strokeStyle = colors[i];
      ctx.lineWidth = (active ? 2 : 1)*ratio;
      ctx.globalAlpha = active ? 1 : .62;
      ctx.stroke();
    });
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#fff";
    for (const [u,v] of tips.values()) {
      ctx.beginPath();
      ctx.arc(x+u*scale,y+v*scale,3*ratio,0,2*Math.PI);
      ctx.fill();
    }
    ctx.restore();
    editor?.paint(ctx,rows,options,field,x,y,scale,ratio,parts);
  }

  function advance(field, frame, options, counts, accumulateBit, rows) {
    const {W, H, val} = field;
    const custom = options.fourPath === "vertical";
    const r = custom ? rows-1 : (W-1)/4;
    const travel = custom ? distance(rows,field) : 0;
    const expected = dimensions(r+1,travel,options.fourDirections);
    if ((custom && (!Number.isInteger(travel) || travel<1)) || !Number.isInteger(r) ||
        r<1 || W!==expected.columns || H!==expected.height)
      throw new Error("Неверный размер поля четырёх треугольников");
    const together = !frame || options.fourPace !== "turns";

    let cache = work.get(field);
    if (!cache || cache.line.length!==2*r+1 || cache.before && cache.before.length!==val.length) {
      cache = {line:new Uint8Array(2*r+1)};
      work.set(field,cache);
    }
    // All simultaneous cones read the same previous frame. A solitary
    // cone can read in place, since its rows are visited only once.
    const old = together ? (cache.before ??= new Int8Array(val.length)) : val;
    if (together) old.set(val);
    const line = cache.line;
    for (const {x:ax,y:ay,dx,dy,along,flash} of positions(r,frame,options,field)) {
      if (!flash) continue;
      const down = dx+dy*W, across = -dy+dx*W;
      const span = ((dx ? H : W)-1)/2;
      const tip = ay*W+ax;
      if (val[tip] === -1) {
        val[tip] = 1;
        if (counts) counts[tip]++;
      }
      // Like MayatnikCore.cone, the apex feeds a one even if its cell was
      // already occupied. Adjacent rows have opposite parity in line[].
      line[r] = 1;
      for (let y=1; y<=r; y++) {
        const mid = tip + y*down;
        const left = along-y > -span && old[mid-down-(y+1)*across] === 1;
        const right = along+y < span && old[mid-down+(y+1)*across] === 1;
        for (let x=-y, i=mid-y*across; x<=y; x+=2, i+=across) {
          const bit = (x===-y ? left : line[r+x-1]) ^ (x===y ? right : line[r+x+1]);
          const before = old[i];
          const next = accumulateBit(before,bit,options.buildMode,options.zeroPairEmpty,
            null,i,options.zeroVoidEmpty,options.zeroPairOne);
          line[r+x] = Number(next === 1);
          // Coincident diagonal cells are one site, not two XOR passes.
          // Equal results agree, a changed result wins over an unchanged one.
          if (val[i] === before) {
            val[i] = next;
            if (counts && bit) counts[i]++;
          } else if (next !== before && next !== val[i]) {
            val[i] = accumulateBit(val[i],bit,options.buildMode,options.zeroPairEmpty,
              null,i,options.zeroVoidEmpty,options.zeroPairOne);
            if (counts && bit) counts[i]++;
          }
        }
      }
    }
  }
  window.RhombFourTriangles = {dimensions, distance, advance, phase, period, shapes, drawBounds, paths,arrows,directions,validOrder,
    trackBounds, createEditor, colors};
})();
