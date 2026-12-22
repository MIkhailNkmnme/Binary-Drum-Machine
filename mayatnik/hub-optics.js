/* Хаб · экранная лупа и совмещение с сеткой Серпинского. */
window.HubOptics = function (options) {
  "use strict";
  const {canvas, redraw, host} = options;
  let background, mode = "", lens, ctx, source, zoom = 8, drag, cx, cy;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  function position(x, y) {
    cx = clamp(x, 0, innerWidth);
    cy = clamp(y, 0, innerHeight);
    lens.style.left = cx + "px";
    lens.style.top = cy + "px";
    render();
  }
  function magnify(step) {
    zoom = clamp(zoom * (step > 0 ? 2 : .5), 2, 32);
    render();
  }
  function show(open) {
    if (!open && !lens) return;
    if (!open) {
      lens?.remove();
      lens = ctx = source = drag = snapshot = plane = null;
      window.removeEventListener("resize", resize);
      redraw();
      return;
    }
    if (lens) return;
    lens = document.createElement("canvas");
    lens.id = "hub-bit-lens";
    lens.tabIndex = 0;
    lens.title = "Лупа · тяните по полю · колесо или −/+ меняют увеличение · нажатие меняет масштаб";
    lens.setAttribute("aria-label", lens.title);
    host.append(lens);
    ctx = lens.getContext("2d");
    lens.addEventListener("pointerdown", e => {
      if (!e.isPrimary || e.button !== 0) return;
      e.stopPropagation();
      lens.setPointerCapture(e.pointerId);
      drag = {id:e.pointerId, x:e.clientX, y:e.clientY, cx, cy};
    });
    lens.addEventListener("pointermove", e => {
      if (drag?.id !== e.pointerId) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
      if (drag.moved) position(drag.cx + dx, drag.cy + dy);
    });
    lens.addEventListener("pointerup", e => {
      if (drag?.id === e.pointerId && !drag.moved) { zoom = zoom === 32 ? 2 : zoom * 2; render(); }
      drag = null;
    });
    lens.addEventListener("lostpointercapture", () => { drag = null; });
    for (const name of ["click","dblclick"]) lens.addEventListener(name, e => e.stopPropagation());
    lens.addEventListener("wheel", e => {
      e.preventDefault(); e.stopPropagation();
      if (e.deltaY) magnify(-e.deltaY);
    }, {passive:false});
    lens.addEventListener("keydown", e => {
      if (["+", "=", "-"].includes(e.key)) magnify(e.key === "-" ? -1 : 1);
      else if (e.key.startsWith("Arrow")) position(cx + (e.key === "ArrowRight") - (e.key === "ArrowLeft"),
        cy + (e.key === "ArrowDown") - (e.key === "ArrowUp"));
      else return;
      e.preventDefault(); e.stopPropagation();
    });
    window.addEventListener("resize", resize);
    position(innerWidth / 2, innerHeight / 2);
    lens.focus({preventScroll:true});
    redraw();
  }
  function resize() { position(cx, cy); }
  function render() {
    if (!lens || !source) return;
    const {w,h,rect,bits,inks,guide} = source;
    const size = Math.min(321,innerWidth,innerHeight);
    if (lens.width !== size) lens.width = lens.height = size;
    const mid = size / 2, radius = Math.ceil(mid / zoom);
    const x = Math.floor((cx - rect.left) * w / rect.width);
    const y = Math.floor((cy - rect.top) * h / rect.height);
    ctx.fillStyle = "#0b1923";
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
      const bit=inks[i] ? bits[i] : guide.bits[k];
      const r=ink&255,g=ink>>8&255,b=ink>>16&255;
      const px=Math.floor(mid)+dx*zoom, py=Math.floor(mid)+dy*zoom;
      ctx.fillStyle="rgb("+r+","+g+","+b+")";
      ctx.fillRect(px-zoom/2,py-zoom/2,zoom,zoom);
      if (zoom===32 && bit>=0) {
        ctx.fillStyle=299*r+587*g+114*b<128000?"white":"black";
        ctx.fillText(String(bit),px,py+1);
      }
    }
    ctx.beginPath();
    ctx.moveTo(mid,1); ctx.lineTo(size-1,mid); ctx.lineTo(mid,size-1); ctx.lineTo(1,mid); ctx.closePath();
    ctx.lineWidth=6; ctx.strokeStyle="#091720"; ctx.stroke();
    ctx.lineWidth=2; ctx.strokeStyle="#96ebff"; ctx.stroke();
    ctx.fillStyle="#081723"; ctx.fillRect(mid-23,mid+size*.33-9,46,18);
    ctx.font="bold 12px monospace"; ctx.fillStyle="#a6efff";
    ctx.fillText("×"+zoom,mid,mid+size*.33);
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
  let plane, snapshot;
  return {
    show,
    setMode(value) { mode=value; redraw(); },
    setBackground(value) { background=value; if (mode || lens) redraw(); },
    get active() { return !!(lens || (background && mode)); },
    get blending() { return !!(background && mode); },
    plane(length) {
      if (plane?.length!==length) plane=new Int8Array(length);
      plane.fill(-1);
      return plane;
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
        source={w,h,rect,bits,inks:snapshot,guide};
        render();
      }
    }
  };
};
