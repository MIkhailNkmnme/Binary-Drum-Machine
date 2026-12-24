/* Ромб 2. Coordinates are bit centres. Even heights repeat the widest row. */
(() => {
  "use strict";
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const integer = n => Number.isFinite(n) ? Math.round(n) : 0;
  const radius = p => Math.floor((p.h - 1) / 2);
  const half = p => (p.h - 1) / 2;
  const point = (x, y) => ({x, y});
  const end = p => point(p.x + p.dx, p.y + p.dy);
  const length = p => Math.max(Math.abs(p.dx), Math.abs(p.dy));
  const joint = p => ["cw","ccw","cross","spiral-cw","spiral-ccw","square"].includes(p.mode);
  const symmetric = p => joint(p) || ["pendulum","double","inward"].includes(p.mode);
  const modes = {sync:"Подряд", pendulum:"Маятник", double:"Два подряд", inward:"Навстречу", wrap:"Перескок", stop:"Стоп",
    square:"По квадрату",cw:"По часовой",ccw:"Против часовой",cross:"Крестом","spiral-cw":"Спираль ↻","spiral-ccw":"Спираль ↺"};
  const cuts = {top:["▲","верхнюю"],bottom:["▼","нижнюю"],left:["◀","левую"],right:["▶","правую"]};
  const cornersOf = {full:[0,1,2,3],top:[0,1,3],bottom:[1,2,3],left:[0,2,3],right:[0,1,2]};
  function extent(p) {
    const r=radius(p), b=half(p), gap=b-r;
    return {l:p.cut==="right"?0:r, r:p.cut==="left"?0:r,
      t:p.cut==="bottom"?-gap:b, b:p.cut==="top"?-gap:b};
  }
  // Keep the whole stroke in bounds when moving a paused pose. Shortening
  // the stroke would also change the period and displace the grabbed pose.
  function strokeExtent(p) {
    const e=extent(p);
    if (joint(p)) {
      const r=p.mode.startsWith("spiral") ? Math.abs(p.dx)+Math.abs(p.dy) : length(p);
      return {l:e.l+r,r:e.r+r,t:e.t+r,b:e.b+r};
    }
    const both=symmetric(p);
    const reach=d=>both ? Math.abs(d) : Math.max(0,d);
    return {l:e.l+reach(-p.dx),r:e.r+reach(p.dx),t:e.t+reach(-p.dy),b:e.b+reach(p.dy)};
  }
  const limit = ({W,H}) => Math.min(4096, W + W%2, H);
  // A complete upper triangle has 2^k rows, including the shared middle row.
  function triangleHeight(value, field, step=0) {
    const max=limit(field);
    const levels=[Math.min(3,max)];
    while (2*levels.at(-1)+1<=max) levels.push(2*levels.at(-1)+1);
    if (step>0) return levels.find(h=>h>value) ?? levels.at(-1);
    if (step<0) {
      for (let i=levels.length-1;i>=0;i--) if (levels[i]<value) return levels[i];
      return levels[0];
    }
    return levels.reduce((a,b)=>Math.abs(value-a)<Math.abs(value-b) ? a : b);
  }
  // A split figure keeps its odd path in the original fields. Both paths share
  // the shape, but have their own start, stroke, reflection and pivot.
  function normalize(item, field) {
    const p = normalizeRoute(item, field);
    if (item.evenRoute && typeof item.evenRoute === "object" && !Array.isArray(item.evenRoute)) {
      p.evenRoute = normalizeRoute({...item.evenRoute, h:p.h, cut:p.cut}, field);
    }
    return p;
  }
  function normalizeRoute(item, field) {
    const {W,H} = field;
    // Keep the geometry of older projects until resized or forced into a smaller field.
    const max=limit(field);
    const p = {h:item.h>max ? triangleHeight(max,field) : clamp(integer(item.h),Math.min(3,max),max),
      cut:Object.hasOwn(cuts,item.cut) ? item.cut : "full",
      mode:Object.hasOwn(modes,item.mode) ? item.mode : "sync",
      flipX:item.flipX === true, flipY:item.flipY === true};
    if(item.levels && typeof item.levels==="object" && ["ccw","square"].includes(p.mode)) {
      p.levels=cleanLevels(item.levels,p.mode==="square"?"square":"radial");
      p.mode=p.levels.rules[0].shape==="square" ? "square" : "ccw";
    }
    const e=extent(p), b=half(p);
    p.x = clamp(integer(item.x), e.l, W-1-e.r);
    p.y = clamp(integer(item.y-b)+b, e.t, H-1-e.b);
    p.ox = clamp(integer(item.ox*2)/2, 0, W-1);
    p.oy = clamp(integer(item.oy*2)/2, 0, H-1);
    // Shorten at the first boundary, preserving the direction of the stroke.
    const dx = integer(item.dx), dy = integer(item.dy);
    function reach(delta, before, after) {
      if (!delta) return 1;
      return (symmetric(p) ? Math.min(before,after) : delta < 0 ? before : after) / Math.abs(delta);
    }
    const t = Math.min(1, reach(dx,p.x-e.l,W-1-e.r-p.x), reach(dy,p.y-e.t,H-1-e.b-p.y));
    const margin=Math.min(p.x-e.l,W-1-e.r-p.x,p.y-e.t,H-1-e.b-p.y);
    const span=p.mode.startsWith("spiral") ? Math.abs(dx)+Math.abs(dy) : Math.max(Math.abs(dx),Math.abs(dy));
    const factor=joint(p) && span ? Math.min(t,margin/span) : t;
    p.dx = Math.round(dx*factor)||0;
    p.dy = Math.round(dy*factor)||0;
    if (p.mode.startsWith("spiral") && Math.abs(p.dx)+Math.abs(p.dy)>margin) p.dy-=Math.sign(p.dy);
    return p;
  }

  // Nested motion uses the same coordinate system and first heading as the editor.
  // Level 1 runs fastest. Only a completed inner cycle advances the next level.
  const graded=p=>p.mode==="square" || (p.mode==="ccw" && p.levels);
  function cleanRule(source,shape="square") {
    const input=source?.layers;
    const layers=Array.isArray(input) && input.length ? input.slice(0,8) : [{}];
    return {
      shape:["square","radial"].includes(source?.shape) ? source.shape : shape,
      clockwise:source?.clockwise===true,
      passes:Array.from({length:4},(_,i)=>clamp(integer(source?.passes?.[i]),1,99)|1),
      layers:layers.map(l=>({step:clamp(integer(l?.step),1,4096),loops:clamp(integer(l?.loops),1,99)}))
    };
  }
  function cleanLevels(source,shape) {
    const split=["frame","row"].includes(source?.split)?source.split:"all";
    const rules={0:cleanRule(source?.rules?.[0],shape)};
    for(let k=1;k<=16;k++) if(source?.rules?.[k]) rules[k]=cleanRule(source.rules[k],rules[0].shape);
    return {split,rules};
  }
  // 1,2 -> 1; 3,4 -> 2; 5,6 -> 1; 7,8 -> 3. As in level-scale.js.
  function motionDigit(number) {
    const n=number+(number&1);
    return 31-Math.clz32(n & -n);
  }
  const compiled=new WeakMap();
  function levelPlan(p) {
    const n=length(p);
    const found=compiled.get(p);
    if(found && found.n===n && found.source===p.levels) return found;
    const {split,rules}=cleanLevels(p.levels,p.mode==="ccw"?"radial":"square");
    const keys=split==="all" ? [0] : Object.keys(rules).map(Number);
    const plans={};
    let cycle=1;
    for(const key of keys) {
      const rule=rules[key], box=rule.shape==="square";
      const total=rule.passes.reduce((a,b)=>a+b);
      const parts=rule.layers.slice(0,n);
      let duration=1;
      const layers=parts.map(({step,loops},i)=>{
        const radius=Math.floor(n*(i+1)/parts.length)-Math.floor(n*i/parts.length);
        // A diagonal side runs from one axis tip to the next in r steps.
        const stride=box && Math.abs(p.dx)===Math.abs(p.dy) ? step*2 : step;
        const steps=Math.ceil((box?2:1)*radius/stride);
        const count=box ? total*steps : 1+total*steps;
        const part={step:stride,radius,steps,count,interval:duration};
        duration*=count*loops;
        return part;
      });
      plans[key]={layers,box,total,passes:rule.passes,clockwise:rule.clockwise};
      // Digit k owns two frames every 2^(k+1) frames.
      if(key && split==="frame") duration*=2**key*(duration%2 ? 2 : 1);
      if(Number.isSafeInteger(duration) && Number.isSafeInteger(cycle)) {
        let a=duration,b=cycle;
        while(b) [a,b]=[b,a%b];
        cycle=cycle/a*duration;
      } else cycle=Infinity;
    }
    const plan={n,source:p.levels,keys,plans,split,cycle:Number.isSafeInteger(cycle)?cycle:Infinity};
    compiled.set(p,plan);
    return plan;
  }
  function levelPositions(p,frame) {
    const {n,split,plans,keys}=levelPlan(p);
    const digit=split==="frame" ? motionDigit(frame+1) : 0;
    const selected=split==="row" ? keys : [plans[digit]?digit:0];
    return selected.map(key=>{
      const {layers,box,total,passes}=plans[key];
      const time=split==="frame" && key ? 2*Math.floor(frame/2**(key+1))+frame%2 : frame;
      let a=0,b=0;
      for(const {step,radius:r,steps,count,interval} of layers) {
        const t=Math.floor(time/interval)%count;
        if(!box && !t) continue;
        let pass=box ? Math.floor(t/steps) : (t-1)%total,side=0;
        while(pass>=passes[side]) pass-=passes[side++];
        if(box) {
          const d=(Math.min(2*r,(t%steps)*step)-r)*(pass%2 ? -1 : 1);
          a+=[d,r,-d,-r][side];
          b+=[r,-d,-r,d][side];
        } else {
          const d=Math.min(r,(1+Math.floor((t-1)/total))*step)*(pass%2 ? -1 : 1);
          a+=[d,0,-d,0][side];b+=[0,-d,0,d][side];
        }
      }
      if(plans[key].clockwise) b=-b;
      const scale=box ? Math.abs(p.dx)+Math.abs(p.dy) : n;
      const pos=point(p.x+Math.round((a*p.dx-b*p.dy)/scale),p.y+Math.round((a*p.dy+b*p.dx)/scale));
      if(split==="row" && keys.length>1) pos.rowRule=key;
      return pos;
    });
  }

  function period(p) {
    const n = length(p);
    if (!n || p.mode === "stop") return 1;
    if (graded(p)) return levelPlan(p).cycle;
    if (p.mode.startsWith("spiral")) return (2*n+1)**2;
    if (joint(p)) return 4*n+1;
    if (p.mode === "wrap") return n+1;
    if (p.mode === "pendulum") return 2*n+1;
    return 2*n;
  }
  function paths(p) {
    return p.evenRoute ? [p, p.evenRoute] : [p];
  }
  // Period of the motion phases only. Accumulated bit patterns can differ on the next pass.
  function motionPeriod(items) {
    if (items.flatMap(paths).some(p=>!Number.isFinite(period(p)))) return null;
    if (typeof BigInt !== "function") {
      const integers = window.JSBI;
      return items.flatMap(paths).reduce((cycle, route) => {
        const length = integers.BigInt(period(route));
        let a = cycle, b = length;
        while (integers.toNumber(b)) [a, b] = [b, integers.remainder(a, b)];
        return integers.multiply(integers.divide(cycle, a), length);
      }, integers.BigInt(1));
    }
    return items.flatMap(paths).reduce((cycle,p)=>{
      const n=BigInt(period(p));
      let a=cycle,b=n;
      while (b) [a,b]=[b,a%b];
      return cycle/a*n;
    },BigInt(1));
  }
  function direction(p) {
    return (Math.round(Math.atan2(-p.dy,p.dx)*180/Math.PI)+360)%360;
  }
  function positions(p, frame) {
    const n = length(p), t = frame % period(p);
    const at = d => point(p.x + Math.round(p.dx*d/n), p.y + Math.round(p.dy*d/n));
    if (!n || p.mode === "stop") return [point(p.x,p.y)];
    if (graded(p)) return levelPositions(p,frame);
    if (joint(p)) {
      // Work in the two perpendicular axes of the stroke. A closed formula
      // for a square spiral keeps backward seeks independent of playback.
      let a=0,b=0;
      if (t && p.mode.startsWith("spiral")) {
        const ring=Math.ceil((Math.sqrt(t+1)-1)/2), side=2*ring;
        const k=t-(side-1)**2;
        if (k<side) {a=ring;b=k-ring+1;}
        else if (k<2*side) {a=ring-(k-side)-1;b=ring;}
        else if (k<3*side) {a=-ring;b=ring-(k-2*side)-1;}
        else {a=k-3*side-ring+1;b=-ring;}
      } else if (t) {
        const d=Math.ceil(t/4);
        const rays=p.mode==="cross" ? [[d,0],[-d,0],[0,d],[0,-d]] : [[d,0],[0,d],[-d,0],[0,-d]];
        [a,b]=rays[(t-1)%4];
      }
      if (p.mode.endsWith("ccw")) b=-b;
      return [point(p.x+Math.round((a*p.dx-b*p.dy)/n),p.y+Math.round((a*p.dy+b*p.dx)/n))];
    }
    if (p.mode === "pendulum") return [at(t%2 ? (t+1)/2 : -t/2)];
    const d = Math.min(t, 2*n-t);
    if (p.mode === "double" || p.mode === "inward") {
      const k = p.mode === "double" ? d : n-d;
      return k ? [at(k),at(-k)] : [at(0)];
    }
    return [at(d)];
  }

  function anchors(p, center = p) {
    const {x,y} = center, r = radius(p), b = half(p);
    const sideY=p.cut==="top" ? y-b+r : p.cut==="bottom" ? y+b-r : y;
    const all=[point(x,y-b),point(x+r,sideY),point(x,y+b),point(x-r,sideY)];
    const vertices=cornersOf[p.cut].map(i=>all[i]);
    const mids = vertices.map((v,i) => {
      const w = vertices[(i+1)%vertices.length];
      return point((v.x+w.x)/2,(v.y+w.y)/2);
    });
    const centerOfMass=vertices.reduce((sum,v)=>point(sum.x+v.x,sum.y+v.y),point(0,0));
    return [...vertices,...mids,point(centerOfMass.x/vertices.length,centerOfMass.y/vertices.length)];
  }

  // Integer cell centres satisfy four pairs of bounds: x, y, x+y, x-y.
  // This also covers half diamonds and legacy shapes with two middle rows.
  function footprint(p,{x,y}=p) {
    const e=extent(p), r=half(p), l=x-e.l, h=x+e.r, t=y-e.t, b=y+e.b;
    return {l,h,t,b,lo:Math.max(x+y-r,l+t),hi:Math.min(x+y+r,h+b),
      min:Math.max(x-y-r,l-b),max:Math.min(x-y+r,h-t)};
  }
  function commonRows(a,b,dx=0,dy=0) {
    // Cells in a whose neighbour at (dx,dy) lies in b.
    const l=Math.max(a.l,b.l-dx), h=Math.min(a.h,b.h-dx);
    if (l>h || a.b<b.t-dy || a.t>b.b-dy) return;
    const lo=Math.max(a.lo,b.lo-dx-dy), hi=Math.min(a.hi,b.hi-dx-dy);
    const min=Math.max(a.min,b.min-dx+dy), max=Math.min(a.max,b.max-dx+dy);
    if (lo>hi || min>max) return;
    const t=Math.max(a.t,b.t-dy,lo-h,l-max,Math.ceil((lo-max)/2));
    const bottom=Math.min(a.b,b.b-dy,hi-l,h-min,Math.floor((hi-min)/2));
    if (t<=bottom) return {l,h,t,b:bottom,lo,hi,min,max};
  }
  const neighbours=[[1,0],[-1,0],[0,1],[0,-1]];
  function containsCell(p,x,y) {
    return x>=p.l && x<=p.h && y>=p.t && y<=p.b &&
      x+y>=p.lo && x+y<=p.hi && x-y>=p.min && x-y<=p.max;
  }
  function traceSeams(shapes,segment) {
    for (let i=0;i<shapes.length;i++) for (let j=i+1;j<shapes.length;j++) {
      const a=shapes[i],b=shapes[j];
      if (a.h+1<b.l || b.h+1<a.l || a.b+1<b.t || b.b+1<a.t || commonRows(a,b)) continue;
      for (const [dx,dy] of neighbours) {
        const rows=commonRows(a,b,dx,dy);
        if (!rows) continue;
        const masks=shapes.filter(c=>c!==a && c!==b && c.l<=rows.h+1 && c.h>=rows.l-1 &&
          c.t<=rows.b+1 && c.b>=rows.t-1);
        for (let y=rows.t;y<=rows.b;y++) {
          const right=Math.min(rows.h,rows.hi-y,rows.max+y);
          for (let x=Math.max(rows.l,rows.lo-y,rows.min+y);x<=right;x++) {
            if (masks.some(c=>containsCell(c,x,y)||containsCell(c,x+dx,y+dy))) continue;
            const u=x+dx/2,v=y+dy/2;
            segment(point(u-dy/2,v-dx/2),point(u+dy/2,v+dx/2),i,j);
          }
        }
      }
    }
  }

  function axisMarks(p) {
    const center=point(p.x,p.y);
    const marks=[center];
    for (const v of anchors(p).slice(0,cornersOf[p.cut].length)) {
      const mid=d=>Math.sign(d)*Math.round(Math.abs(d)/2);
      marks.push(point(center.x+mid(v.x-center.x),center.y+mid(v.y-center.y)));
    }
    return marks;
  }

  // Recheck the final grid coordinates, never the pre-rounding drag preview.
  // Background bits and the field axes have no second movable figure.
  function pairContact(p,q) {
    const a=footprint(p), b=footprint(q);
    if (!commonRows(a,b)) for (const [dx,dy] of neighbours) {
      const rows=commonRows(a,b,dx,dy);
      if (rows) return {name:"Стык",at:point(Math.max(rows.l,rows.lo-rows.t,rows.min+rows.t)+dx/2,rows.t+dy/2)};
    }
    const pa=anchors(p), qa=anchors(q);
    const same=(v,w)=>v.x===w.x && v.y===w.y;
    for (const [u,v,from,to] of [[p,q,pa,qa],[q,p,qa,pa]]) {
      const marks=axisMarks(v), target=end(v);
      for (const at of from) {
        if (to.some(w=>same(at,w))) return {name:"Опорная точка",at};
        if (same(at,target)) return {name:"Конец хода",at};
      }
      for (const at of [u,...from.slice(0,cornersOf[u.cut].length)])
        if (marks.some(w=>same(at,w))) return {name:"Отметка оси",at};
      const n=cornersOf[v.cut].length;
      for (const at of from) for (let j=0;j<n;j++) {
        const s=to[j], t=to[(j+1)%n];
        if ((at.x-s.x)*(at.x-t.x)<=0 && (at.y-s.y)*(at.y-t.y)<=0 &&
            Math.abs((at.x-s.x)*(t.y-s.y)-(at.y-s.y)*(t.x-s.x))<1e-8)
          return {name:"Грань",at};
      }
    }
    if (p.x===q.x || p.y===q.y) return {name:p.x===q.x?"Вертикаль":"Горизонталь"};
  }

  function inRows(value,n) {
    if (!Number.isFinite(value) || !n || !value) return String(value);
    const amount=Math.abs(value);
    let formula="", error=Infinity;
    for (const divisor of [1,2,4,8,16]) {
      const m=Math.round(amount*divisor/n);
      if (!m || (divisor>1 && m%2===0)) continue;
      const delta=amount-m*n/divisor;
      if (Math.abs(delta)>=error || Math.abs(delta)>Math.max(1,amount/4) ||
          (divisor>=8 && Math.abs(delta)>2)) continue;
      error=Math.abs(delta);
      formula=(m===1?"":m)+"N"+(divisor===1?"":"/"+divisor)+
        (delta ? (delta>0?"+":"−")+Math.abs(delta) : "");
    }
    return formula ? value+" = "+(value<0?"−("+formula+")":formula) : String(value);
  }

  function describeShape(p,frame) {
    const e=extent(p), pair=q=>"("+q.x+", "+q.y+")";
    const kind=p.cut==="full" ? "Ромб" : "Треугольник "+cuts[p.cut][0];
    const size=(e.l+e.r+1)+" × "+(e.t+e.b+1);
    const reflection=[p.flipX?"слева направо":"",p.flipY?"сверху вниз":""].filter(Boolean);
    const path=length(p) && p.mode!=="stop"
      ? " · Δ "+pair({x:p.dx,y:p.dy})+" · длина "+Number(Math.hypot(p.dx,p.dy).toFixed(2))+" · "+direction(p)+"°"
      : "";
    return [
      kind+" "+size+(p.cut==="full"?"":" из ромба высотой "+p.h),
      "Начало "+pair(p)+(path?" → "+pair(end(p)):"")+" · центр осей "+pair({x:p.ox,y:p.oy}),
      modes[p.mode]+path+" · период хода "+period(p),
      "В кадре "+(frame ? positions(p,frame-1).map(pair).join(" и ") : "—")+
        (reflection.length?" · отражение "+reflection.join(" и "):"")
    ];
  }

  // Each pass reads the same previous field, including the halo of its cone.
  // Merge only its change into the common result, as in simultaneousPasses.
  function makeRenderer(core = MAYATNIK) {
    let tile = new Int8Array(0), result;
    return function advance(field, items, at, mode, draw, corners, offsets, seeds, rowOrigin=0, zeroPairEmpty=false, gateZeros=false, zeroVoidEmpty=false, zeroPairOne=false, counts=null) {
      const {W,H,val} = field;
      const single=items.length===1 && !items[0].evenRoute && corners.size===1 && offsets.length===1 &&
        !["double","inward"].includes(items[0].mode) && items[0].levels?.split!=="row";
      if (!single && result?.length !== val.length) result = new Int8Array(val.length);
      const output=single ? val : result;
      if (!single) output.set(val);
      const inverse = Number(mode === "xnor"), parity = mode === "xor" || inverse;
      let first = H, last = 0, column = 0;
      for (const shape of items) for (const p of paths(shape)) {
        // Index zero is the first (odd) field row. Test final coordinates, after
        // vertical motion, clipping and reflection, never the local tile index.
        const rowParity = shape.evenRoute ? (rowOrigin + Number(p !== shape)) & 1 : -1;
        const r = radius(p), w = 2*r+3, h = p.h, e=extent(p);
        if (tile.length < w*h) tile = new Int8Array(w*h);
        const local = {W:w,H:h,val:tile.subarray(0,w*h)};
        const contributions = counts && new Uint32Array(w*h);
        const sx = p.flipX ? -1 : 1, sy = p.flipY ? -1 : 1;
        const now=positions(p,at), prior=gateZeros && at ? positions(p,at-1) : null;
        for (const pos of now) for (const offset of offsets) {
          const acceptsRow=row=>{
            if(rowParity>=0 && (row&1)!==rowParity) return false;
            if(pos.rowRule===undefined) return true;
            const digit=motionDigit(Math.abs(row-rowOrigin)+1);
            return (p.levels.rules[digit] ? digit : 0)===pos.rowRule;
          };
          const x = clamp(pos.x+offset,e.l,W-e.r-1), top = pos.y-half(p);
          let lo = pos.y-e.t, hi = pos.y+e.b;
          if (rowParity >= 0) {
            if ((lo & 1) !== rowParity) lo++;
            if ((hi & 1) !== rowParity) hi--;
            if (lo > hi) continue;
          }
          first = Math.min(first,lo);
          last = Math.max(last,hi+1);
          column = x;
          const startRow = p.flipY ? top+h-1 : top;
          const origin = startRow*W + x;
          for (const corner of corners) {
            for (let y=0; y<h; y++) {
              const row = origin+y*sy*W;
              const start = y*w;
              if (row<0 || row>=val.length) {tile.fill(-1,start,start+w);continue;}
              if (sx === 1 && x>r && x+r+1<W) tile.set(val.subarray(row-r-1,row+r+2),start);
              else for (let j=-r-1; j<=r+1; j++) {
                const c = x+sx*j;
                tile[start+r+1+j] = c<0 || c>=W ? -1 : val[row+sx*j];
              }
            }
            const last=prior?.[now.indexOf(pos)] ?? prior?.[0];
            const dx=last ? sx*Math.sign(x-clamp(last.x+offset,e.l,W-e.r-1)) : 0;
            contributions?.fill(0);
            draw(local,r+1,corner,dx,contributions,p);
            if (seeds) {
              const ax = corner === 1 ? r : corner === 2 ? -r : 0;
              const ay = corner === 3 ? h-1 : corner ? r : 0;
              const dy=(ay-half(p))*sy;
              if (dy>=-e.t && dy<=e.b && ax*sx>=-e.l && ax*sx<=e.r &&
                  acceptsRow(startRow+ay*sy)) seeds.add(origin+ay*sy*W+ax*sx);
            }
            for (let y=0; y<h; y++) {
              const row = origin+y*sy*W, start = y*w+r+1, span = Math.min(r,y,h-1-y);
              // Crop the contribution itself. Hidden cells never enter the field,
              // its checkpoints, phase samples or the sequence search.
              const dy=(y-half(p))*sy;
              if (dy < -e.t || dy > e.b || !acceptsRow(startRow+y*sy)) continue;
              const left=Math.min(span,p.flipX?e.r:e.l), right=Math.min(span,p.flipX?e.l:e.r);
              for (let j=-left;j<=right;j++) {
                const i = row+sx*j, next = tile[start+j], old = val[i];
                if (counts) counts[i]+=contributions[start+j];
                if (zeroPairEmpty && next < 0 && old === 0 && output[i] === 0) output[i] = -1;
                if (old === next || next < 0) continue;
                const bit = old >= 0 && parity ? old ^ next ^ inverse : next;
                output[i] = single ? next : core.accumulateBit(output[i],bit,mode,zeroPairEmpty,null,i,zeroVoidEmpty,zeroPairOne);
              }
            }
          }
        }
      }
      if (!single) val.set(output);
      return {first,last,column};
    };
  }

  // Shared by the constructor and the manual routes on the same bit grid.
  function nearestMagnet({field,items,index,current,unit,drag,axes=true,excludeSelf=true},points,center) {
    const {W,H,val}=field, threshold=Math.min(9/unit,Math.max(1,radius(drag.original)/3));
    const targets=[{x:(W-1)/2,y:(H-1)/2,label:"Центр поля"}],edges=[];
    const centers=[{...targets[0],label:"поля"}];
    const marks=[targets[0]], adjacent=[];
    for (const [u,v] of neighbours) marks.push({x:(W-1)*(2+u)/4,y:(H-1)*(2+v)/4,label:"Середина полуоси поля"});
    for (const x of [0,(W-1)/2,W-1]) for (const y of [0,(H-1)/2,H-1])
      targets.push({x,y,label:"Граница поля"});
    for (const [i,item] of items.entries()) for (const p of paths(item)) {
      if (drag.group?.has(i)) continue;
      const self=i===index && p===current;
      if (self && excludeSelf) continue;
      const shape=self?drag.original:p;
      centers.push({x:shape.x,y:shape.y,label:"№"+(i+1)});
      axisMarks(shape).forEach((mark,j)=>marks.push({...mark,label:(j?"Середина полуоси":"Центр")+" №"+(i+1)}));
      if (center) adjacent.push({bounds:footprint(shape),number:i+1});
      const corners=anchors(shape), n=cornersOf[shape.cut].length;
      for(let j=0;j<n;j++) edges.push([corners[j],corners[(j+1)%n],i+1]);
      corners.forEach((v,j)=>targets.push({...v,label:(j<n?"Вершина":j<2*n?"Середина грани":"Центр")+" №"+(i+1)}));
      targets.push({...end(shape),label:"Конец хода №"+(i+1)});
    }
    const o=drag.original;
    if (axes && drag.kind!=="pivot") targets.push({x:o.ox,y:o.oy,label:"Центр осей"});
    let best;
    function offer(v,t,rank) {
      const dx=t.x-v.x, dy=t.y-v.y, d=Math.hypot(dx,dy);
      if (d>threshold || (best && (rank>best.rank || (rank===best.rank && d>=best.d)))) return;
      best={...t,dx,dy,rank,d};
    }
    // Project onto the drawn axes in field coordinates. Use the original
    // stroke so clipping at the edge cannot rotate the magnet mid-drag.
    const aligned={};
    function axis(v,origin,ux,uy,label,rank) {
      const along=(v.x-origin.x)*ux+(v.y-origin.y)*uy;
      const x=origin.x+along*ux,y=origin.y+along*uy;
      if (Math.hypot(x-v.x,y-v.y)>threshold) return;
      const reach=Math.hypot(W,H);
      const guide=[point(x-ux*reach,y-uy*reach),point(x+ux*reach,y+uy*reach)];
      offer(v,{x,y,label,lines:[guide]},rank);
      if ((v===center || drag.kind==="pivot") && (!ux || !uy)) {
        const key=ux ? "y" : "x", delta=ux ? y-v.y : x-v.x;
        if (!aligned[key] || Math.abs(delta)<Math.abs(aligned[key].delta))
          aligned[key]={delta,guide};
      }
    }
    if (axes && drag.kind==="move") {
      const pivot=point(o.ox,o.oy), d=Math.hypot(o.dx,o.dy);
      const ux=d ? o.dx/d : 1, uy=d ? o.dy/d : 0;
      for (const v of [center,...points.slice(0,cornersOf[o.cut].length)]) {
        const rank=v===center ? .25 : .5;
        axis(v,pivot,ux,uy,"Ось хода",rank);
        axis(v,pivot,-uy,ux,"Поперечная ось",rank);
      }
    }
    if (drag.kind==="move" || drag.kind==="pivot" || drag.kind==="end") {
      const v=center || points[0];
      if (drag.kind==="end") {
        axis(v,o,1,0,"Горизонтальный ход",.125);
        axis(v,o,0,1,"Вертикальный ход",.125);
      }
      for (const c of centers) {
        axis(v,c,1,0,"Горизонталь "+c.label,.25);
        axis(v,c,0,1,"Вертикаль "+c.label,.25);
      }
      // Allow the two coordinates to follow different figures.
      if (aligned.x && aligned.y) {
        const dx=aligned.x.delta, dy=aligned.y.delta;
        best={x:v.x+dx,y:v.y+dy,dx,dy,label:"Оси X и Y",rank:.125,d:Math.hypot(dx,dy),
          lines:[aligned.x.guide,aligned.y.guide]};
      }
    }
    const vertices=center ? [point(center.x,center.y),...points.slice(0,cornersOf[o.cut].length)] : points;
    const triangleVertex = drag.triangleVertex ??= window.MayatnikRhombAreaFill?.triangleVertexIndex({W,H,val});
    if (triangleVertex) for (const v of vertices) {
      const vertex = triangleVertex(v.x,v.y,threshold);
      if (vertex) offer(v,{x:vertex[0],y:vertex[1],label:"Вершина перевёрнутого треугольника"},-.5);
    }
    for (const v of vertices) for (const mark of marks) offer(v,mark,0);
    if (center) {
      const base=point(integer(center.x),integer(center.y-half(o))+half(o));
      const a=footprint(o,base);
      // A geometric edge passes through bit centres. Place the next diamond
      // one cell beyond that line and verify actual cell adjacency.
      for (const {bounds:b,number} of adjacent) {
        for (const [lo,hi,u,v] of [["l","h",1,0],["t","b",0,1],["lo","hi",1,1],["min","max",1,-1]]) {
          for (const d of [b[lo]-a[hi]-1,b[hi]-a[lo]+1]) {
            if (Math.abs(d)>threshold*2+2) continue;
            const sx=u && v ? Math.round((d+center.x-base.x-v*(center.y-base.y))/2) : u*d;
            const sy=v*(d-u*sx);
            const pos=point(base.x+sx,base.y+sy);
            const dx=pos.x-center.x,dy=pos.y-center.y,distance=Math.hypot(dx,dy);
            if (distance>threshold || (best && best.rank<=0 && best.d<=distance)) continue;
            const q=footprint(o,pos);
            if (q.l<0 || q.t<0 || q.h>=W || q.b>=H || commonRows(q,b)) continue;
            for (const [i,j] of neighbours) {
              const row=commonRows(q,b,i,j);
              if (!row) continue;
              const x=Math.max(row.l,row.lo-row.t,row.min+row.t);
              best={x:x+i/2,y:row.t+j/2,dx,dy,d:distance,rank:-1,label:"Стык с №"+number};
              break;
            }
          }
        }
      }
    }
    for (const v of points) {
      for (const t of targets) offer(v,t,0);
      for (const x of [0,W-1]) offer(v,{x,y:v.y,label:"Край поля"},1);
      for (const y of [0,H-1]) offer(v,{x:v.x,y,label:"Край поля"},1);
      for(const [a,b,n] of edges) {
        const x=b.x-a.x, y=b.y-a.y;
        if (!x && !y) continue;
        const t=clamp(((v.x-a.x)*x+(v.y-a.y)*y)/(x*x+y*y),0,1);
        offer(v,{x:a.x+x*t,y:a.y+y*t,label:"Грань №"+n},1);
      }
      const reach=Math.min(3,Math.ceil(threshold));
      for (let y=Math.max(0,integer(v.y)-reach);y<=Math.min(H-1,integer(v.y)+reach);y++)
        for (let x=Math.max(0,integer(v.x)-reach);x<=Math.min(W-1,integer(v.x)+reach);x++)
          if (val[y*W+x]>=0) offer(v,{x,y,label:"Бит "+val[y*W+x]+" · "+x+" × "+y},2);
    }
    return best;
  }

  function mount({root,board,canvas,toggle,field,rows,motion,readOnly=false,openPresets,refresh,change,resize,maxHeight,sample,save,stop,switchScene,buildMode,chooseMode,locked,phases,togglePhases,storageSuffix=""}) {
    const key = "zerk_romb_builder_v1"+storageSuffix;
    const panel = document.createElement("section");
    panel.id = "romb-builder-tools";
    panel.setAttribute("aria-label","Конструктор хода");
    panel.hidden = true;
    panel.innerHTML = `<div class="rb-grip" title="Переместить инструменты">⠿ <output></output> <span class="rb-motion"></span></div>
      <div class="rb-strip rb-routes" role="group" aria-label="Ход выбранного ромба" hidden></div>
      <div class="rb-tools"><div class="rb-groups"></div><div class="rb-info"><label>Высота <input type="number" min="3" step="1" aria-label="Высота ромба в строках"></label><div class="rb-tip"></div></div></div>`;
    board.append(panel);
    const groups = panel.querySelector(".rb-groups"), info = panel.querySelector(".rb-motion");
    const height = panel.querySelector("input"), title = panel.querySelector("output"), tip = panel.querySelector(".rb-tip");
    const buttons = {}, routes=panel.querySelector(".rb-routes");
    // The same movable panel owns both sets of tools. Move the original
    // controls, keeping their popup, input and pointer handlers intact.
    const bar=document.createElement("div");
    bar.className="rb-modes";
    bar.setAttribute("role","group");
    bar.setAttribute("aria-label","Конструктор хода");
    const fourPanel=document.createElement("div");
    fourPanel.className="rb-four";
    fourPanel.hidden=true;
    const fourCommands=document.createElement("div");
    fourCommands.className="rb-four-commands";
    const paceSlots=[];
    function command(label,description,action,el=document.createElement("button")) {
      el.className="gz-hx rb-command";
      el.type="button";
      el.textContent=label;
      el.title=description;
      el.setAttribute("aria-label",description);
      el.dataset.userLabel="";
      el.hidden=false;
      el.addEventListener("click",()=>{ if (!locked() && !drag && !readOnly) action(el); });
      bar.append(el);
      return el;
    }
    function toggleGroups(mode) {
      if((mode==="free")===active) {
        if(!panel.classList.contains("rb-compact")) toggleEditor();
        return;
      }
      if(previewWalk) {previewWalk=false;guides=true;}
      panel.classList.remove("rb-folded");
      motion.select(mode);
      sync();
      refresh();
    }
    const free=command("С","Свободно · открыть или свернуть группы",()=>toggleGroups("free"));
    const four=command("4","4 фигуры · открыть или свернуть группы",
      ()=>toggleGroups("four"),motion.button);
    const projects=command("Проекты","Сохранить или открыть проект",el=>{stop();openPresets(el);});
    projects.setAttribute("aria-haspopup","dialog");
    let showMaps=true, previewWalk=false;
    function showWalk(editing) {
      if(editing) {
        levelOpen=true;
        showMaps=true;
        sync();
        return;
      }
      previewWalk=true;
      showMaps=false;
      guides=false;
      panel.classList.add("rb-folded");
      sync();
    }
    const mapsButton=command("40 карт","Показать или скрыть пять форм с восемью направлениями",()=>{
      showMaps=!showMaps;
      sync();refresh();
    });
    command("В новом окне ↗","Открыть построение в новом окне",motion.openWindow);
    const maps=window.RhombFreeMaps({root,panel,sample,normalize:normalizeRoute,choose:({cut,x,y})=>{
      if(!active || !current() || locked() || drag || readOnly || projectId || phases() || inWave()) return;
      edit(p=>{
        const n=length(p)||Math.max(1,radius(p));
        p.cut=cut;
        p.dx=x*n;p.dy=y*n;
        if(p.mode==="stop") p.mode="sync";
      });
    }});
    toggle.setAttribute("aria-controls",panel.id);
    panel.querySelector(".rb-grip").after(bar);
    fourPanel.append(makeGroup("assembly","Построение",fourCommands),
      makeGroup("directions","Ход четырёх фигур",motion.moves));
    panel.append(fourPanel);
    for (const control of motion.controls) {
      // The non-editable four-triangle route also uses the two pace buttons.
      if (control.dataset.fourPace) {
        const home=document.createComment("pace");
        control.before(home);
        const slot=document.createComment("pace");
        fourCommands.append(slot);
        paceSlots.push({home,slot,control});
      } else fourCommands.append(control);
    }
    function syncPanel(assembly,visible) {
      panel.hidden=!visible;
      panel.classList.toggle("rb-four-mode",assembly);
      panel.classList.toggle("rb-compact",!assembly && visible && (phases() || inWave()));
      fourPanel.hidden=!assembly;
      for (const {home,slot,control} of paceSlots) {
        const anchor=assembly ? slot : home;
        if (control.parentNode!==anchor.parentNode) anchor.after(control);
      }
      free.setAttribute("aria-pressed",String(!assembly));
      four.setAttribute("aria-pressed",String(assembly));
      const opened=visible && !panel.classList.contains("rb-folded");
      free.setAttribute("aria-expanded",String(!assembly && opened));
      four.setAttribute("aria-expanded",String(assembly && opened));
      exit.hidden=!visible;
      projects.hidden=!assembly;
      mapsButton.hidden=assembly;
      mapsButton.disabled=!items.length;
      mapsButton.setAttribute("aria-pressed",String(showMaps));
      if(!visible || assembly || !showMaps || !items.length || phases() || inWave()) maps.hide();
    }
    let active = false, items = [], index = 0, magnet = true, guides = true, axes = true;
    // A saved project still drives the generator while the editor is closed.
    let projectId = "";
    let undo = [], redo = [], drag, camera, handles = [], snap, hovered = "";
    let rowRoute = "odd";
    const editable = p => rowRoute === "even" && p?.evenRoute ? p.evenRoute : p;
    const current = () => editable(items[index]);
    const copyItem = p => p.evenRoute ? {...p,evenRoute:{...p.evenRoute}} : {...p};
    let links=[], showLinks=false, extraRows=0;
    const snapshot = () => ({items:items.map(copyItem),index,rowRoute,...(links.length ? {links:links.slice()} : {}),...(extraRows ? {extraRows} : {})});
    const capture = () => active ? {...snapshot(),magnet,guides,axes,...(showLinks ? {showLinks} : {}),...(projectId ? {projectId} : {})} : undefined;
    function linkedGroup(start) {
      const group=new Set([start]);
      for (const i of group) for (const [a,b] of links) {
        if (a===i) group.add(b);
        if (b===i) group.add(a);
      }
      return group;
    }
    function read(state) {
      extraRows=Number.isSafeInteger(state?.extraRows) && state.extraRows>0 && state.extraRows<=maxHeight(1) &&
        state.extraRows%4===0 ? state.extraRows : 0;
      items = Array.isArray(state?.items) ? state.items.filter(p=>p && typeof p==="object").slice(0,64).map(copyItem) : [];
      rowRoute = state?.rowRoute === "even" ? "even" : "odd";
      index = clamp(integer(state?.index),0,Math.max(0,items.length-1));
      links=[];
      if (Array.isArray(state?.links)) for (const pair of state.links.slice(0,64)) {
        if (!Array.isArray(pair)) continue;
        const [a,b]=pair;
        if (Number.isInteger(a) && Number.isInteger(b) && a>=0 && a<b && b<items.length && !linkedGroup(a).has(b))
          links.push([a,b]);
      }
    }
    function restore(state,assemblyProject) {
      routes.hidden=true;
      read(state);
      active = Array.isArray(state?.items);
      projectId = active ? (typeof state.projectId==="string" ? state.projectId : "") : (typeof assemblyProject==="string" ? assemblyProject : "");
      magnet = state?.magnet !== false;
      showLinks = state?.showLinks === true;
      axes = state?.axes !== false;
      guides = state?.guides !== false;
      drag = camera = snap = null;
      undo = []; redo = [];
      sync();
    }
    function fit() {
      if (!active) return;
      items = items.map(p=>normalize(p,field()));
      sync();
    }
    function addFirst() {
      const {W,H}=field(),h=triangleHeight(Math.min(W,H)/2-1,field());
      items.push({h,x:W/3,y:(H-1)/2,ox:(W-1)/2,oy:(H-1)/2,dx:Math.ceil(W/4),dy:0});
      index=0;
    }
    function showProject(id) {
      if (!active && !motion.active()) return;
      projectId = id;
      camera = drag = snap = null;
      routes.hidden = true;
      sync();
    }
    function keepOnField() {
      if(locked() || drag || (!active && !motion.active())) return;
      stop();
      if(previewWalk) {previewWalk=false; showMaps=true; guides=true;}
      showProject(motion.fieldId);
      persist();
      refresh();
    }
    function leave() {
      if (locked() || (!active && !motion.active())) return;
      if(previewWalk) {previewWalk=false; showMaps=true; guides=true;}
      stop();
      persist();
      motion.remember();
      if (!active) return motion.leave();
      active = false;
      projectId = "";
      sync();
      switchScene(false);
    }
    function toggleEditor() {
      if (locked()) return;
      if (projectId) {
        guides = true;
        showProject("");
        persist();
        refresh();
        return;
      }
      if ((active || motion.active()) && root.classList.contains("rb-focus") && !panel.classList.contains("rb-compact")) {
        const folded=panel.classList.toggle("rb-folded");
        if(previewWalk && !folded) {
          previewWalk=false;
          levelOpen=true;
          guides=true;
        }
        sync();
        toggle.setAttribute("aria-expanded",String(!folded));
        refresh();
        return;
      }
      if (active || motion.active()) return keepOnField();
      stop();
      switchScene(null);
      if (!motion.resume()) startFree();
    }
    function startFree() {
      let saved;
      try { saved = JSON.parse(localStorage.getItem(key)); } catch {}
      restore(saved);
      projectId = "";
      if (!active) addFirst();
      active = true;
      guides = true;
      // Don't clip a saved, taller project to the previous scene's dimensions.
      if (!extraRows) fit();
      switchScene(true,saved?.mode);
      persist();
    }
    toggle.hidden = false;
    if (!readOnly) toggle.addEventListener("click",toggleEditor);

    function persist() {
      if (readOnly) return;
      if (active) try { localStorage.setItem(key,JSON.stringify({...capture(),mode:buildMode()})); } catch {}
      save();
    }
    function sync() {
      const assembly=!active && motion.active();
      const editing = (active || assembly) && !readOnly && !projectId;
      root.classList.toggle("rb-editing",active && editing && !phases() && !inWave());
      root.classList.toggle("rb-focus", editing && !phases());
      if (!editing || phases() || inWave()) canvas.style.cursor="";
      toggle.setAttribute("aria-pressed",String(editing));
      for (const button of root.querySelectorAll("[data-builder-project]")) {
        const pressed = String(button.dataset.builderProject===projectId);
        if (button.getAttribute("aria-pressed")!==pressed) button.setAttribute("aria-pressed",pressed);
      }
      if (!editing) panel.classList.remove("rb-folded");
      toggle.setAttribute("aria-expanded",String(editing && !panel.classList.contains("rb-folded")));
      syncPanel(assembly,editing);
      syncLevels();
      if (!editing || phases() || inWave()) panel.style.translate="";
      if (!editing || assembly || !field()) return;
      const {W,H}=field(), empty=!items.length;
      const p=current() || {cut:"full",mode:"stop",dx:0,dy:0,h:""};
      height.disabled=empty;
      for (const id of ["remove","mode","reverse","mirrorX","mirrorY","center","top","bottom","left","right","clear","rows-all","rows-even","rows-odd"])
        buttons[id].disabled=empty;
      const split = !!items[index]?.evenRoute;
      const selectedRows = split ? rowRoute : "all";
      buttons["rows-swap"].disabled = !split;
      for (const key of ["all","even","odd"]) {
        buttons["rows-"+key].setAttribute("aria-pressed",String(!empty && key===selectedRows));
      }
      for(const id of ["top","left","right"]) {
        const el=root.querySelector("#romb-triangle"+(id==="top"?"":"-"+id));
        el?.setAttribute("aria-pressed",String(p.cut===id));
      }
      title.textContent = (empty?"Пусто":"№"+(index+1)+"/"+items.length)+"  ·  "+W+" × "+H;
      title.title="N = "+rows()+" · ширина "+inRows(W,rows())+" · высота "+inRows(H,rows());
      if (document.activeElement !== height) height.value = p.h;
      height.max = Math.max(p.h,triangleHeight(limit(field()),field()));
      const deg = direction(p);
      const prefix = split ? (rowRoute==="even" ? "Чёт" : "Нечёт")+" · " : "";
      const routeName=p.mode==="square" && Math.abs(p.dx)===Math.abs(p.dy) ? "По ромбу" :
        p.mode==="ccw" && p.levels ? "От центра" : modes[p.mode];
      const distance=graded(p) ? length(p)*(p.mode==="square" && (!p.dx || !p.dy) ? 2 : 1) : Number(Math.hypot(p.dx,p.dy).toFixed(1));
      info.textContent = empty ? "Добавьте ромб или откройте проект" : prefix+routeName+" · "+distance+" ∠ "+deg+"°";
      for (const id of Object.keys(cuts)) buttons[id].setAttribute("aria-pressed",String(p.cut===id));
      const pressed = {phases:phases(),mode:!routes.hidden,magnet,axes,guides,xor:buildMode()==="xor",xnor:buildMode()==="xnor"};
      for (const [id,on] of Object.entries(pressed)) buttons[id].setAttribute("aria-pressed",String(on));
      buttons.mode.querySelector("span").textContent = routeName+" ▾";
      buttons.mode.title = "Ход · "+prefix+routeName+". Выбрать маршрут";
      buttons.mode.setAttribute("aria-expanded",String(!routes.hidden));
      for (const id of Object.keys(modes)) buttons["route-"+id].setAttribute("aria-pressed",String(p.mode===id));
      buttons.mode.setAttribute("aria-label",buttons.mode.title);
      buttons.undo.disabled = !undo.length;
      buttons.redo.disabled = !redo.length;
      buttons.next.disabled=items.length<2;
      buttons.add.disabled=items.length>=64;
      buttons.copy.disabled=empty || items.length>=64;
      updatePlacement();
      syncLinks();
      hint();
      if (!drag) describe();
    }
    function hint() {
      tip.textContent = snap?.label || hovered || (drag?.moved && drag.kind.startsWith("size")
        ? "Серпинский · строк до середины "+((current().h+1)/2)
        : guides ? "Грань — сдвиг · вершина — размер · → ход" : "Тяните ромб для переноса · фон для сдвига обзора");
    }
    function button(id,label,name,action) {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "gz-hx rb-tool";
      el.dataset.rb = id;
      el.dataset.userLabel = "";
      el.title = name;
      el.setAttribute("aria-label",name);
      el.innerHTML = '<span class="gz-nm" aria-hidden="true"></span>';
      el.querySelector("span").textContent = label;
      el.addEventListener("click",()=>{ if (!locked() && !drag) action(); });
      el.addEventListener("pointerenter",()=>{hovered=el.title;hint();});
      el.addEventListener("pointerleave",()=>{hovered="";hint();});
      buttons[id] = el;
      return el;
    }
    function changed(before,poseFrame) {
      const resized=(before.extraRows||0)!==extraRows;
      if (resized) resize();
      else fit();
      if (JSON.stringify(before)!==JSON.stringify(snapshot())) {
        undo.push(before);
        if (undo.length>80) undo.shift();
        redo=[];
        // Fixing a pair is an editor operation, keep the displayed frame.
        if (!resized && JSON.stringify(before.items)!==JSON.stringify(items)) change(poseFrame);
      }
      sync(); persist(); refresh();
    }
    function edit(action) {
      const before = snapshot();
      stop();
      const item = items[index], p = current();
      action(p);
      if (item && item.evenRoute === p && items[index] === item) {
        item.h = p.h;
        item.cut = p.cut;
      }
      changed(before);
    }
    function history(from,to) {
      if (!from.length) return;
      stop(); to.push(snapshot()); read(from.pop());
      if ((to.at(-1).extraRows||0)!==extraRows) resize();
      else {
        fit();
        if (JSON.stringify(to.at(-1).items)!==JSON.stringify(items)) change();
      }
      persist(); refresh();
    }
    function duplicate(copy) {
      edit(()=>{
        if (!items[index]) return addFirst();
        const p={...items[index],h:triangleHeight(items[index].h,field())};
        const {W,H}=field();
        const d = Math.max(2,p.h+1);
        const choices = [[d,0],[-d,0],[0,d],[0,-d],[d/2,d/2],[-d/2,-d/2],[d/2,-d/2],[-d/2,d/2]];
        // Prefer a free starting point where a copy retains the entire stroke.
        function translated(x,y) {
          const move=q=>({...q,x:q.x+x,y:q.y+y});
          const next=move(p);
          if (copy && p.evenRoute) next.evenRoute=move(p.evenRoute);
          else delete next.evenRoute;
          return normalize(next,field());
        }
        function preservesStroke(q) {
          const same=(a,b)=>a.dx===b.dx && a.dy===b.dy;
          return same(p,q) && (!p.evenRoute || (same(p.evenRoute,q.evenRoute) &&
            q.x-p.x===q.evenRoute.x-p.evenRoute.x && q.y-p.y===q.evenRoute.y-p.evenRoute.y));
        }
        const candidates=choices.flatMap(([x,y])=>{
          const q=translated(x,y);
          if (!copy || preservesStroke(q)) return [q];
          let lo=0,hi=1, best={...p};
          for(let k=0;k<14;k++) {
            const t=(lo+hi)/2;
            const trial=translated(x*t,y*t);
            if (preservesStroke(trial)) {best=trial;lo=t;}
            else hi=t;
          }
          return [best];
        });
        const score = a => Math.min(...items.map(b=>Math.hypot(b.x-a.x,b.y-a.y)));
        const next = candidates.sort((a,b)=>score(b)-score(a))[0];
        if (!copy) Object.assign(next,{cut:"full",flipX:false,flipY:false,mode:"sync",dx:integer(W/6)*(next.x>W/2?-1:1),dy:0,ox:(W-1)/2,oy:(H-1)/2});
        items.push(next); index=items.length-1;
      });
    }
    function resizeTo(value,step=0) {
      if (!current()) return;
      if (!locked() && Number.isFinite(value)) edit(p=>{p.h=triangleHeight(value,field(),step);});
      height.value=current().h;
    }
    height.title="Высота ромба Серпинского · 3, 7, 15, 31, 63, 127, 255, 511… Колесо или ↑ ↓ меняют уровень";
    height.addEventListener("change",()=>resizeTo(height.valueAsNumber));
    height.addEventListener("keydown",e=>{
      if (e.key==="Enter") height.blur();
      if (e.key==="ArrowUp" || e.key==="ArrowDown") {
        e.preventDefault();
        resizeTo(height.valueAsNumber,e.key==="ArrowUp"?1:-1);
      }
    });
    height.addEventListener("wheel",e=>{
      if (current() && !locked() && e.deltaY) {e.preventDefault();resizeTo(current().h,-Math.sign(e.deltaY));}
    },{passive:false});
    canvas.addEventListener("keydown",e=>{
      if (readOnly || !active || projectId || locked() || drag || phases() || inWave()) return;
      if (guides && e.key==="Delete" && items.length>1) {e.preventDefault();buttons.remove.click();}
      if (e.ctrlKey || e.metaKey) {
        const id=e.code==="KeyZ" ? (e.shiftKey?"redo":"undo") : e.code==="KeyY"?"redo":guides && e.code==="KeyD"?"copy":"";
        if (id) {e.preventDefault();buttons[id].click();}
      }
    });
    function view(action) { action(); sync(); persist(); refresh(); }
    button("add","Добавить","Добавить ромб текущей высоты",()=>duplicate(false));
    button("copy","Копировать","Копировать ромб вместе с ходом",()=>duplicate(true));
    button("next","Следующая","Выбрать следующий ромб",()=>view(()=>index=(index+1)%items.length));
    button("remove","Удалить","Убрать выбранный ромб",()=>edit(()=>{items.splice(index,1);
      links=links.filter(pair=>!pair.includes(index)).map(pair=>pair.map(i=>i>index ? i-1 : i));
      index=Math.max(0,Math.min(index,items.length-1));
      if (!items.length) routes.hidden=true;
    }));
    button("clear","Очистить","Очистить поле · отмена ↶",()=>edit(()=>{
      items=[];links=[];index=0;routes.hidden=true;
    }));
    button("presets","Проекты","Заготовки · сохранить или открыть в конструкторе",()=>{
      stop();openPresets(buttons.presets);
    });
    buttons.presets.setAttribute("aria-haspopup","dialog");
    button("axes","Оси","Перпендикулярные оси и центр отражения",()=>view(()=>axes=!axes));
    button("magnet","Привязка","Привязка к осям, граням, вершинам, битам и перевёрнутым треугольникам · Alt для свободного движения",()=>view(()=>magnet=!magnet));
    const linkList=document.createElement("div"), linkStatus=document.createElement("span");
    linkList.className="rb-links";
    linkList.setAttribute("role","group");
    linkList.setAttribute("aria-label","Магниты выбранной фигуры");
    linkList.append(linkStatus);
    panel.append(linkList);
    tip.before(button("links","Магниты","Магниты выбранной фигуры · закрепить или отцепить для совместного переноса",()=>view(()=>{
      showLinks=!showLinks;
      if (showLinks) {guides=true;routes.hidden=true;}
    })));
    // Symmetric, even margins keep the centre and odd/even row routes intact.
    function placement(direction) {
      const item=items[index], p=current(), {W,H}=field();
      if (!item) return {error:"Сначала добавьте ромб"};
      let dx=0,dy=0, margin=2*Math.ceil(item.h/2), target;
      if (direction) {
        if (links.some(pair=>pair.includes(index))) return {error:"Сначала отцепите фигуру в «Магнитах»"};
        let best=Infinity;
        for (const [i,other] of items.entries()) if (i!==index) {
          const q=editable(other), distance=Math.hypot(p.x-q.x,p.y-q.y);
          if (distance<best) {target=i;best=distance;}
        }
        if (target===undefined) return {error:"Добавьте вторую фигуру"};
        const q=editable(items[target]), a=extent(p), b=extent(q);
        dx=q.x-p.x;
        dy=q.y-p.y+(direction<0 ? -b.t-a.b-1 : b.b+a.t+1);
        let missing=0;
        for (const route of paths(item)) {
          const e=extent(route);
          if (route.x+dx<e.l || route.x+dx+e.r>=W) return {error:"У края поля не хватает ширины"};
          missing=Math.max(missing,e.t-route.y-dy,route.y+dy+e.b+1-H);
        }
        if (!missing) margin=0;
        else margin=Math.max(margin,2*Math.ceil(missing/2));
      }
      if (margin && H+2*margin>maxHeight(W)) return {error:"Достигнут предел высоты поля"};
      return {dx,dy,margin,target};
    }
    function placeVertically(direction) {
      const move=placement(direction);
      if (move.error) return;
      edit(()=>{
        extraRows+=2*move.margin;
        for (const [i,item] of items.entries()) for (const route of paths(item)) {
          route.y+=move.margin;
          route.oy+=move.margin;
          if (i===index) {route.x+=move.dx;route.y+=move.dy;}
        }
      });
    }
    const placementButtons=[["above","Сверху",-1],["grow","Расширить",0],["below","Снизу",1]];
    for (const [id,sign,direction] of placementButtons) tip.before(button(id,sign,"",()=>placeVertically(direction)));
    function updatePlacement() {
      for (const [id,,direction] of placementButtons) {
        const el=buttons[id], move=placement(direction);
        el.disabled=!!move.error;
        el.title=move.error ? (direction<0?"Поставить сверху":direction>0?"Поставить снизу":"Расширить поле")+" · "+move.error
          : (direction ? "Поставить встык "+(direction<0?"над":"под")+" №"+(move.target+1)
          : "Расширить поле сверху и снизу на "+move.margin+" строк · отмена ↶");
        el.setAttribute("aria-label",el.title);
      }
    }
    function toggleLink(i) {
      const pair=links.find(pair=>pair.includes(index) && pair.includes(i));
      if (!pair && (linkedGroup(index).has(i) || !pairContact(current(),editable(items[i])))) return;
      edit(()=>{
        if (pair) links=links.filter(edge=>edge!==pair);
        else links.push([Math.min(index,i),Math.max(index,i)]);
      });
    }
    let shownLinks=[];
    function syncLinks() {
      buttons.links.setAttribute("aria-pressed",String(showLinks));
      buttons.links.setAttribute("aria-expanded",String(showLinks));
      linkList.hidden=!showLinks;
      shownLinks=[];
      if (!showLinks) return;
      const group=linkedGroup(index);
      // Limit the list to the selected figure, even in a 64-figure project.
      for (let i=0;i<items.length;i++) {
        if (i===index) continue;
        const q=editable(items[i]), p=current();
        if (!Object.hasOwn(cornersOf,p.cut) || !Object.hasOwn(cornersOf,q.cut)) continue;
        const contact=pairContact(p,q), pinned=links.some(pair=>pair.includes(index) && pair.includes(i));
        if (!contact && !pinned) continue;
        shownLinks.push({i,contact,pinned});
      }
      linkStatus.textContent=shownLinks.length ? "Магниты №"+(index+1) : "У выбранной фигуры нет магнитов";
      for (const child of linkList.querySelectorAll("button"))
        child.hidden=!shownLinks.some(({i})=>child.dataset.rb==="link-"+i);
      for (const {i,contact,pinned} of shownLinks) {
        const key="link-"+i, indirect=!pinned && group.has(i);
        const el=buttons[key] || button(key,"","",()=>toggleLink(i));
        if (!el.parentNode) linkList.append(el);
        const action=indirect?"Уже связаны через другие фигуры":pinned?"Отцепить":"Закрепить для переноса";
        const name="№"+(index+1)+" ↔ №"+(i+1)+" · "+(contact?.name || "Смещены")+" · "+action;
        if (hovered && hovered===el.title) hovered=name;
        el.title=name;
        el.setAttribute("aria-label",el.title);
        el.setAttribute("aria-pressed",String(pinned));
        el.querySelector("span").textContent=(pinned?"Отцепить":indirect?"Связаны":"Сцепить")+" №"+(i+1);
        el.disabled=indirect;
        el.hidden=false;
      }
    }
    button("mirrorX","Отразить ↔","Отразить слева направо через центр осей",()=>edit(p=>{p.x=2*p.ox-p.x;p.dx=-p.dx;p.flipX=!p.flipX;
      if(p.cut==="left"||p.cut==="right") p.cut=p.cut==="left"?"right":"left";
      reflectTurn(p);}));
    button("mirrorY","Отразить ↕","Отразить сверху вниз через центр осей",()=>edit(p=>{p.y=2*p.oy-p.y;p.dy=-p.dy;p.flipY=!p.flipY;
      if(p.cut==="top"||p.cut==="bottom") p.cut=p.cut==="top"?"bottom":"top";
      reflectTurn(p);}));
    function reflectTurn(p) {
      if(p.levels || p.mode==="square") {
        p.levels=cleanLevels(p.levels,p.mode==="ccw"?"radial":"square");
        for(const rule of Object.values(p.levels.rules)) rule.clockwise=!rule.clockwise;
        return;
      }
      const reflected={cw:"ccw",ccw:"cw","spiral-cw":"spiral-ccw","spiral-ccw":"spiral-cw"};
      p.mode=reflected[p.mode]||p.mode;
    }
    function cut(side) {
      if (current() && !locked() && !inWave()) edit(p=>{p.cut=p.cut===side ? "full" : side;});
    }
    for(const [id,[,label]] of Object.entries(cuts)) {
      button(id,{top:"Верх",bottom:"Низ",left:"Слева",right:"Справа"}[id],"Оставить "+label+" половину. Повтор — целый ромб",()=>cut(id));
    }
    button("phases","Фазы","Фазы общего поля · повтор для возврата к редактированию",togglePhases);
    const waveButtons=[...root.querySelectorAll('[data-romb-wave-start]')];
    const waveControl=()=>waveButtons.find(b=>b.getAttribute("aria-pressed")==="true") ?? waveButtons[0];
    const inWave=()=>root.hasAttribute("data-romb-wave");
    button("wave","Аниматрица","Аниматрица из кадров конструкции",()=>{
      if (!inWave()) stop();
      waveControl().click();
      const status=root.querySelector("#romb-wave-status");
      if (!inWave() && status?.hasAttribute("data-error")) tip.textContent=status.textContent;
    });
    const search=root.querySelector("#romb-side-search");
    const paintControl=root.querySelector("#romb-pattern-colors");
    const axisControl=root.querySelector("#romb-axis-search");
    button("search","Поиск","Поиск последовательностей на поле и в фазах",()=>{
      search.querySelector("summary").click();
    });
    button("paint","Раскраска","Раскраска в два цвета",()=>paintControl.click());
    button("findAxes","Найти оси","Поиск осей и раскраска найденных узоров",()=>axisControl.click());
    function syncAnalysis() {
      buttons.wave.disabled=waveControl().disabled;
      buttons.wave.setAttribute("aria-pressed",String(inWave()));
      buttons.wave.title=inWave() ? "Вернуться из Аниматрицы к конструкции" : "Аниматрица из кадров конструкции";
      buttons.wave.setAttribute("aria-label",buttons.wave.title);
      buttons.search.setAttribute("aria-pressed",String(search.open));
      buttons.paint.setAttribute("aria-pressed",paintControl.getAttribute("aria-pressed"));
      buttons.findAxes.setAttribute("aria-pressed",axisControl.getAttribute("aria-pressed"));
    }
    const analysisObserver=new MutationObserver(syncAnalysis);
    for (const el of [paintControl,axisControl,search]) analysisObserver.observe(el,{attributes:true,attributeFilter:["aria-pressed","open"]});
    for (const button of waveButtons) analysisObserver.observe(button,{attributes:true,attributeFilter:["disabled","aria-pressed"]});
    analysisObserver.observe(root,{attributes:true,attributeFilter:["data-romb-wave"]});
    syncAnalysis();
    function pickRoute(mode,axis) {
      if (!active || !current() || locked() || inWave()) return;
      routes.hidden=true;
      edit(p=>{
        const n=length(p)||Math.max(1,radius(p));
        delete p.levels;
        p.mode=mode==="off" ? "stop" : mode==="recenter" ? "pendulum" : mode;
        if (axis==="x") {p.dx=p.dx<0?-n:n;p.dy=0;}
        if (axis==="y") {p.dy=p.dy<0?-n:n;p.dx=0;}
        if (!length(p) && p.mode!=="stop") p.dx=n;
      });
    }
    button("mode","Маршрут","Ход",()=>{routes.hidden=!routes.hidden;sync();});
    function selectRows(key) {
      if (!current()) return;
      if (items[index].evenRoute) {
        // Changing the editor target alone must not restart the construction.
        view(()=>{rowRoute=key;});
      } else {
        edit(p=>{p.evenRoute={...p};rowRoute=key;});
      }
    }
    button("rows-even","Чётные","Задать ход чётных строк поля · 2, 4, 6 и далее",()=>selectRows("even"));
    button("rows-odd","Нечётные","Задать ход нечётных строк поля · 1, 3, 5 и далее",()=>selectRows("odd"));
    button("rows-all","Все","Применить выбранный ход ко всем строкам ромба",()=>{
      if (!items[index]?.evenRoute) return;
      edit(p=>{
        items[index]={...p};
        delete items[index].evenRoute;
        rowRoute="odd";
      });
    });
    button("rows-swap","Обменять","Поменять местами ходы чётных и нечётных строк",()=>{
      const item=items[index];
      if (!item?.evenRoute) return;
      edit(()=>{
        const {evenRoute,...odd}=item;
        items[index]={...evenRoute,evenRoute:odd};
      });
    });
    for (const [id,name] of Object.entries(modes)) {
      button("route-"+id,name,name,()=>pickRoute(id));
      routes.append(buttons["route-"+id]);
    }
    button("reverse","Обратить ход","Поменять начало и конец хода",()=>edit(p=>{if(!symmetric(p))Object.assign(p,end(p));p.dx=-p.dx;p.dy=-p.dy;}));
    for (const mode of ["xor","xnor"]) button(mode,mode.toUpperCase(),"Накопление "+mode.toUpperCase(),()=>{chooseMode(mode);sync();});
    button("undo","Отменить","Отменить изменение",()=>history(undo,redo));
    button("redo","Повторить","Вернуть изменение",()=>history(redo,undo));
    button("guides","Разметка","Показать или скрыть разметку",()=>view(()=>guides=!guides));
    button("center","По центру","Совместить центр осей с центром ромба",()=>edit(p=>{p.ox=p.x;p.oy=p.y;}));
    button("close","×","Закрыть конструктор и оставить построение на поле",keepOnField);

    // The settings follow the selected odd/even path. Changes use the same undo
    // stack and scene snapshots as dragging the arrow on the board.
    let levelOpen=false, levelKey=0, levelIndex=0;
    const settings=document.createElement("div");
    settings.className="rb-walk-body";
    settings.innerHTML=`
      <div class="rb-walk-choices">
        <button type="button" data-kind="square">Квадрат</button>
        <button type="button" data-kind="radial">От центра</button>
      </div>
      <div class="rb-walk-choices" data-headings></div>
      <div class="rb-walk-choices">
        <button type="button" data-turn="left">↺ Против</button>
        <button type="button" data-turn="right">↻ По часовой</button>
      </div>
      <div class="rb-walk-choices">
        <button type="button" data-split="all">Общий</button>
        <button type="button" data-split="frame">Кадры</button>
        <button type="button" data-split="row">Строки</button>
      </div>
      <div class="rb-walk-choices" data-rules>
        <select aria-label="Разряд вложенной чётности"><option value="0">Основной</option></select>
        <button type="button" data-inherit>Как основной</button>
      </div>
      <div class="rb-walk-hint">Проходы по сторонам</div>
      <div class="rb-walk-choices" data-passes></div>
      <div class="rb-walk-choices">
        <button type="button" data-once>Все ×1</button>
        <button type="button" data-thrice>Все ×3</button>
      </div>
      <div class="rb-walk-choices">
        <select data-layer aria-label="Уровень хода"></select>
        <button type="button" data-plus aria-label="Вложить цикл">+</button>
        <button type="button" data-minus aria-label="Убрать уровень">−</button>
      </div>
      <div class="rb-walk-choices">
        <label>Шаг<input type="number" data-step min="1" max="4096"></label>
        <label>Циклов<input type="number" data-loops min="1" max="99"></label>
      </div>
      <output class="rb-walk-hint"></output>`;
    const dock=document.createElement("div");
    dock.id="rb-walk";
    dock.hidden=true;
    root.append(dock);
    const walkGroup=makeGroup("levels","Уровни хода",settings);
    dock.append(walkGroup);
    const $walk=selector=>settings.querySelector(selector);
    const digitSelect=$walk("select"), layerSelect=$walk("[data-layer]");
    const compass=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
    const headings=compass.map(([x,y],k)=>{
      const el=document.createElement("button");
      el.type="button";
      el.textContent="→↘↓↙←↖↑↗"[k];
      el.title="Первый ход "+el.textContent;
      el.onclick=()=>setRule((rule,spec,p)=>{
        const n=length(p)||Math.max(1,radius(p));
        p.dx=n*x;p.dy=n*y;
      });
      $walk("[data-headings]").append(el);
      return el;
    });
    for(const b of settings.querySelectorAll("[data-turn]")) b.onclick=()=>setRule(rule=>rule.clockwise=b.dataset.turn==="right");
    const arrowInputs=Array.from({length:4},(_,side)=>{
      const label=document.createElement("label");
      const input=document.createElement("input");
      input.type="number";input.min=1;input.max=99;input.step=2;
      input.title="Нечётное число проходов с возвратом";
      label.append(document.createElement("span"),input);
      $walk("[data-passes]").append(label);
      input.onchange=()=>setRule(rule=>rule.passes[side]=input.valueAsNumber);
      return input;
    });
    for(let i=1;i<=16;i++) digitSelect.add(new Option("Разряд "+i,i));
    digitSelect.onchange=()=>{levelKey=Number(digitSelect.value);levelIndex=0;syncLevels();};
    layerSelect.onchange=()=>{levelIndex=Number(layerSelect.value);syncLevels();};
    function setRule(action,split) {
      if(!current() || locked() || drag || !active || projectId || readOnly) return;
      edit(p=>{
        const spec=cleanLevels(p.levels,p.mode==="ccw"?"radial":"square");
        if(split) {spec.split=split;levelKey=levelIndex=0;}
        if(action) {
          if(!spec.rules[levelKey]) spec.rules[levelKey]=cleanRule(spec.rules[0]);
          action(spec.rules[levelKey],spec,p);
        }
        p.levels=spec;
        p.mode=spec.rules[0].shape==="radial"?"ccw":"square";
        if(!length(p)) p.dx=-Math.max(1,radius(p));
      });
    }
    for(const b of settings.querySelectorAll("[data-kind]")) b.onclick=()=>setRule(rule=>rule.shape=b.dataset.kind);
    for(const b of settings.querySelectorAll("[data-split]")) b.onclick=()=>setRule(null,b.dataset.split);
    $walk("[data-inherit]").onclick=()=>setRule((_,spec)=>{if(levelKey) delete spec.rules[levelKey];});
    $walk("[data-once]").onclick=()=>setRule(rule=>rule.passes.fill(1));
    $walk("[data-thrice]").onclick=()=>setRule(rule=>rule.passes.fill(3));
    $walk("[data-plus]").onclick=()=>setRule(rule=>{
      rule.layers.push({step:1,loops:1});
      levelIndex=rule.layers.length-1;
    });
    $walk("[data-minus]").onclick=()=>setRule(rule=>rule.layers.splice(levelIndex,1));
    for(const key of ["step","loops"]) {
      const el=$walk("[data-"+key+"]");
      el.onchange=()=>setRule(rule=>rule.layers[levelIndex][key]=el.valueAsNumber);
    }
    function syncLevels() {
      const p=current();
      buttons.levels.disabled=!p;
      dock.hidden=!levelOpen || !p || panel.hidden || !active || panel.classList.contains("rb-folded") || panel.classList.contains("rb-compact");
      buttons.levels.setAttribute("aria-pressed",String(!dock.hidden));
      if(dock.hidden) return;
      const spec=cleanLevels(p.levels,p.mode==="ccw"?"radial":"square");
      if(spec.split==="all") levelKey=0;
      const rule=spec.rules[levelKey] || spec.rules[0];
      for(const b of settings.querySelectorAll("[data-kind]"))
        b.setAttribute("aria-pressed",String(!!graded(p) && rule.shape===b.dataset.kind));
      for(const b of settings.querySelectorAll("[data-split]"))
        b.setAttribute("aria-pressed",String(!!graded(p) && spec.split===b.dataset.split));
      $walk("[data-rules]").hidden=spec.split==="all";
      digitSelect.value=levelKey;
      for(let k=1;k<=16;k++) digitSelect.options[k].text="Разряд "+k+(spec.rules[k]?" •":"");
      $walk("[data-inherit]").disabled=!levelKey || !spec.rules[levelKey];
      const first=Math.round(Math.atan2(p.dy,p.dx)*4/Math.PI);
      headings.forEach((el,i)=>el.setAttribute("aria-pressed",String(!!length(p) && i===(first+8)%8)));
      for(const b of settings.querySelectorAll("[data-turn]")) b.setAttribute("aria-pressed",String(rule.clockwise===(b.dataset.turn==="right")));
      arrowInputs.forEach((input,i)=>{
        input.previousElementSibling.textContent="→↘↓↙←↖↑↗"[(first+(rule.clockwise?2:-2)*i+16)%8];
        input.value=rule.passes[i];
      });
      const count=rule.layers.length;
      levelIndex=Math.min(levelIndex,count-1);
      if(layerSelect.options.length!==count) {
        layerSelect.replaceChildren();
        for(let i=0;i<count;i++) layerSelect.add(new Option("Уровень "+(i+1)+" из "+count,i));
      }
      layerSelect.value=levelIndex;
      $walk("[data-plus]").disabled=count>=Math.min(8,length(p));
      $walk("[data-minus]").disabled=count<=1;
      $walk("[data-step]").value=rule.layers[levelIndex].step;
      $walk("[data-loops]").value=rule.layers[levelIndex].loops;
      $walk("output").textContent=!graded(p) ? "Выберите маршрут" : !length(p) ? "Нет места для хода" :
        "Период · "+(Number.isFinite(period(p))?period(p).toLocaleString("ru-RU"):"больше 2⁵³");
    }
    button("levels","Уровни","Настроить ход по уровням и разрядам",()=>{
      levelOpen=!levelOpen;
      if(levelOpen) routes.hidden=true;
      sync();refresh();
    });
    buttons.levels.setAttribute("aria-controls",dock.id);

    // Both editors use the same collapsible headers as the main grid.
    function makeGroup(id,name,...controls) {
      const box=document.createElement("div");
      box.className="rb-group romb-control-group";
      box.dataset.rombGroup="builder-"+id;
      box.setAttribute("role","group");
      box.setAttribute("aria-label",name);
      const heading=document.createElement("span");
      heading.className="romb-group-title";
      heading.textContent=name;
      box.append(heading,...controls);
      return box;
    }
    function group(name,...ids) {
      groups.append(makeGroup(ids[0],name,...ids.map(id=>typeof id==="string" ? buttons[id] : id)));
    }
    group("Фигура","add","copy","next","remove");
    group("Размер","grow",height.parentElement,"above","below");
    group("Обрезка","top","left","right","bottom");
    group("Оси","axes","magnet","center","guides");
    group("Ход","mode","mirrorX","mirrorY","reverse","levels");
    group("Строки","rows-all","rows-even","rows-odd","rows-swap");
    group("Поле","phases","xor","xnor","wave");
    group("Анализ","search","findAxes","paint","links");
    group("Проект","presets","undo","redo","clear");

    const groupOptions={tabGrid:true,flowTabs:true,reorderTabs:false};
    window.MayatnikRhombGroups.mount([...groups.children],"romb-builder-groups",groupOptions);
    window.MayatnikRhombGroups.mount([...fourPanel.children],"romb-builder-four-groups",groupOptions);
    window.MayatnikRhombGroups.mount([walkGroup],"romb-builder-level-group",groupOptions);
    const walkPlacement=window.MayatnikRhombZenLayout.mountFloating(board,dock,walkGroup.querySelector(".zgh-head"),
      "romb-position-builder-levels",null,{surface:walkGroup,ignore:".zgh-pin,.romb-group-panel"});
    new ResizeObserver(()=>{if(!dock.hidden) walkPlacement.update();}).observe(dock);
    window.addEventListener("resize",()=>{if(!dock.hidden) walkPlacement.update();});
    // A slot preserves each original column when its group moves across the field.
    const floatingGroups=[...groups.children,...fourPanel.children].map(group=>{
      const slot=document.createElement("div");
      slot.className="rb-home";
      group.before(slot);
      slot.append(group);
      const grip=group.querySelector(".zgh-head");
      grip.setAttribute("aria-description","Тяните за заголовок. Alt и стрелки перемещают группу. Alt и Home возвращают её на место.");
      grip.setAttribute("aria-keyshortcuts","Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown Alt+Home");
      const home=()=>{
        const rect=slot.getBoundingClientRect();
        group.style.setProperty("--rb-home-x",rect.left+"px");
        group.style.setProperty("--rb-home-y",rect.top+"px");
      };
      const placement=window.MayatnikRhombZenLayout.mountFloating(
        board,group,grip,"romb-position-"+group.dataset.rombGroup,
        point=>{home();return point;},{surface:group,ignore:".zgh-pin,.romb-group-panel"});
      const update=()=>{ if(slot.offsetWidth) placement.update(); };
      new ResizeObserver(update).observe(slot);
      return {group,placement,home,update};
    });
    function positionGroups() {
      if (panel.hidden || panel.classList.contains("rb-compact")) return;
      for (const item of floatingGroups) {
        if (item.group.hasAttribute("data-positioned")) item.home();
        item.update();
      }
    }
    window.addEventListener("resize",positionGroups);
    // The exit stays attached to the upper tab, even with the tools folded.
    const exit=document.createElement("div");
    exit.id="romb-builder-exit";
    exit.hidden=true;
    buttons.close.className="gz-hx rb-close";
    buttons.close.setAttribute("aria-label","Закрыть конструктор и оставить построение на поле");
    for(const el of [four,free]) {
      el.className="rb-diamond";
      el.setAttribute("aria-controls",panel.id);
    }
    exit.append(four,buttons.close,free);
    root.append(exit);
    const handle=document.createElement("div");
    handle.className="rb-handle";
    handle.title="Переместить инструменты";
    panel.prepend(handle);

    const touch=matchMedia("(pointer: coarse)");
    const cyan = "#70f4ed", gold = "#ffd471", white = "#e7f1ff", pink = "#ff92cb";
    function paint(ctx,frame,{x,y,scale,ratio,square,originX,playing}) {
      if (playing) {
        maps.hide();
        camera=null;
        canvas.style.cursor="";
        return;
      }
      if (readOnly || !active || projectId || phases() || inWave() || locked()) {maps.hide();camera=null; return;}
      const unit = scale/ratio, {W,H} = field();
      function project({x:a,y:b}) {
        a = a+.5-originX; b+=.5;
        return point(x/ratio+unit*(square?(a+b)*Math.SQRT1_2:a), y/ratio+unit*(square?(b-a)*Math.SQRT1_2:b));
      }
      function unproject(p) {
        const a=(p.x-x/ratio)/unit, b=(p.y-y/ratio)/unit;
        return point((square?(a-b)*Math.SQRT1_2:a)+originX-.5,(square?(a+b)*Math.SQRT1_2:b)-.5);
      }
      camera=items.length ? {unit,project,unproject,ratio,frame} : null;
      if (showMaps && current() && !drag) {
        const poses=frame ? positions(current(),frame-1).map(project) : [];
        maps.paint(current(),field(),project,unit,square,buildMode(),poses,dock);
      }
      else maps.hide();
      handles=[];
      if (!guides && !(drag?.kind==="move" && drag.moved)) return;
      const showPoses=(frame>1 || (frame===1 && items.some(q=>paths(q).some(graded)))) && (!drag || drag.poseFrame>1);
      ctx.save();
      ctx.setTransform(ratio,0,0,ratio,0,0);
      ctx.lineJoin="round"; ctx.lineCap="round";
      ctx.font=document.documentElement.classList.contains("romb-draft-two") ? "12px 'Zerk Teletype',monospace" : "bold 12px system-ui"; ctx.textBaseline="middle"; ctx.textAlign="center";
      function line(points,color,dash=[],width=1.5,halo=true) {
        ctx.beginPath(); ctx.setLineDash(dash);
        points.map(project).forEach((v,i)=>i?ctx.lineTo(v.x,v.y):ctx.moveTo(v.x,v.y));
        if (halo) {ctx.strokeStyle="#031019ba";ctx.lineWidth=width+2;ctx.stroke();}
        ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();ctx.setLineDash([]);
      }
      const labels=[];
      function label(at,text,color,dx,dy) {
        const pos=project(at), w=ctx.measureText(text).width+12;
        const left=clamp(pos.x+dx,w/2+2,canvas.width/ratio-w/2-2);
        let top=clamp(pos.y+dy,12,canvas.height/ratio-12);
        for (let i=0;i<6 && labels.some(box=>Math.abs(top-box.top)<21 && Math.abs(left-box.left)<(w+box.w)/2+2);i++) {
          top+=dy>0 ? 22 : -22;
        }
        labels.push({left,top,w});
        ctx.fillStyle="#09121df0";ctx.fillRect(left-w/2,top-10,w,20);
        ctx.fillStyle=color;ctx.fillText(text,left,top);
      }
      function dot(at,kind,color,r=5,diamond=false) {
        const v=project(at);
        ctx.beginPath();
        if (diamond) {
          ctx.moveTo(v.x,v.y-r);ctx.lineTo(v.x+r,v.y);ctx.lineTo(v.x,v.y+r);ctx.lineTo(v.x-r,v.y);ctx.closePath();
        } else ctx.arc(v.x,v.y,r,0,Math.PI*2);
        ctx.strokeStyle=color;ctx.lineWidth=2;ctx.fillStyle="#0a1420";ctx.fill();ctx.stroke();
        if (kind) handles.push({...v,kind});
      }
      function marker(at,color,r) {
        const v=project(at);
        ctx.beginPath();ctx.setLineDash([]);ctx.arc(v.x,v.y,r,0,Math.PI*2);
        ctx.fillStyle=color;ctx.fill();ctx.strokeStyle="#07131e";ctx.lineWidth=1;ctx.stroke();
      }
      function outline(p,c,color,dash) {
        const a=anchors(p,c),n=cornersOf[p.cut].length;
        line([...a.slice(0,n),a[0]],color,dash,1,false);
        for (let i=n;i<2*n;i++) marker(a[i],color,Math.min(2.5,p.h*unit/10));
        return a;
      }
      if (!guides) {
        // Only the moving contour is temporary. Hidden handles stay inactive.
        for (const i of drag.group ?? [index]) {
          const route=editable(items[i]);
          for (const pos of showPoses ? positions(route,frame-1) : [route]) outline(route,pos,cyan,[]);
        }
        ctx.restore();
        return;
      }
      const border=[point(-.5,-.5),point(W-.5,-.5),point(W-.5,H-.5),point(-.5,H-.5)];
      line([...border,border[0]],"#8394a8",[3,5],1);
      if (!items.length) {
        camera=null;ctx.restore();return;
      }
      const p=current(), a=anchors(p);
      const pivot=point(p.ox,p.oy);
      const heading=Math.atan2(p.dy,p.dx);
      const dir=point(Math.cos(heading),Math.sin(heading));
      const ray=(d,k=0)=>point(p.ox+dir.x*d-dir.y*k,p.oy+dir.y*d+dir.x*k);
      if (axes) {
        const reach=Math.hypot(W,H);
        line([ray(-reach),ray(reach)],gold,[7,5],1);
        line([ray(0,-reach),ray(0,reach)],gold,[3,5],1);
        const armPixels=Math.max(34,Math.min(82,unit*Math.min(W,H)/4));
        const arm=armPixels/unit;
        for (const sign of [-1,1]) dot(ray(0,sign*arm),"turn"+sign,gold,5,true);
        const center=project(pivot);
        const offset=touch.matches && a.some(mark=>Math.hypot(mark.x-pivot.x,mark.y-pivot.y)*unit<25);
        const side=center.x+68<canvas.width/ratio ? 1 : -1;
        const handle=offset ? unproject(point(center.x+side*30,
          center.y+(center.y+48<canvas.height/ratio ? 36 : -36))) : pivot;
        if (offset) {
          dot(pivot,null,gold,4);
          line([pivot,handle],gold,[2,3]);
        }
        dot(handle,"pivot",gold,7);
        const labelY=offset && center.y+armPixels+36<canvas.height/ratio ? armPixels+21 : 21;
        label(pivot,"⊥ "+p.ox+" · "+p.oy,gold,0,labelY);
      }
      for (const [i,item] of items.entries()) {
        const q=editable(item);
        const selected=i===index, color=selected?cyan:white;
        if (item.evenRoute) {
          const other = q===item ? item.evenRoute : item;
          const secondary = selected ? "#b6a7ff" : "#8892ae";
          if (other.x!==q.x || other.y!==q.y) outline(other,other,secondary,[3,4]);
          line([other,end(other)],secondary,[5,4]);
          if (showPoses) for (const pos of positions(other,frame-1)) {
            if (pos.x!==other.x || pos.y!==other.y) outline(other,pos,secondary,[2,5]);
          }
          if (selected) label(end(other),other===item ? "Нечёт" : "Чёт",secondary,0,20);
        }
        outline(q,q,color,selected?[]:[5,4]);
        if (showPoses) for (const pos of positions(q,frame-1)) {
          if (pos.x!==q.x || pos.y!==q.y) outline(q,pos,pink,[3,3]);
        }
        if (!selected) {
          line([q,end(q)],"#c0b3d0",[3,5]);
          dot(q,null,white,3);
        }
        const e=extent(q);
        const labelCenter=showPoses && graded(q) ? positions(q,frame-1)[0] : q;
        label(point(labelCenter.x,labelCenter.y-e.t),"№"+(i+1)+"  "+(e.l+e.r+1)+" × "+(e.t+e.b+1),color,0,-18);
      }
      // Seams follow the same poses as the outlines, including during a move.
      const shapes=[];
      for (const item of items) {
        const seen=new Set();
        for (const route of paths(item)) {
          const poses=showPoses ? positions(route,frame-1) : [route];
          for (const pos of poses) {
            const key=pos.x+","+pos.y;
            if (!seen.has(key)) shapes.push(footprint(route,pos));
            seen.add(key);
          }
        }
      }
      const contacts=shapes.length>1 ? window.MayatnikRhombFreePhases.seamMarkers() : null;
      if (contacts) {
        ctx.beginPath();ctx.setLineDash([]);
        traceSeams(shapes,(a,b,i,j)=>{
          contacts.add(i,j,a.x,a.y,b.x,b.y);
          const u=project(a),v=project(b);
          ctx.moveTo(u.x,u.y);ctx.lineTo(v.x,v.y);
        });
        ctx.strokeStyle="#ffce42";ctx.lineWidth=1;ctx.stroke();
      }
      const indices=cornersOf[p.cut];
      indices.forEach((k,i)=>dot(a[i],"size"+k,cyan,5,true));
      if (p.cut!=="full") dot(a.at(-1),"move",cyan,4);
      dot(p,"move",cyan,4);
      const target=end(p);
      if (symmetric(p)) line([point(p.x-p.dx,p.y-p.dy),p],pink,[4,4]);
      if(p.mode==="square") {
        const s=length(p)/(Math.abs(p.dx)+Math.abs(p.dy)||1);
        const box=[[-1,1],[1,1],[1,-1],[-1,-1],[-1,1]];
        line(box.map(([u,v])=>point(p.x+(u*p.dx-v*p.dy)*s,p.y+(u*p.dy+v*p.dx)*s)),pink,[4,4],1);
      } else if (joint(p)) {
        line([point(p.x-p.dy,p.y+p.dx),point(p.x+p.dy,p.y-p.dx)],pink,[4,4]);
        if (p.mode.startsWith("spiral")) {
          const box=[[1,1],[1,-1],[-1,-1],[-1,1],[1,1]];
          line(box.map(([a,b])=>point(p.x+a*p.dx-b*p.dy,p.y+a*p.dy+b*p.dx)),pink,[2,5],1);
        }
      }
      line([p,target],pink,[],2);
      if (length(p)) {
        const u=10/unit;
        line([point(target.x-u*(dir.x-dir.y*.55),target.y-u*(dir.y+dir.x*.55)),target,
          point(target.x-u*(dir.x+dir.y*.55),target.y-u*(dir.y-dir.x*.55))],pink,[],2);
      }
      const projected=project(target);
      const crowded=handles.some(h=>Math.hypot(h.x-projected.x,h.y-projected.y)<(touch.matches?24:14));
      const grip=crowded ? unproject(point(
        projected.x+(projected.x+58<canvas.width/ratio ? 20 : -20),
        projected.y+(projected.y<36 ? 18 : -18))) : target;
      if (grip!==target) line([target,grip],pink,[2,3]);
      dot(grip,"end",pink,6);
      const prefix=items[index].evenRoute ? (rowRoute==="even" ? "Чёт" : "Нечёт")+" · " : "";
      label(grip,prefix+"Δ "+inRows(p.dx,rows())+" · "+inRows(p.dy,rows()),pink,0,-20);
      for (const guide of snap?.lines || []) line(guide,"#b4ff74",[5,4],1);
      if (snap && snap.rank!==-1) dot(snap,null,"#b4ff74",9,true);
      contacts?.paint((x,y)=>marker(point(x,y),"#ffce42",3.5));
      for (const {i,contact,pinned} of shownLinks) {
        const color=pinned ? cyan : "#b4ff74", other=editable(items[i]);
        line(contact?.at ? [p,contact.at,other] : [p,other],color,pinned?[]:[4,4],1);
        if (contact?.at) marker(contact.at,color,3.5);
      }
      ctx.restore();
    }
    function pointer(e) {
      const rect=canvas.getBoundingClientRect();
      return point((e.clientX-rect.left)*canvas.width/rect.width/camera.ratio,
        (e.clientY-rect.top)*canvas.height/rect.height/camera.ratio);
    }
    function hit(v,touch) {
      const distance=h=>Math.hypot(h.x-v.x,h.y-v.y);
      const near=handles.filter(h=>distance(h)<(touch?18:11)).sort((a,b)=>distance(a)-distance(b));
      if (guides && near.length) return {kind:near[0].kind,index};
      const q=camera.unproject(v);
      const order=[index,...items.map((_,i)=>i).reverse().filter(i=>i!==index)];
      const x=Math.floor(q.x+.5),y=Math.floor(q.y+.5);
      // Pick the actual cells of the paused frame before checking starting outlines.
      if (camera.frame>1) for (const i of order) {
        const route=editable(items[i]);
        if (positions(route,camera.frame-1).some(pos=>containsCell(footprint(route,pos),x,y)))
          return {kind:"move",index:i,poseFrame:camera.frame};
      }
      for (const i of order) {
        if (containsCell(footprint(editable(items[i])),x,y)) return {kind:"move",index:i};
      }
      if (!guides) return;
      for (const i of order) {
        const p=editable(items[i]), span=radius(p), bounds=extent(p);
        const pad=6/camera.unit;
        if (q.x<p.x-bounds.l-pad || q.x>p.x+bounds.r+pad || q.y<p.y-bounds.t-pad || q.y>p.y+bounds.b+pad) continue;
        if (Math.abs(p.x-q.x)+Math.abs(p.y-q.y)<=span+6/camera.unit) return {kind:"move",index:i};
      }
    }
    function nearest(points,excludeSelf,free,center) {
      if (free || !magnet) return;
      return nearestMagnet({field:field(),items,index,current:current(),unit:camera.unit,drag,axes,excludeSelf},points,center);
    }
    const turnCursor='url("data:image/svg+xml,'+encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" fill="none" stroke-linecap="round" stroke-linejoin="round">'+
      '<path d="M5 15a9 9 0 1 1 9 8M1 10l4 5 5-4" stroke="black" stroke-width="5"/>'+
      '<path d="M5 15a9 9 0 1 1 9 8M1 10l4 5 5-4" stroke="white" stroke-width="2"/></svg>')+'") 14 14, grab';
    function cursor(kind) {
      if (!kind) return "";
      if (kind==="move" || kind==="pivot") return "move";
      if (kind.startsWith("turn")) return turnCursor;
      // Project the handle direction so that the cursor follows the square view too.
      const p=current(), from=camera.project(p);
      const to=camera.project(kind==="end" ? end(p) : anchors(p)[cornersOf[p.cut].indexOf(Number(kind.slice(4)))]);
      const octant=Math.round(Math.atan2(to.y-from.y,to.x-from.x)*4/Math.PI);
      return ["ew-resize","nwse-resize","ns-resize","nesw-resize"][(octant+4)%4];
    }
    const consume=e=>{e.preventDefault();e.stopImmediatePropagation();};
    const browsing=e=>e.pointerType==="touch" && (!e.isPrimary || root.hasAttribute("data-romb-page-zoomed"));
    canvas.addEventListener("pointerdown",e=>{
      if (browsing(e)) return;
      if (!active || !camera || locked() || drag || e.button!==0) return;
      const v=pointer(e), pick=hit(v,e.pointerType==="touch");
      if (!pick || (pick.kind==="move" && e.shiftKey)) return;
      consume(e); stop();
      index=pick.index;
      canvas.style.cursor=cursor(pick.kind);
      canvas.focus({preventScroll:true});canvas.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,kind:pick.kind,poseFrame:pick.poseFrame,start:camera.unproject(v),original:{...current()},before:snapshot()};
      if (pick.kind==="move") {
        const group=linkedGroup(index);
        if (group.size>1) drag.group=group;
      }
      sync();refresh();
    },true);
    canvas.addEventListener("pointermove",e=>{
      if (!active || !camera) return;
      const v=pointer(e);
      if (!drag) {
        canvas.style.cursor=cursor(hit(v,false)?.kind);
        return;
      }
      if (e.pointerId!==drag.id) return;
      consume(e);
      const q=camera.unproject(v), {kind,start,original:o}=drag;
      if (Math.hypot(q.x-start.x,q.y-start.y)*camera.unit<2 && !drag.moved) return;
      drag.moved=true;
      const p={...o}, dx=q.x-start.x, dy=q.y-start.y, free=e.altKey;
      snap=null;
      if (kind==="move") {
        p.x+=dx;p.y+=dy;
        snap=nearest(anchors(p),true,free,p);
        p.x+=snap?.dx||0;p.y+=snap?.dy||0;
      } else if (kind==="pivot") {
        const center=point(o.ox+dx,o.oy+dy);
        snap=nearest([center],false,free);
        p.ox=snap?.x??center.x;p.oy=snap?.y??center.y;
      } else if (kind.startsWith("size")) {
        const i=Number(kind.slice(4)), a=anchors(o)[cornersOf[o.cut].indexOf(i)];
        const vertex=point(a.x+dx,a.y+dy);
        snap=nearest([vertex],true,free);
        const target=snap||vertex;
        const span=i%2 ? Math.abs(target.x-o.x) : Math.abs(target.y-o.y);
        p.h=triangleHeight(2*span+1,field());
      } else {
        if (kind==="end") {
          const target=point(o.x+o.dx+dx,o.y+o.dy+dy);
          snap=nearest([target],true,free);
          p.dx=(snap||target).x-p.x;p.dy=(snap||target).y-p.y;
        } else {
          const sign=Number(kind.slice(4));
          const angle=Math.atan2(q.y-p.oy,q.x-p.ox)-sign*Math.PI/2;
          const size=Math.hypot(o.dx,o.dy)||Math.max(2,radius(o));
          p.dx=size*Math.cos(angle);p.dy=size*Math.sin(angle);
        }
        if (e.shiftKey || (!snap && magnet && !free)) {
          const a=Math.atan2(p.dy,p.dx), b=Math.round(a*4/Math.PI)*Math.PI/4;
          const d=Math.hypot(p.dx,p.dy);
          if (Math.abs(a-b)<.075 || e.shiftKey) {p.dx=d*Math.cos(b);p.dy=d*Math.sin(b);}
        }
      }
      const initial=drag.before.items[index];
      if (drag.group || drag.poseFrame>1) {
        // Clamp one integer displacement from the original paths on every move.
        const {W,H}=field(), group=drag.group ?? [index];
        const movedRoutes=item=>drag.group ? paths(item) : [editable(item)];
        let tx=integer(p.x-o.x),ty=integer(p.y-o.y);
        for (const i of group) for (const route of movedRoutes(drag.before.items[i])) {
          const e=drag.poseFrame>1 ? strokeExtent(route) : extent(route);
          tx=clamp(tx,e.l-route.x,W-1-e.r-route.x);
          ty=clamp(ty,e.t-route.y,H-1-e.b-route.y);
        }
        if (tx!==integer(p.x-o.x) || ty!==integer(p.y-o.y)) snap=null;
        for (const i of group) {
          const item=copyItem(drag.before.items[i]);
          for (const route of movedRoutes(item)) {route.x+=tx; route.y+=ty;}
          items[i]=normalize(item,field());
        }
      } else {
        items[index]=normalize(initial.evenRoute && rowRoute==="even"
          ? {...initial,h:p.h,cut:p.cut,evenRoute:p} : p,field());
      }
      if (snap && kind.startsWith("size")) {
        const vertex=anchors(current())[cornersOf[p.cut].indexOf(Number(kind.slice(4)))];
        if (Math.hypot(vertex.x-snap.x,vertex.y-snap.y)>.71) snap=null;
      }
      canvas.style.cursor=cursor(kind);
      sync();refresh();
    },true);
    function finish(e) {
      if (!drag || drag.id!==e.pointerId) return;
      const {before,poseFrame}=drag;
      drag=snap=null;
      if (e.type==="pointercancel") read(before);
      if (e.pointerType==="touch" || e.type==="pointercancel") canvas.style.cursor="";
      changed(before,poseFrame);
    }
    for (const type of ["pointerup","pointercancel","lostpointercapture"]) canvas.addEventListener(type,finish,true);
    let grab;
    const canGrab=target=>!panel.classList.contains("rb-compact") && !target.closest("button,input,label,details,.rb-four,.rb-modes,.rb-group");
    function place(left,top) {
      panel.style.left=clamp(left,0,Math.max(0,innerWidth-panel.offsetWidth))+"px";
      panel.style.top=clamp(top,0,Math.max(0,innerHeight-panel.offsetHeight))+"px";
      panel.style.transform="none";
      panel.style.bottom="auto";
      positionGroups();
    }
    panel.addEventListener("pointerdown",e=>{
      if (grab || e.button!==0 || !canGrab(e.target) || browsing(e)) return;
      if (e.pointerType==="touch" && !e.target.closest(".rb-grip,.rb-handle")) return;
      if (getComputedStyle(panel).getPropertyValue("--rb-docked")) return;
      const rect=panel.getBoundingClientRect();
      if (panel.scrollHeight>panel.clientHeight && e.clientX-rect.left>panel.clientWidth+1) return;
      panel.style.translate="";
      grab={id:e.pointerId,x:e.clientX-rect.left,y:e.clientY-rect.top};
      panel.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    panel.addEventListener("pointermove",e=>{
      if (grab?.id===e.pointerId) place(e.clientX-grab.x,e.clientY-grab.y);
    });
    panel.addEventListener("lostpointercapture",e=>{
      if (grab?.id!==e.pointerId) return;
      grab=null;
      if (!panel.style.left) return;
      refresh();
      try {
        localStorage.setItem(key+"_panel",JSON.stringify({
          width:innerWidth,height:innerHeight,left:panel.offsetLeft,top:panel.offsetTop
        }));
      } catch {}
    });
    function restorePanel() {
      panel.style.left=panel.style.top=panel.style.transform=panel.style.bottom="";
      try {
        const pos=JSON.parse(localStorage.getItem(key+"_panel"));
        if (pos?.width===innerWidth && pos.height===innerHeight &&
            Number.isFinite(pos.left) && Number.isFinite(pos.top)) place(pos.left,pos.top);
      } catch {}
    }
    restorePanel();
    // Font loading and the chosen button height can settle after the first
    // paint. Position the camera before the user grabs a shape.
    new ResizeObserver(()=>{
      if (panel.hidden || panel.classList.contains("rb-compact")) return;
      if (panel.style.left) place(panel.offsetLeft,panel.offsetTop);
      else positionGroups();
      if (!drag && !grab) refresh();
    }).observe(panel);
    window.addEventListener("resize",restorePanel);
    const report=document.createElement("div");
    const dimensions=document.createElement("div");
    dimensions.className="rb-dimensions";
    report.className="rb-report";
    const readout=root.querySelector("#romb-field-readout");
    readout?.append(dimensions,report);
    let lastFrame=0, lastSelection=-1, lastItems, commonPeriod, lastN;
    function describe(frame=lastFrame) {
      const n=rows(), {W,H}=field();
      if (lastFrame===frame && lastSelection===index && lastItems===items && lastN===n) return;
      if (lastItems!==items || lastN!==n) {
        const cycle = items.length ? motionPeriod(items) : null;
        commonPeriod = cycle === null ? "—" : typeof cycle === "bigint" ? cycle.toLocaleString("ru-RU")
          : cycle.toString().replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
        dimensions.textContent="N = "+n+" · ширина "+inRows(W,n)+" · высота "+inRows(H,n);
        lastN=n;
      }
      lastFrame=frame;lastSelection=index;lastItems=items;
      while (report.childElementCount>items.length) report.lastChild.remove();
      items.forEach((p,i)=>{
        let row=report.children[i];
        if (!row) {
          row=document.createElement("div");
          row.innerHTML="<strong></strong><span></span><span></span><span></span><span></span>";
          report.append(row);
        }
        row.toggleAttribute("data-selected",i===index);
        const lines=describeShape(p,frame);
        lines[0]="№"+(i+1)+" · "+lines[0];
        if (p.evenRoute) {
          const even=describeShape(p.evenRoute,frame);
          lines[1]="Нечётные · "+lines[1];
          lines.push("Чётные · "+even[1],even[2],even[3]);
        }
        const delta=(x,y)=>"X "+inRows(Math.abs(x),n)+", Y "+inRows(Math.abs(y),n);
        for (const path of paths(p)) {
          const reference=path===p ? items[0] : items[0].evenRoute ?? items[0];
          const name=p.evenRoute ? (path===p ? "Нечёт" : "Чёт")+" · " : "";
          lines.push(name+"До осей · "+delta(path.x-path.ox,path.y-path.oy)+" · ход "+delta(path.dx,path.dy)+
            (i ? " · от №1 "+delta(path.x-reference.x,path.y-reference.y) : ""));
        }
        while (row.childElementCount<lines.length) row.append(document.createElement("span"));
        while (row.childElementCount>lines.length) row.lastChild.remove();
        lines.forEach((value,k)=>{
          if (row.children[k].textContent!==value) row.children[k].textContent=value;
        });
      });
    }
    const render=makeRenderer();
    return {historyButtons:buttons,restore,fit,capture,sync,paint,hideMaps:maps.hide,showWalk,pickRoute,cut,describe,persist,showProject,leave,startFree,
      get motionEditing(){return (active || motion.active()) && !readOnly && !projectId;},
      get edits(){return {undo,redo};},
      restoreEdits(edits){if (edits) {undo=edits.undo;redo=edits.redo;sync();}},
      get projectId(){return projectId;}, get editing(){return active && !readOnly && !projectId;},
      get motionPeriod(){return commonPeriod;},
      get inset() {
        if (projectId || panel.hidden || panel.classList.contains("rb-compact")) return 0;
        const rect=panel.getBoundingClientRect();
        if (!rect.height || rect.top>innerHeight/3 || getComputedStyle(panel).getPropertyValue("--rb-side-panel")) return 0;
        return Math.ceil(rect.bottom)+6;
      },
      get side(){return current()?.cut;},clearCamera(){camera=null;canvas.style.cursor="";},
      get active(){return active;}, get count(){return items.length;},
      get extraRows(){return active ? extraRows : 0;},
      key:()=>JSON.stringify(extraRows ? [extraRows,items] : items),phase:at=>items.flatMap(paths).map(p=>at%period(p)).join("/"),
      advance:(...args)=>render(field(),items,...args)};
  }
  function preview(items,width,height) {
    const canvas=document.createElement("canvas");
    canvas.width=canvas.height=256;
    canvas.setAttribute("aria-hidden","true");
    const ctx=canvas.getContext("2d");
    const scale=234/Math.max(width,height);
    ctx.translate(128-width*scale/2,128-height*scale/2);
    ctx.strokeStyle="#435663";ctx.lineWidth=2;
    ctx.strokeRect(0,0,width*scale,height*scale);
    for (const item of items) for (const p of paths(item)) {
      const vertices=anchors(p).slice(0,cornersOf[p.cut].length);
      const even=p!==item;
      ctx.setLineDash(even ? [4,3] : []);
      ctx.beginPath();
      for (const {x,y} of vertices) ctx.lineTo(x*scale,y*scale);
      ctx.closePath();ctx.fillStyle=even ? "#b6a7ff22" : "#70f4ed33";ctx.fill();
      ctx.strokeStyle=even ? "#b6a7ff" : "#70f4ed";ctx.stroke();
      ctx.beginPath();ctx.moveTo(p.x*scale,p.y*scale);
      ctx.lineTo((p.x+p.dx)*scale,(p.y+p.dy)*scale);
      ctx.strokeStyle=even ? "#b6a7ff" : "#ff92cb";ctx.stroke();
    }
    return canvas;
  }
  const api={mount,nearestMagnet,normalize,positions,period,anchors,makeRenderer,motionPeriod,describeShape,inRows,preview};
  if (typeof module !== "undefined" && module.exports) module.exports=api;
  else window.MayatnikRhombBuilder=api;
})();
