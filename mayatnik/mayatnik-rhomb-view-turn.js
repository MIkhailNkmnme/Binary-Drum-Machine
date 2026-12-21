/* Screen orientation belongs to the viewport, never to the source field.
 * In particular, a quarter turn scrolls across source columns instead of
 * rotating a previously clipped viewport. The transport stays outside it. */
(() => {
  "use strict";
  const quarter = value => ((Math.trunc(Number(value) || 0) % 4) + 4) % 4;
  const box = (left, top, width, height) => ({x:left,y:top,left,top,width,height,right:left+width,bottom:top+height});
  const matrices = [[1,0,0,1], [0,1,-1,0], [-1,0,0,-1], [0,-1,1,0]];

  function mount({root, board, stage, canvas, getTurns}) {
    const viewport = document.createElement("div");
    viewport.className = "romb-turn-viewport";
    const marker = document.createComment("unturned field position");
    const nativeRect = canvas.getBoundingClientRect.bind(canvas);
    const events = new WeakMap(), layers = new Map(), pointers = new Set();
    let turns = 0;
    const layerSelector = "#romb-vertex-overlay,#romb-wave-labels,#romb-construction-editor,.romb-corner-copy";
    function physicalRect(node = canvas) {
      return node === canvas && turns ? viewport.getBoundingClientRect()
        : node === canvas ? nativeRect() : (layers.get(node)?.native ?? node.getBoundingClientRect.bind(node))();
    }
    function logicalRect() {
      const r = physicalRect();
      return box(r.left,r.top,turns % 2 ? r.height : r.width,turns % 2 ? r.width : r.height);
    }
    function vector(x,y,inverse = false) {
      const [a,b,c,d] = matrices[inverse ? (4-turns)%4 : turns];
      return {x:a*x+c*y,y:b*x+d*y};
    }
    function translation() {
      const r = physicalRect();
      return {x:turns === 1 || turns === 2 ? r.width : 0,y:turns === 2 || turns === 3 ? r.height : 0};
    }
    function screenPoint(p) {
      if (!turns) return p;
      const r = physicalRect(), t = translation(), q = vector(p.x-r.left,p.y-r.top);
      return {x:r.left+t.x+q.x,y:r.top+t.y+q.y};
    }
    function logicalPoint(p) {
      if (!turns) return p;
      const r = physicalRect(), t = translation(), q = vector(p.x-r.left-t.x,p.y-r.top-t.y,true);
      return {x:r.left+q.x,y:r.top+q.y};
    }
    function mapRect(r, map = screenPoint) {
      const corners = [map({x:r.left,y:r.top}),map({x:r.right,y:r.top}),map({x:r.left,y:r.bottom}),map({x:r.right,y:r.bottom})];
      const xs = corners.map(p=>p.x), ys = corners.map(p=>p.y);
      return box(Math.min(...xs),Math.min(...ys),Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys));
    }
    function screenMatrix() {
      const [a,b,c,d] = matrices[turns], zero = screenPoint({x:0,y:0});
      return `matrix(${a} ${b} ${c} ${d} ${zero.x} ${zero.y})`;
    }
    Object.defineProperty(canvas,"getBoundingClientRect",{configurable:true,value:logicalRect});
    function restoreLayers() {
      for (const [node,record] of layers) {
        if (!record.turned) continue;
        node.style.rotate = record.rotate;
        node.style.translate = record.translate;
        node.style.transformOrigin = record.origin;
        record.turned = false;
      }
    }
    function begin() {
      restoreLayers();
      const next = quarter(getTurns());
      if (next !== turns) {
        pointers.clear();
        if (!turns && next) { canvas.before(marker); marker.after(viewport); viewport.append(canvas); }
        if (turns && !next) { marker.replaceWith(canvas); viewport.remove(); }
        turns = next;
      }
      board.toggleAttribute("data-field-turn",Boolean(turns));
      if (!turns) return;
      const r = viewport.getBoundingClientRect();
      const width = turns % 2 ? r.height : r.width, height = turns % 2 ? r.width : r.height;
      viewport.style.setProperty("--turn-source-width",width+"px");
      viewport.style.setProperty("--turn-source-height",height+"px");
      const [a,b,c,d] = matrices[turns], t = translation();
      canvas.style.setProperty("--turn-matrix",`matrix(${a},${b},${c},${d},${t.x},${t.y})`);
    }
    function finish() {
      if (!turns) return;
      // Independent scene layers share the exact viewport map. No fixed
      // controls, menus, overview handles or transport are transformed.
      for (const node of stage.querySelectorAll(layerSelector)) {
        let record = layers.get(node);
        if (!record) {
          record = {native:node.getBoundingClientRect.bind(node),turned:false};
          layers.set(node,record);
          Object.defineProperty(node,"getBoundingClientRect",{configurable:true,value:()=>{
            const r = record.native();
            return record.turned ? mapRect(r,logicalPoint) : r;
          }});
        }
        if (record.turned || node.hidden) continue;
        record.rotate = node.style.rotate; record.translate = node.style.translate; record.origin = node.style.transformOrigin;
        const r = record.native(), p = screenPoint({x:r.left,y:r.top});
        node.style.transformOrigin = "0 0";
        node.style.rotate = turns*90+"deg";
        node.style.translate = `${p.x-r.left}px ${p.y-r.top}px`;
        record.turned = true;
      }
    }
    function fieldTarget(target) {
      return target === canvas || target?.closest?.(layerSelector);
    }
    function input(event) {
      if (!turns || (!fieldTarget(event.target) && !pointers.has(event.pointerId))) return;
      if (!Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return;
      const physical = {x:event.clientX,y:event.clientY};
      const logical = logicalPoint(physical), movement = vector(event.movementX||0,event.movementY||0,true);
      events.set(event,physical);
      for (const [key,value] of Object.entries({clientX:logical.x,clientY:logical.y,x:logical.x,y:logical.y,
        pageX:logical.x+scrollX,pageY:logical.y+scrollY,movementX:movement.x,movementY:movement.y})) {
        Object.defineProperty(event,key,{configurable:true,value});
      }
      if (event.type === "pointerdown") pointers.add(event.pointerId);
      if (event.type === "pointerup" || event.type === "pointercancel") pointers.delete(event.pointerId);
    }
    for (const type of ["pointerdown","pointermove","pointerup","pointercancel","pointerenter","pointerleave","mousedown","mousemove","mouseup","click","dblclick","contextmenu","wheel"]) {
      window.addEventListener(type,input,{capture:true,passive:true});
    }
    function visibleLogicalRect(bottom = innerHeight) {
      const r = physicalRect();
      return mapRect(box(Math.max(0,r.left),Math.max(0,r.top),
        Math.max(0,Math.min(innerWidth,r.right)-Math.max(0,r.left)),
        Math.max(0,Math.min(bottom,r.bottom)-Math.max(0,r.top))),logicalPoint);
    }
    function positionCamera(camera,bounds,scale,fullHeight,topSpace,clampCenter,bottomSpace = 0) {
      const r = physicalRect(), source = logicalRect();
      const sx = bounds.right-bounds.left, sy = bounds.bottom-bounds.top;
      camera.x = bounds.left+clampCenter(camera.x-bounds.left,sx,source.width/scale);
      camera.y = bounds.top+clampCenter(camera.y-bounds.top,sy,source.height/scale);
      if (!fullHeight) return;
      const extent = (turns%2 ? sx : sy)*scale;
      const offset = r.top-stage.getBoundingClientRect().top-topSpace;
      const distance = extent <= r.height && !bottomSpace ? extent/2 : offset+r.height/2;
      if (turns === 1) camera.x = bounds.left+distance/scale;
      else if (turns === 2) camera.y = bounds.bottom-distance/scale;
      else if (turns === 3) camera.x = bounds.right-distance/scale;
    }
    function anchorScroll(point,bounds,scale,screenY,topSpace=0) {
      const distance = turns === 1 ? point.x-bounds.left : turns === 2 ? bounds.bottom-point.y : bounds.right-point.x;
      const pageTop = scrollY+stage.getBoundingClientRect().top+topSpace;
      window.scrollTo({top:pageTop+distance*scale-screenY,behavior:"instant"});
    }
    function pan(camera,dx,dy,scale,fullHeight) {
      if (!fullHeight) { camera.x -= dx/scale; camera.y -= dy/scale; return; }
      if (turns%2) camera.y -= dy/scale;
      else camera.x -= dx/scale;
      window.scrollBy(0,-vector(dx,dy).y);
    }
    function rotateImage(image) {
      if (!image || !turns) return image;
      const w = image.width,h = image.height, output = new ImageData(turns%2?h:w,turns%2?w:h);
      const source = new Uint32Array(image.data.buffer,image.data.byteOffset,w*h), target = new Uint32Array(output.data.buffer);
      for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
        const px = turns === 1 ? h-1-y : turns === 2 ? w-1-x : y;
        const py = turns === 1 ? x : turns === 2 ? h-1-y : w-1-x;
        target[py*output.width+px] = source[y*w+x];
      }
      return output;
    }
    return {begin,finish,physicalRect,logicalRect,screenPoint,logicalPoint,screenMatrix,visibleLogicalRect,positionCamera,anchorScroll,pan,vector,rotateImage,
      screenRect:r=>mapRect(r),logicalBox:r=>mapRect(r,logicalPoint),physicalPoint:event=>events.get(event)||{x:event.clientX,y:event.clientY},
      get active(){return turns !== 0;},get odd(){return turns%2 !== 0;},get turns(){return turns;}};
  }
  window.MayatnikRhombViewTurn = {mount};
})();
