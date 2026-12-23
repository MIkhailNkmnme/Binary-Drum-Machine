/* Shared placement editor for half-scale phases and mirrored sides, v0.044. */
(() => {
  "use strict";

  // Top-left corners of the five source grids, in cells. The first phase
  // lacks a diagonal of 256 cells on the right. The fourth covers it.
  function stackPoints(layout) {
    if (layout==="manual") return [[211,664],[719,408],[465,155],[211,408],[465,262]];
    if (layout==="axis") return [[209,664],[720,408],[465,152],[209,408],[465,262]];
    return [[209,663],[465,262],[465,152],[209,408],[721,408]];
  }

  // Convex boundary of the occupied cells, including diagonal edges of the phase.
  function outline(rows, width, height) {
    const points = [];
    for (let y = 0; y < height; y++) {
      const left=rows.lo[y], right=rows.hi[y];
      if (right<0) continue;
      for (const x of [left, right + 1]) points.push([x, y], [x, y + 1]);
    }
    if (!points.length) return [[0,0],[width,0],[width,height],[0,height]];
    points.sort((a,b) => a[0] - b[0] || a[1] - b[1]);
    function chain(list) {
      const hull = [];
      for (const p of list) {
        while (hull.length >= 2) {
          const a = hull.at(-2), b = hull.at(-1);
          if ((b[0]-a[0])*(p[1]-a[1]) > (b[1]-a[1])*(p[0]-a[0])) break;
          hull.pop();
        }
        hull.push(p);
      }
      hull.pop();
      return hull;
    }
    return [...chain(points), ...chain(points.reverse())];
  }

  function geometry(polygon, origin, mids) {
    const vertices = polygon.map(([x,y]) => [x+origin[0], y+origin[1]]);
    const edges = vertices.map((a,i) => [a, vertices[(i+1)%vertices.length]]);
    const anchors = edges.flatMap(([a,b],j) => {
      if (!mids) return [a, [(a[0]+b[0])/2,(a[1]+b[1])/2]];
      return mids[j] ? [a,mids[j].map((v,k)=>v+origin[k])] : [];
    });
    const axes = [0,1].map(axis => {
      const values = vertices.map(p => p[axis]);
      return (Math.min(...values) + Math.max(...values)) / 2;
    });
    return {edges, anchors, axes};
  }

  function snap(shape, position, targets, tolerance, preferCenter = false, mids) {
    const moving = geometry(shape, position, mids);
    let center, point, edge, bestCenter = tolerance, bestPoint = tolerance, bestEdge = tolerance;
    const axisShift = [0,0], bestAxis = [tolerance,tolerance];
    for (const other of targets) {
      if (preferCenter) {
        const shift = other.axes.map((value, axis) => value - moving.axes[axis]);
        const distance = Math.hypot(...shift);
        if (distance <= bestCenter) { center = shift; bestCenter = distance; }
      }
      for (const axis of [0,1]) {
        const d = other.axes[axis] - moving.axes[axis];
        if (Math.abs(d) <= bestAxis[axis]) { bestAxis[axis] = Math.abs(d); axisShift[axis] = d; }
      }
      for (const [j,[x,y]] of moving.anchors.entries()) {
        for (const [tx,ty] of other.anchors) {
          const d = Math.hypot(tx-x, ty-y);
          if (d <= bestPoint) { bestPoint = d; point = [tx-x,ty-y]; }
        }
        if (mids && j%2) continue;
        for (const [[ax,ay],[bx,by]] of other.edges) {
          const dx = bx-ax, dy = by-ay;
          const t = ((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy);
          if (!(t >= 0 && t <= 1)) continue;
          const sx = ax+t*dx-x, sy = ay+t*dy-y, d = Math.hypot(sx,sy);
          if (d <= bestEdge) { bestEdge = d; edge = [sx,sy]; }
        }
      }
    }
    const shift = center ?? point ?? edge ?? axisShift;
    return position.map((coordinate,axis) => Math.round(coordinate + shift[axis]));
  }

  function triangleSnap(anchors, raw, targets, tolerance) {
    let best;
    for (const {index, origin, nearest} of targets) {
      if (!nearest) continue;
      for (const [x, y] of anchors) {
        const vertex = nearest(raw[0] + x - origin[0] - .5, raw[1] + y - origin[1] - .5, tolerance);
        if (!vertex) continue;
        const mark = vertex.map((v,k) => origin[k] + v + .5);
        const distance = Math.hypot(mark[0] - raw[0] - x, mark[1] - raw[1] - y);
        if (best && distance >= best.distance) continue;
        best = {index, distance, mark, point:[Math.round(mark[0] - x), Math.round(mark[1] - y)]};
      }
    }
    return best;
  }

  function sideVertexSegments(positions, shapeAt) {
    const axes = [new Map(), new Map()];
    for (const [index, position] of positions.entries()) {
      for (const [x, y] of shapeAt(index)) {
        const point = [position[0] + x, position[1] + y];
        for (const [axis, lines] of axes.entries()) {
          const coordinate = point[axis], along = point[1-axis];
          if (!lines.has(coordinate)) lines.set(coordinate, new Map());
          const vertices = lines.get(coordinate);
          if (!vertices.has(along)) vertices.set(along, {point, index});
          else if (vertices.get(along).index !== index) vertices.get(along).index = -1;
        }
      }
    }
    const segments = [];
    for (const lines of axes) for (const vertices of lines.values()) {
      const ordered = [...vertices].sort(([a], [b]) => a - b);
      // Join consecutive vertices so collinear guides never overdraw each other.
      for (let i = 1; i < ordered.length; i++) {
        const first = ordered[i-1][1], second = ordered[i][1];
        if (first.index !== second.index || first.index === -1)
          segments.push([first.point, second.point]);
      }
    }
    return segments;
  }

  function sideEdges(shape) {
    return shape.map((point,index) => {
      const next = shape[(index+1)%shape.length];
      const [from,to] = point[0] < next[0] ? [point,next] : [next,point];
      // Double the half-cell outline coordinates before reducing the lattice step.
      const dx = 2*(to[0]-from[0]), dy = 2*(to[1]-from[1]);
      let divisor = dx, remainder = Math.abs(dy);
      while (remainder) [divisor,remainder] = [remainder,divisor%remainder];
      const step = [dx/divisor,dy/divisor];
      const offset = step[1]*from[0]-step[0]*from[1];
      return {from,to,step,offset};
    });
  }

  function sideEdgeAxis(edge, [x,y]) {
    return edge.offset + edge.step[1]*x - edge.step[0]*y;
  }

  function sideEdgeEndpoints(edge, [x,y]) {
    return [[edge.from[0]+x,edge.from[1]+y],[edge.to[0]+x,edge.to[1]+y]];
  }

  function sideEdgeSegments(positions, shapeAt) {
    const axes = new Map();
    for (const [index,position] of positions.entries()) for (const edge of sideEdges(shapeAt(index))) {
      const key = edge.step.join(",") + ":" + sideEdgeAxis(edge,position);
      const [from,to] = sideEdgeEndpoints(edge,position);
      const line = axes.get(key);
      if (!line) {
        axes.set(key,{index,from,to,shared:false});
        continue;
      }
      line.shared ||= line.index !== index;
      if (from[0] < line.from[0]) line.from = from;
      if (to[0] > line.to[0]) line.to = to;
    }
    return [...axes.values()].filter(line => line.shared).map(({from,to}) => [from,to]);
  }

  function sideSnapMatch(shape, position, targets, mids) {
    const moving = geometry(shape, position, mids);
    const near = (a,b) => Math.abs(a - b) < 1e-6;
    const samePoint = (a,b) => near(a[0],b[0]) && near(a[1],b[1]);
    function projected(a, b, p) {
      const dx = b[0] - a[0], dy = b[1] - a[1];
      if (!near(dx * (p[1]-a[1]), dy * (p[0]-a[0]))) return NaN;
      return ((p[0]-a[0])*dx + (p[1]-a[1])*dy) / (dx*dx + dy*dy);
    }
    let match;
    function offer(index, priority, label, mark) {
      if (!match || match.priority < priority) match = {index,priority,label,mark};
    }
    for (const other of targets) {
      const {index} = other;
      const vertical = near(other.axes[0], moving.axes[0]), horizontal = near(other.axes[1], moving.axes[1]);
      if (vertical && horizontal) offer(index, 7, index < 0 ? "центр поля" : "центр к центру",moving.axes);
      else if (vertical || horizontal) offer(index, 1, vertical ? "вертикальная ось" : "горизонтальная ось");
      for (const [a,b] of other.edges) {
        if (moving.edges.some(([p,q]) => {
          const t = projected(a,b,p), u = projected(a,b,q);
          return Math.min(1,Math.max(t,u)) - Math.max(0,Math.min(t,u)) > 1e-6;
        })) offer(index, 6, "грань к грани");
        for (const [i,p] of moving.anchors.entries()) {
          const j = other.anchors.findIndex(q => samePoint(p,q));
          if (j >= 0) {
            if (i % 2 && j % 2) offer(index, 5, "середина к середине грани",p);
            else if (i % 2 || j % 2) offer(index, 4, "вершина к середине грани",p);
            else offer(index, 3, "вершина к вершине",p);
          } else if (!mids || !(i%2)) {
            const t = projected(a,b,p);
            if (t > 0 && t < 1) offer(index, 2, i % 2 ? "середина на грани" : "вершина на грани",p);
          }
        }
      }
    }
    return match;
  }

  // A second middle row adds one cell vertically, but none horizontally.
  // Occupied cells stay in source coordinates. Cache the two outer profiles
  // for the lifetime of one sample, including reflections of that sample.
  function phaseShape(tile,width,height,flip) {
    const cells=tile.freeCells;
    function cellAt(x,y) {
      if (x<0 || y<0 || x>=width || y>=height) return 0;
      const u=flip&1 ? width-1-x : x, v=flip&2 ? height-1-y : y;
      const pitch=tile.pitch ?? (flip&4 ? height : width);
      return cells[flip&4 ? u*pitch+v : v*pitch+u];
    }
    const has = (x,y) => !!cellAt(x,y);
    const bitAt = (x,y) => (cellAt(x,y) & 3) - 1;
    function profile(length,span,at) {
      const lo=new Int32Array(length), hi=new Int32Array(length);
      for (let i=0;i<length;i++) {
        let a=0,b=span-1;
        while (a<span && !at(a,i)) a++;
        while (b>=a && !at(b,i)) b--;
        lo[i]=a;
        hi[i]=a===span ? -1 : b;
      }
      return {lo,hi};
    }
    const rows=profile(height,width,has), cols=profile(width,height,(y,x)=>has(x,y));
    const polygon=outline(rows,width,height);
    const empty=rows.hi.every(x=>x<0);
    const {axes,edges}=geometry(polygon,[0,0]);
    const tips=[axes];
    for (const k of [0,1]) {
      const values=polygon.map(p=>p[k]);
      for (const extreme of [Math.min(...values),Math.max(...values)]) {
        const p=axes.slice();
        p[k]=extreme;
        tips.push(p);
      }
    }
    const bitTips = [];
    for (const [axis, {lo,hi}] of [rows,cols].entries()) {
      const first = hi.findIndex(value => value >= 0);
      if (first < 0) continue;
      let last = hi.length-1;
      while (hi[last] < 0) last--;
      for (const edge of [first,last]) {
        const midway = Math.round((lo[edge]+hi[edge])/2)+.5;
        bitTips.push(axis ? [edge+.5,midway] : [midway,edge+.5]);
      }
    }
    return {has,bitAt,profiles:[rows,cols],polygon,axes,tips,bitTips,edges:empty ? [] : edges,flip,empty};
  }

  // At a given transverse offset find the first translation that touches
  // the stationary phase without sharing any occupied cell.
  function phaseContact(a,b,position,raw,tolerance) {
    let best;
    for (const k of [0,1]) {
      const t=1-k, A=a.profiles[k], B=b.profiles[k], n=A.lo.length, m=B.lo.length;
      const base=raw[t]-position[t];
      const radius=Math.min(24,Math.ceil(tolerance));
      // Each level has its own size. Only compare 0 <= i < n and 0 <= i+d < m.
      for (let d=Math.max(1-n,Math.round(base)-radius);d<=Math.min(m-1,Math.round(base)+radius);d++) {
        if (Math.abs(d-base)>(best?.distance??tolerance)) continue;
        let before=Infinity, after=-Infinity;
        for (let i=Math.max(0,-d);i<Math.min(n,m-d);i++) {
          if (A.hi[i]<0 || B.hi[i+d]<0) continue;
          before=Math.min(before,B.lo[i+d]-A.hi[i]-1);
          after=Math.max(after,B.hi[i+d]-A.lo[i]+1);
        }
        for (const shift of [before,after]) {
          if (!Number.isFinite(shift)) continue;
          const distance=Math.hypot(shift+position[k]-raw[k],d-base);
          if (distance>tolerance || (best && distance>=best.distance)) continue;
          const point=position.slice();
          point[k]+=shift;
          point[t]+=d;
          best={point,distance};
        }
      }
    }
    return best;
  }

  function phaseOverlap(a,b,[ax,ay],[bx,by]) {
    const A=a.profiles[0], B=b.profiles[0];
    const last=Math.min(ay+A.lo.length,by+B.lo.length);
    for (let y=Math.max(ay,by);y<last;y++) {
      const end=Math.min(ax+A.hi[y-ay],bx+B.hi[y-by]);
      for (let x=Math.max(ax+A.lo[y-ay],bx+B.lo[y-by]);x<=end;x++)
        if (a.has(x-ax,y-ay) && b.has(x-bx,y-by)) return true;
    }
    return false;
  }

  function phaseSeams(shapes,points,segment,corner) {
    const occupied=(i,x,y)=>shapes[i].has(x-points[i][0],y-points[i][1]);
    for (let i=0;i<points.length;i++) for (let j=i+1;j<points.length;j++) {
      const [ax,ay]=points[i], [bx,by]=points[j];
      const A=shapes[i].profiles[0], B=shapes[j].profiles[0];
      const first=Math.max(ay,by-1), last=Math.min(ay+A.lo.length,by+B.lo.length+1);
      if (first>=last || ax>bx+shapes[j].profiles[1].lo.length || bx>ax+shapes[i].profiles[1].lo.length) continue;
      const edges=[], corners=[];
      const clear=(x,y)=>!points.some((_,k)=>k!==i && k!==j && occupied(k,x,y));
      let overlap=false;
      for (let y=first;y<last && !overlap;y++) {
        if (A.hi[y-ay]<0) continue;
        let lo=Infinity,hi=-Infinity;
        for (let r=Math.max(0,y-by-1);r<=Math.min(B.lo.length-1,y-by+1);r++) {
          if (B.hi[r]<0) continue;
          lo=Math.min(lo,bx+B.lo[r]-1);
          hi=Math.max(hi,bx+B.hi[r]+1);
        }
        const end=Math.min(ax+A.hi[y-ay],hi);
        for (let x=Math.max(ax+A.lo[y-ay],lo);x<=end;x++) {
          if (!occupied(i,x,y)) continue;
          if (occupied(j,x,y)) { overlap=true; break; }
          if (!clear(x,y)) continue;
          for (const s of [-1,1]) {
            const u=x+(s>0?1:0), v=y+(s>0?1:0);
            if (occupied(j,x+s,y) && clear(x+s,y)) edges.push([u,y,u,y+1]);
            if (occupied(j,x,y+s) && clear(x,y+s)) edges.push([x,v,x+1,v]);
            for (const t of [-1,1]) {
              if (occupied(j,x+s,y+t) && clear(x+s,y+t) &&
                  !occupied(i,x+s,y) && !occupied(i,x,y+t) && !occupied(j,x+s,y) && !occupied(j,x,y+t)
                  && clear(x+s,y) && clear(x,y+t)) corners.push([u,y+(t>0?1:0)]);
            }
          }
        }
      }
      if (overlap) continue;
      for (const edge of edges) segment(...edge,i,j);
      for (const point of corners) corner(...point);
    }
  }

  // A double middle row adds a second centre cell. With a quarter turn
  // that extra cell is to the right instead of below the first centre.
  function sideGap(a,b,width,height,first=0,second=0) {
    const d=height-width;
    const ax=first&4?d:0, bx=second&4?d:0;
    const dx=Math.max(0,b[0]-a[0]-ax,a[0]-b[0]-bx);
    const dy=Math.max(0,b[1]-a[1]-(d-ax),a[1]-b[1]-(d-bx));
    return dx+dy-width;
  }

  // Draw shared cell edges only, skipping any cells covered by a third tile.
  function sideSeams(points,width,height,first,last,segment,orientation) {
    const r=(width-1)/2;
    const extra=new Map(points.map((point,i)=>[point,orientation[i]&4?height-width:0]));
    function span(point,row) {
      const [x,y]=point, dx=extra.get(point);
      const radius=Math.min(r,row-y,y+height-1-row-dx);
      return radius<0 ? null : [x+r-radius,x+r+radius+dx];
    }
    for (let i=0;i<points.length;i++) for (let j=i+1;j<points.length;j++) {
      const a=points[i], b=points[j];
      if (sideGap(a,b,width,height,orientation[i],orientation[j])!==0) continue;
      const others=points.filter((_,k)=>k!==i && k!==j);
      const covered=(x,y)=>others.some(p=>{
        const s=span(p,y);
        return s && x>=s[0] && x<=s[1];
      });
      const lo=Math.max(first,Math.max(a[1],b[1])-1), hi=Math.min(last,Math.min(a[1],b[1])+height);
      for (let y=lo;y<hi;y++) {
        const left=span(a,y),right=span(b,y);
        if (left && right) {
          const x=Math.max(left[0],right[0]);
          if (Math.min(left[1],right[1])+1===x && !covered(x-1,y) && !covered(x,y))
            segment(x,y,x,y+1,i,j);
        }
        function across(top,bottom) {
          if (!top || !bottom) return;
          for (let x=Math.max(top[0],bottom[0]);x<=Math.min(top[1],bottom[1]);x++)
            if (!covered(x,y) && !covered(x,y+1)) segment(x,y+1,x+1,y+1,i,j);
        }
        across(left,span(b,y+1));
        across(right,span(a,y+1));
      }
    }
  }

  // Shared by the SVG and canvas editors. Each pair has a monotone staircase
  // or a straight row of unit edges. Occlusion can split it into several runs.
  function seamMarkers() {
    const pairs=new Map();
    function add(i,j,x,y,u,v) {
      const id=i+":"+j;
      if (!pairs.has(id)) pairs.set(id,[]);
      pairs.get(id).push([[x,y],[u,v]]);
    }
    function paint(mark) {
      const joint=(a,b)=>a.find(p=>b.some(q=>p[0]===q[0] && p[1]===q[1]));
      for (const edges of pairs.values()) {
        edges.sort((a,b)=>a[0][1]+a[1][1]-b[0][1]-b[1][1] || a[0][0]+a[1][0]-b[0][0]-b[1][0]);
        let start=0;
        for (let k=1;k<=edges.length;k++) {
          if (k<edges.length && joint(edges[k-1],edges[k])) continue;
          const middle=Math.floor((start+k)/2);
          if ((k-start)%2) {
            const [a,b]=edges[middle];
            mark((a[0]+b[0])/2,(a[1]+b[1])/2);
          } else mark(...joint(edges[middle-1],edges[middle]));
          start=k;
        }
      }
    }
    return {add,paint};
  }

  // Search a compact diagonal grid. Each reflected side is symmetric about
  // one axis, so four orientations cover all distinct bit patterns.
  function fitSideBits({indices,width,height,triangleField}) {
    const n = indices.length, columns = Math.max(1,Math.round(Math.sqrt(n)));
    if (n < 2) return null;
    const d = height-width, step = Math.ceil(height/2), drop = height-step;
    const variants = [0,2,5,6].flatMap(flip => indices.map((slot,i) =>
      ({slot,mask:1<<i,flip,extra:flip&4 ? d : 0,field:triangleField(slot,flip)})));
    if (variants.some(v => !v.field)) return null;
    const size = variants.length, half = 2*n;
    // Compare actual pairs of cells that share a horizontal or vertical
    // unit edge. Empty cells never count as matching zeroes.
    function pop(x) {
      x -= (x>>>1)&0x55555555;
      x = (x&0x33333333)+((x>>>2)&0x33333333);
      return (((x+(x>>>4))&0x0f0f0f0f)*0x01010101)>>>24;
    }
    function profile(field, cells) {
      const words = new Uint32Array(Math.ceil(cells.length/32)), known = new Uint32Array(words.length);
      for (let k=0;k<cells.length;k++) {
        const [x,y]=cells[k], bit=field.bitAt(x,y);
        if (bit !== 0 && bit !== 1) continue;
        known[k>>>5] |= 1<<(k&31);
        if (bit) words[k>>>5] |= 1<<(k&31);
      }
      return {known,words};
    }
    function contacts(right) {
      const scores = new Int32Array(size*size), totals = new Uint32Array(size*size);
      for (const a of [0,half]) for (const b of [0,half]) {
        // A double middle row needs one extra column after a quarter turn.
        // Keep each down-right row on one axis so all four neighbours fit.
        if (right && d && a!==b) continue;
        const dx=(right ? step : -drop)+variants[a].extra-variants[b].extra;
        const dy=right ? drop : step;
        const first=[],second=[];
        sideSeams([[0,0],[dx,dy]],width,height,-Infinity,Infinity,(x,y,tx) => {
          const vertical=x===tx;
          first.push([x-Number(vertical && right),y-Number(!vertical)]);
          second.push([x-dx-Number(vertical && !right),y-dy]);
        },[variants[a].flip,variants[b].flip]);
        const inputs=variants.slice(a,a+half).map(v => profile(v.field,first));
        const outputs=variants.slice(b,b+half).map(v => profile(v.field,second));
        for (let i=0;i<half;i++) for (let j=0;j<half;j++) {
          const p=inputs[i], q=outputs[j];
          let total=0, wrong=0;
          for (let k=0;k<p.known.length;k++) {
            const known=p.known[k]&q.known[k];
            total+=pop(known);
            wrong+=pop((p.words[k]^q.words[k])&known);
          }
          const key=(a+i)*size+b+j;
          scores[key]=total-2*wrong;
          totals[key]=total;
        }
      }
      return {scores,totals};
    }
    const right=contacts(true), down=contacts(false);
    // Keep multiple competing arrangements instead of fixing the first
    // good seam. Each extension scores both already occupied neighbours.
    let beam=[{order:[],used:0,score:0,total:0}];
    for (let k=0;k<n;k++) {
      const next=[];
      for (const state of beam) {
        const left=k%columns ? state.order[k-1] : -1;
        const above=k>=columns ? state.order[k-columns] : -1;
        for (let i=0;i<size;i++) {
          const v=variants[i];
          if (state.used&v.mask || (left>=0 && v.extra!==variants[left].extra)) continue;
          const l=left*size+i, t=above*size+i;
          const score=state.score+(left>=0 ? right.scores[l] : 0)+(above>=0 ? down.scores[t] : 0);
          const total=state.total+(left>=0 ? right.totals[l] : 0)+(above>=0 ? down.totals[t] : 0);
          next.push({parent:state.order,i,used:state.used|v.mask,score,total});
        }
      }
      next.sort((a,b)=>b.score-a.score || b.total-a.total);
      beam=next.slice(0,96).map(({parent,i,used,score,total}) => ({order:parent.concat(i),used,score,total}));
    }
    const best=beam[0];
    if (!best?.total) return null;
    const layout=best.order.map((i,k) => {
      const {slot,flip,extra}=variants[i], u=k%columns, v=Math.floor(k/columns);
      return {slot,flip,x:u*step-v*drop-extra,y:u*drop+v*step};
    });
    return {layout,matched:(best.total+best.score)/2,total:best.total};
  }

  // A signed source axis survives later rotations. The first half owns an
  // odd middle column, so recombining in XOR uses every cell exactly once.
  function sideCut(code, second, flip, width, height) {
    if (!code) return null;
    const axis = Number(Math.abs(code)===2) ^ Number(!!(flip&4));
    const low = !((code<0) ^ second ^ !!(flip & (1<<axis)));
    const length = Math.abs(code)===1 ? width : height;
    const limit = (low !== second ? Math.ceil : Math.floor)(length/2);
    return {axis,low,limit};
  }

  // Match the straight cuts first, then score the diagonal contacts of
  // the resulting pairs. This keeps the outer search at 20 slots or less.
  function fitTriangles(snapshot, cuts) {
    const {width,height,triangleField}=snapshot, indices=snapshot.indices.filter(i=>i<20);
    const join = (flip,base) => flip ^ ((flip&4) ? ((base&1)<<1)|((base&2)>>1) : base);
    function edge(i,second,reverse) {
      const code=cuts[i], vertical=Math.abs(code)===1;
      const base=(code<0 ? (vertical ? 1 : 2) : 0) ^ (reverse ? (vertical ? 2 : 1) : 0);
      const bits=triangleField(i,base), fixed=Math.ceil((vertical?width:height)/2)-1+Number(second);
      const line=new Int8Array(vertical ? height : width);
      for (let k=0;k<line.length;k++) line[k]=vertical ? bits.bitAt(fixed,k) : bits.bitAt(k,fixed);
      return {slot:i+(second?20:0),base,line,vertical};
    }
    const left=indices.map(i=>edge(i,false,false));
    const right=indices.flatMap(i=>[edge(i,true,false),edge(i,true,true)]);
    const choices=[];
    for (const a of left) for (const b of right) {
      if (a.vertical!==b.vertical) continue;
      let total=0, matched=0;
      for (let k=0;k<a.line.length;k++) {
        if (a.line[k]<0 || b.line[k]<0) continue;
        total++;
        if (a.line[k]===b.line[k]) matched++;
      }
      choices.push({a,b,total,matched,score:2*matched-total});
    }
    choices.sort((a,b)=>b.score-a.score || b.total-a.total);
    const pairs=new Map(), used=new Set();
    let matched=0,total=0;
    for (const item of choices) {
      if (pairs.has(item.a.slot) || used.has(item.b.slot)) continue;
      pairs.set(item.a.slot,item);
      used.add(item.b.slot);
      matched+=item.matched;
      total+=item.total;
    }
    const fit=fitSideBits({indices,width,height,triangleField(index,flip) {
      const {a,b}=pairs.get(index), first=join(flip,a.base);
      const part=sideCut(cuts[index],false,first,width,height);
      const l=triangleField(index,first), r=triangleField(b.slot-20,join(flip,b.base));
      return {bitAt(x,y) {
        const first=((part.axis ? y : x)<part.limit)===part.low;
        return (first ? l : r).bitAt(x,y);
      }};
    }});
    if (!fit) return null;
    const layout=fit.layout.flatMap(({slot,flip,x,y})=>{
      const {a,b}=pairs.get(slot);
      return [a,b].map(piece=>({slot:piece.slot,flip:join(flip,piece.base),x,y}));
    });
    return {layout,matched:matched+fit.matched,total:total+fit.total};
  }

  function validPositions(value, sides=false, multiple=false) {
    if (!Array.isArray(value) || !(sides ? [4,8,12,16,20,40] : multiple ? [4,16,64,85] : [4]).includes(value.length)) return false;
    const split = value.length === 40;
    return value.every((point,i) => Array.isArray(point) &&
      Number.isSafeInteger(point[0]) && Number.isSafeInteger(point[1]) &&
      (split ? point.length === 4 && [-2,-1,1,2].includes(point[3]) && point[3] === value[i%20][3]
        : point.length === 2 || point.length === 3) &&
      (point.length === 2 || Number.isInteger(point[2]) && point[2] >= 0 && point[2] <= (sides ? 7 : multiple ? 15 : 3)));
  }


  function diamond(parent, symbol, title, action, button = document.createElement("button")) {
    button.className = "romb-view-mode phase-diamond" + (symbol.length > 2 ? " small" : "");
    if (button.tagName === "BUTTON") button.type = "button";
    button.title = title;
    button.setAttribute("aria-label", title);
    button.innerHTML = '<svg viewBox="0 0 44 44" aria-hidden="true"><use href="#romb-view-frame"/><use class="romb-view-inner" href="#romb-view-frame-inner"/></svg>';
    button.append(symbol);
    if (action) button.addEventListener("click", action);
    if (button.parentElement !== parent) parent.append(button);
    return button;
  }

  const sideMotionModes = [
    ["shift","Сдвиг"], ["cycle","Цикл"], ["back-and-forth","Туда-сюда"],
    ["bounce","Отскоки"], ["wrap","Перескоки"], ["stop","Стоп"]
  ];
  const defaultMotion = {mode:"shift", x:0, y:0, step:1, at:0};

  function sideMotionRuns(motion) {
    return !!motion && motion.mode !== "shift" && motion.mode !== "stop";
  }

  function sideMotionOffset(motion, at) {
    if (!sideMotionRuns(motion) || at <= motion.at) return [0,0];
    const {mode,x,y,step} = motion, elapsed = at - motion.at;
    if (mode === "bounce" || mode === "wrap") {
      const bounce = mode === "bounce";
      // Use the same reflection and wrap rules as the edges of the main field.
      return [x,y].map(distance => {
        const length = Math.abs(distance);
        if (!length) return 0;
        const period = bounce ? 2 * length : length + 1;
        const distanceTravelled = (elapsed % period) * step;
        return Math.sign(distance) * window.MayatnikEdgeFlow.mapColumn(distanceTravelled, length + 1, bounce);
      });
    }
    const length = Math.max(Math.abs(x), Math.abs(y));
    if (!length) return [0,0];
    const leg = Math.ceil(length / step);
    const phase = mode === "cycle" ? elapsed % (leg + 1)
      : window.MayatnikEdgeFlow.mapColumn(elapsed, leg + 1, true);
    const progress = Math.min(phase * step, length) / length;
    return [Math.sign(x) * Math.round(Math.abs(x) * progress), Math.sign(y) * Math.round(Math.abs(y) * progress)];
  }

  function sideMotionControls(parent, choose) {
    const group = document.createElement("div");
    group.className = "romb-side-motion";
    const picker = document.createElement("div"), modeLabel = document.createElement("span");
    picker.className = "romb-side-command-grid";
    picker.setAttribute("role", "group");
    picker.setAttribute("aria-label", "Режим движения");
    modeLabel.className = "romb-side-motion-mode";
    const symbols = ["→","⟳","↔","↶","⇥","■"];
    const buttons = sideMotionModes.map(([id,label],index) => diamond(picker,symbols[index],label,()=>choose(id)));
    group.append(picker,modeLabel);
    parent.append(group);
    return {
      sync({mode} = defaultMotion) {
        for (const [index,button] of buttons.entries()) {
          const [id,label] = sideMotionModes[index];
          button.setAttribute("aria-pressed", String(id === mode));
          if (id === mode) modeLabel.textContent = label;
        }
      }
    };
  }


  function movableDesk(desk, root, {grip = desk, key, anchor} = {}) {
    let offset = [0,0], start, saved;
    if (key) try {
      const value = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(value) && value.length === 2 && value.every(Number.isFinite)) saved = value;
    } catch { /* Optional preferences. */ }
    function place(x, y, relativeToField = false) {
      const box = desk.getBoundingClientRect(), area = root.getBoundingClientRect();
      if (!box.width || !area.width) return;
      const left = box.left - offset[0], top = box.top - offset[1];
      if (relativeToField) { x += area.left - left; y += area.top - top; }
      offset = [Math.max(area.left-left, Math.min(x, area.right-left-box.width)),
        Math.max(area.top-top, Math.min(y,area.bottom-top-box.height))];
      desk.style.transform = `translate(${offset[0]}px,${offset[1]}px)`;
    }
    function constrain() {
      if (start) return;
      if (saved) { place(...saved, true); return; }
      const group = anchor?.getBoundingClientRect();
      if (group?.width && group.height && desk.offsetWidth) {
        const area = root.getBoundingClientRect(), editor = desk.parentElement.getBoundingClientRect();
        const below = Math.max(editor.top + 8, group.bottom + 8);
        const above = group.top - desk.offsetHeight - 8;
        const top = below + desk.offsetHeight <= area.bottom || above < editor.top ? below : above;
        place(group.left + (group.width - desk.offsetWidth) / 2 - area.left, top - area.top, true);
      } else if (offset[0] || offset[1]) place(...offset);
    }
    function remember() {
      if (!key) return;
      const box = desk.getBoundingClientRect(), area = root.getBoundingClientRect();
      saved = [Math.round(box.left - area.left), Math.round(box.top - area.top)];
      try { localStorage.setItem(key, JSON.stringify(saved)); } catch { /* Optional preferences. */ }
    }
    function reset() {
      saved = null;
      if (key) try { localStorage.removeItem(key); } catch { /* Optional preferences. */ }
      place(0,0);
      constrain();
    }
    const onControl = event => {
      const control = event.target.closest("button, form, .zgh-head");
      return control && control !== grip;
    };
    desk.addEventListener("pointerdown", e => {
      if (start || e.button !== 0 || onControl(e)) return;
      start = {id:e.pointerId, x:e.clientX, y:e.clientY, offset, moved:false};
      desk.setPointerCapture(e.pointerId);
    });
    desk.addEventListener("pointermove", e => {
      if (start?.id !== e.pointerId) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (!start.moved && Math.hypot(dx,dy) < 4) return;
      start.moved = true;
      desk.setAttribute("data-moving", "");
      place(start.offset[0]+dx,start.offset[1]+dy);
    });
    function finish(event, save) {
      if (event.pointerId !== start?.id) return;
      const {moved, offset: before} = start;
      start = null;
      desk.removeAttribute("data-moving");
      if (!moved) return;
      if (save) remember();
      else place(...before);
      constrain();
    }
    desk.addEventListener("pointerup", event => finish(event,true));
    for (const type of ["pointercancel","lostpointercapture"]) {
      desk.addEventListener(type, event => finish(event,false));
    }
    desk.addEventListener("dblclick", e => { if (!onControl(e)) reset(); });
    if (grip !== desk) grip.addEventListener("keydown", event => {
      if (!event.altKey) return;
      const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
      const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
      if (event.key === "Home") reset();
      else if (dx || dy) {
        place(offset[0] + dx * 16, offset[1] + dy * 16);
        remember();
      }
      else return;
      event.preventDefault();
    });
    if (key) {
      const resize = new ResizeObserver(constrain);
      for (const element of [desk,root,anchor]) if (element) resize.observe(element);
    }
    return constrain;
  }

  // Rotate the occupied boxes as one rigid shape on the cell lattice.
  // Differencing the two half sizes makes four turns exact even for odd spans.
  function groupOrigins(boxes,mask) {
    const left=Math.min(...boxes.map(b=>b[0])), top=Math.min(...boxes.map(b=>b[1]));
    const right=Math.max(...boxes.map(b=>b[2])), bottom=Math.max(...boxes.map(b=>b[3]));
    const shift=Math.floor((right-left)/2)-Math.floor((bottom-top)/2);
    return boxes.map(([x,y,r,b])=>mask===3 ? [left+shift+bottom-b,top-shift+x-left]
      : mask===1 ? [left+right-r,y] : [x,top+bottom-b]);
  }

  // Separating axes of an axis-aligned rectangle and a convex piece.
  function intersectsBox(polygon,left,top,right,bottom) {
    const axes=[[1,0],[0,1]];
    polygon.forEach(([x,y],j)=>{
      const [u,v]=polygon[(j+1)%polygon.length];
      if (x!==u || y!==v) axes.push([v-y,x-u]);
    });
    return axes.every(([dx,dy])=>{
      const p=polygon.map(([x,y])=>x*dx+y*dy);
      const a=left*dx, b=right*dx, c=top*dy, d=bottom*dy;
      return Math.min(...p)<Math.max(a,b)+Math.max(c,d) && Math.max(...p)>Math.min(a,b)+Math.min(c,d);
    });
  }

  const averageBuffers=new WeakMap();
  // Compose at 1:1 first. A screen pixel averages only painted cells,
  // weighted by their covered area and opacity. Skip gaps in sparse layouts.
  function averageColors({width,height,scale,x,y,words,boxes,paint,source}) {
    words.fill(0);
    if (!width || !height || !(scale>0 && scale<1)) return;
    const size=256, band=128, step=1/scale;
    const aligned=Number.isInteger(step) && Number.isInteger(x) && Number.isInteger(y);
    let buffer=averageBuffers.get(words);
    const length=width*Math.min(height,band)*5;
    if (!buffer || buffer.sums.length!==length) {
      buffer={tile:{width:size,height:size,pixels:new Uint32Array(size*size)},sums:new Float64Array(length)};
      averageBuffers.set(words,buffer);
    }
    const {tile,sums}=buffer;
    const left=Math.floor(-x*step), right=Math.ceil((width-x)*step);
    const stride=Math.ceil((right-left)/size);
    function add(index,c,weight) {
      const a=(c>>>24)*weight;
      sums[index]+=(c&255)*a;
      sums[index+1]+=((c>>>8)&255)*a;
      sums[index+2]+=((c>>>16)&255)*a;
      sums[index+3]+=a;
      sums[index+4]+=weight;
    }
    for (let start=0; start<height; start+=band) {
      const end=Math.min(height,start+band);
      const top=Math.floor((start-y)*step), bottom=Math.ceil((end-y)*step);
      const blocks=new Set();
      for (const [l,t,r,b] of boxes) {
        const x0=Math.max(left,l), y0=Math.max(top,t), x1=Math.min(right,r), y1=Math.min(bottom,b);
        if (x1<=x0 || y1<=y0) continue;
        for (let j=Math.floor((y0-top)/size); j*size<y1-top; j++)
          for (let i=Math.floor((x0-left)/size); i*size<x1-left; i++) blocks.add(j*stride+i);
      }
      if (!blocks.size) continue;
      sums.fill(0);
      for (const key of blocks) {
        const bx=left+(key%stride)*size, by=top+Math.floor(key/stride)*size;
        if (!source) paint(tile,bx,by);
        const data=source || tile;
        const ox=source ? source.left : bx, oy=source ? source.top : by;
        const x0=Math.max(bx,ox), x1=Math.min(bx+size,right,ox+data.width);
        const y0=Math.max(by,oy), y1=Math.min(by+size,bottom,oy+data.height);
        for (let row=y0; row<y1; row++) {
          const offset=(row-oy)*data.width-ox;
          const sy=y+row*scale, dy=aligned ? y+Math.floor(row/step) : Math.floor(sy);
          for (let col=x0; col<x1; col++) {
            const c=data.pixels[offset+col];
            if (!(c>>>24)) continue;
            if (aligned) {
              add(((dy-start)*width+x+Math.floor(col/step))*5,c,1);
              continue;
            }
            // A fractional fit can split a cell between up to four pixels.
            const sx=x+col*scale;
            for (let py=Math.max(start,dy); py<end && py<sy+scale; py++) {
              const h=Math.min(py+1,sy+scale)-Math.max(py,sy);
              for (let px=Math.max(0,Math.floor(sx)); px<width && px<sx+scale; px++) {
                const w=Math.min(px+1,sx+scale)-Math.max(px,sx);
                if (w>1e-10 && h>1e-10) add(((py-start)*width+px)*5,c,w*h);
              }
            }
          }
        }
      }
      for (let i=0,p=start*width; p<end*width; i+=5,p++) {
        const a=sums[i+3];
        if (a) words[p]=Math.round(sums[i]/a) | Math.round(sums[i+1]/a)<<8 |
          Math.round(sums[i+2]/a)<<16 | Math.round(a/sums[i+4])<<24;
      }
    }
  }

  function mount(root, change, options = {}) {
    const viewport = root.querySelector(".romb-free-phase-scroll");
    const surface = viewport.firstElementChild;
    const canvas = surface.querySelector("canvas");
    const context = canvas.getContext("2d");
    const desk = root.querySelector(".phase-desk");
    desk.replaceChildren();
    desk.style.transform = "";
    const menu = options.menu;
    const panel = root.querySelector(".romb-side-map-panel");
    const constrainDesk = panel
      ? movableDesk(panel, root.closest("#romb-board") ?? root, {
        grip:panel.querySelector(".romb-side-map-grip"), key:"romb-side-minimap-position",
        anchor:options.sourceControl
      })
      : menu ? null : movableDesk(desk, root);
    const info = document.createElement("output"), tools = menu ?? document.createElement("div");
    desk.append(info);
    const snapNote = panel && document.createElement("output");
    if (snapNote) {
      snapNote.className = "romb-side-snap-note";
      snapNote.hidden = true;
      desk.append(snapNote);
    }
    if (!menu) {
      tools.className = "phase-tools";
      desk.append(tools);
    }
    // Keep four slots per frame even when only one source is present.
    const sides = !!options.labels;
    const labels = sides ? Array.from({length:5},()=>options.labels).flat() : ["(0, 0)", "(1, 0)", "(0, 1)", "(1, 1)"];
    const multiple=!sides && !!options.multiple;
    const coordinates = sides ? labels.concat(labels) : multiple
      ? Array.from({length:85},(_,i)=>labels[i] ?? "") : labels;
    let cuts = null;
    let sourceHandle, sourcePosition, sourceDrag, axes, routes, routeBounds, routeArrow, diagramOrder;
    let schemeButton, measureGuide, vertexGuides, measureText, seam, seamPoints, snapLines, vectorLine;
    const edgePoints=[];
    let endGrip, stepGrip, vectorLabel, motionDrag;
    let schematic = false, previewIndex = null, followMotionFrame;
    let motions = coordinates.map(() => null);
    const motionLimit = sides ? window.MayatnikEdgeFlow.MAX_FRAME : 0;
    function setSchematic(value) {
      schematic=value;
      schemeButton.setAttribute("aria-pressed",String(value));
      root.toggleAttribute("data-side-schematic",value);
    }
    const svg = "http://www.w3.org/2000/svg";
    // A wave card can be cloned from the live phase editor.
    surface.querySelector(".romb-side-motion-route")?.remove();
    routes = document.createElementNS(svg, "svg");
    routes.classList.add("romb-side-motion-route");
    routes.setAttribute("aria-hidden", "true");
    function overlay(name) {
      const path=document.createElementNS(svg,"path");
      path.setAttribute("class","romb-side-"+name);
      routes.append(path);
      return path;
    }
    if (sides) {
      schemeButton = diamond(root,"Схема","Переключить схему расположения и движения",() => {
        setSchematic(!schematic);
        commit();
      });
      schemeButton.classList.add("romb-side-scheme");
      schemeButton.setAttribute("aria-pressed", "false");
      sourceHandle = document.createElement("div");
      sourceHandle.tabIndex = 0;
      sourceHandle.setAttribute("role", "group");
      sourceHandle.id = "romb-side-origin-field";
      sourceHandle.className = "romb-side-source-handle";
      sourceHandle.setAttribute("aria-label", "Переместить исходное поле");
      sourceHandle.setAttribute("aria-keyshortcuts", "ArrowLeft ArrowUp ArrowRight ArrowDown");
      sourceHandle.setAttribute("touch-action", "none");
      sourceHandle.hidden = true;
      surface.prepend(sourceHandle);
      axes = document.createElement("div");
      axes.className = "romb-side-center-axes";
      axes.setAttribute("aria-hidden", "true");
      surface.append(axes);
      measureGuide=overlay("measure-guide");
      vertexGuides=overlay("vertex-guides");
      routeBounds=overlay("motion-bounds");
      routeArrow = document.createElementNS(svg, "path");
      routes.append(routeArrow);
      vectorLine=overlay("vector");
    } else axes=overlay("phase-axes");
    snapLines=overlay("snap-lines");
    const colors = options.colors ?? ["#70ecff","#ffce78","#bd9aff","#ff9898"];
    for (const color of coordinates.map((_,i)=>colors[i%4])) {
      const dots=overlay("edge-points");
      dots.style.fill=color;
      edgePoints.push(dots);
    }
    seam=overlay("seam");
    seamPoints=overlay("seam-points");
    surface.append(routes);
    if (sides) {
      endGrip=diamond(surface,"↗","Конец хода · тяните по полю или используйте стрелки");
      endGrip.classList.add("romb-side-end-grip");
      stepGrip=diamond(surface,"1","Шаг в клетках за кадр · тяните вправо или влево, крутите колесо или нажимайте стрелки");
      stepGrip.classList.add("romb-side-step-grip");
      vectorLabel=document.createElement("span");
      vectorLabel.className="romb-side-vector-label";
      surface.append(vectorLabel);
      endGrip.hidden=stepGrip.hidden=vectorLabel.hidden=true;
      diagramOrder = document.createElement("output");
      diagramOrder.className = "romb-side-diagram-order";
      desk.append(diagramOrder);
      measureText = document.createElement("div");
      measureText.className = "romb-side-measure-text";
      measureText.setAttribute("aria-label", "Размеры и расстояния между центрами ромбов");
      measureText.hidden = true;
      desk.append(measureText);
    }
    if (sides && !menu) tools.classList.add("romb-side-groups");
    function group(name, id, icon, picker) {
      const el = document.createElement("div");
      el.setAttribute("role","group");
      el.setAttribute("aria-label",name);
      if (sides || menu) {
        el.className = "romb-control-group romb-side-command-group";
        el.dataset.rombGroup = sides ? id : "phase-"+id;
        if (menu) {
          if (sides) el.dataset.rombSideMenu = "";
          else el.dataset.rombPhaseMenu = id;
          el.hidden = true;
        }
        const title = document.createElement("span");
        title.className = "romb-group-title";
        title.dataset.icon = icon;
        title.textContent = name;
        el.append(title);
      }
      tools.append(el);
      if (!sides && !menu) return el;
      const grid = picker ?? document.createElement("div");
      grid.className = "romb-side-command-grid";
      el.append(grid);
      return grid;
    }
    const orientation = coordinates.map(() => 0);
    // Keep the complement separate from geometric transforms, including their mute switch.
    // In saved phase positions bit 8 accompanies the old orientation bits 0..7.
    const inverted = new Uint8Array(coordinates.length);
    function applyPhaseBits() {
      if (!multiple || snapshot.tipView) return;
      for (const i of snapshot.indices) {
        const original=snapshot.originalTiles[i];
        if (!original?.freeCells) continue;
        if (snapshot.applied[i]===inverted[i]) continue;
        snapshot.applied[i]=inverted[i];
        if (snapshot.shapes) snapshot.shapes[i]=null;
        if (!inverted[i]) {
          snapshot.tiles[i]=original;
          continue;
        }
        // Never write through shared tree tiles or cached colours. The resulting
        // cells feed blending, digits, reduced views, fitting and overlay alike.
        const freeCells=original.freeCells.slice(), words=original.words.slice();
        for (let k=0;k<freeCells.length;k++) {
          const cell=freeCells[k];
          // A search can mark an absent cell as a virtual zero (flag 16).
          if (!(cell&3) || (cell&16)) continue;
          freeCells[k]=cell^3;
          const bit=(freeCells[k]&3)-1;
          words[k]=(cell&4) ? snapshot.highlights[bit+(cell&8 ? 2 : 0)] : snapshot.palette[bit];
        }
        snapshot.tiles[i]={...original,freeCells,words};
      }
    }
    // Bit 4 transposes the source before reflections in screen coordinates.
    // Old positions 0–3 keep their meaning, including the old half turn.
    const orientationMarks = [null, ["↔","отражён слева направо"], ["↕","отражён сверху вниз"], ["↻","повёрнут на 180°"],
      ["⤡","отражён по диагонали"], ["↷","повёрнут на 90°"], ["↶","повёрнут на 270°"], ["⤢","отражён по другой диагонали"]];
    function tileSize(i) {
      const {width,height}=snapshot.treeMask ? snapshot.tiles[i] : snapshot;
      return orientation[i]&4 ? [height,width] : [width,height];
    }
    function tileShape(i) {
      const [w,h]=tileSize(i);
      if (!cuts) return orientation[i]&4 ? [[w/2,0],[w,h/2],[w/2,h],[0,h/2]] : snapshot.shape;
      const {axis,low,limit}=sideCut(cuts[i%20],i>=20,orientation[i],snapshot.width,snapshot.height);
      return axis ? [[0,limit],[w/2,low?0:h],[w,limit]] : [[limit,0],[low?0:w,h/2],[limit,h]];
    }
    function tileBox(i,[x,y]) {
      const [w,h]=tileSize(i), box=[x,y,x+w,y+h];
      if (cuts) {
        const {axis,low,limit}=sideCut(cuts[i%20],i>=20,orientation[i],snapshot.width,snapshot.height);
        box[axis+(low?2:0)]=box[axis]+limit;
      }
      return box;
    }
    // Row and column spans depend only on the cut and the outer diamond.
    // They are shared by equal orientations, independently of the bit pattern.
    const sideProfiles=new Map();
    const bitGridZoom=5;
    function sideOutline(i, source=false) {
      const {width,height}=snapshot, size=source ? [width,height] : tileSize(i);
      const cut=!source && cuts && sideCut(cuts[i%20],i>=20,orientation[i],width,height);
      const {axis,low,limit}=cut || {axis:-1};
      const key=[size[0],axis,low,limit].join("/");
      if (sideProfiles.has(key)) return sideProfiles.get(key);
      const profiles=[0,1].map(k=>{
        const lo=new Int32Array(height),hi=new Int32Array(height).fill(-1);
        for (let q=0;q<size[1-k];q++) {
          if (axis>=0 && axis!==k && ((q<limit)!==low)) continue;
          const inset=Math.max(0,Math.floor(width/2)-Math.min(q,size[1-k]-1-q));
          const a=axis===k && !low ? Math.max(inset,limit) : inset;
          const b=axis===k && low ? Math.min(size[k]-1-inset,limit-1) : size[k]-1-inset;
          if (a<=b) { lo[q]=a; hi[q]=b; }
        }
        return {lo,hi};
      });
      const {lo,hi}=profiles[0];
      const outline={profiles,has:(x,y)=>x>=lo[y] && x<=hi[y]};
      sideProfiles.set(key,outline);
      return outline;
    }

    // Pick an actual perimeter cell. Resolve ties symmetrically on opposite faces.
    function sideMids(i) {
      const outline=sideOutline(i);
      if (outline.mids) return outline.mids;
      const shape=tileShape(i), size=tileSize(i);
      const center=[0,1].map(k=>shape.reduce((sum,p)=>sum+p[k],0)/shape.length);
      return outline.mids=shape.map((a,j)=>{
        const b=shape[(j+1)%shape.length], mid=a.map((v,k)=>(v+b[k])/2);
        const k=a[1]===b[1] ? 1 : a[0]===b[0] ? 0 : Number(size[0]>size[1]);
        const {lo,hi}=outline.profiles[k], edge=mid[k]<center[k] ? lo : hi;
        let best=Infinity, tie=Infinity, cell=null;
        for (let q=0;q<size[1-k];q++) {
          if (hi[q]<0) continue;
          const u=edge[q]+.5, v=q+.5;
          const distance=(u-mid[k])**2+(v-mid[1-k])**2;
          const inward=Math.abs(v-size[1-k]/2);
          if (distance>best || (distance===best && inward>=tie)) continue;
          best=distance;
          tie=inward;
          cell=k ? [v,u] : [u,v];
        }
        return cell;
      });
    }

    // Walk the two sides of the occupied rows. Skip empty tips of cut pieces.
    function stairPolygon(i, half=0) {
      const outline=sideOutline(i,!!half);
      const cache=outline.steps ??= {};
      if (cache[half]!==undefined) return cache[half];
      const [w,h]=half ? [snapshot.width,snapshot.height] : tileSize(i);
      const {lo,hi}=outline.profiles[0], points=[];
      for (const right of [true,false]) {
        let previous;
        for (let n=0;n<h;n++) {
          const y=right ? n : h-1-n;
          if (hi[y]<0) continue;
          const x=right ? Math.min(hi[y]+1,half<0 ? w/2 : w) : Math.max(lo[y],half>0 ? w/2 : 0);
          if (x!==previous) points.push([x,right ? y : y+1]);
          else points.pop();
          points.push([x,right ? y+1 : y]);
          previous=x;
        }
      }
      return cache[half]=points.map(([x,y])=>100*x/w+","+100*y/h).join(" ");
    }
    function pieceNumber(i) {
      return cuts ? String(i%20+1)+(i<20 ? "Л" : "П") : String(i+1);
    }
    if (!sides && menu) {
      group("Вид фаз","layout","☷",options.layout);
      options.mountGroups?.(group, diamond);
    }
    const layers = !sides && group("Фаза","rhomb","◇");
    const flip = group("Фигура","shape","↕"), layout = group("Раскладка","arrangement","⊞");
    const motionGroup = sides && group("Сдвиги","side-motion","↔");
    if (motionGroup) motionGroup.classList.add("romb-side-motion-group");
    const motionControls = motionGroup && sideMotionControls(motionGroup,chooseMotion);
    const choices = layers ? labels.map((label,i) => {
      const button = diamond(layers, String(i+1), "Выбрать и показать фазу " + label, () => focusTile(i));
      button.dataset.freePhaseChoice = i;
      return button;
    }) : [];
    const phaseNumber=multiple && document.createElement("select");
    if (phaseNumber) {
      phaseNumber.id="romb-free-phase-number";
      phaseNumber.setAttribute("aria-label","Выбрать и показать фазу по номеру");
      phaseNumber.onchange=()=>focusTile(Number(phaseNumber.value));
      phaseNumber.hidden=true;
      layers.after(phaseNumber);
    }
    const transforms = [
      [2,"↕","Отразить сверху вниз"],
      [1,"↔","Отразить слева направо"],
      sides ? [3,"90°","Повернуть на 90° по часовой стрелке"] : [3,"180°","Повернуть на 180°"]
    ].map(([mask,symbol,title]) => {
      const button = diamond(flip,symbol,title,() => {
        if (!positions || !snapshot || drag || pan || motionDrag || sourceDrag) return;
        transformPicked(mask);
      });
      button.dataset.phaseTransform = mask;
      return button;
    });
    let magnet = true, together = false, hand = false;
    const undo = [], redo = [];
    const snapHelp = sides ? "Привязка к граням, осям, центрам, вершинам и серединам граней"
      : "Привязка к осям, граням и вершинам, включая перевёрнутые треугольники";
    const snapButton = diamond(flip,"⊙",snapHelp+". Alt временно отключает магнит",() => {magnet = !magnet; select(active); schedule();});
    // The four slots have six possible undirected links. Bit 6 remembers the open inspector.
    const pairs = [[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]];
    let links = 0, showLinks = false;
    function linkedGroup(index) {
      const group = new Set([index]);
      for (const i of group) pairs.forEach(([a,b],k) => {
        if (!(links & (1 << k)) || b >= snapshot.count) return;
        if (i === a) group.add(b);
        if (i === b) group.add(a);
      });
      return group;
    }
    const linkButton = diamond(flip,"⛓","Магниты · показать совпадения, закрепить или отцепить пары для переноса",() => {
      showLinks = !showLinks;
      commit();
    });
    const invertButton=multiple && menu && diamond(flip,"0↔1",
      "Инвертировать выбранную фазу целиком · поменять 0 и 1, сохранить пустые клетки",()=>{
        if (!positions || !snapshot || drag || pan || motionDrag || sourceDrag) return;
        remember();
        // Magnetic links move neighbours together, but do not change their values.
        inverted[active]^=1;
        commit();
      });
    if (invertButton) invertButton.dataset.phaseAction="invert";
    // A wave card may be cloned from the main editor with an open panel.
    root.querySelector(":scope > .phase-links")?.remove();
    const inspector = document.createElement("section");
    inspector.className = "phase-links";
    inspector.setAttribute("aria-label","Магниты");
    inspector.hidden = true;
    root.append(inspector);
    const heading = document.createElement("div");
    heading.textContent = "Магниты · ⊙ закрепить · ⛓ отцепить";
    inspector.append(heading);
    diamond(heading,"×","Скрыть магниты",() => linkButton.click());
    const linkRows = pairs.map(([a,b],k) => {
      const row = document.createElement("div"), note = document.createElement("span");
      const button = diamond(row,"⊙","",() => {
        if (!snapshot || drag || motionDrag || b >= snapshot.count || button.disabled) return;
        remember();
        links ^= 1 << k;
        if (picked.size) markPicked([...picked]);
        commit();
      });
      row.append((a+1)+" ↔ "+(b+1),note);
      inspector.append(row);
      return {row,button,note};
    });
    const splitButton = sides && diamond(flip,"◀▶",
      "Разделить каждый ромб по вертикали на два треугольника. Снимает закрепления и отключает Авто. Повтор собирает ромбы на месте левых частей",toggleSplit);
    if (splitButton) {
      splitButton.id="romb-side-split";
      splitButton.classList.add("small");
      splitButton.setAttribute("aria-pressed","false");
    }
    const fixedLines = overlay("fixed-lines");
    const pairLines = overlay("pair-lines");

    // Only the phase editor inspects internal bit patterns for magnets.
    function triangleTarget(i,origin,shape) {
      const cache = snapshot.triangleIndexes ??= [];
      if (cache[i]?.flip !== orientation[i]) {
        const [W,H]=tileSize(i);
        const bits = {W,H,bitAt:shape.bitAt};
        cache[i] = {flip:orientation[i], nearest:bits && window.MayatnikRhombAreaFill?.triangleVertexIndex(bits)};
      }
      return {index:i,origin,nearest:cache[i].nearest};
    }
    function currentPairs(points) {
      const {width,height,count} = snapshot;
      const shapes = sides ? null : phaseShapes();
      const polygons = points.slice(0,count).map((_,i)=>sides ? tileShape(i) : shapes[i].polygon);
      const fields = polygons.map((polygon,i)=>geometry(polygon,points[i],sides ? sideMids(i) : undefined));
      return pairs.map(([a,b],k) => {
        if (b >= count) return null;
        const pinned = !!(links & (1 << k));
        const labels = new Set(), marks = [];
        const empty = shapes && (shapes[a].empty || shapes[b].empty);
        if (!empty) {
          if (sides ? sideGap(points[a],points[b],width,height,orientation[a],orientation[b])===0
              : phaseContact(shapes[a],shapes[b],points[b],points[a],0)) labels.add("стык");
          for (const [i,j] of [[a,b],[b,a]]) {
            const moving = shapes?.[i], target = shapes?.[j];
            const hit = !sides && triangleSnap(moving.bitTips,points[i],[triangleTarget(j,points[j],target)],0);
            if (hit) { labels.add("треугольник"); marks.push(hit.mark); }
            const match = sideSnapMatch(polygons[i],points[i],[fields[j]],sides ? sideMids(i) : undefined);
            if (match?.priority > 1) labels.add(match.label);
            if (match?.mark) marks.push(match.mark);
            const center = fields[j].axes;
            const tips = sides ? [[0,0],[0,Math.floor(height/2)],[0,-Math.floor(height/2)],
              [Math.floor(width/2),0],[-Math.floor(width/2),0]] : null;
            const anchors = sides ? tips.map(t=>t.map((v,d)=>fields[i].axes[d]+v))
              : moving.tips.map(t=>t.map((v,d)=>points[i][d]+v));
            const mids = sides ? tips.slice(1).map(t=>t.map((v,d)=>center[d]+Math.sign(v)*Math.round(Math.abs(v)/2)))
              : target.tips.slice(1).map(t=>t.map((v,d)=>points[j][d]+(v+target.axes[d])/2));
            for (const p of anchors) {
              if (mids.some(m=>m[0]===p[0] && m[1]===p[1])) {
                labels.add("полуось"); marks.push(p);
              }
              for (const d of [0,1]) if (p[d]===center[d]) labels.add(d ? "горизонталь" : "вертикаль");
            }
          }
        }
        const overlap = !empty && !labels.has("стык") && (sides
          ? sideGap(points[a],points[b],width,height,orientation[a],orientation[b])<0
          : phaseOverlap(shapes[a],shapes[b],points[a],points[b]));
        return {a,b,pinned,marks,labels:[...labels],empty:!!empty,overlap};
      });
    }
    function paintLinks(points,project,path,circle) {
      let locked = "", available = "";
      inspector.hidden = !showLinks || !!cuts;
      if (showLinks && !cuts) currentPairs(points).forEach((pair,k) => {
        const {row,button,note} = linkRows[k];
        row.hidden = !pair;
        if (!pair) return;
        const {a,b,pinned,labels,marks,empty} = pair;
        const indirect = !pinned && linkedGroup(a).has(b);
        const reason = [...labels,...(pair.overlap ? ["нахлёст"] : [])].join(" · ") ||
          (empty ? "нет битов" : "нет совпадения");
        const action = pinned ? "Отцепить" : indirect ? "Уже в цепочке" : labels.length ? "Закрепить" : "Нет магнита";
        const title = action+" · №"+(a+1)+" ↔ №"+(b+1)+" · "+reason;
        if (button.title!==title) {
          button.title = title;
          button.setAttribute("aria-label",title);
          button.setAttribute("aria-pressed",String(pinned));
          button.lastChild.textContent = pinned ? "⛓" : indirect ? "⋯" : "⊙";
          button.disabled = !pinned && (indirect || !labels.length);
          note.textContent = indirect && !labels.length && !pair.overlap ? "через другие фигуры" : reason;
          row.dataset.state = pinned ? "fixed" : pair.overlap ? "overlap" : labels.length ? "exact" : "none";
        }
        if (!pinned && !labels.length) return;
        const center = i => project([points[i][0]+snapshot.width/2,points[i][1]+snapshot.height/2]);
        let line = "M"+center(a).join(" ")+"L"+center(b).join(" ");
        for (const mark of marks) line+=circle(...project(mark),5);
        if (pinned) locked+=line; else available+=line;
      });
      path(fixedLines,locked);
      path(pairLines,available);
    }
    const grid = diamond(layout,"⊞",sides ? "Отцепить и разложить ромбы парами" : "Отцепить и разложить фазы сеткой",() => arrange(false));
    const back = diamond(layout,"↶","Отменить изменение раскладки",() => travel(undo,redo));
    const next = diamond(layout,"↷","Повторить изменение раскладки",() => travel(redo,undo));
    const stack = diamond(layout,"▣",sides ? "Отцепить и совместить все ромбы с выбранным" : "Отцепить и совместить все фазы с выбранной",() => arrange(true));
    const actions = {grid,back,next,stack,snap:snapButton,links:linkButton};
    const historyButtons={undo:back,redo:next};
    back.disabled=next.disabled=true;
    if (options.globalHistory) {
      back.hidden=next.hidden=true;
      layout.classList.add("romb-layout-pair");
    }
    const fieldFit=!sides && multiple && menu && options.setBlend && window.RhombPhaseFit?.();
    const phaseMap=multiple ? window.RhombPhaseMap?.(root,outline) : null;
    const overlayAnchor=fieldFit && menu.querySelector("#romb-phases-fit");
    const phaseOverlay=overlayAnchor ? window.RhombPhaseOverlay?.(overlayAnchor,schedule) : null;
    let fitTask, fitStatus, fitButtons, fitAt, fitView, seamButton, tipsButton;
    const serpButtons=[],tipOptions=[],stackButtons=[];
    function stackLayout() {
      return ["manual","axis","join"].find(name=>stackPoints(name).every(([x,y],i)=>
        positions?.[i]?.[0]===x && positions[i][1]===y && !orientation[i]));
    }
    function setStackLayout(name) {
      remember();
      stackPoints(name).forEach((point,i)=>{
        positions[i]=point;
        orientation[i]=muted[i]=0;
      });
      fitRequested=overview=true;
      lastWidth=lastHeight=0;
    }
    function addStackButton(label,title,click,dir) {
      const button=document.createElement("button");
      button.type="button";
      button.className="gz-hx";
      button.innerHTML='<span class="gz-nm">'+label+'</span>';
      button.title=title;
      button.setAttribute("aria-label",title);
      button.onclick=()=>{
        if (!snapshot?.stackAvailable || !positions || fitTask || drag || pan) return;
        options.pause();
        resetFit();
        click();
      };
      stackButtons.push({button,dir});
      layout.parentElement.append(button);
    }
    const copyButtons=[];
    let blueButton,bluePanel,blueEditor,blueView;
    function syncBlue(value){
      if(!bluePanel)return;
      const blue=value?.tipView==="blue";
      bluePanel.hidden=!blue || value.viewOnly || value.playing;
      if(pan?.piece!=null && (bluePanel.hidden || pan.projection!==value.tipProjection)){
        pan=null;
        blueEditor.endDrag(null);
      }
      if(bluePanel.hidden)blueView=null;
      if(!blue)blueEditor.sync(null);
      else if(!bluePanel.hidden)blueEditor.sync(value.tipState,value.tipProjection,value.tiles[0].freeCells,value.at);
    }
    if (fieldFit) {
      fitStatus=document.createElement("output");
      fitStatus.className="romb-fit-status";
      fitStatus.setAttribute("aria-live","polite");
      fitButtons=["По одной","По уровням"].map((name,index)=>{
        const button=document.createElement("button");
        button.type="button";
        button.className="gz-hx";
        button.dataset.phaseFit=index ? "levels" : "single";
        button.title=(index ? "Собрать каждый уровень отдельно и состыковать группы" :
          "По очереди пристыковать видимые фазы к оригиналу")+
          " · только 0/0 и 1/1 · наложение AND · отменить ↶";
        button.innerHTML='<span class="gz-nm">'+name+'</span>';
        button.onclick=()=>fitVisible(!!index);
        layout.parentElement.append(button);
        return button;
      });
      if (phaseMap) {
        if (options.setStack) {
          addStackButton("4 над 1","Четыре фазы над оригиналом. По очереди ручная расстановка −5488, выравнивание оси и стык с обменом 1 и 4",()=>{
            const next={manual:"axis",axis:"join",join:"manual"}[stackLayout()] ?? "manual";
            setStackLayout(next);
            options.setStack(snapshot.stack?.dir ?? 0,snapshot.stack?.rows ?? 2);
          },"layout");
          for (const [dir,label,detail] of [[-1,"Предыдущий","на шаг ближе к нулю"],
            [0,"Текущий","того же кадра"],[1,"Следующий","на шаг дальше от нуля"]]) {
            addStackButton(label,"Нижний оригинал "+detail+" при неизменных верхних фазах",()=>{
              if (compactTree) setStackLayout("manual");
              options.setStack(dir,dir ? snapshot.stack?.rows ?? 2 : 2,snapshot.stack?.fold);
            },dir);
          }
          for (const op of ["xor","and"]) {
            addStackButton("↑ "+op.toUpperCase(),"Отразить нижний оригинал вверх по оси. В общей области "+
              op.toUpperCase()+" с готовой сборкой четырёх фаз. Повторно развернуть",()=>{
              options.setStack(snapshot.stack?.dir ?? 0,2,snapshot.stack?.fold===op ? null : op);
            },op);
          }
          addStackButton("Рядов 2","Чередовать четыре фазы и оригинал через шаг плеера. Два, четыре, шесть или восемь рядов",()=>{
            const {dir,rows}=snapshot.stack;
            options.setStack(dir,rows===8 ? 2 : rows+2);
          },"rows");
        }
        seamButton=document.createElement("button");
        seamButton.type="button";
        seamButton.className="gz-hx";
        seamButton.title="Автоматически совместить внутренние диагонали четырёх фаз целыми сдвигами. 1 снизу, 2 справа, 3 слева, 4 сверху. Отменить ↶";
        seamButton.setAttribute("aria-label",seamButton.title);
        seamButton.innerHTML='<span class="gz-nm">Автостык</span>';
        seamButton.onclick=fitSeams;
        layout.parentElement.append(seamButton);
        tipsButton=document.createElement("button");
        tipsButton.type="button";
        tipsButton.className="gz-hx";
        tipsButton.title="85 треугольников внутри ромба · повторно вернуться к размещению фаз";
        tipsButton.setAttribute("aria-label",tipsButton.title);
        tipsButton.innerHTML='<span class="gz-nm">Пазл 85</span>';
        tipsButton.onclick=()=>{
          if (!snapshot || fitTask || drag || pan) return;
          resetFit();
          options.setTips(!snapshot.tipView || snapshot.tipView==="blue");
        };
        layout.parentElement.append(tipsButton);
        if(options.editBlue&&window.RhombBlueEditor){
          bluePanel=document.createElement("div");
          bluePanel.hidden=true;
          root.append(bluePanel);
          blueEditor=window.RhombBlueEditor(bluePanel,options.editBlue,true,schedule);
          blueButton=document.createElement("button");
          blueButton.type="button";
          blueButton.className="gz-hx";
          blueButton.title="Интерактивная миникарта 85 деталей · сборка по синим полосам. Повторно — обычное поле фаз";
          blueButton.setAttribute("aria-label",blueButton.title);
          blueButton.innerHTML='<span class="gz-nm">Карта 85</span>';
          blueButton.onclick=()=>{
            if(!snapshot||fitTask||drag||pan)return;
            options.pause();
            resetFit();
            options.editBlue(snapshot.tipView==="blue"?null:{...window.RhombTipLayout.initial(),diagram:true});
          };
          layout.parentElement.append(blueButton);
          for(const [mode,label,title] of [
            [1,"Снаружи","Заполнить четыре внешние стороны копиями боковых треугольников"],
            [2,"До центра","Заполнить также два внутренних треугольника отражением и клетками из трёх серпов"]
          ]){
            const button=document.createElement("button");
            button.type="button";button.className="gz-hx";
            button.innerHTML='<span class="gz-nm">'+label+'</span>';
            button.title=title+" · схема −1049 на текущем кадре";
            button.setAttribute("aria-label",button.title);
            button.onclick=()=>{
              if(!snapshot||fitTask||drag||pan)return;
              options.pause();resetFit();
              if(snapshot.tipView==="blue"&&!bluePanel.hidden)blueEditor.setCopies(mode);
              else options.editBlue(window.RhombTipLayout.copies(mode));
            };
            copyButtons.push({mode,button});
            layout.parentElement.append(button);
          }
        }
        for(const [key,label,title] of [
          ["lower","↘ ↓ ↙","Поворот к низу · 48 деталей под квадрат и 4-04 в нижний кончик. Повторно — прежний порядок сторон"],
          ["diagram","Схема","Схема деталей по цветам уровней. Повторно — рисунок текущего кадра"]
        ]){
          const button=document.createElement("button");
          button.type="button";
          button.className="gz-hx";
          button.title=title;
          button.setAttribute("aria-label",title);
          button.innerHTML='<span class="gz-nm">'+label+'</span>';
          button.onclick=()=>{
            if(!snapshot?.tipState || fitTask || drag || pan)return;
            options.toggleTipOption(key);
          };
          tipOptions.push({button,key,title});
          layout.parentElement.append(button);
        }
        for (const [index,label] of ["2","4","2+4"].entries()) {
          const button=document.createElement("button"), variant=index+1;
          button.type="button";
          button.className="gz-hx";
          button.title="Серпинский · целые ромбы "+label+". Верхние треугольники сохраняются, ниже действует выбранное наложение. Повторно — ручная раскладка";
          button.setAttribute("aria-label",button.title);
          button.innerHTML='<span class="gz-nm">Серп '+label+'</span>';
          button.onclick=()=>{
            if (!snapshot || fitTask || drag || pan) return;
            resetFit();
            options.setSerp(snapshot.serp===variant ? 0 : variant);
          };
          serpButtons.push(button);
          layout.parentElement.append(button);
        }
      }
      fitView=document.createElement("button");
      fitView.type="button";
      fitView.className="gz-hx";
      fitView.title="Вписать всю раскладку в окно без изменения положений фаз";
      fitView.innerHTML='<span class="gz-ic" aria-hidden="true">⌖</span><span class="gz-nm">Вписать</span>';
      fitView.onclick=()=>phaseOverview();
      layout.parentElement.append(fitView,fitStatus);
    }
    if (!sides) {
      const row = menu ? group("Перенос","move","✥") : document.createElement("div");
      if (!menu) {
        row.className = "phase-diamonds";
        desk.append(row);
      }
      function mode(symbol,title,caption,action) {
        if (menu) return diamond(row,symbol,title,action);
        const label = document.createElement("label");
        row.append(label);
        const button = diamond(label,symbol,title,action);
        label.append(caption);
        return button;
      }
      actions.all = mode("⧉","Двигать все фазы вместе","Вместе",() => {together = !together; hand = false; select(active);});
      actions.pan = mode("✥","Двигать поле за любую область","Поле",() => {hand = !hand; select(active);});
      actions.center = mode("⌖","Показать все фазы с отступами","Центр",() => snapshot?.phaseZoom ? phaseOverview() : centre());
      const arrows = menu ? group("На клетку","arrows","↕") : document.createElement("div");
      if (!menu) {
        arrows.className = "phase-arrows";
        row.append(arrows);
      }
      const left = ["←",-1,0,"Влево"], up = ["↑",0,-1,"Вверх"];
      const down = ["↓",0,1,"Вниз"], right = ["→",1,0,"Вправо"];
      const steps = menu ? [up,left,right,down] : [left,up,down,right];
      if (menu) group("Наложение","blend","⊕",options.blend);
      for (const [symbol,x,y,caption] of steps) diamond(arrows,symbol,caption + " на одну клетку",() => nudge(active,x,y));
    } else if (!menu) {
      window.MayatnikRhombGroups?.mount([...tools.children], "romb-side-editor-groups", {tabGrid:true, flowTabs:true});
    }
    for (const [name,button] of Object.entries(actions)) button.dataset.phaseAction = name;
    const sideLabels = [], sideSwitches = [];
    // Only the active transform enters the saved drawing. Keep the previous
    // orientation for a second click and for the editor's undo history.
    const muted = new Uint8Array(coordinates.length);
    const transformNames = ["","отражение слева направо","отражение сверху вниз","поворот на 180°",
      "отражение по диагонали","поворот на 90°","поворот на 270°","отражение по другой диагонали"];
    function switchOrientation(i,event) {
      event.stopPropagation();
      if (!positions?.[i] || !snapshot?.indices.includes(i) || drag || pan || motionDrag || sourceDrag) return;
      if (!orientation[i] && !muted[i]) return;
      remember();
      [orientation[i],muted[i]]=[muted[i],orientation[i]];
      commit();
    }
    const handles = coordinates.map((label,i) => {
      const handle = document.createElement("button");
      handle.className = "romb-free-phase-handle";
      handle.type = "button";
      if (!multiple) handle.title = (sides ? "Переместить ромб из " : "Переместить фазу ") + label;
      const name = document.createElement("span");
      if (sides) {
        handle.style.setProperty("--side-color",options.colors[i % 4]);
        handle.setAttribute("aria-label", handle.title);
        handle.dataset.sourceHalf = i % 2 ? "right" : "left";
        handle.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <g><polygon class="romb-side-half-left" points="50,0 0,50 50,100"/>
          <polygon class="romb-side-half-right" points="50,0 100,50 50,100"/>
          <path class="romb-side-half-axis" d="M50 1v98" vector-effect="non-scaling-stroke"/></g>
          <polygon points="50,0 100,50 50,100 0,50" vector-effect="non-scaling-stroke"/>
        </svg>`;
        name.className = "romb-side-rhomb-number";
        name.append(document.createTextNode(String(i+1)));
        name.style.setProperty("--side-color",options.colors[i % 4]);
        const toggle=diamond(name,"","",event=>switchOrientation(i,event));
        toggle.classList.add("side-orientation");
        toggle.dataset.sideOrientation=String(i);
        toggle.hidden=true;
        for (const type of ["pointerdown","dblclick","keydown"]) toggle.addEventListener(type,event=>event.stopPropagation());
        sideSwitches.push(toggle);
        name.hidden = true;
        sideLabels.push(name);
        surface.append(name);
      } else {
        name.textContent = label;
        if (multiple) handle.hidden=i>=4;
        if (!multiple) handle.append(name);
      }
      surface.append(handle);
      return handle;
    });
    // A single callout lives outside the clipped handles. Check its whole
    // footprint, including the leader, against both written bits and paint.
    let hoveredPhase=null;
    function placePhaseNote() {
      if (!multiple) return;
      info.hidden=true;
      if (!raster || !snapshot || snapshot.playing || snapshot.viewOnly || drag || pan) return;
      const index=hoveredPhase ?? active, handle=handles[index];
      if (!handle || handle.hidden) return;
      const box=handle.getBoundingClientRect(), area=canvas.getBoundingClientRect();
      if (!area.width || !area.height || !box.width || !box.height) return;
      const left=Math.max(0,area.left), top=Math.max(0,area.top);
      const right=Math.min(innerWidth,area.right), bottom=Math.min(innerHeight,area.bottom);
      if (box.right<=left || box.left>=right || box.bottom<=top || box.top>=bottom) return;
      const cx=(box.left+box.right)/2, cy=(box.top+box.bottom)/2;
      const panels=[...document.querySelectorAll(
        '#romb-controls > [data-romb-group], [data-romb-phase-menu], .romb-top-tab, #romb-phase-tabs, #romb-global-history, #romb-hub-brand-anchor, #romb-hub-brand-left, #romb-hub-brand-right, #romb-zoom-in, #romb-zoom-out, #romb-zen'
      )].map(el=>el.getBoundingClientRect()).filter(r=>r.width && r.height);
      const {width,height}=raster.image, sx=width/area.width, sy=height/area.height;
      function free(l,t,r,b) {
        if (l<left || r>right || t<top || b>bottom) return false;
        if (panels.some(p=>p.left<r && p.right>l && p.top<b && p.bottom>t)) return false;
        const x0=Math.floor((l-area.left)*sx), x1=Math.ceil((r-area.left)*sx);
        const y0=Math.floor((t-area.top)*sy), y1=Math.ceil((b-area.top)*sy);
        for (let y=y0;y<y1;y++) for (let k=y*width+x0,end=y*width+x1;k<end;k++)
          if (raster.cells[k] || raster.words[k]) return false;
        return true;
      }
      const text=hoveredPhase===null ? info.dataset.position : coordinates[index];
      const rect=surface.getBoundingClientRect();
      for (const caption of new Set([text,coordinates[index]])) {
        info.textContent=caption;
        info.hidden=false;
        const w=info.offsetWidth, h=info.offsetHeight;
        const gap=12, x=Math.round(cx-w/2), y=Math.round(cy-h/2);
        for (const [side,l,t] of [
          ['right',Math.ceil(box.right)+gap,y],['left',Math.floor(box.left)-gap-w,y],
          ['top',x,Math.floor(box.top)-gap-h],['bottom',x,Math.ceil(box.bottom)+gap]
        ]) {
          if (!free(l-(side==='right'?gap:2),t-(side==='bottom'?gap:2),
              l+w+(side==='left'?gap:2),t+h+(side==='top'?gap:2))) continue;
          info.dataset.side=side;
          info.style.left=(l-rect.left)+'px';
          info.style.top=(t-rect.top)+'px';
          return;
        }
        info.hidden=true;
      }
    }
    if (multiple) {
      info.className='romb-phase-note';
      info.hidden=true;
      surface.append(info);
      handles.forEach((handle,i)=>{
        handle.addEventListener('pointerenter',()=>{hoveredPhase=i;placePhaseNote();});
        handle.addEventListener('pointerleave',()=>{hoveredPhase=null;placePhaseNote();});
      });
    }
    const margin = 24, camera = [0,0];
    // Phase positions are always source cells. Only the view can be reduced.
    let pixelsPerCell = 1, overview = false, lastWidth = 0, lastHeight = 0;
    // Manual zoom and overview share the same optional 1:1 lower bound.
    let fitRequested=false;
    function phaseMinimum() {
      return snapshot?.phaseZoom && options.lockedAtOne?.() ? 1 : 0;
    }
    function phaseOverview(fit=true) {
      fitRequested=fit;
      if (snapshot?.phaseZoom) {
        snapshot.packed=false;
        centre();
      }
    }
    let pan = null, edgeFrame = 0, zoomAnchor;
    let positions = null, active = 0, snapshot, raster, pending = 0, drag, compactTree=true;

    const picked = new Set();
    const marquee = sides && document.createElement("div");
    if (sides) {
      marquee.className="romb-side-marquee";
      marquee.hidden=true;
      marquee.setAttribute("aria-hidden","true");
      surface.append(marquee);
    }
    function markPicked(items) {
      picked.clear();
      for (const i of items) for (const j of linkedGroup(i)) {
        if (snapshot.indices.includes(j)) picked.add(j);
      }
      for (const [i,handle] of handles.entries()) {
        handle.toggleAttribute("data-picked",picked.has(i));
        sideLabels[i].toggleAttribute("data-picked",picked.has(i));
      }
    }
    function choosePicked(index=active) {
      if (picked.size && !picked.has(index)) index=picked.values().next().value;
      select(index);
      schedule();
    }
    function transformPicked(mask) {
      const ids=picked.size ? [...picked] : [active];
      const origins=ids.length>1 ? groupOrigins(ids.map(i=>tileBox(i,positionAt(i))),mask) : null;
      const changes=[];
      for (const [j,i] of ids.entries()) {
        const state=orientation[i];
        const next=sides && mask===3 ? ((state&4) | ((state&1)<<1) | ((state&2)>>1)) ^ 5 : state ^ mask;
        let base=positions[i];
        if (origins) {
          // A cut piece keeps the full source's origin, even after reflection.
          orientation[i]=next;
          const [x,y]=tileBox(i,[0,0]);
          orientation[i]=state;
          const target=[origins[j][0]-x,origins[j][1]-y];
          base=baseAt(i,target);
          const offset=sideMotionOffset(motions[i],snapshot.at);
          if (base.some((v,k)=>v+offset[k]!==target[k])) return;
        }
        changes.push({i,next,base});
      }
      remember();
      for (const {i,next,base} of changes) {
        orientation[i]=next;
        muted[i]=0;
        positions[i]=base;
      }
      commit();
    }
    function select(index) {
      if (picked.size && !picked.has(index)) markPicked([]);
      if (index !== active) motionControls?.sync?.(motions[index] ?? defaultMotion);
      active = index;
      if (phaseNumber) phaseNumber.value=String(index);
      options.onSelect?.(index%20);
      if (splitButton) {
        splitButton.setAttribute("aria-pressed",String(!!cuts));
        linkButton.disabled=!!cuts;
      }
      viewport.classList.toggle("move-together", together && !hand);
      viewport.classList.toggle("is-panning", hand);
      linkButton.setAttribute("aria-expanded",String(showLinks));
      linkButton.setAttribute("aria-pressed",String(showLinks));
      snapButton.setAttribute("aria-pressed",String(magnet));
      if (invertButton) invertButton.setAttribute("aria-pressed",String(!!inverted[index]));
      actions.all?.setAttribute("aria-pressed",String(together && !hand));
      actions.pan?.setAttribute("aria-pressed",String(hand));
      back.disabled = !undo.length;
      next.disabled = !redo.length;
      for (const button of transforms) {
        const mask = Number(button.dataset.phaseTransform);
        const state=orientation[index];
        button.setAttribute("aria-pressed", String(sides && mask===3 ? !!(state&4) || state===3 : (state & mask) === mask));
      }
      for (let i = 0; i < handles.length; i++) {
        const pressed = String(i === active || picked.has(i));
        handles[i].setAttribute("aria-pressed", pressed);
        choices[i]?.setAttribute("aria-pressed", pressed);
      }
    }
    select(active);
    motionControls?.sync?.();

    function positionAt(index, at = snapshot?.at ?? 0) {
      const [x,y] = positions[index];
      const [dx,dy] = sideMotionOffset(motions[index], at);
      return [x+dx,y+dy];
    }
    function baseAt(index, point) {
      const motion = motions[index], offsets = sideMotionOffset(motion, snapshot.at);
      const distances = sideMotionRuns(motion) ? [motion.x,motion.y] : [0,0];
      return point.map((value,axis) => between(value - offsets[axis],
        -motionLimit - Math.min(0,distances[axis]), motionLimit - Math.max(0,distances[axis])));
    }
    function shownPositions(at = snapshot?.at ?? 0, preview = false) {
      if (!sides || !positions) return positions;
      return positions.map((_,i) => {
        const point = positionAt(i,at);
        return preview && drag?.delta && drag.group.has(i) ? point.map((v,k)=>v+drag.delta[k]) : point;
      });
    }
    function boundedDelta(group,delta) {
      if (!sides) return delta;
      // Apply one common displacement, even if one route reaches the field limit.
      for (const i of group) {
        const point = positionAt(i);
        const base = baseAt(i,point.map((v,k)=>v+delta[k]));
        delta = base.map((v,k)=>v-positions[i][k]);
      }
      return delta;
    }
    function translate(before,group,delta) {
      positions = before.map(([x,y],i) => group.has(i) ? [x+delta[0],y+delta[1]] : [x,y]);
    }
    function movingGroup(index) {
      return picked.has(index) ? new Set(picked) : together ? new Set(positions.keys()) : linkedGroup(index);
    }
    function chooseMotion(mode) {
      if (!snapshot || !positions || !snapshot.indices.includes(active) || drag || motionDrag) return;
      const old=motions[active] ?? defaultMotion;
      if (mode===old.mode) return;
      remember();
      const keep=sideMotionRuns(old) && sideMotionRuns({mode});
      if (!keep) positions[active]=positionAt(active);
      setMotion(keep ? {...old,mode} : {...defaultMotion,mode,step:old.step,at:snapshot.at});
    }
    function setMotion(value) {
      motions=motions.map((m,i)=>i===active ? value : m);
      motionControls.sync(value);
      commit();
    }
    function editVector(e,state) {
      const {initial,x,y,unit,base}=state;
      if (state.grip===stepGrip) {
        state.value={...initial,step:between(initial.step+Math.round((e.clientX-x)/5),1,motionLimit)};
      } else {
        state.pointer=[e.clientX,e.clientY];
        const target=[base[0]+initial.x+(e.clientX-x)*unit,base[1]+initial.y+(e.clientY-y)*unit];
        state.preview=placeSide(target,active,e.altKey,base);
        const delta=state.preview.point.map((v,k)=>between(v-base[k],Math.max(-motionLimit,-motionLimit-base[k]),
          Math.min(motionLimit,motionLimit-base[k])));
        state.preview.point=delta.map((distance,k)=>base[k]+distance);
        state.value={...initial,x:delta[0],y:delta[1]};
      }
      schedule();
    }
    function finishVector(event,accept) {
      if (!motionDrag || event.pointerId!==motionDrag.id) return;
      const {index,initial,value,grip,id}=motionDrag;
      motionDrag=null;
      if (grip.hasPointerCapture(id)) grip.releasePointerCapture(id);
      if (accept && value && index===active && motions[index]===initial &&
          (initial.x!==value.x || initial.y!==value.y || initial.step!==value.step)) {
        remember();
        setMotion(value);
      } else schedule();
    }
    if (sides) for (const grip of [endGrip,stepGrip]) {
      grip.addEventListener("pointerdown",e=>{
        e.stopPropagation(); e.preventDefault();
        if (e.button!==0 || motionDrag || pan || drag || sourceDrag || !snapshot || !sideMotionRuns(motions[active])) return;
        grip.focus({preventScroll:true});
        grip.setPointerCapture(e.pointerId);
        motionDrag={id:e.pointerId,index:active,initial:motions[active],grip,x:e.clientX,y:e.clientY,
          unit:snapshot.ratio/pixelsPerCell,base:positions[active].slice()};
      });
      grip.addEventListener("pointermove",e=>{
        if (motionDrag?.id!==e.pointerId) return;
        if (!motionDrag.value && Math.hypot(e.clientX-motionDrag.x,e.clientY-motionDrag.y)<2) return;
        editVector(e,motionDrag);
      });
      grip.addEventListener("pointerup",e=>finishVector(e,true));
      for (const type of ["pointercancel","lostpointercapture"])
        grip.addEventListener(type,e=>finishVector(e,false));
      grip.addEventListener("keydown",e=>{
        if (e.key==="Escape" && motionDrag) {
          e.preventDefault(); e.stopPropagation();
          finishVector({pointerId:motionDrag.id},false);
          return;
        }
        const dir={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
        if (!dir || motionDrag || !sideMotionRuns(motions[active])) return;
        e.preventDefault(); e.stopPropagation();
        const old=motions[active], [x,y]=positions[active];
        const next=grip===stepGrip ? {...old,step:between(old.step+dir[0]-dir[1],1,motionLimit)}
          : {...old,x:old.x+dir[0],y:old.y+dir[1]};
        if (Math.max(Math.abs(next.x),Math.abs(next.y),Math.abs(x+next.x),Math.abs(y+next.y))>motionLimit) return;
        remember(); setMotion(next);
      });
    }
    if (sides) stepGrip.addEventListener("wheel",e=>{
      e.preventDefault(); e.stopPropagation();
      const m=motions[active];
      if (!sideMotionRuns(m) || motionDrag || !e.deltaY) return;
      const step=between(m.step-Math.sign(e.deltaY),1,motionLimit);
      if (step!==m.step) {remember();setMotion({...m,step});}
    },{passive:false});

    function capture(points = positions) {
      return points?.map((p,i) => cuts ? [p[0],p[1],orientation[i],cuts[i%20]]
        : orientation[i] || inverted[i] ? [p[0],p[1],orientation[i] | (inverted[i]<<3)] : p.slice(0,2)) ?? null;
    }
    function load(value) {
      cuts = sides && value?.length===40 ? value.slice(0,20).map(p=>p[3]) : null;
      positions = value?.map(point => point.slice(0,2)) ?? null;
      orientation.forEach((_,i) => {
        const state=value?.[i]?.[2] ?? 0;
        orientation[i]=state&7;
        inverted[i]=multiple ? (state&8)>>3 : 0;
      });
    }
    // Positions and reflections are local to their own sampling lattice.
    // A depth switch must never turn a 2×2 layout into a partial 8×8 one.
    const levels = new Map();
    function setPhaseCount(count,value) {
      let view;
      if (positions && positions.length !== count) {
        levels.set(positions.length,{points:capture(),links,showLinks,active,
          view:snapshot && {width:snapshot.width,height:snapshot.height,ratio:snapshot.ratio,cellSize:snapshot.cellSize,
            camera:camera.slice(),lastWidth,lastHeight,pixelsPerCell,overview}});
        const saved=levels.get(count);
        load(saved?.points);
        view=saved?.view;
        links=saved?.links ?? 0;
        showLinks=saved?.showLinks ?? false;
        active=saved?.active ?? 0;
        undo.length=redo.length=0;
        muted.fill(0);
      }
      const tree=value.treeMask;
      if (tree && !value.waveTree && positions && !compactTree && oldTreeLayout(positions,value.width,value.height)) compactTree=true;
      root.toggleAttribute("data-phase-tree",!!tree);
      root.toggleAttribute("data-wave-tree",!!value.waveTree);
      grid.title=value.waveTree ? "Разложить фазы по углам с зазором в 1 пиксель" : tree ? "Собрать видимые фазы от центра · зазор около 2 пикселей" : "Отцепить и разложить фазы сеткой";
      grid.setAttribute("aria-label",grid.title);
      const factor=Math.sqrt(count), choices=[];
      for (const [i,handle] of handles.entries()) {
        const tile=value.tiles[i];
        handle.hidden=i>=count || !!(tree && !(tree&tile.factor));
        if (handle.hidden) continue;
        let label="("+(i%factor)+", "+Math.floor(i/factor)+")", short=count===4 ? label : "#"+(i+1);
        if (tree) {
          const {dx,dy,factor:f}=tile, parts=[];
          for (let s=1;s<f;s*=2) parts.push(1+Number(!!(dx&s))+2*Number(!!(dy&s)));
          short=parts.join("·") || "Ориг";
          label=parts.length ? "Фаза "+short+" · "+(tile.id+1)+" из "+f*f : "Оригинал";
          handle.dataset.phaseLevel=f;
          handle.dataset.phasePath=parts.join("");
        } else {
          delete handle.dataset.phaseLevel;
          delete handle.dataset.phasePath;
        }
        coordinates[i]=label;
        handle.setAttribute("aria-label",tree ? label : "Переместить фазу №"+(i+1)+" · "+label);
        choices.push(new Option(tree ? short : "#"+(i+1)+" · "+label,i));
      }
      // The link inspector encodes the six pairs of the four-phase layout.
      linkButton.hidden=count!==4;
      inspector.hidden=count!==4 || !showLinks;
      layers.hidden=count!==4;
      phaseNumber.hidden=count===4;
      phaseNumber.replaceChildren(...choices);
      if (active>=count || handles[active].hidden) active=Number(choices[0].value);
      select(active);
      return view;
    }
    function refreshSlots() {
      const visible=snapshot.counts.flatMap((length,age)=>Array.from({length},(_,i)=>4*age+i));
      snapshot.indices=cuts ? visible.concat(visible.map(i=>i+20)) : visible;
      for (let i=0;i<handles.length;i++) handles[i].hidden=!snapshot.indices.includes(i);
      if (picked.size) {
        markPicked([...picked].filter(i=>snapshot.indices.includes(i)));
        if (picked.size && !picked.has(active)) select(picked.values().next().value);
      }
      if (!snapshot.indices.includes(active)) select(snapshot.indices.includes(active%20) ? active%20 : (visible[0] ?? 0));
    }
    function toggleSplit() {
      if (!snapshot?.count || !positions || drag || sourceDrag || motionDrag) return;
      remember();
      markPicked([]);
      if (cuts) {
        positions=positions.slice(0,20);
        motions=motions.map((m,i)=>i<20 ? m : null);
        cuts=null;
      } else {
        // Reserve the same slot numbers when changing the frame window later.
        const counts=Array(5).fill(snapshot.count);
        ensurePrevious(counts);
        cuts=orientation.slice(0,20).map(f=>(f&4 ? 2 : 1)*(f&1 ? -1 : 1));
        positions=positions.concat(positions.map(p=>p.slice()));
        orientation.copyWithin(20,0,20);
        muted.copyWithin(20,0,20);
        motions=motions.slice(0,20).concat(motions.slice(0,20));
        links=0;
        showLinks=false;
      }
      refreshSlots();
      commit();
    }
    // Expand only missing frames. Switching between modes never loses a
    // hand-built pair or replaces a saved third group.
    function ensurePrevious(counts=snapshot.counts) {
      if (!snapshot.count) return;
      for (let start=positions.length; start<counts.length*4; start+=4) {
        if (!counts.slice(start/4).some(Boolean)) break;
        const points=shownPositions(), current=points.slice(0,snapshot.count);
        // Previously allocated slots can be hidden when seeking backwards.
        // Keep their space reserved even if the first visible group is later.
        const used=points.map((_,i)=>i).filter(i=>i<start && i%4<snapshot.count);
        // Put the third group on the right, then start a second row.
        // Do not recenter the first group as the window fills.
        const left=Math.min(...used.map(i=>points[i][0]));
        const right=Math.max(...current.map(([x],i)=>x+tileSize(i)[0]));
        let dx=left-right, dy=0;
        if (start===8) dx=Math.max(...used.map(i=>points[i][0]+tileSize(i)[0]))+12-Math.min(...current.map(p=>p[0]));
        if (start>=12) {
          const upper=used.filter(i=>i<12), lower=used.filter(i=>i>=12);
          const bottom=Math.max(...upper.map(i=>points[i][1]+tileSize(i)[1]));
          dy=bottom+12-Math.min(...current.map(p=>p[1]));
          dx=lower.length ? Math.min(...lower.map(i=>points[i][0]))-right-12 : 0;
        }
        positions=positions.concat(positions.slice(0,4).map(([x,y])=>[
          between(x+dx,-motionLimit,motionLimit),between(y+dy,-motionLimit,motionLimit)]));
        orientation.copyWithin(start,0,4);
        muted.copyWithin(start,0,4);
        motions=motions.map((m,i)=>i>=start && i<start+4 ? motions[i-start] : m);
      }
    }
    let auto=false, lastFit=null, autoCenter=null;
    function disableAuto() {
      if (!auto) return;
      auto=false;
      lastFit=autoCenter=null;
      options.onAuto?.(false,"");
    }
    function applyAuto() {
      if (!auto || !snapshot || !positions || drag || motionDrag || sourceDrag) return;
      const {at,indices,width,height,counts,ready,showTiles}=snapshot;
      // A multi-frame fit is explicit. Never reshuffle retained passes, even
      // when a seek temporarily hides their side history.
      if (counts.length>1 && lastFit!==null) {
        if (lastFit!==[at,width,height,...counts].join("/")) disableAuto();
        return;
      }
      if (!ready || !showTiles || !indices.length) {
        options.onAuto?.(true,"Жду кадр");
        lastFit=null;
        return;
      }
      const key=[at,width,height,...counts].join("/");
      if (lastFit===key) return;
      lastFit=key;
      const result=cuts ? fitTriangles(snapshot,cuts) : fitSideBits(snapshot);
      if (!result) {
        options.onAuto?.(true,"Нет стыков");
        return;
      }
      const {layout,matched,total}=result;
      const center = points => [0,1].map(axis => Math.round((Math.min(...points.map(p=>p[axis]))+
        Math.max(...points.map(p=>p[axis])))/2));
      autoCenter ??= center(indices.map(i=>positionAt(i)));
      const origin=center(layout.map(p=>[p.x,p.y]));
      for (const {slot,x,y,flip} of layout) {
        orientation[slot]=flip;
        muted[slot]=0;
        positions[slot]=baseAt(slot,[x+autoCenter[0]-origin[0],y+autoCenter[1]-origin[1]]);
      }
      links=0;
      select(active);
      options.onAuto?.(true,matched+" / "+total);
    }
    function toggleAuto() {
      if (auto) disableAuto();
      else {
        if (!sides || !positions || !snapshot || drag || sourceDrag || motionDrag) return;
        remember();
        auto=true;
        applyAuto();
        centre();
      }
      commit();
    }
    function remember(before = capture(), source = sourcePosition) {
      disableAuto();
      resetFit();
      if (undo.length >= 80) undo.shift();
      undo.push({positions:before, source, motions, links, muted:muted.slice(), compactTree});
      if (snapshot?.treeMask) compactTree=false;
      redo.length = 0;
    }
    function commit() {
      select(active);
      render();
      change();
    }
    function travel(from,to) {
      if (!from.length || !snapshot) return;
      disableAuto();
      resetFit();
      to.push({positions:capture(), source:sourcePosition, motions, links, muted:muted.slice(),compactTree});
      const previous = from.pop();
      if (previous.blend) {
        to[to.length-1].blend=snapshot.mode;
        to[to.length-1].fitNote=previous.fitNote;
        options.setBlend(snapshot.mode=previous.blend);
      }
      compactTree=previous.compactTree;
      load(previous.positions);
      muted.set(previous.muted);
      sourcePosition = previous.source;
      motions = previous.motions;
      links = previous.links;
      if (sides) { refreshSlots(); ensurePrevious(); }
      motionControls?.sync?.(motions[active] ?? defaultMotion);
      if (!picked.size && !previous.blend) centre();
      commit();
      if (previous.fitNote && from===redo) fitStatus.textContent=previous.fitNote;
    }
    function diamondBox(i,p) {
      if (!snapshot.treeMask || snapshot.waveTree) return tileBox(i,p);
      const {centers,radii}=snapshot.envelope??=treeEnvelope();
      const [cx,cy]=orientation[i]&4 ? [centers[i][1],centers[i][0]] : centers[i];
      const r=radii[Math.log2(snapshot.tiles[i].factor)];
      const x=p[0]+cx+.5,y=p[1]+cy+.5;
      return [x-r,y-r,x+r,y+r];
    }
    function fitPhases(recenter) {
      const w = viewport.clientWidth, h = viewport.clientHeight;
      if (!w || !h) return;
      const {ratio,cellSize} = snapshot;
      const bounds=layoutBounds(positions);
      if (!bounds) return;
      const {left,right,top,bottom}=bounds;
      const pad = Math.min(margin, w / 6, h / 6);
      const sidePad=snapshot.treeMask ? Math.max(pad,Math.min(60,w/8)) : pad;
      const bar = parseFloat(root.closest("#romb-board")?.style.getPropertyValue("--romb-bottom-space")) || 42;
      const bottomPad = Math.max(pad, Math.min(h / 4, bar + 6));
      // Isolated puzzle halves use a small part of the source tile.
      const puzzle=snapshot.tipView==="puzzle";
      const available = Math.min(puzzle ? Infinity : cellSize, snapshot.maxPixelScale ?? Infinity,
        (w - 2 * sidePad) * ratio / (right - left), (h - pad - bottomPad) * ratio / (bottom - top));
      const fit=puzzle && available>=1 ? Math.floor(available) : available;
      // Keep the pointer scale stable during a gesture. On release move only
      // the edges that would hide a phase, including its coordinate label.
      if (snapshot.phaseZoom && !fitRequested) {
        if (!recenter) return;
        pixelsPerCell=1;
      } else pixelsPerCell = Math.max(phaseMinimum(),recenter ? fit : Math.min(pixelsPerCell, fit));
      const cellsPerPx = ratio / pixelsPerCell;
      function place(axis, low, high, end) {
        const min = high - end * cellsPerPx, max = low - (axis ? pad : sidePad) * cellsPerPx;
        camera[axis] = recenter ? (min + max) / 2 : Math.max(min, Math.min(camera[axis], max));
      }
      place(0, left, right, w - sidePad);
      place(1, top, bottom, h - bottomPad);
    }
    function sideAreas(points=shownPositions(undefined,true)) {
      const {indices,source} = snapshot;
      const areas = indices.map(i => tileBox(i,points[i]));
      if (source && sourcePosition) {
        const [x,y] = sourcePosition;
        areas.push([x,y,x+source.width,y+source.height]);
      }
      return areas;
    }
    function stackPoint({i,pair},points) {
      const [x,y]=points[i];
      const distance=points[0][1]-points[2][1];
      const spacing=distance===511 ? 511 : 512;
      return [x,y+2*pair*spacing];
    }
    function phaseBoxes(points,box) {
      const boxes=snapshot.indices.map(i=>box(i,points[i]));
      for (const item of snapshot.stackExtra ?? []) {
        if (!handles[item.i].hidden) boxes.push(box(item.i,stackPoint(item,points)));
      }
      return boxes;
    }
    function layoutBounds(points) {
      const areas=snapshot.fixedBoxes ?? (sides ? sideAreas(points) : phaseBoxes(points,diamondBox));
      if (!areas.length) return null;
      return {
        left:Math.min(...areas.map(area=>area[0])), right:Math.max(...areas.map(area=>area[2])),
        top:Math.min(...areas.map(area=>area[1])), bottom:Math.max(...areas.map(area=>area[3]))
      };
    }
    function centerReducedLayout(bounds) {
      if (!bounds || pixelsPerCell>=1 || !(sides || snapshot.phaseZoom) || drag || sourceDrag || motionDrag) return;
      // Match the fixed crosshair above the transport. Never move the tiles
      // themselves or change the scale chosen with the wheel.
      const limits=sideLimits();
      if (!limits) return;
      const wide=viewport.clientWidth*snapshot.ratio/pixelsPerCell;
      const [first,last]=limits;
      if (bounds.right-bounds.left>wide || bounds.bottom-bounds.top>last-first) return;
      camera[0]=(bounds.left+bounds.right-wide)/2;
      camera[1]=(bounds.top+bounds.bottom-first-last)/2;
    }
    function sideLimits() {
      const box = viewport.getBoundingClientRect();
      const board = root.closest("#romb-board");
      const footer = parseFloat(board?.style.getPropertyValue("--romb-bottom-space")) || 42;
      const top = Math.max(0, -box.top);
      const bottom = Math.min(viewport.clientHeight, innerHeight - footer - box.top);
      if (bottom <= top) return null;
      const unit = snapshot.ratio / pixelsPerCell;
      return [top * unit, bottom * unit];
    }
    function between(value, a, b) {
      return Math.max(Math.min(a,b), Math.min(value,Math.max(a,b)));
    }
    function sideWindow() {
      const unit = snapshot.ratio / pixelsPerCell;
      return sideLimits() ?? [0,viewport.clientHeight*unit];
    }
    function sideAxisCenter() {
      const unit = snapshot.ratio / pixelsPerCell, [top,bottom]=sideWindow();
      const offsetX = snapshot.width / 2, offsetY = snapshot.height / 2;
      // Choose the closest cell to the fixed crosshair, independently of the layout.
      return [Math.round(camera[0] + viewport.clientWidth * unit / 2 - offsetX) + offsetX,
        Math.round(camera[1] + (top+bottom)/2 - offsetY) + offsetY];
    }
    // Work in cells, so zoom and device pixel ratio affect only the capture distance.
    function placeSide(raw,index,free,vectorOrigin=null) {
      const {width,height,indices,ratio}=snapshot, shape=tileShape(index);
      const center=tileSize(index).map(n=>n/2), tolerance=Math.min(9*ratio/pixelsPerCell,Math.max(1,width/6));
      const result={point:raw.map(Math.round),lines:[],vertexLinks:[],match:null,mark:null};
      if (!magnet || free) return result;
      const mids=sideMids(index);
      let landmark;
      function alignMids(i,p) {
        for (const a of mids) for (const b of sideMids(i)) {
          if (!a || !b) continue;
          const mark=[p[0]+b[0],p[1]+b[1]];
          const point=[mark[0]-a[0],mark[1]-a[1]];
          const d=Math.hypot(point[0]-raw[0],point[1]-raw[1]);
          if (d<=tolerance && d<(landmark?.d ?? Infinity))
            landmark={point,d,index:i,mark,label:"середина к середине грани"};
        }
      }
      if (cuts) {
        const targets = indices.filter(i=>i!==index && !drag?.group.has(i))
          .map(i=>({...geometry(tileShape(i),positionAt(i),sideMids(i)),index:i}));
        targets.push({axes:sideAxisCenter(),index:-1,anchors:[],edges:[]});
        let joint;
        const box=tileBox(index,raw), moving=sideOutline(index);
        for (const {index:i} of targets) {
          if (i<0) continue;
          const p=positionAt(i), other=tileBox(i,p);
          if (box[2]+tolerance<other[0] || box[0]-tolerance>other[2] ||
              box[3]+tolerance<other[1] || box[1]-tolerance>other[3]) continue;
          alignMids(i,p);
          const touch=phaseContact(moving,sideOutline(i),p,raw,joint?.distance ?? tolerance);
          if (touch && (!joint || touch.distance<joint.distance)) joint={...touch,index:i};
        }
        if (landmark && (!joint || landmark.d<joint.distance)) {
          result.point=landmark.point;
          result.match={index:landmark.index,label:landmark.label};
          result.mark=landmark.mark;
          return result;
        }
        if (joint) {
          result.point=joint.point;
          result.match={index:joint.index,label:"стык треугольников"};
          return result;
        }
        result.point=snap(shape,raw,targets,tolerance,true,mids);
        result.match=sideSnapMatch(shape,result.point,targets,mids);
        result.mark=result.match?.mark;
        return result;
      }
      const targets=[], axes=[null,null], edges = sideEdges(shape);
      let contact,slant,edgeSnap;
      function align(p,id,tips) {
        for (let k=0;k<2;k++) {
          const span=k ? height : width;
          for (const offset of tips ? [0,Math.floor(span/2),-Math.floor(span/2)] : [0]) {
            const d=p[k]-offset-raw[k];
            if (Math.abs(d)>tolerance || (axes[k] && Math.abs(d)>=Math.abs(axes[k].d))) continue;
            axes[k]={d,id,line:p[k]+center[k],offset};
          }
        }
      }
      function alignVertices(position, targetIndex) {
        for (const source of shape) for (const [x, y] of tileShape(targetIndex)) {
          const target = [position[0] + x, position[1] + y];
          for (let axis = 0; axis < 2; axis++) {
            const aligned = target[axis] - source[axis];
            // A translation must land on the bit lattice and join the actual vertices.
            if (!Number.isInteger(aligned)) continue;
            const d = aligned - raw[axis], distance = Math.abs(d);
            const current = axes[axis], currentDistance = current ? Math.abs(current.d) : Infinity;
            const along = Math.abs(target[1-axis] - source[1-axis] - raw[1-axis]);
            if (distance > tolerance || distance > currentDistance ||
                (distance === currentDistance && along >= (current?.vertexLink?.along ?? Infinity))) continue;
            axes[axis] = {d, id:targetIndex, vertexLink:{axis, source, target, along}};
          }
        }
      }
      function alignEdges(position, targetIndex) {
        const targetEdges=sideEdges(tileShape(targetIndex));
        for (const moving of edges) for (const fixed of targetEdges) {
          const [dx,dy] = fixed.step;
          if (moving.step[1] !== dy || moving.step[0] !== dx) continue;
          // Parallel edges of identical rhombs share an integer X shift.
          const start = [position[0]+(fixed.offset-moving.offset)/dy,position[1]];
          if (!Number.isInteger(start[0])) continue;
          const along = Math.round(((raw[0]-start[0])*dx+(raw[1]-start[1])*dy)/(dx*dx+dy*dy));
          const point = [start[0]+along*dx,start[1]+along*dy];
          const distance = Math.hypot(point[0]-raw[0],point[1]-raw[1]);
          if (distance > tolerance || distance >= (edgeSnap?.distance ?? Infinity)) continue;
          edgeSnap = {point,distance,index:targetIndex,moving,fixed,position};
        }
      }
      function alignMotion(origin, dx, dy, label) {
        const length = Math.hypot(dx,dy), ux = dx/length, uy = dy/length;
        const normal = (raw[0]-origin[0])*uy-(raw[1]-origin[1])*ux;
        const d = Math.abs(normal);
        if (d <= tolerance && d < (slant?.d ?? Infinity)) {
          const point = [Math.round(raw[0]-normal*uy),Math.round(raw[1]+normal*ux)];
          slant = {d,point,origin,u:[ux,uy],label};
        }
      }
      if (vectorOrigin) {
        align(vectorOrigin,index,false);
        for (const {step:[dx,dy]} of edges.slice(0,2))
          alignMotion(vectorOrigin,dx,dy,"ход вдоль грани");
      }
      const fieldCenter=sideAxisCenter();
      align(fieldCenter.map((v,k)=>v-center[k]),-1,true);
      const tips=[[0,0],[0,-Math.floor(height/2)],[Math.floor(width/2),0],[0,Math.floor(height/2)],[-Math.floor(width/2),0]];
      function attract(p,id,marks) {
        for (const [j,mark] of marks.entries()) for (const offset of tips) {
          const point=p.map((v,k)=>v+mark[k]-offset[k]);
          const d=Math.hypot(point[0]-raw[0],point[1]-raw[1]);
          if (d>tolerance || (landmark && d>=landmark.d)) continue;
          landmark={point,d,index:id,tip:j>=5,mark:p.map((v,k)=>v+center[k]+mark[k]),
            label:j===0 ? "центр" : j<5 ? "середина полуоси" : "вершина"};
        }
      }
      const mx=Math.round(viewport.clientWidth*ratio/pixelsPerCell/4);
      const [top,bottom]=sideWindow(), my=Math.round((bottom-top)/4);
      attract(fieldCenter.map((v,k)=>v-center[k]),-1,[[0,0],[mx,0],[-mx,0],[0,my],[0,-my]]);
      const marks=[[0,0],...tips.slice(1).map(t=>t.map(n=>Math.sign(n)*Math.round(Math.abs(n)/2))),...tips.slice(1)];
      for (const i of indices) {
        if (i===index || drag?.group.has(i)) continue;
        const p=positionAt(i);
        targets.push({...geometry(tileShape(i),p,sideMids(i)),index:i});
        alignMids(i,p);
        align(p,i,true);
        alignVertices(p,i);
        alignEdges(p,i);
        attract(p,i,marks);
        // Nearest lattice point on the outside of the other diamond.
        const dx=raw[0]-p[0],dy=raw[1]-p[1];
        const extraX=tileSize(dx<0?index:i)[0]-width,extraY=tileSize(dy<0?index:i)[1]-width;
        const along=between(Math.round((Math.abs(dx)-extraX-Math.abs(dy)+extraY+width)/2),0,width);
        const x=along===0 ? Math.min(extraX,Math.round(Math.abs(dx))) : extraX+along;
        const y=along===width ? Math.min(extraY,Math.round(Math.abs(dy))) : extraY+width-along;
        const point=[p[0]+(dx<0?-x:x),p[1]+(dy<0?-y:y)];
        const d=Math.hypot(point[0]-raw[0],point[1]-raw[1]);
        if (d<=tolerance && (!contact || d<contact.d)) contact={d,point,index:i,origin:p};
      }
      targets.push({axes:fieldCenter,index:-1,edges:[],anchors:[]});
      const motion=motions[index];
      if (!vectorOrigin && sideMotionRuns(motion) && motion.x && motion.y) {
        const base = positions[index];
        alignMotion(base,motion.x,motion.y,"ось хода");
        alignMotion(base,-motion.y,motion.x,"ось хода");
      }
      const axisPoint=raw.map((v,k)=>Math.round(v+(axes[k]?.d??0)));
      if (edgeSnap && edgeSnap.distance < Math.min(contact?.d ?? Infinity, landmark?.d ?? Infinity,
          slant?.d ?? Infinity) &&
          axes.every(axis=>!axis || edgeSnap.distance < Math.abs(axis.d))) {
        result.point = edgeSnap.point;
        result.match = {index:edgeSnap.index,label:"общая линия граней"};
      } else if (landmark && (!contact || (landmark.d<contact.d && !landmark.tip))) {
        result.point=landmark.point;
        result.mark=landmark.mark;
        result.match={index:landmark.index,label:landmark.label};
      } else if (contact) {
        // Keep a common axis when the nearest contact is at a tip.
        for (let k=0;k<2;k++) if (axes[k]) {
          const other=1-k, p=contact.origin, delta=Math.abs(axisPoint[k]-p[k]);
          if (delta>(k?height:width)) continue;
          const q=axisPoint.slice();
          q[other]=p[other]+(raw[other]<p[other]?-1:1)*Math.min(other?height:width,height-delta);
          if (sideGap(p,q,width,height,orientation[contact.index],orientation[index])===0 && Math.hypot(q[0]-raw[0],q[1]-raw[1])<=tolerance) {
            contact.point=q; break;
          }
        }
        result.point=contact.point;
        result.match={index:contact.index,label:"стык"};
      } else if (slant && axes.every(a=>!a || slant.d<Math.abs(a.d))) {
        result.point=slant.point;
        result.lines.push({p:slant.origin.map((v,k)=>v+center[k]),u:slant.u});
        result.match={index,label:slant.label};
      } else if (axes.some(Boolean)) result.point=axisPoint;
      else result.point=snap(shape,raw,targets,tolerance,true,mids);
      for (let k=0;k<2;k++) {
        const axis=axes[k];
        if (!axis || result.point[k]!==axisPoint[k]) continue;
        if (axis.vertexLink) {
          result.vertexLinks.push(axis.vertexLink);
          result.match??={index:axis.id,label:k ? "вершины по горизонтали" : "вершины по вертикали"};
        } else {
          result.lines.push({p:k ? [0,axis.line] : [axis.line,0],u:k ? [1,0] : [0,1]});
          result.match??={index:axis.id,label:k ? "горизонталь" : "вертикаль"};
        }
      }
      if (edgeSnap && sideEdgeAxis(edgeSnap.moving,result.point) === sideEdgeAxis(edgeSnap.fixed,edgeSnap.position))
        result.edgeLink = edgeSnap;
      result.match??=sideSnapMatch(shape,result.point,targets,mids);
      return result;
    }

    function phaseShapes() {
      const {tiles,width,height}=snapshot;
      const cache=snapshot.shapes??=[];
      return tiles.map((tile,i)=>{
        if (cache[i]?.flip!==orientation[i]) cache[i]=phaseShape(tile,...tileSize(i),orientation[i]);
        return cache[i];
      });
    }
    function phaseFieldCenter() {
      const zoom=pixelsPerCell/snapshot.ratio;
      return [viewport.clientWidth,viewport.clientHeight].map((size,k)=>
        (Math.round(camera[k]*pixelsPerCell)/snapshot.ratio+size/2)/zoom);
    }
    function placePhase(raw,index,free,all) {
      const result={point:raw.map(Math.round),lines:[],mark:null};
      if (!magnet || free) return result;
      if (snapshot.waveTree) {
        // A rectangular phase can have an entirely empty edge. Snap the
        // rectangle, not the first nonempty bit, and leave one cell clear.
        if (all) return result;
        const box=tileBox(index,result.point);
        const nearest=[Infinity,Infinity];
        const tolerance=Math.min(4,Math.floor(5*snapshot.ratio/pixelsPerCell));
        for (const i of snapshot.indices) {
          if (drag.group.has(i)) continue;
          const other=tileBox(i,positions[i]);
          for (const k of [0,1]) {
            const j=1-k;
            if (box[j]>other[j+2]+1 || other[j]>box[j+2]+1) continue;
            for (const d of [other[k]-1-box[k+2],other[k+2]+1-box[k]]) {
              if (Math.abs(d)<=tolerance && Math.abs(d)<Math.abs(nearest[k])) nearest[k]=d;
            }
          }
        }
        for (const k of [0,1]) if (Number.isFinite(nearest[k])) result.point[k]+=nearest[k];
        return result;
      }
      const shapes=phaseShapes(), moving=shapes[index], axes=[null,null], targets=[], triangleTargets=[];
      const zoom=pixelsPerCell/snapshot.ratio;
      const tolerance=Math.min(9/zoom,Math.max(1,Math.min(snapshot.width,snapshot.height)/6));
      let landmark, contact;
      function attract(center,marks) {
        for (const tip of moving.tips) {
          for (const k of [0,1]) {
            const delta=center[k]-raw[k]-tip[k], distance=Math.abs(delta);
            if (distance<=tolerance && (!axes[k] || distance<axes[k].distance))
              axes[k]={distance,value:Math.round(center[k]-tip[k]),line:center[k]};
          }
          for (const mark of marks) {
            const point=mark.map((v,k)=>v-tip[k]);
            const distance=Math.hypot(point[0]-raw[0],point[1]-raw[1]);
            if (distance<=tolerance && (!landmark || distance<landmark.distance))
              landmark={distance,point:point.map(Math.round),mark};
          }
        }
      }
      const center=phaseFieldCenter(), mx=viewport.clientWidth/(4*zoom), my=viewport.clientHeight/(4*zoom);
      attract(center,[center,...[[mx,0],[-mx,0],[0,my],[0,-my]].map(d=>d.map((v,k)=>center[k]+v))]);
      for (let i=0;i<shapes.length && !all && !moving.empty;i++) {
        if (handles[i].hidden || drag.group.has(i) || shapes[i].empty) continue;
        const shape=shapes[i], p=positions[i], target=geometry(shape.polygon,p);
        targets.push(target);
        if (drag) triangleTargets.push(triangleTarget(i,p,shape));
        const marks=shape.tips.map(tip=>tip.map((v,k)=>p[k]+(v+shape.axes[k])/2));
        attract(target.axes,marks);
        const hit=phaseContact(moving,shape,p,raw,tolerance);
        if (hit && (!contact || hit.distance<contact.distance)) contact={...hit,i};
      }
      const aligned=raw.map((v,k)=>axes[k]?.value??Math.round(v));
      const triangle = triangleSnap(moving.bitTips, raw, triangleTargets, tolerance);
      if (triangle && triangle.distance <= Math.min(contact?.distance ?? Infinity, landmark?.distance ?? Infinity)) {
        result.point = triangle.point;
        result.mark = triangle.mark;
      } else if (landmark && (!contact || landmark.distance<contact.distance)) {
        result.point=landmark.point;
        result.mark=landmark.mark;
      } else if (contact) {
        const {i}=contact;
        const joint=phaseContact(moving,shapes[i],positions[i],aligned,tolerance);
        const fits=joint && Math.hypot(joint.point[0]-raw[0],joint.point[1]-raw[1])<=tolerance &&
          axes.some((axis,k)=>axis && joint.point[k]===axis.value);
        result.point=fits ? joint.point : contact.point;
      } else if (axes.some(Boolean)) result.point=aligned;
      else if (targets.length) result.point=snap(moving.polygon,raw,targets,tolerance,true);
      for (const [k,axis] of axes.entries()) if (axis && result.point[k]===axis.value) {
        result.lines.push({p:k ? [0,axis.line] : [axis.line,0],u:k ? [1,0] : [0,1]});
      }
      return result;
    }

    function keepMotionInView(index) {
      const [left,top] = positionAt(index);
      const {ratio} = snapshot, [width,height]=tileSize(index);
      const [first,last] = sideLimits() ?? [0, viewport.clientHeight * ratio / pixelsPerCell];
      const visibleWidth = viewport.clientWidth * ratio / pixelsPerCell;
      if (left + width <= camera[0] || left >= camera[0] + visibleWidth)
        camera[0] = left + (width - visibleWidth) / 2;
      if (top + height <= camera[1] + first || top >= camera[1] + last)
        camera[1] = top + (height - first - last) / 2;
    }
    function limitSideCamera() {
      const limits = sideLimits(), areas = sideAreas();
      if (!limits || !areas.length) return;
      const top = Math.min(...areas.map(area => area[1]));
      const bottom = Math.max(...areas.map(area => area[3]));
      // Keep a sliver of the scene reachable, without fitting all figures
      // back inside the viewport after a drag.
      const inset=Math.min((limits[1]-limits[0])/4,24*snapshot.ratio/pixelsPerCell,(bottom-top)/2);
      camera[1] = between(camera[1],top+inset-limits[1],bottom-inset-limits[0]);
    }
    function wheelZone(clientX, clientY) {
      if (!sides || !snapshot || !positions) return "";
      const rect = viewport.getBoundingClientRect(), areas = sideAreas();
      if (!areas.length) return "";
      const zoom = pixelsPerCell / snapshot.ratio;
      const left = Math.min(...areas.map(area => area[0]));
      const right = Math.max(...areas.map(area => area[2]));
      const x = camera[0] + (clientX-rect.left)/zoom;
      const y = camera[1] + (clientY-rect.top)/zoom;
      const zone = x < left ? "left" : x >= right ? "right" :
        areas.some(([l,t,r,b]) => x >= l && x < r && y >= t && y < b) ? "inside" : "";
      viewport.style.setProperty("--romb-side-left-band", Math.max(0, Math.min(rect.width,(left-camera[0])*zoom)) + "px");
      viewport.style.setProperty("--romb-side-right-band", Math.max(0, Math.min(rect.width,rect.width-(right-camera[0])*zoom)) + "px");
      if (zone === "left" || zone === "right") viewport.dataset.scrollSide = zone;
      else delete viewport.dataset.scrollSide;
      return zone;
    }
    function centre() {
      if (!snapshot || !positions) return;
      if (!sides) {
        overview = true;
        fitPhases(true);
        schedule();
        return;
      }
      const {width,height,ratio,cellSize} = snapshot;
      const points = shownPositions();
      for (const [axis,size] of [viewport.clientWidth, viewport.clientHeight].entries()) {
        const values = snapshot.indices.map(i => tileBox(i,points[i])[axis]);
        const ends = snapshot.indices.map(i => tileBox(i,points[i])[axis+2]);
        if (snapshot.source && sourcePosition) {
          values.push(sourcePosition[axis]);
          ends.push(sourcePosition[axis] + (axis ? snapshot.source.height : snapshot.source.width));
        }
        if (values.length) camera[axis] = Math.round((Math.min(...values)+Math.max(...ends)-size*ratio/cellSize)/2);
      }
      schedule();
    }
    function resetFit() {
      if (!fieldFit) return;
      if (fitTask) fieldFit.cancel(fitTask);
      fitTask=null;
      fitStatus.textContent="";
      syncFit();
    }
    function syncFit() {
      if (!fieldFit) return;
      const visible=!!snapshot?.treeMask && !snapshot.waveTree;
      const folded=snapshot?.stack?.fold;
      for (const b of fitButtons) {
        b.hidden=!visible || !!snapshot.serp || !!snapshot.tipView || !!folded;
        b.disabled=!!fitTask || !visible || snapshot.windowed || snapshot.indices.length<2;
      }
      fitStatus.hidden=!visible;
      fitView.hidden=!visible;
      if (seamButton) {
        for (const {button,dir} of stackButtons) {
          const operation=dir==="xor" || dir==="and";
          button.hidden=!visible || !snapshot.stackAvailable ||
            (dir==="rows" && (!snapshot.stack?.dir || !!folded)) ||
            (dir==="layout" && !!folded) || (operation && !folded && stackLayout()!=="axis");
          if (button.hidden) continue;
          button.disabled=!!fitTask;
          const label=button.firstElementChild;
          if (operation) {
            button.setAttribute("aria-pressed",String(folded===dir));
          } else if (dir==="layout") {
            label.textContent=({manual:"Ручная",axis:"По оси",join:"Стык 1↔4"})[stackLayout()] ?? "4 над 1";
          } else if (dir==="rows") label.textContent="Рядов "+snapshot.stack.rows;
          else {
            const target=Math.abs(snapshot.stackAt)+dir*snapshot.stackStep;
            const at=target<0 ? "—" : (snapshot.stackAt<0 ? -target : target);
            label.textContent=["Пред.","Тот же","След."][dir+1]+" "+at;
            button.setAttribute("aria-pressed",String((snapshot.stack?.dir ?? 0)===dir));
          }
        }
        if (!snapshot?.stack && fitStatus.dataset.stack) {
          delete fitStatus.dataset.stack;
          fitStatus.textContent="";
        }
        if (snapshot?.stack && !fitTask) {
          fitStatus.dataset.stack="1";
          fitStatus.textContent="Фазы "+snapshot.stackNumbers[0]+
            (folded ? " · ↑ "+folded.toUpperCase()+" " : " · низ ")+(snapshot.stackNumbers[1] ??
            (snapshot.stack.dir ? "за границей" : snapshot.stackNumbers[0]))+
            (snapshot.stackNumbers.length>2 ? " · "+snapshot.stackNumbers.slice(2).join(" · ") : "");
        }
        for (const [index,button] of serpButtons.entries()) {
          button.hidden=!visible;
          button.disabled=!visible || !!fitTask || snapshot.windowed || snapshot.width!==snapshot.height ||
            snapshot.width>2047 || (snapshot.width+1)%16!==0;
          button.setAttribute("aria-pressed",String(snapshot?.serp===index+1));
        }
        tipsButton.hidden=!visible || snapshot.width!==1023 || snapshot.height!==1023 || snapshot.windowed;
        tipsButton.disabled=!!fitTask;
        tipsButton.setAttribute("aria-pressed",String(!!snapshot?.tipView&&snapshot.tipView!=="blue"));
        if(blueButton){
          blueButton.hidden=tipsButton.hidden;
          blueButton.disabled=tipsButton.disabled;
          blueButton.setAttribute("aria-pressed",String(snapshot?.tipView==="blue"));
          for(const {mode,button} of copyButtons){
            button.hidden=blueButton.hidden;button.disabled=blueButton.disabled;
            button.setAttribute("aria-pressed",String(snapshot?.tipState?.copies===mode));
          }
        }
        for(const {button,key,title} of tipOptions){
          if(key==="diagram"){
            const hint=snapshot?.tipView==="blue" ? "Обвести треугольники на поле без заливки. Повторно — убрать контуры" : title;
            if(button.title!==hint){
              button.title=hint;
              button.setAttribute("aria-label",hint);
            }
          }
          button.hidden=tipsButton.hidden || (!["assembly","corners"].includes(snapshot?.tipView)&&
            !(key==="diagram"&&snapshot?.tipView==="blue"));
          button.disabled=!!fitTask;
          button.setAttribute("aria-pressed",String(!!snapshot?.tipState?.[key]));
        }
        layout.hidden=!!snapshot?.serp || !!snapshot?.tipView || !!folded;
        seamButton.hidden=!visible || !!snapshot.serp || !!folded || !(snapshot.treeMask&2);
        seamButton.disabled=!!fitTask || !!snapshot?.windowed;
      }
      if (visible && snapshot.windowed) fitStatus.textContent="Нужно полное поле";
    }
    function fitSeams() {
      if (!snapshot || !positions || fitTask || drag || pan || snapshot.windowed || snapshot.viewOnly) return;
      options.pause();
      const result=phaseMap.fit(snapshot,positions,orientation,tileSize);
      if (result.error) { fitStatus.textContent=result.error; return; }
      if (result.points.some(([x,y],j)=>positions[j+1][0]!==x || positions[j+1][1]!==y)) {
        remember();
        result.points.forEach((point,j)=>{ positions[j+1]=point; });
        phaseOverview();
        commit();
      }
      fitAt=snapshot.at;
      fitStatus.textContent="Уровень 4 · стык 4/4 · общих клеток "+result.count;
    }
    // Read the same cells as the renderer, including the user's existing
    // transpositions and reflections. Only translations are changed by fit.
    function fitVisible(grouped) {
      if (!snapshot || !positions || fitTask || drag || pan || snapshot.windowed) return;
      options.pause();
      const before=capture(), tiles=[];
      for (const id of snapshot.indices) {
        const {factor,pitch,freeCells}=snapshot.tiles[id], state=orientation[id];
        const [width,height]=tileSize(id);
        const cells=new Uint8Array(width*height);
        for (let y=0;y<height;y++) for (let x=0;x<width;x++) {
          const u=state&1 ? width-1-x : x, v=state&2 ? height-1-y : y;
          cells[y*width+x]=freeCells[state&4 ? u*pitch+v : v*pitch+u]&3;
        }
        if (!cells.some(Boolean)) continue;
        tiles.push({id,width,height,pitch:width,freeCells:cells,anchor:!tiles.length,group:grouped ? factor : 0});
      }
      if (tiles.length<2) {fitStatus.textContent="Нужны две непустые части";return;}
      const task=fitTask={};
      fitAt=snapshot.at;
      fitStatus.textContent="Сборка…";
      syncFit();
      fieldFit.start(task,tiles,({result,error})=>{
        if (task!==fitTask) return;
        fitTask=null;
        syncFit();
        if (!snapshot || root.hidden || drag || snapshot.viewOnly || snapshot.at!==fitAt ||
            JSON.stringify(before)!==JSON.stringify(capture())) {
          fitStatus.textContent="Раскладка изменилась";
          return;
        }
        if (!result) {fitStatus.textContent=error || "Нет битов";return;}
        const {places,zeros,ones,skips}=result;
        const anchor=places[0], [ax,ay]=positions[anchor.id];
        remember(before);
        undo[undo.length-1].blend=snapshot.mode;
        options.setBlend(snapshot.mode="and");
        links=0;
        for (const {id,x,y} of places) positions[id]=[ax+x-anchor.x,ay+y-anchor.y];
        commit();
        fitStatus.textContent="Частей "+places.length+" · общих "+(zeros+ones)+
          (skips ? " · без стыка "+skips : "")+" · AND";
        undo[undo.length-1].fitNote=fitStatus.textContent;
      });
    }
    function arrange(overlap) {
      if (!snapshot || !positions) return;
      remember();
      links = 0;
      if (overlap && snapshot.source) {
        const [x,y] = positionAt(active), {source} = snapshot, [width,height]=tileSize(active);
        const anchor = source.anchors[active % 4] ?? [source.width / 2, source.height / 2];
        sourcePosition = [Math.round(x + width / 2 - anchor[0]), Math.round(y + height / 2 - anchor[1])];
      }
      const target = sides ? positionAt(active) : positions[active];
      if (snapshot.treeMask && !overlap) { compactTree=true; orientation.fill(0); muted.fill(0); inverted.fill(0); }
      const points = initialLayout(snapshot);
      if (sides) {
        const span = Math.max(...points.map(([x],i) => x+tileSize(i)[0])) - Math.min(...points.map(([x]) => x));
        const rows = Math.max(...points.map(([x,y],i)=>y+tileSize(i)[1])) + 12;
        for (let age=1; age*4<Math.min(positions.length,20); age++)
          points.push(...points.slice(0,4).map(([x,y]) => [x-(age%3)*span,y+Math.floor(age/3)*rows]));
        if (cuts) points.push(...points.map(([x,y])=>[x+24,y]));
        positions = positions.map((p,i) => snapshot.indices.includes(i) ? baseAt(i, overlap ? target : points[i]) : p);
      } else positions = overlap ? positions.map(() => target.slice()) : points;
      centre();
      commit();
    }
    // In (x+y,x-y) coordinates the diagonals of each cell form the
    // sides of a square. Measure occupied cells, including zeros, never
    // the transparent padding of the source rectangle.
    // Upgrade only untouched layouts from 0.627–0.628. A hand-placed tile
    // or a rotation keeps the saved arrangement intact.
    function oldTreeLayout(points,width,height) {
      if (points.some(p=>p.length!==2)) return false;
      for(let i=0;i<85;i++) {
        const f=i<1 ? 1 : i<5 ? 2 : i<21 ? 4 : 8, id=i-(f*f-1)/3;
        for(const [axis,length] of [width,height].entries()) {
          const residue=axis ? Math.floor(id/f) : id%f;
          let start=0;
          for(let s=1;s<f;s*=2) {
            let offset=margin;
            for(let k=8;k>2*s;k/=2) offset=2*offset+Math.ceil(length/k);
            start+=(residue&s) ? Math.ceil(length/s)+offset : -Math.ceil(length/(s*2))-offset;
          }
          if(points[i][axis]!==start)return false;
        }
      }
      return true;
    }
    function treeEnvelope() {
      if (snapshot.layoutRadius) {
        // При разбиении нечётных сторон крайние остатки сдвинуты на полклетки.
        const centers=snapshot.tiles.map(t=>[(t.width-1)/2,(t.height-1)/2]);
        const radii=[1,2,4,8].map(f=>Math.ceil(snapshot.layoutRadius/f)+Number(f>1));
        return {centers,radii};
      }
      const radii=[0,0,0,0], centers=[];
      for (const t of snapshot.tiles) {
        const x0=(t.width-1)/2, y0=(t.height-1)/2;
        centers.push([x0,y0]);
        if (!(snapshot.treeMask&t.factor)) continue;
        let radius=0;
        for(let y=0;y<t.height;y++) {
          const start=y*t.pitch;
          let a=0,b=t.width-1;
          while(a<=b && !t.freeCells[start+a] && !t.words[start+a]) a++;
          if(a>b)continue;
          while(b>a && !t.freeCells[start+b] && !t.words[start+b]) b--;
          radius=Math.max(radius,Math.abs(y-y0)+Math.max(x0-a,b-x0)+1);
        }
        const level=Math.log2(t.factor);
        radii[level]=Math.max(radii[level],radius);
      }
      const r=Math.max(1,...radii.map((size,i)=>size*2**i));
      return {centers,radii:radii.map((size,i)=>size||Math.ceil(r/2**i))};
    }
    // Phase path bits are little-endian. Each corner contains the four
    // descendants of the previous level. Use real widths for odd sources.
    function waveTreeLayout() {
      const {tiles,width,height,treeMask}=snapshot, points=[[0,0]];
      const group=(f,x,y)=>{
        const n=f/2, base=(f*f-1)/3, at=(a,b)=>base+(y+2*b)*f+x+2*a;
        const rowHeights=Array.from({length:n},(_,b)=>tiles[at(0,b)].height);
        const h=rowHeights.reduce((s,v)=>s+v,0)+n-1;
        return {f,h,place(edge,top) {
          for (let b=0;b<n;b++) {
            let u=edge;
            for (let a=0;a<n;a++) {
              const i=at(a,b), w=tiles[i].width;
              points[i]=[x ? u : u-w,top];
              u+=(x ? 1 : -1)*(w+1);
            }
            top+=rowHeights[b]+1;
          }
        }};
      };
      for (const x of [0,1]) for (const y of [0,1]) {
        const groups=[2,4,8].map(f=>group(f,x,y));
        const visible=groups.filter(g=>treeMask&g.f);
        // Anchor each stack to a corner. If it exceeds half of the centre,
        // extend it outwards so opposite stacks never meet.
        const span=visible.reduce((s,g)=>s+g.h+1,-1);
        const split=Math.floor(height/2);
        let v=y ? Math.max(split+1,height-span) : Math.min(split,span);
        for (const g of [...visible.reverse(),...groups.filter(g=>!(treeMask&g.f))]) {
          g.place(x ? width+1 : -1,y ? v : v-g.h);
          v+=(y ? 1 : -1)*(g.h+1);
        }
      }
      return points;
    }

    // In the diagonal grid the first visible generation fills a square.
    // Lower path bits identify the parent, so keep its children together.
    function packVisibleLevels(mask,radii,gap,put) {
      function branch(n,f) {
        let index=0;
        for (; f>1; f>>=1,n>>=1) index=2*index+(n&1);
        return index;
      }
      let extent=0;
      for (const f of [1,2,4,8]) {
        if (!(mask&f)) continue;
        // Half the slot pitch is integral so diagonal neighbours always
        // differ by whole source cells. Only the gutter can grow.
        const halfPitch=Math.ceil(radii[Math.log2(f)]+gap/2);
        if (!extent) {
          const axis=n=>(2*branch(n,f)+1-f)*halfPitch;
          for (let y=0;y<f;y++) for (let x=0;x<f;x++) put(f,x,y,axis(x),-axis(y));
          extent=f*halfPitch;
          continue;
        }
        // One branch per face: 1, 4 or 16 descendants, in strips of
        // 1×1, 4×1 or 8×2. Reserve no space for skipped generations.
        const columns=f===2 ? 1 : f, rows=f*f/(4*columns);
        const edge=Math.max(extent,columns*halfPitch);
        for (let y=0;y<f;y++) for (let x=0;x<f;x++) {
          const a=(x&1)+(y&1)-1,b=(x&1)-(y&1);
          const k=(y>>1)*(f/2)+(x>>1);
          const s=edge+(2*Math.floor(k/columns)+1)*halfPitch;
          const t=(2*(k%columns)+1-columns)*halfPitch;
          put(f,x,y,a*s-b*t,b*s+a*t);
        }
        extent=edge+2*rows*halfPitch;
      }
    }

    function treeLayout() {
      if (snapshot.waveTree) return waveTreeLayout();
      const {centers,radii}=snapshot.envelope??=treeEnvelope(),[rootR,half,quarter,eighth]=radii;
      const points=[], [x0,y0]=centers[0];
      const span=Math.max(80,Math.min(viewport.clientWidth-100,viewport.clientHeight-86));
      let g=2;
      for(let n=0;n<4;n++){
        const scale=snapshot.phaseZoom && (!fitRequested || phaseMinimum()) ? 1/snapshot.ratio :
          Math.min(snapshot.cellSize/snapshot.ratio,span/(4*rootR+12*g));
        g=Math.ceil(2*Math.SQRT2/scale);
      }
      const d=2*eighth+g;
      const arm=2*quarter+g/2;
      const core=Math.max(rootR,half+2*quarter+g);
      const reach=core+g+arm, flank=half+g+quarter;
      function put(f,x,y,u,v) {
        const i=(f*f-1)/3+y*f+x,[cx,cy]=centers[i];
        // Snap the displacement to the source lattice, without resampling any bit.
        points[i]=[Math.round(x0-cx+(u+v)/2),Math.round(y0-cy+(u-v)/2)];
      }
      put(1,0,0,0,0);
      // Four half-size diamonds lie on the faces of the original.
      // Their quarters flank them. Neighbouring branches share the corners.
      for(let q=0;q<4;q++){
        const x=q&1,y=q>>1;
        const a=x+y-1,b=x-y;
        const place=(f,dx,dy,s,t)=>put(f,x+2*dx,y+2*dy,a*s-b*t,b*s+a*t);
        place(2,0,0,rootR+g+half,0);
        for(let side=0;side<2;side++)for(let j=0;j<2;j++){
          const sign=side ? 1 : -1;
          place(4,j,side,reach+(2*j-1)*(quarter+g/2),sign*flank);
          for(let m=0;m<4;m++) {
            const start=core+g+eighth;
            place(8,j+2*(m&1),side+2*(m>>1),start+(side ? j+2 : m)*d,sign*(start+(side ? m : j)*d));
          }
        }
      }
      // Preserve the standard tree for 1, 1+4, 1+4+16 and the full set.
      // Keep all 85 slots addressable, including hidden ones in the editor.
      const mask=snapshot.treeMask;
      if (mask & (mask+1)) packVisibleLevels(mask,radii,g,put);
      return points;
    }
    function turn(dir) {
      if (!multiple || !snapshot || !positions || drag || pan) return;
      remember();
      const state=orientation[active];
      if (snapshot.treeMask) {
        const [w,h]=tileSize(active), delta=Math.trunc((w-h)/2);
        positions[active][0]+=delta;
        positions[active][1]-=delta;
      }
      orientation[active]=((state&4)|((state&1)<<1)|((state&2)>>1)) ^ (dir>0 ? 5 : 6);
      muted[active]=0;
      if (overview) fitPhases(false);
      commit();
    }
    function initialLayout({width,height,ratio,cellSize}) {
      if (options.initialLayout) return options.initialLayout(width,height);
      const gap = Math.max(margin,Math.ceil(18 * ratio / cellSize));
      if (snapshot.treeMask) return treeLayout();
      const count=snapshot.count, columns=Math.sqrt(count);
      return Array.from({length:count},(_,i) =>
        [gap+(i%columns)*(width+gap),gap+Math.floor(i/columns)*(height+gap)]);
    }

    // Use CSS pixels throughout: labels keep their size when the field zooms.
    function outsideLabel(c, centers, occupied, hw, hh, width, top, bottom, gap) {
      const {x,y,rx,ry}=c, left=hw+3, right=width-left;
      const minY=top+hh+2, maxY=bottom-hh-2;
      if (right<left || maxY<minY) return;
      let best, cost=Infinity;
      function tryAt(px,py) {
        px=between(px,left,right);
        py=between(py,minY,maxY);
        const dx=px-x, dy=py-y, length=Math.hypot(dx,dy);
        if (!length || length>=cost) return;
        if (occupied.some(([a,b,w,h])=>Math.abs(a-px)<hw+w+4 && Math.abs(b-py)<hh+h+3)) return;
        if (centers.some(p=>{
          const u=Math.max(0,Math.abs(px-p.x)-hw-gap), v=Math.max(0,Math.abs(py-p.y)-hh-gap);
          if (u>p.rx || v>p.ry) return false;
          return p.triangle ? intersectsBox(p.triangle,px-hw-gap,py-hh-gap,px+hw+gap,py+hh+gap)
            : u/p.rx+v/p.ry<=1;
        })) return;
        // Intersect the ray with the diamond (or the actual split polygon).
        let t=1/(Math.abs(dx)/rx+Math.abs(dy)/ry);
        if (c.triangle) {
          t=1;
          for (let k=0;k<3;k++) {
            const [a,b]=c.triangle[k], [u,v]=c.triangle[(k+1)%3];
            const det=dx*(v-b)-dy*(u-a);
            if (!det) continue;
            const along=((a-x)*(v-b)-(b-y)*(u-a))/det;
            const edge=((a-x)*dy-(b-y)*dx)/det;
            if (edge>=0 && edge<=1 && along>=0) t=Math.min(t,along);
          }
        }
        const end=1-1/Math.max(Math.abs(dx)/hw,Math.abs(dy)/hh);
        if ((end-t)*length<5) return;
        const ax=x+t*dx, ay=y+t*dy;
        if (ax<0 || ax>width || ay<top || ay>bottom) return;
        // Prefer a short straight path through the gaps between figures.
        const score=length+.35*Math.min(Math.abs(dx),Math.abs(dy));
        if (score>=cost) return;
        for (let d=t+3/length;d<end;d+=4/length) {
          const u=x+d*dx, v=y+d*dy;
          if (occupied.some(([a,b,w,h])=>Math.abs(a-u)<w+2 && Math.abs(b-v)<h+2)) return;
          if (centers.some(p=>{
            if (p===c || Math.abs(u-p.x)>p.rx+2 || Math.abs(v-p.y)>p.ry+2) return false;
            return p.triangle ? intersectsBox(p.triangle,u-2,v-2,u+2,v+2)
              : Math.abs(u-p.x)/p.rx+Math.abs(v-p.y)/p.ry<1;
          })) return;
        }
        best=[px,py,ax-px,ay-py,(end-t)*length];
        cost=score;
      }
      // Try the sloping edges as well as the tips. The tips of large
      // diamonds can all lie outside the viewport at high zoom.
      const clear=gap+9;
      for (const sx of [-1,1]) for (const sy of [-1,1]) {
        for (const t of [.5,.25,.75,.125,.875]) {
          tryAt(x+sx*(t*rx+hw+clear), y+sy*((1-t)*ry+hh+clear));
        }
      }
      const stepX=2*hw+6, stepY=2*hh+5;
      for (let layer=0;layer<6;layer++) {
        const vx=rx+hw+clear+layer*stepX, vy=ry+hh+clear+layer*stepY;
        if (Math.min(vx,vy)>=cost) break;
        for (const sign of [-1,1]) {
          tryAt(x,y+sign*vy);
          tryAt(x+sign*vx,y);
        }
        for (const shift of [-.5,.5,-1,1,-2,2]) for (const sign of [-1,1]) {
          tryAt(x+shift*stepX,y+sign*vy);
          tryAt(x+sign*vx,y+shift*stepY);
        }
      }
      // Dense views can fill every nearby lane. Check the remaining
      // gaps beside already placed labels before dropping a callout.
      if (!best) {
        for (const [px,py,w] of occupied) for (const sign of [-1,1]) {
          tryAt(px+sign*(w+hw+5),py);
          tryAt(px,py+sign*stepY);
        }
        for (const px of [left,right]) for (const py of [minY,maxY]) tryAt(px,py);
      }
      return best;
    }

    function placeSideLabels(centers, width, top, bottom, zoom, originX, originY) {
      // Leave room for the square cells projecting past a diagonal edge.
      const gap=3+zoom/2, occupied=[];
      if (snapshot.source && sourcePosition) {
        const w=snapshot.source.width*zoom/2, h=snapshot.source.height*zoom/2;
        occupied.push([sourcePosition[0]*zoom-originX+w,sourcePosition[1]*zoom-originY+h,w,h]);
      }
      if (panel && !panel.hidden) {
        const box=panel.getBoundingClientRect(), field=surface.getBoundingClientRect();
        occupied.push([box.left-field.left+box.width/2,box.top-field.top+box.height/2,box.width/2,box.height/2]);
      }
      for (const [i, label] of sideLabels.entries()) {
        const state=orientation[i], icon=state || muted[i], mark=orientationMarks[state], group=snapshot.equalGroups?.[i%20];
        const same=!!group?.others.length;
        const number=snapshot.frameNumbers?.[Math.floor((i%20)/4)];
        const tagged=number!=null && snapshot.showTiles;
        const suffix=same ? " = "+group.others.join(",") : "";
        const details=(tagged ? "№ " : "")+pieceNumber(i)+suffix;
        const heading=tagged ? "Кадр "+number : "";
        const caption=tagged ? heading+"\n"+details : details;
        const halfHeight=tagged ? 16 : icon ? 14 : group ? 9 : 7;
        const halfWidth=(tagged || group ? 5+Math.ceil(Math.max(heading.length,details.length)*3.5) :
          9+(i>=9 ? 4 : 0)+(cuts ? 4 : 0))+(icon ? 14 : 0);
        label.toggleAttribute("data-side-frame",tagged);
        const toggle=sideSwitches[i];
        toggle.hidden=!icon;
        label.toggleAttribute("data-orientation",!!icon);
        if (icon) {
          const title=(state ? "Отключить " : "Вернуть ")+transformNames[icon]+" · № "+pieceNumber(i)+(tagged ? " · "+heading : "");
          if (toggle.getAttribute("aria-label")!==title) {
            toggle.title=title;
            toggle.setAttribute("aria-label",title);
            toggle.setAttribute("aria-pressed",String(!!state));
            toggle.lastChild.data=orientationMarks[icon][0];
          }
        }
        for (const node of [handles[i],label]) {
          node.toggleAttribute("data-side-equal",same);
          node.toggleAttribute("data-side-compared",!!group);
          if (group) node.style.setProperty("--equal-color",group.color);
          else node.style.removeProperty("--equal-color");
        }
        if (label.firstChild.data !== caption) label.firstChild.data = caption;
        label.toggleAttribute("data-reflected", !!mark);
        const handleLabel = (cuts ? "Переместить треугольник "+pieceNumber(i)+" из " : "Переместить ромб из ") + coordinates[i] + (mark ? ", " + mark[1] : "") +
          (tagged ? ". "+heading+", ромб "+(i%20+1) : "")+
          (group ? (same ? " совпадает с № "+group.others.join(", ") : " без пары") : "");
        if (handles[i].title !== handleLabel) handles[i].title = handleLabel;
        if (handles[i].getAttribute("aria-label") !== handleLabel) handles[i].setAttribute("aria-label", handleLabel);
        const center = centers[i];
        let spot;
        if (center && center.rx>0 && center.ry>0) {
          const {x,y,rx,ry}=center;
          if (x+rx>0 && x-rx<width && y+ry>top && y-ry<bottom) {
            spot=outsideLabel(center,centers,occupied,halfWidth,halfHeight,width,top,bottom,gap);
          }
        }
        const leader=!!spot;
        label.toggleAttribute("data-side-leader",leader);
        if (leader) {
          const [,,dx,dy,distance]=spot;
          label.style.setProperty("--tip-x",dx+"px");
          label.style.setProperty("--tip-y",dy+"px");
          label.style.setProperty("--tip-angle",Math.atan2(-dy,-dx)+"rad");
          label.style.setProperty("--tip-length",distance+"px");
        }
        label.hidden = !spot;
        if (spot) {
          label.style.left = spot[0] + "px";
          label.style.top = spot[1] + "px";
          occupied.push([spot[0],spot[1],halfWidth,halfHeight]);
        }
      }
    }

    function paintSideMeasurements(points, zoom, originX, originY) {
      const {indices,ratio} = snapshot;
      measureText.hidden = !schematic || !indices.includes(active);
      if (measureText.hidden) {
        measureGuide.removeAttribute("d");
        vertexGuides.removeAttribute("d");
        return;
      }
      const project = ([x,y]) => [x*zoom - originX/ratio, y*zoom - originY/ratio].join(" ");
      const positions = indices.map(i => points[i]), shape = i => tileShape(indices[i]);
      const [x0,y0,x1,y1]=tileBox(active,points[active]);
      const width=x1-x0,height=y1-y0;
      const segments = [...sideVertexSegments(positions,shape),...sideEdgeSegments(positions,shape)];
      const guides = segments.map(([from,to]) => "M" + project(from) + "L" + project(to)).join("");
      if (vertexGuides.getAttribute("d") !== guides) vertexGuides.setAttribute("d", guides);
      const baseX=(x0+x1)/2,baseY=(y0+y1)/2;
      const center = ([x,y]) => [(x + width/2)*zoom - originX/ratio, (y + height/2)*zoom - originY/ratio];
      const [x,y] = center([x0,y0]), hx = width*zoom/2, hy = height*zoom/2;
      const path = "M" + (x-hx) + " " + y + "H" + (x+hx) + "M" + x + " " + (y-hy) + "V" + (y+hy);
      const lines = [(cuts ? "Треугольник " : "Ромб ") + pieceNumber(active) + " · " + width + " × " + height + " кл."];
      const equal=snapshot.equalGroups?.[active%20];
      if (equal) lines.push("Кадр "+equal.at+" · "+(equal.others.length ? "совпадает с № "+equal.others.join(", ") : "без пары"));
      const signed = value => (value > 0 ? "+" + value : String(value)).padStart(8);
      for (const i of indices) {
        if (i === active) continue;
        const [l,t,r,b] = tileBox(i,points[i]);
        const otherX=(l+r)/2,otherY=(t+b)/2;
        lines.push(pieceNumber(active) + "→" + pieceNumber(i) + "  ΔX" + signed(otherX-baseX) + "  ΔY" + signed(otherY-baseY));
      }
      const text = lines.join("\n");
      if (measureText.textContent !== text) measureText.textContent = text;
      if (measureGuide.getAttribute("d") !== path) measureGuide.setAttribute("d", path);
    }

    function paintInteraction(points,zoom,ox,oy,w,h) {
      const {width,height,count}=snapshot;
      const project=([x,y])=>[x*zoom-ox,y*zoom-oy];
      const center=([x,y])=>project([x+width/2,y+height/2]);
      const path=(node,value)=>{if (node.getAttribute("d")!==value) node.setAttribute("d",value);};
      const place=(el,x,y)=>{
        el.style.left=Math.round(x)+"px";
        el.style.top=Math.round(y)+"px";
      };
      const guide=motionDrag?.preview ?? drag;
      let lines="",edges="",vector="";
      for (const {p,u} of guide?.lines??[]) {
        const [x,y]=project(p), span=Math.hypot(w,h)+Math.hypot(x,y);
        lines+="M"+(x-u[0]*span)+" "+(y-u[1]*span)+"l"+(2*u[0]*span)+" "+(2*u[1]*span);
      }
      if (guide?.mark) {
        const [x,y]=project(guide.mark);
        lines+="M"+x+" "+(y-7)+"l7 7 -7 7 -7 -7Z";
      }
      const layout=points.slice();
      const shapes=sides ? null : phaseShapes();
      if (!sides) path(axes,magnet ? "M0 "+h/2+"H"+w+"M"+w/2+" 0V"+h : "");
      if (motionDrag?.preview && snapshot.indices.includes(active)) layout[active]=motionDrag.preview.point;
      for (const {axis,source,target} of guide?.vertexLinks ?? []) {
        const origin = layout[drag?.index ?? active];
        if (!origin) continue;
        const from = [origin[0] + source[0], origin[1] + source[1]];
        if (from[axis] === target[axis] && from[1-axis] !== target[1-axis])
          lines += "M" + project(from).join(" ") + "L" + project(target).join(" ");
      }
      if (guide?.edgeLink) {
        const {moving,fixed,position} = guide.edgeLink;
        const origin = layout[drag?.index ?? active];
        if (origin && sideEdgeAxis(moving,origin) === sideEdgeAxis(fixed,position)) {
          const [a,b] = sideEdgeEndpoints(moving,origin), [c,d] = sideEdgeEndpoints(fixed,position);
          lines += "M" + project(a[0]<c[0] ? a : c).join(" ") + "L" + project(b[0]>d[0] ? b : d).join(" ");
        }
      }
      path(snapLines,lines);
      const circle=(x,y,r)=>"M"+(x-r)+" "+y+"a"+r+" "+r+" 0 1 0 "+2*r+" 0a"+r+" "+r+" 0 1 0 "+(-2*r)+" 0Z";
      for (const [i,dots] of edgePoints.entries()) {
        let marks="";
        if (shapes && i<count && !handles[i].hidden) {
          const [x,y]=points[i];
          for (const [a,b] of shapes[i].edges) {
            const length=Math.hypot(a[0]-b[0],a[1]-b[1])*zoom;
            if (length>=6) marks+=circle(...project([x+(a[0]+b[0])/2,y+(a[1]+b[1])/2]),Math.min(2.5,length/4));
          }
        } else if (sides && snapshot.indices.includes(i)) {
          const [x,y]=points[i], r=Math.min(2.5,width*zoom/10);
          for (const cell of sideMids(i)) if (cell)
            marks+=circle(...project([x+cell[0],y+cell[1]]),r);
        }
        path(dots,marks);
      }
      const markers=seamMarkers();
      let dots="";
      const mark=(x,y)=>{dots+=circle(...project([x,y]),3.5);};
      function segment(x,y,tx,ty,i,j) {
        markers.add(i,j,x,y,tx,ty);
        const [px,py]=project([x,y]);
        if (px>=-zoom && px<=w+zoom && py>=-zoom && py<=h+zoom)
          edges+="M"+px+" "+py+(tx===x ? "v" : "h")+zoom;
      }
      if (snapshot.treeMask) phaseSeams(snapshot.indices.map(i=>shapes[i]),snapshot.indices.map(i=>layout[i]),segment,mark);
      else if (!sides) phaseSeams(shapes,layout,segment,mark);
      else if (cuts) phaseSeams(snapshot.indices.map(i=>sideOutline(i)),snapshot.indices.map(i=>layout[i]),segment,mark);
      else sideSeams(snapshot.indices.map(i => layout[i]),width,height,-Infinity,Infinity,segment,
        snapshot.indices.map(i => orientation[i]));
      markers.paint(mark);
      paintLinks(points,project,path,circle);
      path(seam,edges); path(seamPoints,dots);
      if (!sides) return;
      const motion=motionDrag?.value ?? motions[active];
      const editing=snapshot.indices.includes(active) && sideMotionRuns(motion) && !drag && !sourceDrag;
      endGrip.hidden=stepGrip.hidden=!editing;
      vectorLabel.hidden=!editing && !drag?.point;
      if (editing) {
        const [bx,by]=positions[active], [x,y]=center([bx,by]);
        const [tx,ty]=center([bx+motion.x,by+motion.y]);
        const short=Math.hypot(tx-x,ty-y)<36;
        const pointer=motionDrag?.pointer, rect=pointer && surface.getBoundingClientRect();
        const ex=between(pointer ? pointer[0]-rect.left : short ? x+(x+64<w ? 42 : -42) : tx,24,w-24);
        const ey=between(pointer ? pointer[1]-rect.top : ty,24,h-24);
        const sy=ey+92<h ? 1 : -1;
        place(endGrip,ex,ey);
        place(stepGrip,ex,ey+sy*46);
        const value=motion.step>9999 ? "↔" : String(motion.step);
        if (stepGrip.dataset.step!==String(motion.step)) {
          stepGrip.dataset.step=String(motion.step);
          stepGrip.lastChild.textContent=value;
          stepGrip.setAttribute("aria-label","Шаг за кадр · "+motion.step+" · тяните вправо или влево");
        }
        vector="M"+x+" "+y+"L"+tx+" "+ty;
        if (ex!==tx || ey!==ty) vector+="L"+ex+" "+ey;
        if (motionDrag?.preview) {
          const a=width*zoom/2,b=height*zoom/2;
          vector+="M"+tx+" "+(ty-b)+"l"+a+" "+b+" "+(-a)+" "+b+" "+(-a)+" "+(-b)+"Z";
        }
        const label="ΔX "+motion.x+"  ΔY "+motion.y+"  Шаг "+motion.step;
        if (vectorLabel.textContent!==label) vectorLabel.textContent=label;
        place(vectorLabel,between(ex,104,w-104),ey+sy*81);
      } else if (drag?.point) {
        const [x,y]=center(drag.point);
        vectorLabel.textContent="ΔX "+(drag.point[0]-drag.start[0])+"  ΔY "+(drag.point[1]-drag.start[1]);
        place(vectorLabel,between(x,78,w-78),between(y+34,14,h-14));
      }
      path(vectorLine,vector);
    }

    function paintMotionRoute(points, zoom, originX, originY) {
      const {at,count,width,height,ratio} = snapshot;
      const odd = at % 2 === 1;
      root.toggleAttribute("data-side-skipped", snapshot.showTiles === false);
      diagramOrder.hidden = !schematic || !count;
      if (schematic && count) {
        const order = "Порядок " + snapshot.indices.map(pieceNumber).join("→") +
          (odd ? " · нечётный шаг" : " · чётный шаг");
        if (diagramOrder.textContent !== order) diagramOrder.textContent = order;
      }
      routes.style.display = count ? "" : "none";
      routeBounds.style.display=routeArrow.style.display=schematic ? "" : "none";
      if (!schematic || !count) return;
      const index = previewIndex ?? active, motion = motions[index];
      let bounds = "", arrow = "";
      if (sideMotionRuns(motion) && snapshot.indices.includes(index)) {
        const center = ([x,y]) => [(x + width/2)*zoom - originX/ratio, (y + height/2)*zoom - originY/ratio];
        const [baseX,baseY] = positions[index], [x0,y0] = center(positions[index]);
        const [x1,y1] = center([baseX + motion.x, baseY + motion.y]);
        const independent = motion.mode === "bounce" || motion.mode === "wrap";
        bounds = independent && motion.x && motion.y ? `M${x0} ${y0}H${x1}V${y1}H${x0}Z` : `M${x0} ${y0}L${x1} ${y1}`;
        const [x,y] = center(points[index]);
        const [nextX,nextY] = center(positionAt(index,at+1));
        const length = Math.hypot(nextX-x,nextY-y);
        if (length && drag?.index !== index) {
          const dx = (nextX-x)/length, dy = (nextY-y)/length;
          const reach = Math.max(18,Math.min(52,length)), tipX = x + reach*dx, tipY = y + reach*dy;
          arrow = `M${x} ${y}L${tipX} ${tipY}m${-8*dx+4*dy} ${-8*dy-4*dx}l${8*dx-4*dy} ${8*dy+4*dx}l${-8*dx-4*dy} ${-8*dy+4*dx}`;
        }
        routes.style.color = options.colors[index % 4];
      }
      routeBounds.setAttribute("d", bounds);
      routeArrow.setAttribute("d", arrow);
    }

    function composePhaseGrid({words,oneInks,cells,columns,rows},viewWidth,viewHeight) {
      const {tiles,palette,highlights,mode}=snapshot;
      const inks = [words, oneInks], inputMask = [16, 32], overlap = 64, virtual = 128;
      words.fill(0);
      cells.fill(0);
      const slots=snapshot.fixedSlots ?? (snapshot.stackExtra?.length
        ? snapshot.indices.concat(snapshot.stackExtra.filter(item=>!handles[item.i].hidden)) : snapshot.indices);
      for (const slot of slots) {
        const i=slot.i ?? slot, source=slot.tile??tiles[i];
        const state=snapshot.fixedSlots ? (slot.fold ? 2 : 0) : orientation[i];
        const [width,height]=snapshot.fixedSlots ? [source.width,source.height] : tileSize(i);
        const transpose=state&4,flipX=state&1,flipY=state&2;
        const [x,y]=snapshot.fixedSlots ? slot.at : slot.pair ? stackPoint(slot,positions) : positions[i];
        let left = 0, endX = viewWidth;
        while (left < endX && columns[left] < x) left++;
        while (endX > left && columns[endX-1] >= x + width) endX--;
        if (left === endX) continue;
        for (let row = 0; row < viewHeight; row++) {
          const sourceRow = rows[row] - y;
          if (sourceRow < 0) continue;
          if (sourceRow >= height) break;
          const v=flipY ? height-1-sourceRow : sourceRow;
          const dst = row * viewWidth;
          for (let col = left; col < endX; col++) {
            const sourceCol = columns[col] - x;
            const u=flipX ? width-1-sourceCol : sourceCol;
            const sourceIndex = transpose ? u*(source.pitch??height)+v : v*(source.pitch??width)+u;
            let cell = source.freeCells[sourceIndex];
            const at = dst + col;
            let ink = source.words[sourceIndex];
            if (slot.pair && inverted[i] && (cell&3) && !(cell&16)) {
              cell^=3;
              const bit=(cell&3)-1;
              ink=cell&4 ? highlights[bit+(cell&8 ? 2 : 0)] : palette[bit];
            }
            // A real upper triangle takes precedence over lower parts already drawn.
            // Outside the cap use the same truth table as the manual editor.
            const cap=snapshot.fixedSlots && sourceRow<slot.cap && (cell&3) && !(cell&16);
            const covered=cap ? 0 : cells[at];
            if (!cell) {
              // A fill on an empty cell has a colour but contributes no bit.
              if (ink && !covered) words[at] = ink;
              continue;
            }
            // An explicitly matched empty position represents zero in a search.
            const bit = (cell & 3) === 2 ? 1 : 0;
            if (!covered) {
              words[at] = oneInks[at] = 0;
              cells[at] = (cell & 12) | (bit + 1) | inputMask[bit] | (cell&16 ? virtual : 0);
            } else {
              // In a fold the last slot combines the completed upper pattern
              // with the reflected original. XNOR finalises the upper layer once.
              let previous = (covered & 3) - 1;
              if (slot.fold && mode==="xnor" && (covered&overlap)) previous^=1;
              let combined = (slot.fold ?? mode) === "and" ? previous & bit : previous ^ bit;
              // Both the pixel and digit passes invert XNOR overlaps on output.
              if (slot.fold && mode==="xnor") combined^=1;
              // A genuine input makes this a real site even if a search
              // previously placed a virtual zero here.
              const flags=(covered | cell) & ~(3 | virtual);
              cells[at] = flags | (combined + 1) | overlap | inputMask[bit] | (cell&16 ? covered&virtual : 0);
            }
            // Retain a locally painted colour for each possible result. A plain
            // or hidden sample cannot erase an overlapping painted sample.
            if (snapshot.gray && bit===0) words[at]=Math.max(ink,words[at]);
            else if (ink && (!inks[bit][at] || ink !== palette[bit])) inks[bit][at] = ink;
          }
        }
      }
      for (let at = 0; at < cells.length; at++) {
        const cell = cells[at];
        if (!cell) continue;
        let bit = (cell & 3) - 1;
        if (mode === "xnor" && (cell & overlap)) bit ^= 1;
        if (cell & 4) words[at] = highlights[bit + (cell & 8 ? 2 : 0)];
        else if (cell & inputMask[bit]) words[at] = inks[bit][at];
        else words[at] = words[at] || oneInks[at] ? palette[bit] : 0;
      }
    }

    function render() {
      if (root.hidden || !snapshot) return;
      const {width, height, ratio, mode} = snapshot;
      applyPhaseBits();
      if (snapshot.treeMask && !snapshot.fixedSlots && compactTree && !drag && !pan &&
          (!snapshot.packed || viewport.clientWidth!==lastWidth || viewport.clientHeight!==lastHeight)) {
        snapshot.packed=true;
        positions=treeLayout();
        if (overview) fitPhases(true);
      }
      if (!positions) positions = initialLayout(snapshot);
      const w = viewport.clientWidth, h = viewport.clientHeight;
      if (!sides && !drag && !pan && (w !== lastWidth || h !== lastHeight)) {
        if (snapshot.phaseZoom && !overview && lastWidth && lastHeight && w && h) {
          // Keep the same centre cell and manual scale when the phone rotates.
          camera[0] += (lastWidth-w)*ratio/(2*pixelsPerCell);
          camera[1] += (lastHeight-h)*ratio/(2*pixelsPerCell);
        } else {
          overview = true;
          fitPhases(true);
        }
        lastWidth = w;
        lastHeight = h;
      }
      if (!w || !h) return;
      // A restored phase level may have been saved before the lock was set.
      if (pixelsPerCell<phaseMinimum()) zoomPhases(0);
      if (snapshot.phaseZoom) options.onScale?.();
      constrainDesk?.();
      const points = shownPositions(undefined,true);
      phaseMap?.paint(snapshot,points,orientation,tileSize,active);
      const [x,y,right,bottom]=tileBox(active,points[active]);
      const scaleLabel = pixelsPerCell < snapshot.cellSize ? " · обзор " + Math.round(100 * pixelsPerCell / snapshot.cellSize) + "%" : "";
      const activeW=right-x,activeH=bottom-y;
      const position = "X " + x + "  Y " + y + " · " + activeW + " × " + activeH + scaleLabel;
      const badge = orientationMarks[orientation[active]];
      const line = picked.size ? "Выбрано " + picked.size + " · X " + x + "  Y " + y
        : sides ? (badge?.[0] ?? " ")+" X"+String(x).padStart(7)+" Y"+String(y).padStart(7)+" "+activeW+"×"+activeH
        : snapshot.treeMask ? coordinates[active]+" · "+position+(snapshot.windowed ? " · окно" : "")
        : (menu ? "#" : "⠿  #") + (active+1) + " " + coordinates[active] + " · " + position;
      if (sides && info.title!==position) info.title=position;
      if (multiple) info.dataset.position=line;
      else if (info.textContent !== line) info.textContent = line;
      const zoom = pixelsPerCell / ratio;
      let labelTop=0, labelBottom=h;
      if (sides) {
        if (snapshot.source) sourcePosition ??= [Math.round(camera[0] + w * .3 / zoom - snapshot.source.width / 2),
          Math.round(camera[1] + h * .5 / zoom - snapshot.source.height / 2)];
        if (!drag && !sourceDrag && !motionDrag) {
          if (!pan && snapshot.counts.length===1 && snapshot.at !== followMotionFrame && snapshot.indices.includes(active) &&
              sideMotionRuns(motions[active]) && (motions[active].x || motions[active].y)) keepMotionInView(active);
          if (snapshot.counts.length===1) limitSideCamera();
        }
        followMotionFrame = snapshot.at;
      }
      const bounds=layoutBounds(points);
      centerReducedLayout(bounds);
      if (sides) {
        const [axisX,axisY] = sideAxisCenter();
        const [first,last]=sideWindow();
        labelTop=first*zoom;
        labelBottom=last*zoom;
        root.style.setProperty("--romb-side-axis-x","50%");
        axes.style.setProperty("--romb-side-axis-y",(first+last)*zoom/2+"px");
        const match = drag?.match ?? motionDrag?.preview?.match;
        const [dragX,dragY] = drag ? points[drag.index] : [];
        axes.toggleAttribute("data-snap-x", !!match && dragX + width / 2 === axisX);
        axes.toggleAttribute("data-snap-y", !!match && dragY + height / 2 === axisY);
        snapNote.hidden = !match;
        if (match) {
          const target = match.index < 0 ? "поле" : match.index===active ? "ход" : "№" + pieceNumber(match.index);
          const text = "№" + pieceNumber(active) + " ↔ " + target + " · " + match.label;
          if (snapNote.textContent !== text) snapNote.textContent = text;
        }
        for (const [index,handle] of handles.entries()) {
          handle.toggleAttribute("data-snap-source", !!match && index === active);
          handle.toggleAttribute("data-snap-target", index === match?.index);
        }
      }
      const originX = Math.round(camera[0] * pixelsPerCell), originY = Math.round(camera[1] * pixelsPerCell);
      const centers = [];
      const stepped=sides && zoom>=bitGridZoom;
      if (sides) root.toggleAttribute("data-side-steps",stepped);
      for (let i = 0; i < points.length; i++) {
        if ((sides || snapshot.treeMask) && !snapshot.indices.includes(i)) continue;
        const [x, y] = points[i];
        const handle = handles[i];
        const left = (x * pixelsPerCell - originX) / ratio, top = (y * pixelsPerCell - originY) / ratio;
        handle.style.left = left + "px";
        handle.style.top = top + "px";
        const [tileW,tileH]=tileSize(i);
        const stateKey=sides && [orientation[i],cuts?.[i%20],width,height,stepped].join("/");
        if (sides && handle.dataset.orientation!==stateKey) {
          const state=orientation[i], sx=state&1?-1:1, sy=state&2?-1:1;
          const matrix=state&4?[0,sy,sx,0]:[sx,0,0,sy];
          const svg=handle.firstElementChild, halves=svg.firstElementChild;
          halves.setAttribute("transform","matrix("+[...matrix,sx<0?100:0,sy<0?100:0].join(" ")+")");
          if (!cuts) {
            halves.children[0].setAttribute("points",stepped ? stairPolygon(i,-1) : "50,0 0,50 50,100");
            halves.children[1].setAttribute("points",stepped ? stairPolygon(i,1) : "50,0 100,50 50,100");
          }
          if (stepped) {
            handle.style.clipPath="none";
            svg.lastElementChild.setAttribute("points",stairPolygon(i));
          } else {
            const polygon=tileShape(i).map(([x,y])=>[100*x/tileW,100*y/tileH]);
            handle.style.clipPath=cuts ? "polygon("+polygon.map(([x,y])=>x+"% "+y+"%").join(",")+")" : "";
            svg.lastElementChild.setAttribute("points",polygon.map(p=>p.join(",")).join(" "));
          }
          handle.dataset.orientation=stateKey;
        }
        if (multiple) handle.toggleAttribute("data-compact",!!snapshot.treeMask && tileW*zoom<32);
        handle.style.width = tileW * zoom + "px";
        handle.style.height = tileH * zoom + "px";
        if (snapshot.treeMask) {
          const [l,t,r,b]=diamondBox(i,points[i]);
          handle.style.left=(l*pixelsPerCell-originX)/ratio+"px";
          handle.style.top=(t*pixelsPerCell-originY)/ratio+"px";
          handle.style.width=(r-l)*zoom+"px";
          handle.style.height=(b-t)*zoom+"px";
        }
        if (sides && snapshot.indices.includes(i)) {
          const [x0,y0,x1,y1]=tileBox(i,[0,0]);
          centers[i]={x:left+(x0+x1)*zoom/2,y:top+(y0+y1)*zoom/2,rx:(x1-x0)*zoom/2,ry:(y1-y0)*zoom/2,
            triangle:cuts ? tileShape(i).map(([a,b])=>[left+a*zoom,top+b*zoom]) : null};
        }
      }
      if (sides) {
        root.toggleAttribute("data-side-split",!!cuts);
        if (!snapshot.playing || snapshot.counts.length>1) placeSideLabels(centers, w, labelTop, labelBottom, zoom, originX/ratio, originY/ratio);
        else for (const label of sideLabels) label.hidden=true;
        axes.toggleAttribute("data-bit-grid", stepped);
        if (stepped) {
          axes.style.backgroundSize = zoom + "px " + zoom + "px";
          axes.style.backgroundPosition = (-originX / ratio % zoom) + "px " + (-originY / ratio % zoom) + "px";
        }
        if (!snapshot.playing) paintMotionRoute(points, zoom, originX, originY);
        paintSideMeasurements(points, zoom, originX, originY);
      } else if (!menu) {
        const gridSize = 8 * zoom * Math.max(1, Math.ceil(4 / (8 * zoom)));
        surface.style.setProperty("--romb-free-grid-size", gridSize + "px");
        surface.style.backgroundPosition = (-originX / ratio % gridSize) + "px " + (-originY / ratio % gridSize) + "px";
      }
      if (!snapshot.fixedSlots && !snapshot.playing && !snapshot.waveTree && (!snapshot.treeMask || drag)) paintInteraction(points,zoom,originX/ratio,originY/ratio,w,h);
      if (options.onFieldView) {
        const rect = viewport.getBoundingClientRect();
        const occupied = bounds ? {
          left:rect.left + bounds.left * zoom - originX / ratio,
          top:rect.top + bounds.top * zoom - originY / ratio,
          right:rect.left + bounds.right * zoom - originX / ratio,
          bottom:rect.top + bounds.bottom * zoom - originY / ratio
        } : {left:rect.left + w/2, right:rect.left + w/2, top:rect.top + h/2, bottom:rect.top + h/2};
        options.onFieldView(rect, occupied);
      }

      // Paint only the visible part of the shared grid, even with far-apart phases.
      const viewWidth = Math.round(w * ratio), viewHeight = Math.round(h * ratio);
      if (!viewWidth || !viewHeight) return;
      if (snapshot.draw) {
        const {source} = snapshot;
        if (sourceHandle) sourceHandle.hidden = !source;
        if (canvas.width !== viewWidth || canvas.height !== viewHeight) {
          canvas.width = viewWidth;
          canvas.height = viewHeight;
          canvas.style.width = viewWidth / ratio + "px";
          canvas.style.height = viewHeight / ratio + "px";
        }
        let sourceOrigin;
        if (source) {
          const left = Math.round(sourcePosition[0] * pixelsPerCell - originX);
          const top = Math.round(sourcePosition[1] * pixelsPerCell - originY);
          sourceHandle.style.left = left / ratio + "px";
          sourceHandle.style.top = top / ratio + "px";
          sourceHandle.style.width = source.width * zoom + "px";
          sourceHandle.style.height = source.height * zoom + "px";
          sourceOrigin = {left,top,worldX:sourcePosition[0],worldY:sourcePosition[1]};
        }
        snapshot.draw(canvas, capture(points), -originX, -originY, sourceOrigin, schematic && !snapshot.playing);
        return;
      }
      if (!raster || raster.image.width !== viewWidth || raster.image.height !== viewHeight) {
        canvas.width = viewWidth;
        canvas.height = viewHeight;
        canvas.style.width = viewWidth / ratio + "px";
        canvas.style.height = viewHeight / ratio + "px";
        const image = context.createImageData(viewWidth, viewHeight);
        raster = {image, words:new Uint32Array(image.data.buffer), oneInks:new Uint32Array(viewWidth * viewHeight),
          columns:new Float64Array(viewWidth), rows:new Float64Array(viewHeight),
          cells:new Uint8Array(viewWidth * viewHeight)};
      }
      const {words, cells, columns, rows} = raster;
      const mix=options.phaseMixer?.(canvas,{scale:pixelsPerCell,x:-originX,y:-originY,bounds});
      if (snapshot.phaseZoom && pixelsPerCell<1) {
        cells.fill(0);
        averageColors({width:viewWidth,height:viewHeight,scale:pixelsPerCell,x:-originX,y:-originY,words,
          boxes:snapshot.fixedBoxes ?? phaseBoxes(positions,tileBox),
          paint(tile,bx,by) {
            tile.words=tile.pixels;
            tile.oneInks??=new Uint32Array(tile.words.length);
            tile.cells??=new Uint8Array(tile.words.length);
            tile.columns??=new Float64Array(tile.width);
            tile.rows??=new Float64Array(tile.height);
            for (let i=0; i<tile.width; i++) tile.columns[i]=bx+i;
            for (let i=0; i<tile.height; i++) tile.rows[i]=by+i;
            composePhaseGrid(tile,tile.width,tile.height);
            mix?.(tile.words,tile.cells,snapshot.palette,true,mode==="xnor",
              {width:tile.width,height:tile.height,x:bx,y:by,scale:pixelsPerCell,ox:originX,oy:originY});
            if (!snapshot.fixedSlots) phaseOverlay?.paint(snapshot,positions,orientation,tileSize,1,bx,by,canvas,tile,true);
          }});
        if (!snapshot.fixedSlots) phaseOverlay?.paint(snapshot,positions,orientation,tileSize,pixelsPerCell,originX,originY,canvas,null);
      } else {
        for (let col = 0; col < viewWidth; col++) columns[col] = Math.floor((originX + col + 0.5) / pixelsPerCell);
        for (let row = 0; row < viewHeight; row++) rows[row] = Math.floor((originY + row + 0.5) / pixelsPerCell);
        composePhaseGrid(raster,viewWidth,viewHeight);
        // Apply the guide once to the assembled view, never to its inputs.
        if (mix) mix(words,cells,snapshot.palette,true,mode==="xnor");
        else if (snapshot.phaseZoom && pixelsPerCell>=snapshot.digitMinScale && snapshot.digits)
          snapshot.digits(words,cells,viewWidth,viewHeight,pixelsPerCell,originX,originY,mode==="xnor");
        if (!snapshot.fixedSlots) phaseOverlay?.paint(snapshot,positions,orientation,tileSize,pixelsPerCell,originX,originY,canvas,raster);
      }
      context.putImageData(raster.image, 0, 0);
      if(blueEditor && snapshot.tipView==="blue"){
        const editable=!bluePanel.hidden;
        blueView=editable ? {scale:pixelsPerCell,originX,originY,projection:snapshot.tipProjection} : null;
        blueEditor.paintField(context,snapshot.tipProjection,snapshot.tipState.diagram||snapshot.tipState.lines,
          editable,pixelsPerCell,originX,originY,ratio);
      }
      if (!snapshot.fixedSlots) phaseOverlay?.outlines(context);
      if (multiple && !snapshot.fixedSlots) placePhaseNote();
    }

    function schedule() {
      if (pending) return;
      pending = requestAnimationFrame(() => { pending = 0; render(); });
    }
    const resizeObserver = !sides && new ResizeObserver(() => {
      if (!viewport.clientWidth || !viewport.clientHeight) lastWidth = lastHeight = 0;
      else if (snapshot && (viewport.clientWidth !== lastWidth || viewport.clientHeight !== lastHeight)) schedule();
    });

    function focusTile(index) {
      if (!snapshot || (sides ? !snapshot.indices.includes(index) : index>=snapshot.count)) return;
      hand = false;
      if (overview) { select(index); schedule(); }
      else {
        const tile=snapshot.treeMask ? snapshot.tiles[index] : snapshot;
        showCell(index,tile.width/2,tile.height/2);
      }
    }

    function showCell(index, x, y) {
      if (!positions || !snapshot) return;
      select(index);
      overview = false;
      pixelsPerCell = snapshot.phaseZoom ? Math.max(1,pixelsPerCell) : snapshot.cellSize;
      const [left, top] = sides ? positionAt(index) : positions[index];
      const [w,h]=tileSize(index);
      if (orientation[index] & 4) [x,y]=[y,x];
      if (orientation[index] & 1) x = w - x;
      if (orientation[index] & 2) y = h - y;
      camera[0] = left + x - viewport.clientWidth * snapshot.ratio / (2 * pixelsPerCell);
      camera[1] = top + y - viewport.clientHeight * snapshot.ratio / (2 * pixelsPerCell);
      schedule();
    }

    function moveFromKey(event, index) {
      const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
      const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
      if ((!dx && !dy) || !positions || !snapshot) return;
      event.preventDefault();
      event.stopPropagation();
      nudge(index, dx, dy);
    }
    function nudge(index, dx, dy) {
      if (!positions || !snapshot) return;
      remember();
      const group = movingGroup(index);
      translate(positions,group,boundedDelta(group,[dx,dy]));
      select(index);
      const zoom = pixelsPerCell / snapshot.ratio;
      if (overview) fitPhases(false);
      else for (const [axis, size] of [viewport.clientWidth, viewport.clientHeight].entries()) {
        const point = sides ? positionAt(index) : positions[index];
        const center = point[axis] + tileSize(index)[axis] / 2;
        if (center < camera[axis] || center > camera[axis] + size / zoom) camera[axis] = center - size / (2 * zoom);
      }
      schedule();
      change();
    }

    handles.forEach((handle, index) => {
      if (sides) {
        const markHalf = event => {
          if (event.pointerType === "touch" || drag) return;
          const rect = handle.getBoundingClientRect();
          const half = event.clientX < rect.left + rect.width / 2 ? "left" : "right";
          if (handle.dataset.hoverHalf === half) return;
          handle.dataset.hoverHalf = half;
          options.onHover?.(index%20);
        };
        handle.addEventListener("pointerenter", markHalf);
        handle.addEventListener("pointermove", markHalf);
        for (const type of ["pointerleave","pointercancel","lostpointercapture"]) handle.addEventListener(type, () => {
          if (!handle.hasAttribute("data-hover-half")) return;
          delete handle.dataset.hoverHalf;
          options.onHover?.(null);
        });
      }

      choices[index]?.addEventListener("keydown", event => moveFromKey(event, index));
      handle.addEventListener("keydown", event => moveFromKey(event, index));
      handle.addEventListener("focus", () => select(index));
      handle.addEventListener("pointerdown", event => {
        if (event.button !== 0 || !positions || drag || motionDrag || sourceDrag || hand || pan || !snapshot || snapshot.viewOnly) return;
        event.preventDefault();
        if (sides && (event.ctrlKey || event.metaKey)) {
          event.stopPropagation();
          const next=new Set(picked.size ? picked : [active]);
          if (next.has(index)) for (const i of linkedGroup(index)) next.delete(i);
          else next.add(index);
          markPicked(next);
          choosePicked(index);
          if (picked.size) handles[active].focus({preventScroll:true});
          return;
        }
        select(index);
        handle.focus({preventScroll: true});
        handle.setPointerCapture(event.pointerId);
        const points = shownPositions();
        drag = {pointer:event.pointerId, index, before:capture(), together, group:movingGroup(index), start:points[index], x:event.clientX, y:event.clientY,
          camera:camera.slice()};
      });
      handle.addEventListener("pointermove", event => {
        if (drag?.pointer !== event.pointerId || drag.index !== index) return;
        // Tiny pointer jitter during selection must not start snapping or edge scrolling.
        if (!sides && !drag.delta && !event.altKey && Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<3) return;
        drag.pointerX = event.clientX;
        drag.pointerY = event.clientY;
        drag.free=event.altKey;
        if (!edgeFrame) moveDragged();
      });
      handle.addEventListener("lostpointercapture", event => {
        if (drag?.pointer !== event.pointerId || drag.index !== index) return;
        if (edgeFrame) cancelAnimationFrame(edgeFrame);
        edgeFrame = 0;
        const {before,group,delta} = drag;
        if (sides && delta) translate(before,group,delta);
        drag = null;
        if (JSON.stringify(before) !== JSON.stringify(capture())) {
          remember(before);
          if (overview || snapshot?.fitAfterPlacement) fitPhases(false);
          commit();
        } else schedule();
      });
    });
    function moveDragged() {
      edgeFrame = 0;
      if (!drag || !snapshot) return;
      const box = viewport.getBoundingClientRect(), scale = snapshot.ratio / pixelsPerCell;
      const scroll = (v, low, high) => v < low + 20 ? -6 : v > high - 20 ? 6 : 0;
      const [top,bottom]=sides ? sideWindow() : [0,box.height*scale];
      const dx = scroll(drag.pointerX, box.left, box.right);
      const dy = scroll(drag.pointerY,box.top+top/scale,box.top+bottom/scale);
      camera[0] += dx * scale;
      camera[1] += dy * scale;
      const position = [drag.start[0] + (drag.pointerX-drag.x)*scale + camera[0]-drag.camera[0],
        drag.start[1] + (drag.pointerY-drag.y)*scale + camera[1]-drag.camera[1]];
      Object.assign(drag,sides ? placeSide(position,drag.index,drag.free)
        : placePhase(position,drag.index,drag.free,drag.together));
      drag.delta = boundedDelta(drag.group,drag.point.map((v,k)=>v-drag.start[k]));
      if (!sides) translate(drag.before,drag.group,drag.delta);
      schedule();
      if (dx || dy) edgeFrame = requestAnimationFrame(moveDragged);
    }
    if (sourceHandle) {
      sourceHandle.addEventListener("pointerdown", event => {
        if (event.button !== 0 || !snapshot?.source || !sourcePosition || drag || motionDrag || sourceDrag || hand || pan) return;
        event.preventDefault();
        event.stopPropagation();
        sourceHandle.focus({preventScroll:true});
        sourceHandle.setPointerCapture(event.pointerId);
        sourceDrag = {pointer:event.pointerId, x:event.clientX, y:event.clientY, before:sourcePosition};
      });
      sourceHandle.addEventListener("pointermove", event => {
        if (event.pointerId !== sourceDrag?.pointer || !snapshot?.source) return;
        const unit = snapshot.ratio / pixelsPerCell;
        sourcePosition = [sourceDrag.before[0] + Math.round((event.clientX-sourceDrag.x)*unit),
          Math.round(sourceDrag.before[1] + (event.clientY-sourceDrag.y)*unit)];
        schedule();
      });
      sourceHandle.addEventListener("lostpointercapture", event => {
        if (event.pointerId !== sourceDrag?.pointer) return;
        const before = sourceDrag.before;
        sourceDrag = null;
        if (sourcePosition[0] !== before[0] || sourcePosition[1] !== before[1]) {
          remember(capture(), before);
          commit();
        }
      });
      sourceHandle.addEventListener("keydown", event => {
        const dx = Number(event.key === "ArrowRight") - Number(event.key === "ArrowLeft");
        const dy = Number(event.key === "ArrowDown") - Number(event.key === "ArrowUp");
        if ((!dx && !dy) || !sourcePosition || !snapshot?.source) return;
        event.preventDefault();
        event.stopPropagation();
        remember();
        sourcePosition = [sourcePosition[0]+dx,sourcePosition[1]+dy];
        commit();
      });
    }
    function sweep(event) {
      const rect=surface.getBoundingClientRect();
      const left=Math.min(pan.x,event.clientX)-rect.left, top=Math.min(pan.y,event.clientY)-rect.top;
      const width=Math.abs(event.clientX-pan.x), height=Math.abs(event.clientY-pan.y);
      if (!pan.moved && Math.hypot(width,height)<=4) return;
      pan.moved=true;
      marquee.hidden=false;
      Object.assign(marquee.style,{left:left+"px",top:top+"px",width:width+"px",height:height+"px"});
      const zoom=pixelsPerCell/snapshot.ratio;
      const [ox,oy]=camera.map(n=>Math.round(n*pixelsPerCell)/snapshot.ratio);
      const items=new Set(pan.keep);
      for (const i of snapshot.indices) {
        const [x,y]=positionAt(i);
        if (zoom>=bitGridZoom) {
          const {lo,hi}=sideOutline(i).profiles[0];
          const x0=(left+ox)/zoom-x, y0=(top+oy)/zoom-y;
          const end=Math.min(hi.length,y0+height/zoom);
          for (let row=Math.max(0,Math.floor(y0));row<end;row++) {
            if (hi[row]>=0 && hi[row]+1>x0 && lo[row]<x0+width/zoom) { items.add(i); break; }
          }
          continue;
        }
        const polygon=tileShape(i).map(([u,v])=>[(u+x)*zoom-ox,(v+y)*zoom-oy]);
        if (intersectsBox(polygon,left,top,left+width,top+height)) items.add(i);
      }
      markPicked(items);
      marquee.textContent=String(picked.size);
    }
    function bluePoint(event){
      if(!blueView || bluePanel.hidden || snapshot?.tipProjection!==blueView.projection)return null;
      const rect=canvas.getBoundingClientRect();
      if(!rect.width || !rect.height)return null;
      const {scale,originX,originY}=blueView;
      return [Math.floor((originX+(event.clientX-rect.left)*canvas.width/rect.width)/scale),
        Math.floor((originY+(event.clientY-rect.top)*canvas.height/rect.height)/scale)];
    }
    function blueHit(event){
      return blueView?blueEditor.hit(bluePoint(event)):-1;
    }
    viewport.addEventListener("dblclick",event=>{
      if(blueHit(event)>=0)event.stopPropagation();
    });
    viewport.addEventListener("pointerdown", event => {
      if (!snapshot || drag || motionDrag || sourceDrag || pan || (event.button !== 0 && !(sides && event.button===1))) return;
      const action = options.onFieldView && event.target.closest("[data-romb-field-action]");
      // Only actual triangle cells own the gesture. The middle square, empty
      // space and Alt-drag still move the camera.
      const piece=event.altKey ? -1 : blueHit(event);
      if(piece>=0){
        event.preventDefault();
        action?.setAttribute("data-field-action-dragged","");
        pan={piece,point:bluePoint(event),pointer:event.pointerId,x:event.clientX,y:event.clientY,projection:blueView.projection};
        viewport.setPointerCapture(event.pointerId);
        return;
      }
      if (action?.dataset.rombFieldAction === "play") return;
      // A short click in an outside zone still steps through frames.
      if (!action || event.button===1) event.preventDefault();
      const box=sides && event.button===0 && !event.altKey && !hand && !snapshot.playing && !!positions;
      const keep=box && (event.ctrlKey || event.metaKey) ? [...picked] : [];
      pan = {pointer:event.pointerId, x:event.clientX, y:event.clientY, start:camera.slice(), action, box, keep, before:[...picked]};
      (action || viewport).setPointerCapture(event.pointerId);
    });
    viewport.addEventListener("pointermove", event => {
      if (sides && event.pointerType !== "touch" && !pan) wheelZone(event.clientX, event.clientY);
      if (!snapshot || pan?.pointer !== event.pointerId) return;
      const dx = event.clientX-pan.x, dy = event.clientY-pan.y;
      if(pan.piece!=null){
        if(!pan.moved && Math.hypot(dx,dy)<4)return;
        if(!pan.moved)blueEditor.startDrag(pan.piece,pan.point);
        pan.moved=true;
        blueEditor.moveDrag(bluePoint(event));
        return;
      }
      if (pan.action && !pan.moved) {
        if (Math.hypot(dx,dy) <= 6) return;
        pan.moved = true;
        pan.action.setAttribute("data-field-action-dragged", "");
      } else if (snapshot.phaseZoom && !pan.moved) {
        if (Math.hypot(dx,dy) < 3) return;
        pan.moved = true;
      }
      if (pan.box) { sweep(event); return; }
      overview = false;
      const scale = snapshot.ratio / pixelsPerCell;
      const cells=options.discreteGrid?.() && pixelsPerCell>=1 ? Math.trunc : value=>value;
      camera[0] = pan.start[0] - cells(dx*scale);
      camera[1] = pan.start[1] - cells(dy*scale);
      if (sides) limitSideCamera();
      schedule();
    });
    function finishPan(event) {
      if (pan?.pointer!==event.pointerId) return;
      const state=pan;
      pan=null;
      if(state.piece!=null){
        if(state.moved)blueEditor.endDrag(event.type==="pointerup"?bluePoint(event):null);
        else if(event.type==="pointerup")blueEditor.choose(state.piece);
        schedule();
        return;
      }
      if (!state.box) {
        if (!state.moved && event.type==="pointerup" && phaseOverlay?.pick(event))
          state.action?.setAttribute("data-field-action-dragged","");
        return;
      }
      marquee.hidden=true;
      if (event.type!=="pointerup") markPicked(state.before);
      else if (!state.moved) {
        if (state.action && state.before.length) state.action.setAttribute("data-field-action-dragged","");
        markPicked(state.keep);
      }
      choosePicked();
      if (picked.size && state.moved) handles[active].focus({preventScroll:true});
    }
    for (const type of ["pointerup","pointercancel","lostpointercapture"]) viewport.addEventListener(type,finishPan);
    if (sides) viewport.addEventListener("pointerleave", () => { delete viewport.dataset.scrollSide; });
    let phaseWheel=0;
    function zoomPhases(direction,clientX,clientY) {
      if (!snapshot?.phaseZoom || drag || pan) return false;
      const current=pixelsPerCell;
      const next=direction===0 || (current<=1 && direction<0 && phaseMinimum()) ? 1
        : direction<0 && current<=1 ? Math.min(current,Math.max(1/256,current/2))
        : current<1 ? Math.min(1,current*2)
        : Math.max(1,Math.min(snapshot.maxPixelScale,current+direction));
      if (next===current) return false;
      const box=viewport.getBoundingClientRect();
      const anchor=[clientX==null ? box.width/2 : clientX-box.left,
        clientY==null ? box.height/2 : clientY-box.top];
      for (const axis of [0,1]) {
        const pixel=anchor[axis]*snapshot.ratio;
        camera[axis]=(Math.round(camera[axis]*current)+pixel)/current-pixel/next;
      }
      pixelsPerCell=next;
      fitRequested=false;
      overview=false;
      schedule();
      return true;
    }
    viewport.addEventListener("wheel", event => {
      if (!snapshot) return;
      if(pan?.piece!=null){event.preventDefault();event.stopPropagation();return;}
      if (snapshot.phaseZoom) {
        event.preventDefault();
        event.stopPropagation();
        const delta=event.deltaY*(event.deltaMode===1 ? 16 : event.deltaMode===2 ? viewport.clientHeight : 1);
        if (Math.sign(delta)!==Math.sign(phaseWheel)) phaseWheel=0;
        phaseWheel+=delta;
        if (Math.abs(phaseWheel)>=24 || event.deltaMode) {
          zoomPhases(-Math.sign(phaseWheel),event.clientX,event.clientY);
          phaseWheel=0;
        }
        return;
      }
      if (pan?.box) { event.preventDefault(); event.stopPropagation(); return; }
      if (sides) {
        // Leave wheel events inside the frame for the main pixel zoom.
        if (wheelZone(event.clientX,event.clientY) === "inside") return;
      } else if (event.ctrlKey) return;
      event.preventDefault();
      event.stopPropagation();
      overview = false;
      const scale = snapshot.ratio / pixelsPerCell * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1);
      camera[0] += (event.deltaX || (event.shiftKey ? event.deltaY : 0)) * scale;
      camera[1] += (event.shiftKey ? 0 : event.deltaY) * scale;
      schedule();
    }, {passive:false});

    // Positions use source pixels, independent of display magnification. Drop
    // only paint buffers when an offscreen block is suspended.
    function clear() {
      resetFit();
      if (motionDrag) finishVector({pointerId:motionDrag.id},false);
      if (pending) cancelAnimationFrame(pending);
      pending = 0;
      if (edgeFrame) cancelAnimationFrame(edgeFrame);
      edgeFrame = 0;
      const previousDrag = drag;
      if (sides) {
        marquee.hidden=true;
        markPicked([]);
      }
      drag = null;
      if(pan?.piece!=null)blueEditor.endDrag(null);
      pan = null;
      if (sourceDrag) {
        const {pointer} = sourceDrag;
        sourceDrag = null;
        if (sourceHandle.hasPointerCapture(pointer)) sourceHandle.releasePointerCapture(pointer);
      }
      if (previousDrag && handles[previousDrag.index].hasPointerCapture(previousDrag.pointer)) {
        handles[previousDrag.index].releasePointerCapture(previousDrag.pointer);
      }
      snapshot = raster = null;
      if (multiple) { info.hidden=true;hoveredPhase=null; }
      phaseOverlay?.update(null);
      phaseMap?.paint(null);
      syncBlue(null);
      lastFit=null;
      previewIndex = null;
      followMotionFrame = undefined;
      for (const label of sideLabels) label.hidden = true;
      if (sides) {
        for (const handle of handles) delete handle.dataset.hoverHalf;
        sourceHandle.hidden = true;
        options.onHover?.(null);
      }
      zoomAnchor = null;
      if (resizeObserver) resizeObserver.disconnect();
      lastWidth = lastHeight = 0;
      canvas.width = canvas.height = 1;
    }

    return {
      historyButtons,
      paint(value) {
        const cellSize = value.cellSize ?? 1;
        if (value.draw ? !Number.isFinite(cellSize) || cellSize <= 0 : !Number.isSafeInteger(cellSize) || cellSize < 1) {
          throw new RangeError("Размер пикселя фазы должен быть целым числом от 1.");
        }
        const previousScale = snapshot && snapshot.cellSize / snapshot.ratio;
        const resize = snapshot && previousScale !== cellSize / value.ratio;
        const count = value.count ?? (multiple ? value.tiles.length : handles.length);
        const view=multiple && (snapshot?.count!==count || snapshot?.treeMask!==value.treeMask) && setPhaseCount(count,value);
        const counts = sides && count && value.counts ? value.counts : [count];
        const indices = sides ? snapshot?.indices ?? [] : Array.from({length:count},(_,i)=>i);
        if (value.treeMask) for (let i=count-1;i>=0;i--) if (handles[i].hidden) indices.splice(i,1);
        const previousChanged = snapshot && (snapshot.counts.length !== counts.length ||
          snapshot.counts.some((n,i) => counts[i] !== n));
        const switchedSerp=!!snapshot?.stack?.fold!==!!value.stack?.fold ||
          snapshot?.stack?.rows!==value.stack?.rows ||
          snapshot?.stackExtra?.length!==value.stackExtra?.length ||
          (snapshot?.serp||0)!==(value.serp||0) || snapshot?.tipView!==value.tipView ||
          (value.tipView==="puzzle" && snapshot?.tipProjection!==value.tipProjection);
        if (switchedSerp) {
          resetFit();
          fitRequested=true;
          overview=true;
          hoveredPhase=null;
          info.hidden=true;
        }
        const reframe = !snapshot || switchedSerp || snapshot.treeMask!==value.treeMask || (!sides && snapshot.count !== count) || snapshot.ratio !== value.ratio ||
          snapshot.width !== value.width || snapshot.height !== value.height;
        if (!snapshot && resizeObserver) resizeObserver.observe(viewport);
        if (sides && reframe) sideProfiles.clear();
        if (fieldFit && (reframe || value.at!==fitAt || value.playing || value.viewOnly)) resetFit();
        snapshot = {...value, cellSize, count, counts, indices};
        if (value.stack?.fold) {
          // In the aligned layout the horizontal crease is Y=919. Map the
          // bottom grid [664,1686] to [1174,152] without moving the saved tiles.
          const points=stackPoints("axis"), [x]=points[0];
          const top=points[2][1];
          snapshot.fixedSlots=[1,2,3,4].map(i=>({i,at:points[i],cap:0}));
          snapshot.fixedSlots.push({i:0,at:[x,top],cap:0,fold:value.stack.fold});
          snapshot.fixedBoxes=[[x,top,x+value.width,top+value.height]];
        } else if (value.tipView) {
          snapshot.fixedSlots=[{i:0,at:[0,0],cap:0}];
          snapshot.fixedBoxes=[value.tipProjection?.bounds ?? (value.tipView==="fold" ? [256,256,767,767] : [0,0,1023,1023])];
          for(const tile of value.tipProjection?.extras??[]){
            const [x,y]=tile.at;
            snapshot.fixedSlots.push({tile,at:tile.at,cap:0});
            snapshot.fixedBoxes.push([x,y,x+tile.width,y+tile.height]);
          }
        } else if (phaseMap && value.serp) {
          snapshot.fixedSlots=window.RhombPhaseMap.serpLayout(value.width,value.serp);
          snapshot.fixedBoxes=snapshot.fixedSlots.map(({i,at:[x,y]})=>{
            const t=value.tiles[i];
            return [x,y,x+t.width,y+t.height];
          });
        }
        if (phaseMap) root.toggleAttribute("data-serp-layout",!!snapshot.fixedSlots);
        if (multiple) {
          snapshot.originalTiles=value.tiles;
          snapshot.tiles=value.tiles.slice();
          snapshot.applied=new Uint8Array(count);
          applyPhaseBits();
        }
        phaseOverlay?.update(snapshot.fixedSlots ? null : snapshot);
        syncBlue(snapshot);
        syncFit();
        root.toggleAttribute("data-phase-running",!!value.playing);
        if (multiple) {
          root.toggleAttribute("data-phase-view",!!value.viewOnly);
          surface.toggleAttribute("inert",!!value.viewOnly);
        }
        if (sides) {
          schemeButton.disabled=!!value.playing;
          if (value.playing) diagramOrder.hidden=true;
        }
        if (sides) pixelsPerCell = cellSize;
        if (sides && (reframe || resize || previousChanged)) {
          refreshSlots();
          positions ??= initialLayout(snapshot);
          ensurePrevious();
        }
        if (sides) applyAuto();
        // Changing the number of visible passes only changes the handles.
        // Keep the same world origin on single steps, playback and reverse seeks.
        if (sides && (reframe || resize)) {
          // At high magnification the gap between four diamonds can occupy the entire viewport.
          if (zoomAnchor && !reframe) {
            const shift = 1 / previousScale - value.ratio / cellSize;
            camera[0] += zoomAnchor.x * shift;
            camera[1] += zoomAnchor.y * shift;
          } else if (count && (value.width * cellSize > viewport.clientWidth * value.ratio ||
              value.height * cellSize > viewport.clientHeight * value.ratio)) {
            showCell(active, value.width / 2, value.height / 2);
          } else centre();
        } else if (view && view.width===value.width && view.height===value.height &&
            view.ratio===value.ratio && view.cellSize===cellSize) {
          [camera[0],camera[1]]=view.camera;
          ({lastWidth,lastHeight,pixelsPerCell,overview}=view);
        } else if (reframe) {
          lastWidth = lastHeight = 0;
        } else if (resize && positions) {
          const tile=value.treeMask ? value.tiles[active] : value;
          showCell(active,tile.width/2,tile.height/2);
        }
        zoomAnchor = null;
        render();
      },
      anchorZoom(clientX, clientY) {
        const rect = viewport.getBoundingClientRect();
        zoomAnchor = {x:clientX - rect.left,y:clientY - rect.top};
      },
      highlightTile(index) {
        previewIndex = index;
        for (const [i, handle] of handles.entries()) handle.toggleAttribute("data-origin-preview", i === index);
      },
      showCell, focusTile, clear, wheelZone, toggleAuto, turn,
      zoomPhases, fitPhases:phaseOverview,
      get phaseScale() { return pixelsPerCell; },
      get auto() { return auto; },
      capture,
      captureLayout() { return positions?.length===85 && compactTree ? null : capture(); },
      captureLevels() {
        if (!multiple || !levels.size) return;
        return Object.fromEntries([...levels].filter(([n])=>n!==positions?.length && !(n===85 && compactTree))
          .map(([n,{points,links,showLinks}])=>[n,{points,mask:links|(showLinks?64:0)}]));
      },
      captureLinks() { return (links | (showLinks ? 64 : 0)) || undefined; },
      captureFrame(at) { return capture(shownPositions(at)); },
      captureSource() { return sourcePosition?.slice(); },
      captureMotions() { return motions.some(Boolean) ? motions.slice(0,positions?.length ?? 4) : undefined; },
      get schematic() { return schematic; },
      onPlaybackStart() {
        if (!schematic || root.hidden || !sides) return;
        setSchematic(false);
        change();
      },
      restore(value, source, savedMotions, diagram = false, savedLinks = 0, savedAuto = false, savedLevels = null) {
        auto=sides && savedAuto===true;
        lastFit=autoCenter=null;
        options.onAuto?.(auto,auto ? "Жду кадр" : "");
        fitRequested=false;
        const valid = validPositions(value,sides,multiple);
        if (multiple) {
          levels.clear();
          compactTree=!(valid && value.length===85) && !savedLevels?.[85];
          active=0;
          for (const n of [4,16,64,85]) {
            const item=savedLevels?.[n];
            if (item?.points?.length===n && validPositions(item.points,false,true)) {
              const mask=n===4 && Number.isInteger(item.mask) ? item.mask : 0;
              levels.set(n,{points:item.points,links:mask&63,showLinks:!!(mask&64)});
            }
          }
        }
        undo.length = redo.length = 0;
        back.disabled=next.disabled=true;
        load(valid ? value : null);
        muted.fill(0);
        const mask = (!multiple || value?.length===4) && Number.isInteger(savedLinks) && savedLinks >= 0 && savedLinks < 128 ? savedLinks : 0;
        links = valid ? mask & 63 : 0;
        showLinks = !!(mask & 64);
        inspector.hidden = !showLinks;
        if (sides) {
          motions = motions.map((_,index) => {
            const motion = savedMotions?.[index];
            if (!motion || !sideMotionModes.some(([mode]) => mode === motion.mode)) return null;
            const {mode,x,y,step,at} = motion;
            return [x,y,step,at].every(Number.isSafeInteger) && Math.max(Math.abs(x),Math.abs(y)) <= motionLimit &&
              step >= 1 && step <= motionLimit && at >= 0 ? {mode,x,y,step,at} : null;
          });
          setSchematic(diagram === true);
          motionControls.sync(motions[active] ?? defaultMotion);
        }
        sourcePosition = Array.isArray(source) && source.length === 2 && source.every(Number.isSafeInteger)
          ? source.slice() : null;
        select(active);
        camera[0] = camera[1] = 0;
        clear();
      }
    };
  }

  window.MayatnikRhombFreePhases = {stackPoints, averageColors, mount, validPositions, diamond, seamMarkers, sideCut, groupOrigins};
})();
