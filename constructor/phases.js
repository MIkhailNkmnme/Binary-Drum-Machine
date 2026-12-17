'use strict';
// Сетка нумеруется слева направо, затем сверху вниз, как в Плеере.
// Первое деление задаёт младшие биты адреса, следующее — старшие.
const Phases = (() => {
  const limit = 12;
  const view = () => ({source:-1, path:[], depth:1, a:0, b:1, mode:'field'});
  const temporal = () => ({period:1, offset:1});
  // Оставляем место для округления до следующей временной фазы.
  const maxT = Number.MAX_SAFE_INTEGER - 65536;
  function timeline(p,end) {
    const unit = p.finals ? 2*p.n-1 : 1;
    const open = p.duration!=='fixed' && end==null;
    const bound = end ?? (open ? maxT : (2*p.n-1)*p.cycles);
    // Опорные кадры используют абсолютные номера, в том числе на открытой шкале.
    if (p.onlyMarks && p.marks?.length && p.marks[0]<=bound) {
      const marks=p.marks;
      const lower=t=>{
        let lo=0, hi=marks.length;
        while (lo<hi) {
          const mid=Math.floor((lo+hi)/2);
          if (marks[mid]<t) lo=mid+1;
          else hi=mid;
        }
        return lo;
      };
      const count=lower(bound+1);
      const at=i=>marks[Math.max(0,Math.min(count-1,i-1))];
      const position=t=>Math.min(count,lower(t)+1);
      return {open:false,marked:true,unit:1,period:1,offset:1,step:1,count,
        first:at(1),last:at(count),at,position,snap:t=>at(position(t))};
    }
    const total = Math.max(1,Math.floor(bound/unit));
    const period = Math.min(p.time.period,2 ** Math.floor(Math.log2(total)));
    const offset = Math.min(p.time.offset,period);
    const first = unit*offset, step = period*unit;
    const count = 1 + Math.floor((total-offset)/period);
    const last = first + (count-1)*step;
    return {open,period,offset,unit,step,first,last,count,
      at:i=>first+(i-1)*step,position:t=>(t-first)/step+1,
      snap:t => Math.min(last,Math.max(first,first+step*Math.ceil((t-first)/step)))};
  }
  function pathFor(index, depth) {
    const side = 2**depth;
    let x = index%side, y = Math.floor(index/side);
    return Array.from({length:depth},() => {
      const part = (x&1) + 2*(y&1);
      x >>= 1; y >>= 1;
      return part;
    });
  }
  const name = path => !path.length ? 'Всё поле' : path.map(k => ['I','II','III','IV'][k]).join('·');
  function grid({w,h},path) {
    let x = 0, y = 0, step = 1;
    for (const k of path) {
      x += (k&1)*step;
      y += (k>>1)*step;
      step *= 2;
    }
    return {w:Math.max(0,Math.ceil((w-x)/step)),h:Math.max(0,Math.ceil((h-y)/step)),x,y,step};
  }
  function field(w,h) {
    return {w,h,bits:new Int8Array(w*h).fill(-1),ink:new Uint8Array(w*h)};
  }
  function sample(src,path) {
    if (!path.length) return src;
    const {w,h,x,y,step} = grid(src,path);
    const out = field(w,h);
    for (let r=0,i=0;r<h;r++) {
      let p = (y+r*step)*src.w+x;
      for (let c=0;c<w;c++,p+=step,i++) {
        out.bits[i] = src.bits[p];
        out.ink[i] = src.ink[p];
      }
    }
    return out;
  }
  function snapshot(src) {
    return {w:src.w,h:src.h,data:Array.from(src.bits,v => '.01'[v+1]).join('')};
  }
  function unpack(s) {
    const out = field(s.w,s.h);
    for (let i=0;i<s.data.length;i++) out.bits[i] = '.01'.indexOf(s.data[i])-1;
    return out;
  }
  function extend(src,l,t,n) {
    if (!l.extra || !src.w || !src.h) return src;
    const rows = Math.min(l.extra,l.growth ? l.growth*t : n,n);
    const {w,h} = src, out = field(w,h+rows);
    out.bits.set(src.bits);
    const v = out.bits;
    // Последняя непустая строка исходной матрицы служит началом продолжения.
    let row = h-1;
    while (row>=0 && !v.subarray(row*w,(row+1)*w).some(b=>b>=0)) row--;
    if (row<0) return src;
    for (let y=row+1;y<=row+rows;y++) {
      for (let x=0;x<w;x++) {
        const i = (y-1)*w+x;
        const a = x ? v[i-1] : -1, b = v[i], c = x+1<w ? v[i+1] : -1;
        if (a<0 && c<0 && (l.rule===90 || b<0)) continue;
        const k = 4*(a===1) + 2*(b===1) + (c===1);
        v[i+w] = (l.rule>>k)&1;
      }
    }
    return out;
  }
  // Смещения заданы в клетках относительно положения без маршрута.
  // Длина сегмента в ходах равна большей из проекций на оси.
  const routes=new WeakMap();
  function routePlan(route) {
    if (routes.has(route)) return routes.get(route);
    const points=route.points, edges=[];
    let length=0;
    for (let i=1;i<points.length+(route.mode==='loop'?1:0);i++) {
      const [x,y]=points[i-1], [u,v]=points[i%points.length];
      const dx=u-x,dy=v-y,n=Math.max(Math.abs(dx),Math.abs(dy));
      if (!n) continue;
      length+=n;
      edges.push({x,y,dx,dy,n,end:length});
    }
    const period=route.mode==='stop'?0:route.mode==='bounce'?2*length:length;
    const plan={length,period,at(k) {
      if (!length) return [0,0];
      let d=period?k%period:Math.min(k,length);
      if (d>length) d=2*length-d;
      let lo=0,hi=edges.length-1;
      while(lo<hi) {
        const mid=Math.floor((lo+hi)/2);
        if (edges[mid].end<d) lo=mid+1;
        else hi=mid;
      }
      const {x,y,dx,dy,n,end}=edges[lo], step=n+d-end;
      return [x+Math.round(dx*step/n),y+Math.round(dy*step/n)];
    }};
    routes.set(route,plan);
    return plan;
  }
  function travel(l,t) {
    return l.route ? routePlan(l.route).at(Math.floor((t-1)/l.hold)) : [0,0];
  }
  function transformed(src,l,owner) {
    const {w,h} = src;
    const out = l.turn%2 ? field(h,w) : field(w,h);
    const keepInk=l.phase?.group && !l.colors && !l.extra;
    for (let y=0,i=0;y<h;y++) for (let x=0;x<w;x++,i++) {
      const u = l.mirror ? w-1-x : x, v = l.flip ? h-1-y : y;
      const p = l.turn===0 ? v*w+u : l.turn===1 ? u*h+h-1-v :
        l.turn===2 ? (h-1-v)*w+w-1-u : (w-1-u)*h+v;
      out.bits[p] = src.bits[i];
      if (keepInk) out.ink[p]=src.ink[i];
    }
    if (!keepInk) out.ink.fill(owner);
    return out;
  }
  function merge(out,piece,blend) {
    const {w,h,bits,ink,x,y} = piece;
    for (let r=Math.max(0,-y);r<Math.min(h,out.h-y);r++) {
      for (let c=Math.max(0,-x);c<Math.min(w,out.w-x);c++) {
        const i = r*w+c, p = (r+y)*out.w+c+x, v = bits[i];
        if (v<0) continue;
        const old = out.bits[p];
        out.bits[p] = old<0 || blend==='over' ? v : MAYATNIK.accumulateBit(old,v,blend);
        out.ink[p] = ink[i];
      }
    }
  }
  function assemble(project,frames,t) {
    const n = project.n, w = 2*n-1;
    const pieces = [], main = field(w,n);
    const layers = project.layers;
    const stack = ids => {
      const base = field(w,n);
      for (const i of ids) merge(base,pieces[i],layers[i].blend);
      return base;
    };
    for (let i=0;i<layers.length;i++) {
      const l = layers[i], s = l.phase;
      let src, dx = 0;
      if (s) {
        if (s.snap) src = unpack(s.snap);
        else src = sample(s.ids ? stack(s.ids) : pieces[s.source],s.path);
        src = extend(src,l,t,n);
        const k = Math.floor((t-1)/l.hold)%w;
        dx = l.path==='right' ? k-n+1 : l.path==='left' ? n-1-k : MAYATNIK.offset(l.path,k);
      } else src = {w,h:n,bits:frames[i]};
      const part = transformed(src,l,i);
      part.x = s ? Math.floor((w-part.w)/2)+l.x+dx : 0;
      part.y = s ? Math.floor((n-part.h)/2)+l.y : 0;
      if (l.route) {
        const [rx,ry]=travel(l,t);
        part.x+=rx; part.y+=ry;
      }
      pieces.push(part);
      if (l.visible) merge(main,part,l.blend);
    }
    return {main,pieces};
  }
  function compare(a,b,mode) {
    const out = field(Math.max(a.w,b.w),Math.max(a.h,b.h));
    merge(out,{...a,x:0,y:0},'over');
    merge(out,{...b,x:0,y:0},mode);
    return out;
  }
  return {routePlan,travel,limit,maxT,view,temporal,timeline,pathFor,name,grid,sample,snapshot,assemble,compare};
})();
