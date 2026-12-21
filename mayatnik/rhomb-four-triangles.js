// Four oriented Pascal cones in the pendulum's own field. No display coordinates.
(() => {
  "use strict";
  const paths = {out:"от центра", in:"к центру", sides:"по сторонам"};
  const normals = [[0,-1], [1,0], [0,1], [-1,0]];
  const work = new WeakMap();

  function dimensions(rows) {
    const height = 4 * (rows - 1) + 1;
    return {rows, columns:height, height, openWidth:false, openHeight:false,
      widthError:"", heightError:"", error:""};
  }

  // 0,1,...,r,r-1,...,1. Each turning point occurs exactly once.
  function swing(t, r) {
    return r - Math.abs(t % (2*r) - r);
  }

  function period(rows, {fourPath, fourPace}) {
    return (rows-1) * (fourPath === "sides" ? 4 : 2) * (fourPace === "turns" ? 4 : 1);
  }

  function phase(rows, frame, options) {
    return frame ? (frame-1) % period(rows, options) : -1;
  }

  function placement(r, side, tick, options) {
    const [dx,dy] = normals[side];
    const sign = options.fourSpin === "ccw" ? -1 : 1;
    const radial = options.fourPath === "sides" ? 0 :
      options.fourPath === "in" ? r-swing(tick,r) : swing(tick,r);
    const along = options.fourPath === "sides" ? sign*(swing(tick+r,2*r)-r) : 0;
    return {dx, dy, along, x:2*r+dx*radial-dy*along, y:2*r+dy*radial+dx*along};
  }

  // Coordinates on cell boundaries for the optional outline and flash.
  function shapes(rows, frame, options) {
    if (!frame) return [];
    const r = rows-1, n = frame-1, turns = options.fourPace === "turns";
    return normals.map((_,side) => {
      const order = options.fourSpin === "ccw" ? (4-side)%4 : side;
      const tick = turns ? Math.floor((n+3-order)/4) : n;
      const {x,y,dx,dy} = placement(r,side,tick,options);
      const point = (down,across) => [x+0.5+dx*down-dy*across, y+0.5+dy*down+dx*across];
      const d = r+0.5;
      return {points:[point(-0.5,0),point(d,-d),point(d,d)], side:side%2,
        flash:!turns || !n || (n-1)%4 === order};
    });
  }

  function advance(field, frame, options, counts, accumulateBit) {
    const {W, H, val} = field;
    // Both the displacement and the last row can reach r from the apex.
    const r = (W-1)/4;
    if (H !== W || !Number.isInteger(r) || r < 1) throw new Error("Неверный размер поля четырёх треугольников");
    const together = !frame || options.fourPace !== "turns";
    const tick = together ? frame : Math.floor((frame-1)/4)+1;
    const sign = options.fourSpin === "ccw" ? -1 : 1;
    const first = together ? 0 : (4 + sign*((frame-1)%4))%4;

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
    for (let side = first; side < (together ? 4 : first+1); side++) {
      const {x:ax,y:ay,dx,dy,along} = placement(r,side,tick,options);
      const down = dx+dy*W, across = -dy+dx*W;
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
        const left = along-y > -2*r && old[mid-down-(y+1)*across] === 1;
        const right = along+y < 2*r && old[mid-down+(y+1)*across] === 1;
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
  window.RhombFourTriangles = {dimensions, advance, phase, period, shapes, paths};
})();
