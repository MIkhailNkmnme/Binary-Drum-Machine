// Four oriented Pascal cones. Positions and tracks are expressed in field cells.
(() => {
  "use strict";
  const paths = {vertical:"маятник", out:"от центра", in:"к центру", sides:"по сторонам"};
  const normals = [[0,-1], [1,0], [0,1], [-1,0]];
  const arrows = "↑→↓←";
  const colors = ["#79d6ff","#e892ef","#ffcc78","#74e6be"];
  const directions = value => typeof value==="string" && /^[↑→↓←]{4}$/.test(value) ? value : "↑↑↑↑";
  const rebuild = value => value==="center" || value==="edge" ? value : "tip";
  const fixedTip = options => options?.vertexRoute==="construction" && options.fourRebuild==="edge";
  const axial = (side,arrow) => arrows.indexOf(arrow)%2===side%2;
  const paired = options => options?.vertexRoute==="construction" && options.fourLayout==="pair" && !!options.fourB;
  function layout(value) {
    return value==="full" || value==="pair" ? value : "pin";
  }
  function second(value) {
    return Number.isSafeInteger(value?.travel) && value.travel>0 && value.travel<=1000000
      ? {travel:value.travel,directions:directions(value.directions)} : null;
  }
  function movement(options,bank=0) {
    const moves=directions(bank && paired(options) ? options.fourB.directions : options.fourDirections);
    // A moving base has one degree of freedom. Keep the original lateral
    // arrows for when the user switches back to moving the tip.
    return fixedTip(options) ? Array.from(moves,(a,i)=>axial(i,a) ? a : arrows[(i+2)%4]).join("") : moves;
  }
  const validOrder = value => typeof value==="string" && /^[1-4]{4}$/.test(value) && new Set(value).size===4;
  const work = new WeakMap();

  // N is the full axial height, including both tips of a rhombus.
  // An odd rhombus has one shared middle row, an even one a mirrored pair.
  function heights(value,limit) {
    return normals.map((_,i)=>Number.isSafeInteger(value?.[i]) && value[i]>=8 && value[i]<=limit ? value[i] : null);
  }
  function forms(value) {
    return typeof value==="string" && /^[TD]{4}$/.test(value) ? value : "TTTT";
  }
  function figure(height,diamond,dx,dy) {
    const lower=diamond ? (height-height%2)/2 : 0;
    return {height,diamond,radius:height-lower-1,lower,dx,dy};
  }
  function figures(rows,options) {
    const custom=options?.vertexRoute==="construction";
    return normals.map(([dx,dy],i)=>{
      const height=custom && options.fourHeights?.[i] || rows;
      const diamond=custom && options.fourForms?.[i]==="D";
      return figure(height,diamond,dx,dy);
    });
  }
  function movingEdge(spec,mx,my,shift) {
    const {height,diamond,dx,dy}=spec;
    // At zero signed depth a single centre bit remains. Beyond it the
    // base continues on the other side without losing a step.
    const depth=height-1+(dx*mx+dy*my)*shift;
    return figure(Math.abs(depth)+1,diamond,depth<0 ? -dx : dx,depth<0 ? -dy : dy);
  }
  function extent(rows,options) {
    if (options?.vertexRoute!=="construction" || !options.fourHeights) return rows;
    return Math.max(...options.fourHeights.map(height=>height || rows));
  }

  function dimensions(rows, travel = 0, moves, options) {
    // Reserve both margins of each used axis to keep the apex in the
    // middle cell. The initial square has exactly 2N-1 cells per side.
    const twin=paired(options);
    if (twin) travel=Math.max(travel,options.fourB.travel);
    const axes=fixedTip(options) ? arrows : directions(moves)+(twin ? movement(options,1) : ""), side=2*rows-1;
    const columns = travel ? side+(/[←→]/.test(axes) ? 2*travel : 0) : 4*rows-3;
    const height = travel ? side+(/[↑↓]/.test(axes) ? 2*travel : 0) : columns;
    return {rows, columns, height, openWidth:false, openHeight:false,
      widthError:"", heightError:"", error:""};
  }

  // 0,1,...,r,r-1,...,1. Each turning point occurs exactly once.
  function swing(t, r) {
    return r - Math.abs(t % (2*r) - r);
  }

  function distance(rows,{W,H,fourTravel},options,bank=0) {
    if (paired(options)) return bank ? options.fourB.travel : fourTravel;
    return (Math.max(W,H)-(2*extent(rows,options)-1))/2;
  }

  function period(rows, options, field) {
    const {fourPath,fourPace}=options;
    if (fourPath === "vertical") {
      let length=distance(rows,field,options);
      if (paired(options)) {
        let a=length,b=options.fourB.travel;
        while (b) [a,b]=[b,a%b];
        length=length/a*options.fourB.travel;
      }
      return length * (fourPace==="through" ? 4 : fourPace==="together" ? 2 : 8);
    }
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
  function positions(r,n,options,field) {
    const poses=groupPositions(r,n,options,field,0);
    if (!paired(options)) return poses;
    const mirror=groupPositions(r,n,options,field,1);
    for (const pose of poses) pose.spec.half=-1;
    for (const pose of mirror) pose.spec.half=1;
    return poses.concat(mirror);
  }
  function groupPositions(r, n, options, field, bank) {
    const specs=figures(r+1,options);
    if (options.fourPath === "vertical") {
      const travel = distance(r+1,field,options,bank);
      const moves = movement(options,bank);
      const order = validOrder(options.fourOrder) ? options.fourOrder : "1234";
      const through=options.fourPace==="through";
      const active = !n || through || options.fourPace==="together" ? -1 : Number(order[Math.floor((n-1)/(2*travel))%4])-1;
      return normals.map(([dx,dy],side) => {
        const flash = active===-1 || side===active;
        const [mx,my] = normals[arrows.indexOf(moves[side])];
        // Signed movement 0 → L → 0 → −L → 0, one cell per step.
        const shift = through ? swing(n+travel,2*travel)-travel : flash ? swing(n,travel) : 0;
        if (fixedTip(options)) {
          const spec=movingEdge(specs[side],mx,my,shift);
          return {x:(field.W-1)/2,y:(field.H-1)/2,along:0,flash,spec};
        }
        // Translation and the orientation of the cone are independent.
        return {x:(field.W-1)/2+mx*shift, y:(field.H-1)/2+my*shift,
          spec:specs[side],along:(dx*my-dy*mx)*shift,flash};
      });
    }
    const turns = options.fourPace === "turns";
    return normals.map((_,side) => {
      const order = options.fourSpin === "ccw" ? (4-side)%4 : side;
      const tick = turns ? Math.floor((n+3-order)/4) : n;
      return {...placement(r,side,tick,options),spec:specs[side],flash:!turns || !n || (n-1)%4 === order};
    });
  }

  function outline({radius,lower,diamond,height,half},edge=0) {
    const a=radius+edge;
    if (half) {
      const far=height-1+edge;
      if (!diamond) return [[-edge,0],[a,half*a],[a,0]];
      return [[-edge,0],[radius,half*a],...(radius===lower ? [] : [[lower,half*a]]),[far,0]];
    }
    if (!diamond) return [[-edge,0],[a,-a],[a,a]];
    const tip=height-1+edge;
    if (radius===lower) return [[-edge,0],[radius,-a],[tip,0],[radius,a]];
    return [[-edge,0],[radius,-a],[lower,-a],[tip,0],[lower,a],[radius,a]];
  }

  function shapes(rows, frame, options, field, centers = false) {
    if (!frame) return [];
    const r = rows-1;
    return positions(r,frame-1,options,field).map(({x,y,spec,flash},side) => {
      const {dx,dy}=spec;
      const point = (down,across) => [x+0.5+dx*down-dy*across, y+0.5+dy*down+dx*across];
      const points=outline(spec,centers ? 0 : .5).map(([d,a])=>point(d,a));
      return {points,side:side%2,flash,spec};
    });
  }

  // Frame storage and the centre cell never move. Only the camera drops
  // unused margins. Linear translations reach each extremum at an endpoint.
  function trackBounds(rows,options,field) {
    let left=field.W,right=0,top=field.H,bottom=0;
    const span=distance(rows,field,options);
    const through=options.fourPace==="through";
    const all=through ? options : {...options,fourPace:"together"};
    const frames=through ? [1,span+1,3*span+1] : [1,span+1];
    if (paired(options)) {
      frames.push(options.fourB.travel+1);
      if (through) frames.push(3*options.fourB.travel+1);
    }
    for (const frame of frames) {
      for (const {points} of shapes(rows,frame,all,field,true)) {
        for (const [x,y] of points) {
          left=Math.min(left,x-.5); right=Math.max(right,x+.5);
          top=Math.min(top,y-.5); bottom=Math.max(bottom,y+.5);
        }
      }
    }
    return {left,right,top,bottom};
  }

  // Union of the cells reached during a full trip, relative to the fixed
  // centre of the odd W × H field. Each move is along one lattice axis.
  function trackCoverage(rows,options,field) {
    const cx=(field.W-1)/2,cy=(field.H-1)/2,sweep=[];
    const twin=paired(options);
    for (let bank=0;bank<=(twin?1:0);bank++) {
      const span=distance(rows,field,options,bank);
      const from=options.fourPace==="through" ? -span : 0;
      const moves=movement(options,bank);
      const half=twin ? (bank ? 1 : -1) : 0;
      for (const [i,spec] of figures(rows,options).entries()) {
        const [mx,my]=normals[arrows.indexOf(moves[i])];
        if (fixedTip(options)) {
          // On each side of zero depth the smaller figures are nested.
          for (const t of [from,0,span]) sweep.push({spec:{...movingEdge(spec,mx,my,t),half},a:0,b:0,c:0,e:0});
        } else {
          const along=spec.dx*mx+spec.dy*my,across=spec.dx*my-spec.dy*mx;
          sweep.push({spec:{...spec,half},a:Math.min(along*from,along*span),b:Math.max(along*from,along*span),
            c:Math.min(across*from,across*span),e:Math.max(across*from,across*span)});
        }
      }
    }
    return (x,y)=>{
      const u=x-cx,v=y-cy;
      for (const {spec:{dx,dy,height,diamond,radius,half},a,b,c,e} of sweep) {
        const d=u*dx+v*dy,q=v*dx-u*dy;
        // Either d or q varies, never both. Intersect the reachable depths
        // with the complete integer section of the triangle or rhombus.
        if ((half===-1 && q>e) || (half===1 && q<c)) continue;
        const r=Math.max(0,q-e,c-q);
        if (r<=radius && d-a>=r && d-b<=height-1-(diamond ? r : 0)) return true;
      }
      return false;
    };
  }

  // One raster definition for the screen guide and its frozen cutouts.
  function screenSampler({width,height,tip,turns,extend=false}) {
    const middleX=tip<9 && tip%3===1, middleY=tip>=3 && tip<=5;
    const left=middleX && width%2===0 ? 1 : 0, bottom=middleY && height%2===0 ? 1 : 0;
    const lastY=height-bottom-1;
    const ax=middleX ? left+(width-left-1)/2 : tip%3===2 ? width-1 : 0;
    const ay=middleY ? lastY/2 : tip>=6 ? lastY : 0;
    const [a,b]=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]][tip===4 ? turns : 0];
    function bit(col,row) {
      // Cutouts retain the finite source. The Hub samples the same lattice
      // at signed coordinates beyond the window, without wrapping the image.
      if (!extend && (col<left || col>=width || row<0 || row>lastY)) return -1;
      const dx=tip===9 ? Math.min(col,width-1-col) : col-ax;
      const dy=tip===9 ? Math.min(row,lastY-row) : row-ay;
      const x=Math.abs(dx*a+dy*b),y=Math.abs(dy*a-dx*b);
      if ((x+y)&1) return -1;
      const k=Math.abs(y-x)/2;
      return Number((k & Math.max(x,y))===k);
    }
    return {left,bottom,bit};
  }
  // Signed XY cuts. Negative means inward. Index zero is the uncut grid,
  // then ±1, ±2, ±4 ... in either direction. Count may be a whole seek.
  function serpStep(offset,count,limit) {
    const size=Math.abs(offset);
    let rank=32-Math.clz32(size);
    if (offset*count<0 && (size & (size-1))) rank++;
    const bound=32-Math.clz32(limit);
    const next=Math.max(-bound,Math.min(bound,Math.sign(offset)*rank+count));
    return next===0 ? 0 : Math.sign(next)*2**(Math.abs(next)-1);
  }
  // Continue each translated sector through the space between the tips.
  // The sampler reflects signed distances and keeps the lattice parity.
  function serpXY(bit,cx,cy,x,y,offset) {
    return bit(cx+x+(x<0 ? offset : -offset),cy+y+(y<0 ? offset : -offset));
  }
  function sourceRecord(s) {
    if (!s || ![s.width,s.height,s.tip,s.turns,s.cx,s.cy,s.rotation].every(Number.isSafeInteger) ||
        s.tip<0 || s.tip>9 || s.turns<0 || s.turns>7 || s.rotation<0 || s.rotation>3 ||
        s.cx<0 || s.cx>=s.width || s.cy<0 || s.cy>=s.height) return null;
    const {width,height,tip,turns,cx,cy,rotation}=s;
    return {width,height,tip,turns,cx,cy,rotation};
  }
  const cutouts=new WeakMap();
  function capture(source,spec,i) {
    let store=cutouts.get(source);
    if (!store) {
      store={...screenSampler(source),figures:[]};
      cutouts.set(source,store);
    }
    const {height,diamond,dx,dy}=spec;
    const prior=store.figures[i];
    if (prior?.height===height && prior.diamond===diamond && prior.dx===dx && prior.dy===dy) return prior;
    const [a,b]=[[1,0],[0,1],[-1,0],[0,-1]][source.rotation];
    const rows=[];
    for (let d=0;d<height;d++) {
      const half=diamond ? Math.min(d,height-1-d) : d;
      const line=new Int8Array(2*half+1);
      for (let k=-half;k<=half;k++) {
        const x=dx*d-dy*k,y=dy*d+dx*k;
        line[k+half]=store.bit(source.cx+a*x-b*y,source.cy+b*x+a*y);
      }
      rows.push(line);
    }
    return store.figures[i]={height,diamond,dx,dy,rows};
  }

  function* liveBorder({height,diamond,half:sector}) {
    for (let d=0;d<height;d++) {
      const half=diamond ? Math.min(d,height-1-d) : d;
      const lo=sector===1 ? 0 : -half, hi=sector===-1 ? 0 : half;
      yield [lo,d];
      if (!diamond && d===height-1) for (let a=lo+1;a<hi;a++) yield [a,d];
      if (lo!==hi) yield [hi,d];
    }
  }
  function edgeTarget({parts,cell,originX,originY,live},dx,dy,arrow,sx,sy) {
    const [mx,my]=normals[arrows.indexOf(arrow)];
    const along=dx*mx+dy*my;
    let best,nearest=(7/cell)**2;
    for (const {points,spec} of parts) {
      const [[u,v]]=points;
      for (const [a,d] of liveBorder(spec)) {
        const bx=u-originX+spec.dx*d-spec.dy*a, by=v-originY+spec.dy*d+spec.dx*a;
        if (live.val[(originY-.5+by)*live.W+originX-.5+bx]!==1) continue;
        const travel=mx*(bx-sx)+my*(by-sy);
        if (travel<1) continue;
        // Preserve the chosen axis. A bit next to it supplies an exact
        // row/column coordinate, never a fictitious centre bit.
        const delta=Math.min((bx-sx-dx)**2+(by-sy-dy)**2,(bx-sx-mx*along)**2+(by-sy-my*along)**2);
        if (delta<nearest) { nearest=delta;best={bx,by,travel}; }
      }
    }
    return best;
  }

  function createEditor(layer,canvas,menu,{stop,redraw,apply,moveCenter,activeBank}) {
    const length=menu.querySelector("[data-travel]");
    const keys=["ArrowUp","ArrowRight","ArrowDown","ArrowLeft"];
    let selected=0, state, drag, pivot;
    const handleCenter=layer.querySelector("[data-center]");
    function center() {
      if (!state) return null;
      const box=layer.getBoundingClientRect();
      return {x:box.left+state.cx,y:box.top+state.cy};
    }
    function atPointer(event) {
      return {x:event.clientX-pivot.dx,y:event.clientY-pivot.dy};
    }
    handleCenter.addEventListener("pointerdown",event=>{
      if (!state || drag || pivot || event.button!==0) return;
      event.stopPropagation();
      stop();
      const start=center();
      pivot={id:event.pointerId,dx:event.clientX-start.x,dy:event.clientY-start.y};
      handleCenter.setPointerCapture(event.pointerId);
    });
    handleCenter.addEventListener("pointermove",event=>{
      if (pivot?.id!==event.pointerId) return;
      pivot.changed=true;
      moveCenter(atPointer(event),"move",!event.altKey);
    });
    function finishCenter(event) {
      if (pivot?.id!==event.pointerId) return;
      const p=atPointer(event), changed=pivot.changed;
      pivot=null;
      if (changed) moveCenter(p,event.type==="pointerup" ? "commit" : "cancel",!event.altKey);
    }
    for (const type of ["pointerup","pointercancel","lostpointercapture"]) handleCenter.addEventListener(type,finishCenter);
    handleCenter.addEventListener("keydown",event=>{
      const dir=keys.indexOf(event.key);
      if (!state || dir<0) return;
      event.preventDefault();
      event.stopPropagation();
      stop();
      const p=center(), [dx,dy]=normals[dir], step=(event.shiftKey ? 8 : 1)/(devicePixelRatio || 1);
      moveCenter({x:p.x+step*dx,y:p.y+step*dy},"commit",false);
    });
    function select(side) {
      selected=side;
      for (const row of menu.querySelectorAll("[data-figure]")) row.toggleAttribute("data-selected",Number(row.dataset.figure)===side);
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

    function handle(i,end) {
      const button=document.createElement("button");
      button.type="button";
      if (end) button.dataset.end=arrows[i];
      else button.dataset.motionSide=String(i);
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
        if (!state || drag || pivot || event.button!==0) return;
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
        const [sx,sy]=state.starts[drag.side];
        const dx=(event.clientX-rect.left-state.cx)/state.cell-sx;
        const dy=(event.clientY-rect.top-state.cy)/state.cell-sy;
        const horizontal=state.fixed ? drag.side%2===1 : Math.abs(dx)>Math.abs(dy);
        const arrow=horizontal ? (dx<0 ? "←" : "→") : (dy<0 ? "↑" : "↓");
        // Pointer snapping selects an integer cell. Model coordinates are never rounded.
        const snap=event.altKey ? null : edgeTarget(state,dx,dy,arrow,sx,sy);
        const travel=snap?.travel ?? Math.max(1,Math.round(Math.abs(horizontal ? dx : dy)));
        drag.move={side:drag.side,arrow,travel,snap};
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
      const bank=paired(options) ? activeBank() : 0;
      const travel=distance(rows,field,options,bank), cell=scale/ratio;
      const cx=(x+field.W/2*scale)/ratio, cy=(y+field.H/2*scale)/ratio;
      const moves=Array.from(movement(options,bank));
      const fixed=fixedTip(options);
      const initial=figures(rows,options);
      const starts=initial.map(({dx,dy,height})=>fixed ? [dx*(height-1),dy*(height-1)] : [0,0]);
      const preview=drag?.move;
      if (preview) moves[preview.side]=preview.arrow;
      const span=preview?.travel ?? travel;
      layer.hidden=false;
      locate(layer,canvas.offsetLeft,canvas.offsetTop);
      const width=canvas.width/ratio, h=canvas.height/ratio;
      layer.style.width=width+"px";
      layer.style.height=h+"px";
      const groups=normals.map(()=>({ids:[]}));
      const current=initial[selected];
      state={cx,cy,cell,groups,parts,originX:field.W/2,originY:field.H/2,
        fixed,starts,live:field};
      locate(handleCenter,cx,cy);
      if (document.activeElement!==length) length.value=span;

      ctx.save();
      ctx.setTransform(ratio,0,0,ratio,0,0);
      ctx.lineCap="round";
      ctx.lineJoin="round";
      // The preview follows the same outline as the selected figure.
      const [mx,my]=normals[arrows.indexOf(moves[selected])];
      const target=fixed ? movingEdge(current,mx,my,span) : current;
      if (paired(options)) target.half=bank ? 1 : -1;
      const {dx:nx,dy:ny}=target;
      const ex=cx+(starts[selected][0]+mx*span)*cell, ey=cy+(starts[selected][1]+my*span)*cell;
      ctx.save();
      ctx.strokeStyle=colors[selected];
      ctx.fillStyle=colors[selected]+"0c";
      ctx.setLineDash([5,4]);
      ctx.beginPath();
      for (const [d,a] of outline(target))
        ctx.lineTo((fixed ? cx : ex)+(nx*d-ny*a)*cell,(fixed ? cy : ey)+(ny*d+nx*a)*cell);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha=.55;
      ctx.stroke();
      ctx.restore();
      for (const [i,label] of labels.entries()) {
        const [[u,v]]=parts[i+4*bank].points;
        const {height,diamond,radius,dx,dy}=initial[i];
        const d=(height-1)*(diamond ? .5 : .6), a=radius*(paired(options) ? (bank ? .32 : -.32) : .2);
        locate(label,(x+(u+dx*d-dy*a)*scale)/ratio,(y+(v+dy*d+dx*a)*scale)/ratio);
        label.style.setProperty("--tip-color",colors[i]);
        const name=(paired(options) ? (bank ? "Б" : "А") : "")+(i+1)+" "+moves[i];
        if (label.textContent!==name) label.textContent=name;
        label.title=(diamond ? "Ромб " : "Треугольник ")+(i+1)+" · N "+height+" · "+moves[i]+" "+span+" клеток. Перетащите к конечной клетке или нажмите стрелку на клавиатуре.";
        label.setAttribute("aria-pressed",String(i===selected));
        const group=groups[fixed ? i : arrows.indexOf(moves[i])];
        group.ids.push(i+1);
        if (group.side===undefined || i===selected) group.side=i;
      }
      for (const [i,button] of ends.entries()) {
        const {side,ids}=groups[i];
        // Keep pointer capture even when a drag changes the active axis.
        if (drag?.id!=null && button.hasPointerCapture(drag.id)) button.hidden=false;
        else button.hidden=side===undefined;
        if (side===undefined) continue;
        const [dx,dy]=normals[arrows.indexOf(moves[side])];
        const ax=cx+starts[side][0]*cell, ay=cy+starts[side][1]*cell;
        const tx=ax+dx*span*cell, ty=ay+dy*span*cell;
        // The centre drag handle must stay accessible when the bases meet.
        if (fixed && Math.hypot(tx-cx,ty-cy)<13 && drag?.id==null) button.hidden=true;
        locate(button,tx,ty);
        const title=ids.join(", ")+" · "+moves[side]+" "+span+" клеток. Перетащите конец стрелки фигуры "+(side+1)+". Alt отключает привязку.";
        button.title=title;
        button.setAttribute("aria-label",title);
        const head=Math.min(11,span*cell*.5), half=head*.54;
        ctx.strokeStyle=colors[side];
        ctx.lineWidth=side===selected ? 2.5 : 1.5;
        ctx.beginPath();
        ctx.moveTo(ax,ay);
        ctx.lineTo(tx,ty);
        ctx.moveTo(tx-dx*head+dy*half,ty-dy*head-dx*half);
        ctx.lineTo(tx,ty);
        ctx.lineTo(tx-dx*head-dy*half,ty-dy*head+dx*half);
        ctx.stroke();
        ctx.fillStyle=colors[side];
        ctx.beginPath();ctx.arc(tx,ty,3,0,2*Math.PI);ctx.fill();
      }
      if (preview?.snap) {
        const bx=cx+preview.snap.bx*cell, by=cy+preview.snap.by*cell;
        ctx.strokeStyle="#fff";
        ctx.lineWidth=1;
        ctx.setLineDash([2,3]);
        ctx.beginPath();ctx.moveTo(ex,ey);ctx.lineTo(bx,by);ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();ctx.arc(bx,by,Math.max(5,cell/2),0,2*Math.PI);ctx.stroke();
      }
      ctx.fillStyle="#fff";
      ctx.beginPath();ctx.arc(cx,cy,3,0,2*Math.PI);ctx.fill();
      ctx.restore();
    }
    return {paint,hide,select,center};
  }

  // The main renderer already painted the actual bits, including on frame one.
  // Boundary mode uses the centres of the real apex and base cells.
  // A shared apex gets one marker, even when all four cones meet.
  function drawBounds(ctx,rows,frame,options,field,x,y,scale,ratio,editor) {
    const parts = shapes(rows,Math.max(1,frame),options,field,true);
    const tips = new Map();
    ctx.save();
    ctx.setTransform(1,0,0,1,0,0);
    ctx.lineJoin = "round";
    if (frame>1 && options.fourRebuild==="center") {
      ctx.save();
      ctx.setLineDash([4*ratio,4*ratio]);
      ctx.globalAlpha=.52;
      ctx.lineWidth=ratio;
      for (const [i,{points}] of shapes(rows,1,options,field,true).entries()) {
        const [[u,v]]=points, [[a,b]]=parts[i].points;
        if (u===a && v===b) continue;
        ctx.beginPath();
        for (const [px,py] of points) ctx.lineTo(x+px*scale,y+py*scale);
        ctx.closePath();
        ctx.strokeStyle=colors[i%4];
        ctx.stroke();
      }
      ctx.restore();
    }
    for (const active of [false,true]) parts.forEach(({points,flash},i) => {
      if (flash!==active) return;
      const [[u,v]] = points;
      tips.set(u+","+v,[u,v]);
      ctx.beginPath();
      for (const [a,b] of points) ctx.lineTo(x+a*scale,y+b*scale);
      ctx.closePath();
      ctx.strokeStyle = colors[i%4];
      ctx.setLineDash(i<4 ? [] : [4*ratio,3*ratio]);
      ctx.lineWidth = ratio;
      ctx.globalAlpha = active ? .72 : .42;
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
    const {W, H} = field;
    const custom = options.fourPath === "vertical";
    const reach = custom ? extent(rows,options)-1 : (W-1)/4;
    const travel = custom ? distance(rows,field,options) : 0;
    const expected = dimensions(reach+1,travel,options.fourDirections,options);
    if ((custom && (!Number.isInteger(travel) || travel<1)) || !Number.isInteger(reach) ||
        reach<1 || W!==expected.columns || H!==expected.height)
      throw new Error("Неверный размер поля четырёх треугольников");
    let cache = work.get(field);
    const maxTravel=paired(options) ? Math.max(travel,options.fourB.travel) : travel;
    const width=2*(fixedTip(options) ? reach+maxTravel : reach)+1;
    if (!cache || cache.line.length!==width || cache.before && cache.before.length!==field.val.length) {
      cache = {line:new Uint8Array(width)};
      work.set(field,cache);
    }
    const assembly=options.vertexRoute==="construction";
    sweep(field,frame,options,counts,accumulateBit,cache,positions(rows-1,frame,options,field),
      assembly && options.fourSource);
    // A second, simultaneous sweep sees the completed move, never a
    // partially updated neighbour. The initial frame already starts here.
    if (assembly && frame && options.fourRebuild==="center") {
      sweep(field,frame,options,counts,accumulateBit,cache,positions(rows-1,0,options,field),null);
    }
  }

  function sweep(field,frame,options,counts,accumulateBit,cache,poses,source) {
    const {W,H,val}=field;
    const flip=options.vertexRoute==="construction" && options.fourFlip;
    const together=poses.filter(pose=>pose.flash).length>1;
    // All simultaneous cones read the same previous frame. A solitary
    // cone can read in place, since its rows are visited only once.
    const old = together ? (cache.before ??= new Int8Array(val.length)) : val;
    if (together) old.set(val);
    const line = cache.line;
    const passes=[];
    for (const [i,pose] of poses.entries()) {
      if (!pose.flash) continue;
      const {height,radius,lower,diamond,dx,dy}=pose.spec;
      if (source) {
        const frozen=capture(source,pose.spec,i%4);
        const down=dx+dy*W, across=-dy+dx*W;
        for (const [d,row] of frozen.rows.entries()) {
          // Reflect the captured rows along the local axis, without taking a new sample.
          const depth=flip ? height-1-d : d;
          const half=(row.length-1)/2, trim=Math.max(0,half-depth);
          let at=pose.y*W+pose.x+depth*down+(trim-half)*across;
          for (let j=trim;j<row.length-trim;j++,at+=across) {
            if (pose.spec.half && (j-half)*pose.spec.half<0) continue;
            const bit=row[j];
            if (bit<0) continue;
            const before=old[at];
            // The initial stamp copies even zeroes and the common tip exactly.
            const next=!frame ? bit : accumulateBit(before,bit,options.buildMode,options.zeroPairEmpty,
              null,at,options.zeroVoidEmpty,options.zeroPairOne);
            if (val[at]===before) {
              val[at]=next;
              if (counts && bit) counts[at]++;
            } else if (next!==before && next!==val[at]) {
              val[at]=accumulateBit(val[at],bit,options.buildMode,options.zeroPairEmpty,
                null,at,options.zeroVoidEmpty,options.zeroPairOne);
              if (counts && bit) counts[at]++;
            }
          }
        }
        continue;
      }
      // Reverse only the local construction. Motion, handles and outline keep
      // their original coordinate system, including during an edge crossing.
      const half=pose.spec.half || 0;
      const inner={x:pose.x,y:pose.y,dx,dy,along:pose.along,half};
      const outer={x:pose.x+dx*(height-1),y:pose.y+dy*(height-1),
        dx:-dx,dy:-dy,along:-pose.along,half:-half};
      passes.push({...(flip ? outer : inner),r:radius,clip:flip && !diamond});
      // Build the opposite half from its own tip. The halves are disjoint,
      // so an odd centre row is accumulated exactly once.
      if (lower) passes.push({...(flip ? inner : outer),r:lower-1});
    }
    for (const {x:ax,y:ay,dx,dy,along,r,clip,half} of passes) {
      const down = dx+dy*W, across = -dy+dx*W;
      const span = ((dx ? H : W)-1)/2;
      // Sample the previous row in the same direction as the mirrored write.
      const step=half===1 ? -across : across;
      const offset=half===1 ? -along : along;
      const stride=options.fourLayout==="full" && options.vertexRoute==="construction" ? 2 : 1;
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
        // At depth y the reflected cone spans ±y, the original outline
        // spans ±(r-y). Keep their intersection on the same parity lattice.
        const edge = clip && 2*y>r ? r-y-(r&1) : y;
        const left = edge===y && offset-y > -span && old[mid-down-(y+1)*step] === 1;
        const right = edge===y && offset+y < span && old[mid-down+(y+1)*step] === 1;
        // Full cones use alternate lattice sites. A vane packs the same
        // Pascal row from the left or right edge up to the common seam.
        for (let x=-edge, i=mid-edge*step; x<=edge; x+=2, i+=stride*step) {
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
    trackBounds, trackCoverage, createEditor, colors, heights, forms, extent, screenSampler, serpStep, serpXY, sourceRecord,
    rebuild, fixedTip, axial, movement, layout, second, paired};
})();
