// Four oriented Pascal cones in the pendulum's own field. No display coordinates.
(() => {
  "use strict";
  const paths = {vertical:"маятник вверх и вниз", out:"от центра", in:"к центру", sides:"по сторонам"};
  const normals = [[0,-1], [1,0], [0,1], [-1,0]];
  const work = new WeakMap();

  function dimensions(rows, travel = 0) {
    // The stationary square is [0,2r]². Only the vertical route needs
    // margins on Y alone. Its centre cell is (r,r+travel).
    const columns = travel ? 2*rows-1 : 4*rows-3;
    const height = columns + 2*travel;
    return {rows, columns, height, openWidth:false, openHeight:false,
      widthError:"", heightError:"", error:""};
  }

  // 0,1,...,r,r-1,...,1. Each turning point occurs exactly once.
  function swing(t, r) {
    return r - Math.abs(t % (2*r) - r);
  }

  function period(rows, {fourPath, fourPace}, height) {
    if (fourPath === "vertical") return 4 * (height - (2*rows-1));
    return (rows-1) * (fourPath === "sides" ? 4 : 2) * (fourPace === "turns" ? 4 : 1);
  }

  function phase(rows, frame, options, height) {
    return frame ? (frame-1) % period(rows, options, height) : -1;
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
  function positions(r, n, options, height) {
    if (options.fourPath === "vertical") {
      const travel = (height-1)/2-r;
      const leg = 2*travel;
      const active = n ? Math.floor((n-1)/leg)%4 : -1;
      return normals.map(([dx,dy],side) => {
        const shift = side === active ? -swing(n,travel) : 0;
        return {x:r, y:r+travel+shift, dx, dy, along:dx*shift, flash:!n || side === active};
      });
    }
    const turns = options.fourPace === "turns";
    return normals.map((_,side) => {
      const order = options.fourSpin === "ccw" ? (4-side)%4 : side;
      const tick = turns ? Math.floor((n+3-order)/4) : n;
      return {...placement(r,side,tick,options),flash:!turns || !n || (n-1)%4 === order};
    });
  }

  function shapes(rows, frame, options, height, centers = false) {
    if (!frame) return [];
    const r = rows-1;
    return positions(r,frame-1,options,height).map(({x,y,dx,dy,flash},side) => {
      const point = (down,across) => [x+0.5+dx*down-dy*across, y+0.5+dy*down+dx*across];
      const edge = centers ? 0 : .5, d = r+edge;
      return {points:[point(-edge,0),point(d,-d),point(d,d)], side:side%2, flash};
    });
  }

  // Boundary mode uses the centres of the real apex and base cells.
  // A shared apex gets one marker, even when all four cones meet.
  function drawBounds(ctx,rows,frame,options,height,x,y,scale,ratio) {
    const parts = shapes(rows,Math.max(1,frame),options,height,true);
    const colors = ["#79d6ff","#e892ef","#ffcc78","#74e6be"];
    const tips = new Map();
    ctx.save();
    ctx.setTransform(1,0,0,1,0,0);
    ctx.fillStyle = "#081922";
    ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);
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
  }

  function advance(field, frame, options, counts, accumulateBit) {
    const {W, H, val} = field;
    const vertical = options.fourPath === "vertical";
    const r = (W-1)/(vertical ? 2 : 4);
    if ((vertical ? H<=W || H%2!==1 : H!==W) || !Number.isInteger(r) || r < 1)
      throw new Error("Неверный размер поля четырёх треугольников");
    const together = !frame || (!vertical && options.fourPace !== "turns");

    let cache = work.get(field);
    if (!cache || cache.width !== W) {
      cache = {width:W, line:new Uint8Array(2*r+1)};
      work.set(field,cache);
    }
    // All simultaneous cones read the same previous frame. A solitary
    // cone can read in place, since its rows are visited only once.
    const old = together ? (cache.before ??= new Int8Array(val.length)) : val;
    if (together) old.set(val);
    const line = cache.line;
    for (const {x:ax,y:ay,dx,dy,along,flash} of positions(r,frame,options,H)) {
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
  window.RhombFourTriangles = {dimensions, advance, phase, period, shapes, drawBounds, paths};
})();
