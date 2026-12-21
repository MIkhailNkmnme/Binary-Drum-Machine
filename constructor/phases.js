'use strict';
// Сетка нумеруется слева направо, затем сверху вниз, как в Плеере.
// Первое деление задаёт младшие биты адреса, следующее — старшие.
const Phases = (() => {
  const limit = 12;
  const view = () => ({source:-1, path:[], depth:1, a:0, b:1, mode:'field'});
  const temporal = () => ({period:1, offset:1});
  // Оставляем место для округления до следующей временной фазы.
  const maxT = Number.MAX_SAFE_INTEGER - 65536;
  const hasSalut = p => !!p.layers?.some(l=>!l.phase && l.salut);
  const width = p => 2*p.n-Number(!hasSalut(p));
  function timeline(p,end) {
    const unit = p.finals ? width(p) : 1;
    const open = p.duration!=='fixed' && end==null;
    const bound = end ?? (open ? maxT : (width(p))*p.cycles);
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
    // Стартовый кадр доступен в полной ленте, концы проходов остаются кратны ширине.
    const zero = unit===1 && period===1 && hasSalut(p);
    const first = zero ? 0 : unit*offset, step = period*unit;
    const count = Number(zero) + 1 + Math.floor((total-offset)/period);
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
    if (src.rgb) out.rgb = new Uint32Array(w*h);
    for (let r=0,i=0;r<h;r++) {
      let p = (y+r*step)*src.w+x;
      for (let c=0;c<w;c++,p+=step,i++) {
        out.bits[i] = src.bits[p];
        out.ink[i] = src.ink[p];
        if (src.rgb) out.rgb[i] = src.rgb[p];
      }
    }
    return out;
  }
  // X=0…w−1, Y=0…h−1. При чётной ширине выбор стороны задан явно.
  function axisColumn(src,axis) {
    const x=axis.side==='right' ? Math.ceil((src.w-1)/2) : Math.floor((src.w-1)/2);
    let bits='';
    if (src.w) for (let y=axis.start;y<src.h;y+=axis.step)
      bits+='.01'[src.bits[y*src.w+x]+1];
    return {x,bits};
  }
  function pyramid(column,rule='XOR') {
    const h=column.length, mid=h-1, w=Math.max(0,2*h-1);
    const out=field(w,h), v=out.bits;
    for (let y=0;y<h;y++) {
      const center=y*w+mid;
      v[center]='.01'.indexOf(column[y])-1;
      // Одиночный сосед переносится и при XNOR. Ось остаётся фиксированной.
      for (let d=1;d<=y;d++) {
        const prev=center-w+d;
        const a=v[prev-1], b=d+1<y ? v[prev+1] : -1;
        if (a<0 && b<0) continue;
        const value=a<0 || b<0 ? Math.max(a,b) : (a^b)^Number(rule==='XNOR');
        v[center-d]=v[center+d]=value;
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
  // Один снимок может встретиться в десятках кадров ленты. Перемещение
  // меняет координаты, а уже повёрнутый массив клеток остаётся общим.
  const snapshots=new WeakMap();
  function snapshotPart(l,i,project) {
    const {snap}=l.phase;
    const key=[i,l.turn,l.flip,l.mirror,project.paintMix,project.gradient,l.colors || project.colors].join('/');
    let entry=snapshots.get(snap);
    if (entry?.key!==key) {
      entry={key,part:transformed(unpack(snap),l,i,project)};
      snapshots.set(snap,entry);
    }
    return {...entry.part};
  }
  let collisions = new WeakMap();
  function clearContacts() { collisions = new WeakMap(); }
  function rigid(l) { return !!l?.phase?.snap && !l.extra && l.path==='still'; }
  function motionPlan(p,l) {
    const plan=routePlan(l.route);
    if (!p || !l.barrier || !rigid(l)) return plan;
    const wall=p.layers[l.barrier.id];
    if (!rigid(wall) || wall.route) return plan;
    if (collisions.has(l)) return collisions.get(l);
    // Контакт вычисляем по исходным битам двух деталей до смешивания краски.
    const w=width(p), h=p.n;
    function place(item) {
      const part=transformed(unpack(item.phase.snap),item,0);
      part.x=Math.floor((w-part.w)/2)+item.x;
      part.y=Math.floor((h-part.h)/2)+item.y;
      return part;
    }
    const a=place(l), b=place(wall), occupied=[];
    for (let y=Math.max(0,b.y);y<Math.min(h,b.y+b.h);y++) {
      for (let x=Math.max(0,b.x);x<Math.min(w,b.x+b.w);x++)
        if (b.bits[(y-b.y)*b.w+x-b.x]>=0) occupied.push(y*w+x);
    }
    const seen=new Set();
    function touches(dx,dy) {
      const x=a.x+dx, y=a.y+dy;
      if (x>=b.x+b.w || x+a.w<=b.x || y>=b.y+b.h || y+a.h<=b.y) return false;
      const key=dy*4096+dx;
      if (seen.has(key)) return false;
      seen.add(key);
      for (const index of occupied) {
        const u=index%w-x, v=Math.floor(index/w)-y;
        if (u>=0 && u<a.w && v>=0 && v<a.h && a.bits[v*a.w+u]>=0) return true;
      }
      return false;
    }
    let result=plan;
    for (let k=0;occupied.length && k<=plan.length;k++) {
      if (!touches(...plan.at(k))) continue;
      const length=Math.max(0,k-1), period=l.barrier.mode==='bounce'?2*length:0;
      result={length,period,hit:k,at(i) {
        const d=period ? i%period : Math.min(i,length);
        return plan.at(d>length ? period-d : d);
      }};
      break;
    }
    collisions.set(l,result);
    return result;
  }
  function travel(l,t,p) {
    return l.route ? motionPlan(p,l).at(Math.floor(Math.max(0,t-1)/l.hold)) : [0,0];
  }
  // Цвет кодируется как 0xRRGGBB. Пустоту определяет только массив битов.
  function palette(colors) {
    return colors.map(hex=>parseInt(hex.slice(1),16));
  }
  function oneColor(colors,y,h,gradient) {
    const a=colors[2], b=colors[3];
    if (!gradient || h<2) return a;
    const f=y/(h-1);
    let result=0;
    for (let k=0;k<24;k+=8) result |= Math.round(((a>>k)&255)*(1-f)+((b>>k)&255)*f)<<k;
    return result;
  }
  function mixColor(a,b,mode) {
    if (mode==='lower') return a;
    if (mode==='xor') return a^b;
    if (mode==='mean' || mode==='add') {
      let result=0;
      for (let k=0;k<24;k+=8) {
        const sum=((a>>k)&255)+((b>>k)&255);
        result |= (mode==='mean' ? Math.round(sum/2) : Math.min(255,sum))<<k;
      }
      return result;
    }
    return b;
  }
  function transformed(src,l,owner,project={}) {
    const {w,h} = src;
    const out = l.turn%2 ? field(h,w) : field(w,h);
    const keepInk=l.phase?.group && !l.colors && !l.extra;
    const before=project.paintMix && project.paintMix!=='after';
    const colors=before && !(keepInk && src.rgb) ? palette(l.colors || project.colors) : null;
    if (before) out.rgb=new Uint32Array(w*h);
    let one;
    for (let y=0,i=0;y<h;y++) for (let x=0;x<w;x++,i++) {
      if (colors && !x) one=oneColor(colors,y,h,project.gradient);
      const u = l.mirror ? w-1-x : x, v = l.flip ? h-1-y : y;
      const p = l.turn===0 ? v*w+u : l.turn===1 ? u*h+h-1-v :
        l.turn===2 ? (h-1-v)*w+w-1-u : (w-1-u)*h+v;
      out.bits[p] = src.bits[i];
      if (keepInk) out.ink[p]=src.ink[i];
      if (before && src.bits[i]>=0) out.rgb[p]=colors ? (src.bits[i] ? one : colors[1]) : src.rgb[i];
    }
    if (!keepInk) out.ink.fill(owner);
    return out;
  }
  function merge(out,piece,blend,contact='mix',paintMix='top') {
    if (piece.rgb && !out.rgb) out.rgb=new Uint32Array(out.bits.length);
    let hits=0;
    const {w,h,bits,ink,x,y} = piece;
    for (let r=Math.max(0,-y);r<Math.min(h,out.h-y);r++) {
      for (let c=Math.max(0,-x);c<Math.min(w,out.w-x);c++) {
        const i = r*w+c, p = (r+y)*out.w+c+x, v = bits[i];
        if (v<0) continue;
        const old = out.bits[p];
        if (old>=0) {
          hits++;
          if (contact==='under') continue;
          if (contact==='erase' || (contact==='zeros' && old===0 && v===0)) {
            out.bits[p]=-1;
            out.ink[p]=0;
            if (out.rgb) out.rgb[p]=0;
            continue;
          }
        }
        out.bits[p] = old<0 || blend==='over' ? v : MAYATNIK.accumulateBit(old,v,blend);
        out.ink[p] = ink[i];
        if (piece.rgb) out.rgb[p]=old<0 ? piece.rgb[i] : mixColor(out.rgb[p],piece.rgb[i],paintMix);
      }
    }
    return hits;
  }
  function assemble(project,frames,t) {
    const n = project.n, w = width(project);
    const pieces = [], main = field(w,n);
    const layers = project.layers;
    const stack = ids => {
      const base = field(w,n);
      for (const i of ids) merge(base,pieces[i],layers[i].blend,layers[i].contact,project.paintMix);
      return base;
    };
    for (let i=0;i<layers.length;i++) {
      const l = layers[i], s = l.phase;
      let src, dx = 0;
      if (s) {
        if (!s.snap || l.extra) {
          src=s.snap ? unpack(s.snap) : sample(s.ids ? stack(s.ids) : pieces[s.source],s.path);
          if (s.axis && !s.snap) src=pyramid(axisColumn(src,s.axis).bits);
          src=extend(src,l,t,n);
        }
        const k = Math.floor(Math.max(0,t-1)/l.hold)%w;
        dx = l.path==='right' ? k-n+1 : l.path==='left' ? n-1-k : MAYATNIK.offset(l.path,k);
      } else src = {w,h:n,bits:frames[i]};
      const part = src ? transformed(src,l,i,project) : snapshotPart(l,i,project);
      part.x = s ? Math.floor((w-part.w)/2)+l.x+dx : 0;
      part.y = s ? Math.floor((n-part.h)/2)+l.y : 0;
      if (l.route) {
        const [rx,ry]=travel(l,t,project);
        part.x+=rx; part.y+=ry;
      }
      pieces.push(part);
      part.hits=l.visible ? merge(main,part,l.blend,l.contact,project.paintMix) : 0;
    }
    return {main,pieces};
  }
  function compare(a,b,mode,paintMix) {
    const out = field(Math.max(a.w,b.w),Math.max(a.h,b.h));
    merge(out,{...a,x:0,y:0},'over');
    merge(out,{...b,x:0,y:0},mode,'mix',paintMix);
    return out;
  }
  return {hasSalut,width,routePlan,travel,rigid,motionPlan,clearContacts,limit,maxT,view,temporal,timeline,pathFor,name,grid,sample,axisColumn,pyramid,snapshot,assemble,compare};
})();
