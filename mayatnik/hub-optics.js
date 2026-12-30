/* Хаб · экранная лупа и совмещение с сеткой Серпинского. */
window.HubOptics = function (options) {
  "use strict";
  const {canvas, redraw, host, secondary, digitLayout, digitMinScale} = options;
  let otherCanvas, mainSource;
  let background, mode = "", lens, ctx, source, zoom = 8, drag, cx, cy;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  // Lens position and sampling point are independent viewport coordinates.
  let aim, rays, sampleLayer, voidColor, pending = 0;
  let pinned=false, fieldPress, marker;
  let pointerMoved=false, previousPixel, diagonal=false;
  let detail, detailCtx, outline, readout, hover, projectionKey;
  // An odd number of complete source pixels keeps the sampled pixel in the middle.
  function diameter(limit,step) {
    return Math.max(1,2*Math.floor((limit/step-1)/2)+1)*step;
  }
  // The field raster and lens backing stores use device pixels. Only the
  // viewport position, SVG and CSS box use CSS pixels.
  const density = () => window.devicePixelRatio || 1;
  // Only the Hub scene is a full-viewport, same-origin frame with this rail.
  const hubFrame=window.frameElement?.id==="hubRhombSceneFrame" ? window.frameElement : null;
  const hubButton=hubFrame?.ownerDocument.querySelector('[data-hub-view="lens"]');
  const sizeKey=options.sizeKey ?? (hubButton ? "zerk-hub-lens-diameter" : "zerk-lens-diameter");
  let preferredSize=hubButton ? 446 : 321;
  let docked=!!hubButton, autoAim=docked;
  if (docked) zoom=2;
  try {
    const value=Number(localStorage.getItem(sizeKey));
    if (Number.isFinite(value) && value>=113) preferredSize=value;
  } catch { /* Optional. */ }
  let dockLimit=Infinity;
  const sizeOfLens = () => diameter(Math.min(preferredSize,innerWidth,innerHeight,dockLimit)*density(),zoom);
  const gripRadius=()=>Math.min(sizeOfLens()/4,Math.max(25*density(),zoom));
  function lensCorner(x,y) {
    const half=sizeOfLens()/2, ratio=density(), reach=gripRadius();
    return corners.find(([dx,dy])=>Math.abs((x-cx)*ratio-dx*half)<=reach &&
      Math.abs((y-cy)*ratio-dy*half)<=reach);
  }
  function markCorner(corner) {
    if (corner) lens.dataset.resizeAxis=corner[0] ? "x" : "y";
    else delete lens.dataset.resizeAxis;
  }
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
    const ratio=density();
    if (node.width===size && node.dataset.step===String(step) && node.dataset.ratio===String(ratio)) return;
    node.width=node.height=size;
    node.style.width=node.style.height=size/ratio+"px";
    node.dataset.ratio=ratio;
    node.dataset.step=step;
    ctx.imageSmoothingEnabled=false;
    const points=staircase(size,step);
    node.style.clipPath="polygon("+points.map(([x,y])=>x/ratio+"px "+y/ratio+"px").join(",")+")";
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
    // Keep the same stepped contour on both sides of the lens edge.
    // The dashed rays stay below the glass and continue on its canvas.
    sampleLayer = options.singleLens ? rays.cloneNode(false) : rays;
    if (sampleLayer !== rays) {
      sampleLayer.style.zIndex = "66";
      host.insertBefore(sampleLayer, lens);
    }
    sampleLayer.append(outline);
    marker=document.createElementNS(ns,"path");
    marker.setAttribute("d","M-9 0H-3M3 0H9M0 -9V-3M0 3V9");
    marker.setAttribute("stroke","#ffcd79");
    marker.setAttribute("stroke-dasharray","none");
    marker.style.filter=outline.style.filter;
    sampleLayer.append(marker);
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
    // A panel crop is already centred on an integer source pixel.
    const col=source.cropCenter ?? Math.floor(((aim?.x ?? cx)-rect.left)*w/rect.width);
    const row=source.cropCenter ?? Math.floor(((aim?.y ?? cy)-rect.top)*h/rect.height);
    const x=rect.left+(col+.5)*rect.width/w;
    const y=rect.top+(row+.5)*rect.height/h;
    const points = corners.map(([dx,dy]) => [x+dx*half*sx, y+dy*half*sy]);
    return {half,sx,sy,x,y,points,col,row};
  }
  function updateRays(view) {
    const {half,x,y,sx,sy,points} = view;
    const reach=half/density();
    const key = [cx,cy,x,y,half,reach,zoom,sx,sy,!!aim,pinned,diagonal].join(",");
    if (key !== projectionKey) {
      projectionKey = key;
      sampleLayer.style.visibility = rays.style.visibility = aim ? "visible" : "hidden";
      marker.style.visibility=pinned && aim ? "visible" : "hidden";
      marker.setAttribute("transform","translate("+x+" "+y+") rotate("+(diagonal ? 45 : 0)+")");
      outline.setAttribute("shape-rendering","crispEdges");
      outline.setAttribute("points",staircase(half*2,zoom)
        .map(([u,v])=>(x+(u-half)*sx)+","+(y+(v-half)*sy)).join(" "));
      corners.forEach(([dx,dy],i) => {
        const line = rays.children[i];
        line.setAttribute("x1",points[i][0]);
        line.setAttribute("y1",points[i][1]);
        line.setAttribute("x2",cx + dx * reach);
        line.setAttribute("y2",cy + dy * reach);
      });
    }
  }
  // Keep sampling the underlying field when the pointer enters the lens.
  function pointAt(x,y,inside,target) {
    if (pinned) return;
    hover=detail && inside ? {x,y} : null;
    if (secondary) {
      const panel=inside
        ? document.elementsFromPoint(x,y).find(node=>node.matches(secondary))
        : target?.closest?.(secondary);
      otherCanvas=options.phaseCanvasAt?.(x,y) ?? panel?.querySelector("canvas") ?? null;
      if (otherCanvas===canvas) otherCanvas=null;
    }
    const rect=otherCanvas?.getBoundingClientRect() || mainSource?.rect || canvas.getBoundingClientRect();
    if (inside || (x>=rect.left && x<rect.right && y>=rect.top && y<rect.bottom)) aim={x,y};
  }
  function updateScale() {
    document.documentElement.classList.toggle("hub-lens-pinned",pinned);
    readout.textContent="×"+zoom+(pinned ? " · Фикс" : "");
  }
  function togglePin() {
    if (!aim) return;
    autoAim=false;
    pinned=!pinned;
    hover=null;
    pointerMoved=false;
    updateScale();
    position(cx,cy);
  }
  function onField(target) {
    return target===canvas || target.id==="romb-field-stage" ||
      target.closest?.("#romb-field-actions .romb-field-action") ||
      (options.singleLens && target.matches?.("#romb-free-phases .romb-free-phase-scroll,#romb-free-phases .romb-free-phase-surface")) ||
      (options.singleLens && target.closest?.("#romb-parity-strip .parity-side")) ||
      (secondary && target.tagName==="CANVAS" && target.closest(secondary));
  }
  // Transparent transport zones cover part of the field. Reserve a single
  // pointer click there for the lens, leaving controls and pan gestures alone.
  function fieldClick(event) {
    if (event.button!==0 || !event.detail || !onField(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    const press=fieldPress;
    fieldPress=null;
    if (event.type!=="click" || !press || press.moved) return;
    // Freeze the pixel chosen on pointerdown. A click may carry rounded coordinates.
    if (!options.singleLens) pointAt(event.clientX,event.clientY,false,event.target);
    togglePin();
  }
  function follow(event) {
    if (!event.isPrimary || drag) return;
    if (options.singleLens && event.target.closest?.("#romb-serp-group,#romb-background-tab")) return;
    if (event.type==="pointerdown") {
      fieldPress=event.button===0 && onField(event.target) ? {x:event.clientX,y:event.clientY} : null;
    } else if (fieldPress && Math.hypot(event.clientX-fieldPress.x,event.clientY-fieldPress.y)>3) {
      fieldPress.moved=true;
    } else if (options.singleLens && fieldPress && !fieldPress.moved && (event.buttons & 1)) return;
    const corner=event.target===lens && lensCorner(event.clientX,event.clientY);
    markCorner(corner);
    if (pinned) return;
    // Keep the source pixel fixed and leave the double outline accessible.
    if (corner) { hover=null; render(); return; }
    pointAt(event.clientX,event.clientY,event.target===lens,event.target);
    if (event.type==="pointermove") pointerMoved=true;
    if (!pending) pending = requestAnimationFrame(() => {
      pending = 0;
      render();
    });
  }
  function position(x, y) {
    cx = clamp(x, 0, innerWidth);
    cy = clamp(y, 0, innerHeight);
    // Only the centre is constrained. The label switches sides independently.
    const half=sizeOfLens()/(2*density());
    const height=readout.offsetHeight, below=cy+half+3, above=cy-half-3-height;
    if (hubButton) {
      // Leave the 1:1 action clear of the upper/lower slopes of the diamond.
      const style=document.documentElement.style;
      if (docked) style.setProperty("--hub-average-y",clamp(cy+(cy>innerHeight/2 ? -150 : 150),24,innerHeight-24)+"px");
      else style.removeProperty("--hub-average-y");
    }
    lens.style.left = cx + "px";
    lens.style.top = cy + "px";
    readout.style.left = clamp(cx,readout.offsetWidth/2,innerWidth-readout.offsetWidth/2)+"px";
    readout.style.top = (below+height<=innerHeight ? below : Math.max(0,above))+"px";
    render();
  }
  function placeAtButton() {
    const rect=hubButton.getBoundingClientRect(), frame=hubFrame.getBoundingClientRect();
    const rail=hubButton.parentElement.getBoundingClientRect();
    const right=(rect.width ? rail.left-frame.left : innerWidth-52)-2;
    const y=rect.height ? rect.top-frame.top+rect.height/2 : innerHeight/2;
    dockLimit=Math.min(right-2,innerHeight-2*(readout.offsetHeight+4));
    const half=sizeOfLens()/(2*density());
    if (autoAim) aim={x:innerWidth/2,y:innerHeight/2};
    position(right-half,clamp(y,half+2,innerHeight-half-readout.offsetHeight-4));
  }
  function magnify(step) {
    const next = clamp(zoom * (step > 0 ? 2 : .5), 2, 32);
    zoom = next;
    options.onLensZoom?.();
    updateScale();
    if (docked) placeAtButton();
    else position(cx,cy);
  }
  function show(open,anchor) {
    if (!open && !lens) return;
    if (!open) {
      window.removeEventListener("pointermove", follow, true);
      window.removeEventListener("pointerdown", follow, true);
      for (const name of ["click","dblclick"]) window.removeEventListener(name,fieldClick,true);
      pinned=false;
      fieldPress=marker=null;
      cancelAnimationFrame(pending);
      pending = 0;
      pointerMoved=diagonal=false;
      previousPixel=null;
      if (sampleLayer !== rays) sampleLayer.remove();
      rays.remove();
      readout.remove();
      document.documentElement.classList.remove("hub-lens-active","hub-lens-pinned");
      outline = sampleLayer = rays = aim = hover = readout = projectionKey = null;
      detail?.remove();
      detail = detailCtx = null;
      if (hubButton) document.documentElement.style.removeProperty("--hub-average-y");
      lens.remove();
      lens = ctx = source = mainSource = otherCanvas = drag = snapshot = plane = null;
      options.onLensZoom?.();
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", redraw);
      redraw();
      return;
    }
    if (lens) return;
    lens = document.createElement("canvas");
    lens.id = "hub-bit-lens";
    lens.tabIndex = 0;
    lens.setAttribute("aria-label", "Лупа · поле под указателем · тяните угол для изменения размера, середину для перемещения · клик фиксирует или отпускает точку, колесо и −/+ меняют масштаб");
    lens.setAttribute("aria-describedby","hub-lens-scale");
    document.documentElement.classList.add("hub-lens-active");
    host.append(lens);
    if (!options.singleLens) {
      detail=document.createElement("canvas");
      detail.id="hub-lens-detail";
      detail.setAttribute("aria-hidden","true");
      detail.hidden=true;
      detailCtx=detail.getContext("2d");
      host.append(detail);
    }
    if (autoAim) { pinned=true; aim={x:innerWidth/2,y:innerHeight/2}; }
    mountRays();
    sampleLayer.style.visibility=rays.style.visibility="hidden";
    updateScale();
    ctx = lens.getContext("2d");
    lens.addEventListener("pointerdown", e => {
      if (!e.isPrimary || e.button !== 0) return;
      e.stopPropagation();
      lens.setPointerCapture(e.pointerId);
      const corner=lensCorner(e.clientX,e.clientY);
      drag = {id:e.pointerId, x:e.clientX, y:e.clientY, cx, cy, corner, size:sizeOfLens()/density()};
    });
    lens.addEventListener("pointermove", e => {
      if (drag?.id !== e.pointerId) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
      if (drag.moved) {
        if (docked) { preferredSize=drag.size; docked=false; dockLimit=Infinity; }
        hover=null;
        if (drag.corner) {
          const [ax,ay]=drag.corner;
          // Change the radius along the grabbed axis, never the pixel pitch.
          preferredSize=clamp(drag.size+2*(ax*dx+ay*dy),113,Math.min(innerWidth,innerHeight));
          position(drag.cx,drag.cy);
        } else position(drag.cx + dx, drag.cy + dy);
      }
    });
    lens.addEventListener("pointerup", e => {
      if (drag?.id !== e.pointerId) return;
      const {moved,corner}=drag;
      drag=null;
      if (corner) {
        if (moved) {
          try { localStorage.setItem(sizeKey,String(preferredSize)); } catch { /* Optional. */ }
        }
        markCorner(e.pointerType==="touch" ? null : lensCorner(e.clientX,e.clientY));
        render();
        return;
      }
      if (e.pointerType==="touch" || document.elementFromPoint(e.clientX,e.clientY)!==lens) hover=null;
      else if (moved || !options.singleLens) pointAt(e.clientX,e.clientY,true);
      if (!moved) togglePin();
      else render();
    });
    lens.addEventListener("lostpointercapture", () => {
      if (drag) { drag=null; markCorner(null); render(); }
    });
    lens.addEventListener("pointerleave", () => { hover=null; render(); });
    for (const name of ["click","dblclick"]) lens.addEventListener(name, e => e.stopPropagation());
    lens.addEventListener("wheel", e => {
      e.preventDefault(); e.stopPropagation();
      if (e.deltaY && !drag) {
        pointAt(e.clientX,e.clientY,true);
        magnify(-e.deltaY);
      }
    }, {passive:false});
    lens.addEventListener("keydown", e => {
      if (e.key===" " || e.key==="Enter") { if (!e.repeat) togglePin(); }
      else if (["+", "=", "-"].includes(e.key)) magnify(e.key === "-" ? -1 : 1);
      else if (e.key.startsWith("Arrow")) {
        if (docked) { preferredSize=sizeOfLens()/density(); docked=false; dockLimit=Infinity; }
        position(cx + (e.key === "ArrowRight") - (e.key === "ArrowLeft"),
        cy + (e.key === "ArrowDown") - (e.key === "ArrowUp"));
      } else return;
      e.preventDefault(); e.stopPropagation();
    });
    window.addEventListener("resize", resize);
    window.addEventListener("scroll", redraw, {passive:true});
    if (docked) placeAtButton();
    else if (anchor?.width) {
      const half=sizeOfLens()/(2*density());
      const fit=(n,limit)=>clamp(n,half,Math.max(half,limit-half));
      position(fit(anchor.left-6-half,innerWidth),fit(anchor.top+anchor.height/2,innerHeight));
      if (!pinned) aim={x:innerWidth/2,y:innerHeight/2};
    } else position(cx ?? innerWidth / 2, cy ?? innerHeight / 2);
    for (const name of ["click","dblclick"]) window.addEventListener(name,fieldClick,true);
    window.addEventListener("pointermove", follow, {capture:true, passive:true});
    window.addEventListener("pointerdown", follow, {capture:true, passive:true});
    options.onLensZoom?.();
    lens.focus({preventScroll:true});
    redraw();
  }
  function resize() {
    if (docked && autoAim) { placeAtButton(); return; }
    if (aim && (aim.x >= innerWidth || aim.y >= innerHeight)) {
      aim=null;
      pinned=false;
      updateScale();
    }
    if (docked) placeAtButton();
    else position(cx, cy);
  }
  // Phase panels have their own raster. Only read the area covered by the lens.
  function panelSource(panel,px,py) {
    const rect=panel.getBoundingClientRect();
    const context=panel.getContext("2d");
    if (!context || !rect.width || !rect.height || !panel.width || !panel.height) return;
    const sx=rect.width/panel.width, sy=rect.height/panel.height;
    const w=sizeOfLens()/zoom, h=w;
    const x=Math.floor((px-rect.left)/sx)-Math.floor(w/2);
    const y=Math.floor((py-rect.top)/sy)-Math.floor(h/2);
    const inks=new Uint32Array(context.getImageData(x,y,w,h).data.buffer);
    options.filterLensPixels?.(panel,inks);
    const crop={left:rect.left+x*sx,top:rect.top+y*sy,width:w*sx,height:h*sy};
    // The panel already contains the screen operation. The background only
    // fills transparent pixels, exactly as it does outside the magnifier.
    const guide=nativeRaster(rect,panel.width,panel.height)
      ? project(rect,panel.width,panel.height,x,y) : project(crop,w,h);
    return {w,h,inks,rect:crop,guide,cropCenter:Math.floor(w/2)};
  }
  function render() {
    if (!lens) return;
    const px=aim?.x ?? cx, py=aim?.y ?? cy;
    const panel=options.phaseCanvasAt?.(px,py) ?? (aim && otherCanvas?.isConnected && otherCanvas);
    source=(panel && panelSource(panel,px,py)) || mainSource;
    if (!source) return;
    const view=projection();
    // Compare the projected source centres, including those of cropped panels.
    // A stationary pointer keeps the same angle through playback and zoom.
    if (pointerMoved && aim && !drag) {
      if (previousPixel && (previousPixel.x!==view.x || previousPixel.y!==view.y)) {
        diagonal=!diagonal;
        lens.toggleAttribute("data-diagonal",diagonal);
      }
      previousPixel={x:view.x,y:view.y};
    }
    pointerMoved=false;
    updateRays(view);
    const size = view.half*2;
    shape(ctx,size,zoom);
    const mid = view.half, ratio=density();
    drawCells(ctx,view.col,view.row,zoom);
    if (detail) detail.hidden=!hover || !!drag;
    if (detail && !detail.hidden) {
      detail.style.left=hover.x+"px";
      detail.style.top=hover.y+"px";
      const enlargement=Math.min(64,zoom*4);
      const limit=Math.min(Math.max(113*ratio,3*enlargement),size);
      shape(detailCtx,diameter(limit,enlargement),enlargement);
      drawCells(detailCtx,view.col,view.row,enlargement);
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
        ctx.moveTo(mid+(view.points[i][0]-cx)*ratio,mid+(view.points[i][1]-cy)*ratio);
        ctx.lineTo(mid+dx*mid,mid+dy*mid);
      });
      ctx.stroke();
      ctx.restore();
    }
    // Widen only the four ends of the same staircase. The canvas clip
    // keeps the two parallel strokes inside the diamond.
    const reach=gripRadius();
    ctx.save();
    ctx.beginPath();
    for (const [dx,dy] of corners)
      ctx.rect(mid+dx*mid-reach,mid+dy*mid-reach,2*reach,2*reach);
    ctx.clip();
    ctx.lineWidth=12*ratio; ctx.strokeStyle="#091720"; ctx.stroke(lens.borderPath);
    ctx.lineWidth=9*ratio; ctx.strokeStyle="#96ebff"; ctx.stroke(lens.borderPath);
    ctx.lineWidth=6*ratio; ctx.strokeStyle="#091720"; ctx.stroke(lens.borderPath);
    ctx.restore();
    border(ctx,"#96ebff");
    if (!hover && aim) {
      ctx.save();
      ctx.translate(mid,mid);
      if (diagonal) ctx.rotate(Math.PI/4);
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
  function drawCells(ctx,x,y,zoom) {
    const {w,h,bits,inks,guide}=source;
    const size=ctx.canvas.width, radius=(size/zoom-1)/2;
    ctx.fillStyle = voidColor || "#0b1923";
    ctx.fillRect(0,0,size,size);
    const digits=zoom>=digitMinScale && options.digitsEnabled() && digitLayout(zoom);
    for (let dy=-radius;dy<=radius;dy++) for (let dx=-radius;dx<=radius;dx++) {
      if (Math.abs(dx)+Math.abs(dy)>radius) continue;
      const col=x+dx, row=y+dy;
      if (col<0 || col>=w || row<0 || row>=h) continue;
      const i=row*w+col, k=guide?.index(col,row);
      const ink=inks[i] || guide?.pixels[k];
      if (!ink) continue;
      const bit=inks[i] ? bits?.[i] : guide.bits[k];
      const r=ink&255,g=ink>>8&255,b=ink>>16&255;
      const px=(radius+dx)*zoom, py=(radius+dy)*zoom;
      ctx.fillStyle="rgb("+r+","+g+","+b+")";
      ctx.fillRect(px,py,zoom,zoom);
      if (digits && (bit===0 || bit===1)) {
        const {glyphs,unit,rows}=digits;
        const left=px+Math.floor((zoom-3*unit)/2), top=py+Math.floor((zoom-rows*unit)/2);
        ctx.fillStyle=299*r+587*g+114*b<128000?"white":"#07131e";
        for (let line=0;line<rows;line++) for (let dot=0;dot<3;dot++) {
          if (glyphs[bit][line] & (4>>dot)) ctx.fillRect(left+dot*unit,top+line*unit,unit,unit);
        }
      }
    }
  }
  // Read the exact displayed raster of the guide. Its origin can differ from
  // the field's origin. Neither operand is ever used as the output buffer.
  // A native canvas and the viewport differ by a single device-pixel translation.
  // Never re-scale each column independently because of a fractional CSS box.
  function rasterOffset(rect,box) {
    const ratio=density();
    return {x:Math.round(rect.left*ratio)-Math.round(box.left*ratio),
      y:Math.round(rect.top*ratio)-Math.round(box.top*ratio)};
  }
  function nativeRaster(rect,w,h) {
    return options.singleLens && w===Math.round(rect.width*density()) && h===Math.round(rect.height*density());
  }
  function project(rect,w,h,ox=0,oy=0) {
    if (!background) return null;
    const {layer,bits,pixels}=background, box=layer.getBoundingClientRect();
    if (!box.width || !box.height) return null;
    const width=layer.width,height=layer.height;
    if (!ox && !oy && width===w && height===h && rect.left===box.left && rect.top===box.top &&
        rect.width===box.width && rect.height===box.height) return {bits,pixels,index:(x,y)=>y*w+x};
    if (nativeRaster(rect,w,h)) {
      const offset=rasterOffset(rect,box);
      const dx=offset.x+ox, dy=offset.y+oy;
      return {bits,pixels,index(x,y) {
        const col=x+dx,row=y+dy;
        return col<0 || row<0 || col>=width || row>=height ? -1 : row*width+col;
      }};
    }
    const cols=new Int32Array(w), rows=new Int32Array(h);
    for(let x=0;x<w;x++) cols[x]=Math.floor(((rect.left-box.left)+(x+.5)*rect.width/w)*width/box.width);
    for(let y=0;y<h;y++) rows[y]=Math.floor(((rect.top-box.top)+(y+.5)*rect.height/h)*height/box.height);
    return {bits,pixels,index(x,y) {
      const col=cols[x],row=rows[y];
      return col<0 || row<0 || col>=width || row>=height ? -1 : row*width+col;
    }};
  }
  function combine(a,b) {
    return mode==="AND" ? a & b : (a ^ b) ^ Number(mode==="XNOR");
  }
  // Phase canvases have their own viewport. Never infer a bit from the
  // displayed colour. In a reduced view the caller supplies a source block
  // before averaging and its transform to the visible phase canvas.
  function phaseMixer(target) {
    if (!mode || !background) return null;
    const rect=target.getBoundingClientRect(), w=target.width, h=target.height;
    if (!rect.width || !rect.height || !w || !h) return null;
    const guide=project(rect,w,h);
    if (!guide) return null;
    return function mix(words,cells,palette,composed,xnor=false,block=null) {
      const width=block ? block.width : w, height=block ? block.height : h;
      // 16 marks an empty search hit in a source tile. The composed raster
      // uses that bit for colour provenance and 128 for an empty hit.
      const virtual=composed ? 128 : 16;
      for (let y=0;y<height;y++) {
        const py=block ? Math.floor((block.y+y+.5)*block.scale-block.oy) : y;
        if (py<0 || py>=h) continue;
        for (let x=0,i=y*width;x<width;x++,i++) {
          const cell=cells[i];
          if (!(cell&3) || (cell&virtual) || !words[i]) continue;
          const px=block ? Math.floor((block.x+x+.5)*block.scale-block.ox) : x;
          if (px<0 || px>=w) continue;
          const b=guide.bits[guide.index(px,py)];
          if (b!==0 && b!==1) continue;
          // XNOR between phases inverts only their occupied overlaps.
          const a=((cell&3)-1) ^ (xnor && (cell&64) ? 1 : 0);
          words[i]=palette[combine(a,b)];
        }
      }
    };
  }
  let plane, snapshot, sampled=false;
  return {
    show,
    refresh:render,
    capture() {
      return {visible:!!lens,zoom,pinned,diameter:preferredSize,center:cx==null ? null : [cx/innerWidth,cy/innerHeight],
        aim:aim ? [aim.x/innerWidth,aim.y/innerHeight] : null};
    },
    restore(saved) {
      const point=p=>Array.isArray(p) && p.length===2 && p.every(v=>Number.isFinite(v) && v>=0 && v<=1);
      if ([2,4,8,16,32].includes(saved?.zoom)) zoom=saved.zoom;
      if (Number.isFinite(saved?.diameter) && saved.diameter>=113) preferredSize=saved.diameter;
      if (saved && point(saved.center)) { docked=autoAim=false; dockLimit=Infinity; }
      if (point(saved?.center)) { cx=saved.center[0]*innerWidth; cy=saved.center[1]*innerHeight; }
      if (point(saved?.aim)) aim={x:saved.aim[0]*innerWidth,y:saved.aim[1]*innerHeight};
      pinned=saved?.pinned===true && point(saved.aim);
      hover=null;
      if (lens) {
        updateScale();
        position(cx,cy);
      }
    },
    setMode(value) { mode=value; redraw(); },
    setVoidColor(color) { voidColor=color; render(); },
    setBackground(value) { background=value; if (mode || lens) redraw(); },
    get lensVisible() { return !!lens; },
    get digitScaleAvailable() { return !!lens && zoom>=digitMinScale; },
    get active() { return !!(lens || (background && mode)); },
    get blending() { return !!(background && mode); },
    plane(length) {
      if (plane?.length!==length) plane=new Int8Array(length);
      plane.fill(-1);
      return plane;
    },
    phaseMixer, rasterOffset,
    beginFrame() { sampled=false; },
    finishFrame(context,rotated) {
      if (!lens || (sampled && !rotated && !options.overlayActive?.())) return;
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
          const result=combine(a,b);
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
