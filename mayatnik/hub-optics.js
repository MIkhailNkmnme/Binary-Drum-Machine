/* Хаб · экранная лупа и совмещение с сеткой Серпинского. */
window.HubOptics = function (options) {
  "use strict";
  const {canvas, redraw, host, secondary} = options;
  let otherCanvas, mainSource;
  let background, mode = "", lens, ctx, source, zoom = 8, drag, cx, cy;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  // Lens position and sampling point are independent viewport coordinates.
  let aim, rays, voidColor, pending = 0;
  let detail, detailCtx, outline, locator, readout, hover, projectionKey;
  // An odd number of complete source pixels keeps the sampled pixel in the middle.
  function diameter(limit,step) {
    return Math.max(1,2*Math.floor((limit/step-1)/2)+1)*step;
  }
  const sizeOfLens = () => diameter(Math.min(321,innerWidth,innerHeight),zoom);
  function staircase(size,step) {
    const half=size/2, path=[];
    for (const side of [1,-1]) {
      for (let i=0;i<size;i+=step) {
        const extent=half-Math.abs(i+step/2-half);
        const x=half+side*extent;
        const y=side>0 ? i : size-i;
        path.push([x,y],[x,y+side*step]);
      }
    }
    return path;
  }
  function shape(ctx,size,step) {
    const node=ctx.canvas;
    if (node.width===size && node.dataset.step===String(step)) return;
    node.width=node.height=size;
    node.style.width=node.style.height=size+"px";
    node.dataset.step=step;
    ctx.imageSmoothingEnabled=false;
    const points=staircase(size,step);
    node.style.clipPath="polygon("+points.map(([x,y])=>x+"px "+y+"px").join(",")+")";
    const path=new Path2D();
    for (const [x,y] of points) path.lineTo(x,y);
    path.closePath();
    node.borderPath=path;
  }
  const corners = [[0,-1],[1,0],[0,1],[-1,0]];
  function mountRays() {
    const ns = "http://www.w3.org/2000/svg";
    rays = document.createElementNS(ns, "svg");
    rays.setAttribute("aria-hidden", "true");
    rays.style.cssText = "position:fixed;inset:0;width:100%;height:100%;z-index:64;pointer-events:none;overflow:hidden";
    rays.setAttribute("stroke", "#9beaff");
    rays.setAttribute("stroke-width", "1.25");
    rays.setAttribute("stroke-dasharray", "4 5");
    rays.setAttribute("stroke-linecap", "round");
    for (const _ of corners) {
      const line = document.createElementNS(ns, "line");
      line.style.filter = "drop-shadow(0 1px 0 #081722)";
      rays.append(line);
    }
    outline = document.createElementNS(ns, "polygon");
    outline.setAttribute("fill", "none");
    outline.setAttribute("stroke-dasharray", "none");
    outline.setAttribute("stroke-width", "1");
    outline.setAttribute("stroke", "#c0f6ff");
    outline.style.filter = "drop-shadow(0 1px 0 #061019) drop-shadow(0 -1px 0 #061019)";
    locator = document.createElementNS(ns, "path");
    locator.setAttribute("d", "M-7 0H-1 M1 0H7 M0 -7V-1 M0 1V7");
    locator.setAttribute("stroke", "#ffcd79");
    locator.setAttribute("stroke-width", "1");
    locator.setAttribute("stroke-dasharray", "none");
    locator.style.filter = outline.style.filter;
    rays.append(outline, locator);
    host.insertBefore(rays, lens);
    readout = document.createElement("span");
    readout.id = "hub-lens-scale";
    host.append(readout);
  }
  // A source pixel spans zoom pixels of the lens. Project both diagonals
  // back to CSS coordinates using the real canvas dimensions on each axis.
  function projection() {
    const {rect,w,h} = source;
    const half = sizeOfLens() / 2;
    const sx = rect.width / (w * zoom), sy = rect.height / (h * zoom);
    const x=rect.left+(Math.floor(((aim?.x ?? cx)-rect.left)*w/rect.width)+.5)*zoom*sx;
    const y=rect.top+(Math.floor(((aim?.y ?? cy)-rect.top)*h/rect.height)+.5)*zoom*sy;
    const points = corners.map(([dx,dy]) => [x+dx*half*sx, y+dy*half*sy]);
    return {half,sx,sy,x,y,points};
  }
  function updateRays(view) {
    const {half,x,y,sx,sy,points} = view;
    const key = [cx,cy,x,y,half,sx,sy,!!aim].join(",");
    if (key !== projectionKey) {
      projectionKey = key;
      rays.style.visibility = aim ? "visible" : "hidden";
      outline.setAttribute("shape-rendering","crispEdges");
      outline.setAttribute("points",staircase(half*2,zoom)
        .map(([u,v])=>(x+(u-half)*sx)+","+(y+(v-half)*sy)).join(" "));
      corners.forEach(([dx,dy],i) => {
        const line = rays.children[i];
        line.setAttribute("x1",points[i][0]);
        line.setAttribute("y1",points[i][1]);
        line.setAttribute("x2",cx + dx * half);
        line.setAttribute("y2",cy + dy * half);
      });
    }
    // Inside the lens the pointer explores the enlarged copy; the small
    // cross marks the corresponding position on the original field.
    locator.style.display = hover && !drag ? "" : "none";
    if (hover && !drag) {
      const px=x+(hover.x-cx)*sx, py=y+(hover.y-cy)*sy;
      locator.setAttribute("transform","translate("+px+" "+py+")");
    }
  }
  function follow(event) {
    if (!event.isPrimary || drag) return;
    const {clientX:x,clientY:y} = event;
    if (event.target === lens) {
      aim ??= {x:cx,y:cy};
      hover={x,y};
    } else {
      hover=null;
      if (secondary) {
        const panel=event.target.closest?.(secondary);
        otherCanvas=panel?.querySelector("canvas") ?? null;
        if (otherCanvas===canvas) otherCanvas=null;
      }
      const rect=otherCanvas?.getBoundingClientRect() || mainSource?.rect || canvas.getBoundingClientRect();
      if (x < rect.left || x >= rect.right || y < rect.top || y >= rect.bottom) return;
      aim = {x,y};
    }
    if (!pending) pending = requestAnimationFrame(() => {
      pending = 0;
      render();
    });
  }
  function position(x, y) {
    cx = clamp(x, 0, innerWidth);
    const half=sizeOfLens()/2;
    cy = clamp(y, 0, innerHeight-half-22);
    lens.style.left = cx + "px";
    lens.style.top = cy + "px";
    readout.style.left = clamp(cx,17,innerWidth-17)+"px";
    readout.style.top = cy+half+3+"px";
    render();
  }
  function magnify(step, cycle=false) {
    const next = cycle && zoom===32 ? 2 : clamp(zoom * (step > 0 ? 2 : .5), 2, 32);
    // Keep the point under the pointer fixed when zooming within the lens.
    if (source && hover && aim && !drag?.moved) {
      const {x,y,sx,sy} = projection();
      const pinned=offset=>Math.floor(offset/zoom+.5)-Math.floor(offset/next+.5);
      aim.x=x+pinned(hover.x-cx)*sx*zoom;
      aim.y=y+pinned(hover.y-cy)*sy*zoom;
    }
    zoom = next;
    readout.textContent = "×"+zoom;
    position(cx,cy);
  }
  function show(open) {
    if (!open && !lens) return;
    if (!open) {
      window.removeEventListener("pointermove", follow, true);
      window.removeEventListener("pointerdown", follow, true);
      cancelAnimationFrame(pending);
      pending = 0;
      rays.remove();
      readout.remove();
      document.documentElement.classList.remove("hub-lens-active");
      outline = locator = rays = aim = hover = readout = projectionKey = null;
      detail.remove();
      detail = detailCtx = null;
      lens.remove();
      lens = ctx = source = mainSource = otherCanvas = drag = snapshot = plane = null;
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", redraw);
      redraw();
      return;
    }
    if (lens) return;
    lens = document.createElement("canvas");
    lens.id = "hub-bit-lens";
    lens.tabIndex = 0;
    lens.setAttribute("aria-label", "Лупа · малый ромб дополнительно увеличивает участок под курсором · тяните ромб · колесо, −/+ или нажатие меняют масштаб");
    lens.setAttribute("aria-describedby","hub-lens-scale");
    document.documentElement.classList.add("hub-lens-active");
    detail=document.createElement("canvas");
    detail.id="hub-lens-detail";
    detail.width=detail.height=105;
    detail.setAttribute("aria-hidden","true");
    detail.hidden=true;
    detailCtx=detail.getContext("2d");
    host.append(lens,detail);
    mountRays();
    rays.style.visibility="hidden";
    readout.textContent="×"+zoom;
    ctx = lens.getContext("2d");
    lens.addEventListener("pointerdown", e => {
      if (!e.isPrimary || e.button !== 0) return;
      e.stopPropagation();
      lens.setPointerCapture(e.pointerId);
      aim ??= {x:cx,y:cy};
      drag = {id:e.pointerId, x:e.clientX, y:e.clientY, cx, cy};
    });
    lens.addEventListener("pointermove", e => {
      if (drag?.id !== e.pointerId) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
      if (drag.moved) {
        hover=null;
        position(drag.cx + dx, drag.cy + dy);
      }
    });
    lens.addEventListener("pointerup", e => {
      if (drag?.id !== e.pointerId) return;
      const moved=drag.moved;
      drag=null;
      hover=e.pointerType==="touch" ? null : {x:e.clientX,y:e.clientY};
      if (!moved) magnify(1,true);
      else render();
    });
    lens.addEventListener("lostpointercapture", () => { drag = null; });
    lens.addEventListener("pointerleave", () => { hover=null; render(); });
    for (const name of ["click","dblclick"]) lens.addEventListener(name, e => e.stopPropagation());
    lens.addEventListener("wheel", e => {
      e.preventDefault(); e.stopPropagation();
      if (e.deltaY && !drag) {
        hover={x:e.clientX,y:e.clientY};
        aim ??= {x:cx,y:cy};
        magnify(-e.deltaY);
      }
    }, {passive:false});
    lens.addEventListener("keydown", e => {
      if (["+", "=", "-"].includes(e.key)) magnify(e.key === "-" ? -1 : 1);
      else if (e.key.startsWith("Arrow")) position(cx + (e.key === "ArrowRight") - (e.key === "ArrowLeft"),
        cy + (e.key === "ArrowDown") - (e.key === "ArrowUp"));
      else return;
      e.preventDefault(); e.stopPropagation();
    });
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", redraw, {passive:true});
    position(cx ?? innerWidth / 2, cy ?? innerHeight / 2);
    window.addEventListener("pointermove", follow, {capture:true, passive:true});
    window.addEventListener("pointerdown", follow, {capture:true, passive:true});
    lens.focus({preventScroll:true});
    redraw();
  }
  function resize() {
    if (aim && (aim.x >= innerWidth || aim.y >= innerHeight)) aim = null;
    position(cx, cy);
  }
  // Phase panels have their own raster. Only read the area covered by the lens.
  function panelSource() {
    const rect=otherCanvas.getBoundingClientRect();
    const context=otherCanvas.getContext("2d");
    if (!context || !rect.width || !rect.height || !otherCanvas.width || !otherCanvas.height) return;
    const sx=rect.width/otherCanvas.width, sy=rect.height/otherCanvas.height;
    const w=sizeOfLens()/zoom, h=w;
    const x=Math.floor((aim.x-rect.left)/sx)-Math.floor(w/2);
    const y=Math.floor((aim.y-rect.top)/sy)-Math.floor(h/2);
    const inks=new Uint32Array(context.getImageData(x,y,w,h).data.buffer);
    return {w,h,inks,rect:{left:rect.left+x*sx,top:rect.top+y*sy,width:w*sx,height:h*sy}};
  }
  function render() {
    if (!lens) return;
    source=(otherCanvas && aim && panelSource()) || mainSource;
    if (!source) return;
    const {w,h,rect} = source;
    const view=projection();
    updateRays(view);
    const size = sizeOfLens();
    shape(ctx,size,zoom);
    const mid = size / 2;
    const u=(view.x-rect.left)*w/rect.width, v=(view.y-rect.top)*h/rect.height;
    drawCells(ctx,size,u,v,zoom);
    detail.hidden=!hover || !!drag;
    if (!detail.hidden) {
      const dx=hover.x-cx, dy=hover.y-cy;
      detail.style.left=hover.x+"px";
      detail.style.top=hover.y+"px";
      // Sample the field again, without magnifying the reticle, rays or labels.
      const enlargement=Math.min(64,zoom*4), step=Math.min(16,enlargement);
      shape(detailCtx,diameter(113,step),step);
      drawCells(detailCtx,detail.width,Math.floor(u+dx/zoom)+.5,Math.floor(v+dy/zoom)+.5,enlargement);
      border(detailCtx,"#ffcd79");
    }
    // Continue the four dashed rays faintly inside the border.
    // The canvas is clipped to the diamond, the SVG below covers the outside.
    if (aim) {
      ctx.save();
      ctx.strokeStyle="rgba(155,234,255,.32)";
      ctx.lineWidth=.8;
      ctx.setLineDash([4,5]);
      ctx.beginPath();
      corners.forEach(([dx,dy],i) => {
        ctx.moveTo(mid+view.points[i][0]-cx,mid+view.points[i][1]-cy);
        ctx.lineTo(mid+dx*mid,mid+dy*mid);
      });
      ctx.stroke();
      ctx.restore();
    }
    border(ctx,"#96ebff");
    if (!hover && aim) {
      ctx.save();
      ctx.translate(mid,mid);
      ctx.beginPath();
      ctx.moveTo(-9,0);ctx.lineTo(-3,0);ctx.moveTo(3,0);ctx.lineTo(9,0);
      ctx.moveTo(0,-9);ctx.lineTo(0,-3);ctx.moveTo(0,3);ctx.lineTo(0,9);
      ctx.lineWidth=2.5;ctx.strokeStyle="#071826";ctx.stroke();
      ctx.lineWidth=1;ctx.strokeStyle="#ffcd79";ctx.stroke();
      ctx.restore();
    }
  }
  function border(ctx,color) {
    const path=ctx.canvas.borderPath;
    ctx.lineJoin="miter";
    ctx.lineWidth=4; ctx.strokeStyle="#091720"; ctx.stroke(path);
    ctx.lineWidth=2; ctx.strokeStyle=color; ctx.stroke(path);
  }
  function drawCells(ctx,size,u,v,zoom) {
    const {w,h,bits,inks,guide}=source;
    const mid=size/2,radius=Math.ceil(mid/zoom)+1;
    const x=Math.floor(u), y=Math.floor(v);
    // Project the actual cell edges, including the fractional position of
    // the cursor. Assign each output pixel by its centre, without blending.
    const left=Math.ceil(mid+(x-u)*zoom-.5), top=Math.ceil(mid+(y-v)*zoom-.5);
    ctx.fillStyle = voidColor || "#0b1923";
    ctx.fillRect(0,0,size,size);
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "bold 21px monospace";
    for (let dy=-radius;dy<=radius;dy++) for (let dx=-radius;dx<=radius;dx++) {
      if (Math.abs(dx)+Math.abs(dy)>radius+1) continue;
      const col=x+dx, row=y+dy;
      if (col<0 || col>=w || row<0 || row>=h) continue;
      const i=row*w+col, k=guide?.index(col,row);
      const ink=inks[i] || guide?.pixels[k];
      if (!ink) continue;
      const bit=inks[i] ? bits?.[i] : guide.bits[k];
      const r=ink&255,g=ink>>8&255,b=ink>>16&255;
      const px=left+dx*zoom+zoom/2, py=top+dy*zoom+zoom/2;
      ctx.fillStyle="rgb("+r+","+g+","+b+")";
      ctx.fillRect(px-zoom/2,py-zoom/2,zoom,zoom);
      if (zoom>=32 && bit>=0) {
        ctx.fillStyle=299*r+587*g+114*b<128000?"white":"black";
        ctx.fillText(String(bit),px,py+1);
      }
    }
  }
  // Read the exact displayed raster of the guide. Its origin can differ from
  // the field's origin. Neither operand is ever used as the output buffer.
  function project(rect,w,h) {
    if (!background) return null;
    const {layer,bits,pixels}=background, box=layer.getBoundingClientRect();
    if (!box.width || !box.height) return null;
    const width=layer.width,height=layer.height;
    if (width===w && height===h && rect.left===box.left && rect.top===box.top &&
        rect.width===box.width && rect.height===box.height) return {bits,pixels,index:(x,y)=>y*w+x};
    const cols=new Int32Array(w), rows=new Int32Array(h);
    for(let x=0;x<w;x++) cols[x]=Math.floor(((rect.left-box.left)+(x+.5)*rect.width/w)*width/box.width);
    for(let y=0;y<h;y++) rows[y]=Math.floor(((rect.top-box.top)+(y+.5)*rect.height/h)*height/box.height);
    return {bits,pixels,index(x,y) {
      const col=cols[x],row=rows[y];
      return col<0 || row<0 || col>=width || row>=height ? -1 : row*width+col;
    }};
  }
  let plane, snapshot, sampled=false;
  return {
    show,
    capture() {
      return {zoom,center:cx==null ? null : [cx/innerWidth,cy/innerHeight],
        aim:aim ? [aim.x/innerWidth,aim.y/innerHeight] : null};
    },
    restore(saved) {
      const point=p=>Array.isArray(p) && p.length===2 && p.every(v=>Number.isFinite(v) && v>=0 && v<=1);
      if ([2,4,8,16,32].includes(saved?.zoom)) zoom=saved.zoom;
      if (point(saved?.center)) { cx=saved.center[0]*innerWidth; cy=saved.center[1]*innerHeight; }
      if (point(saved?.aim)) aim={x:saved.aim[0]*innerWidth,y:saved.aim[1]*innerHeight};
    },
    setMode(value) { mode=value; redraw(); },
    setVoidColor(color) { voidColor=color; render(); },
    setBackground(value) { background=value; if (mode || lens) redraw(); },
    get active() { return !!(lens || (background && mode)); },
    get blending() { return !!(background && mode); },
    plane(length) {
      if (plane?.length!==length) plane=new Int8Array(length);
      plane.fill(-1);
      return plane;
    },
    beginFrame() { sampled=false; },
    finishFrame(context,rotated) {
      if (!lens || (sampled && !rotated)) return;
      if (otherCanvas && aim) { render(); return; }
      if (!canvas.width || !canvas.height || !canvas.getClientRects().length) return;
      const image=context.getImageData(0,0,canvas.width,canvas.height);
      this.display(new Uint32Array(image.data.buffer),null,image.width,image.height);
    },
    display(inks, raw, w, h, palette) {
      const rect=canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const guide=project(rect,w,h);
      const bits=raw===plane ? plane : this.plane(inks.length);
      if (bits!==raw && raw) bits.set(raw);
      if (mode && guide) {
        for (let y=0,i=0;y<h;y++) for (let x=0;x<w;x++,i++) {
          const a=bits[i];
          if (a<0 || !inks[i]) continue;
          const b=guide.bits[guide.index(x,y)];
          if (b!==0 && b!==1) continue;
          const result=mode==="AND" ? a & b : (a ^ b) ^ Number(mode==="XNOR");
          bits[i]=result;
          inks[i]=palette[result];
        }
      }
      if (lens) {
        if (snapshot?.length!==inks.length) snapshot=new Uint32Array(inks.length);
        snapshot.set(inks);
        sampled=true;
        mainSource={w,h,rect,bits,inks:snapshot,guide};
        render();
      }
    }
  };
};
