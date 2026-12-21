'use strict';
// Отдельный поток. Матрицы и правила хода те же, что при воспроизведении.
importScripts('engine.js?v=4','phases.js?v=10');
let project, motion, grown, lastReport=0;
function setup(p) {
  project=p;
  configure({n:p.n,layers:p.layers.filter(l=>!l.phase)});
  // Ширина поля и длины маршрутов могут быть взаимно простыми.
  const gcd=(a,b)=>b?gcd(b,a%b):a;
  const include=length=>{
    motion=motion/gcd(motion,length)*length;
    if (!Number.isSafeInteger(motion) || motion>Phases.maxT)
      throw new Error('Общий период маршрутов превышает предел точной нумерации');
  };
  motion=1;
  grown=Phases.hasSalut(p)?0:1;
  for (const l of p.layers) {
    if (l.path!=='still') include(W*l.hold);
    if (l.route) {
      const {period,length}=Phases.motionPlan(p,l);
      if (period) include(period*l.hold);
      else grown=Math.max(grown,1+length*l.hold);
    }
    if (l.growth) grown=Math.max(grown,Math.ceil((l.phase ? l.extra : H)/l.growth));
  }
}
function report(stage,t,force=false,from=1) {
  if (t>=Phases.maxT) throw new Error('Достигнута граница точной нумерации кадров');
  const now=performance.now();
  if (force || now-lastReport>=240) {
    postMessage({stage,t,from});
    lastReport=now;
  }
}
function state() {
  return {t:cursor,rows:fields.map(f=>({...f,val:f.val.slice()}))};
}
function use(s) { cursor=s.t; fields=s.rows; }
function step(s) {
  use(s);
  advance(false);
  s.t=cursor;
}
function equal(a,b) {
  if (a.length!==b.length) return false;
  for (let i=0;i<a.length;i++) if (a[i]!==b[i]) return false;
  return true;
}
function same(a,b) {
  if ((a.t-b.t)%motion || Math.min(a.t,grown)!==Math.min(b.t,grown)) return false;
  for (let i=0;i<a.rows.length;i++) if (!equal(a.rows[i].val,b.rows[i].val)) return false;
  return true;
}
function assembly(s) {
  let k=0;
  const inputs=project.layers.map(l=>l.phase ? null : raster(s.rows[k++]));
  return Phases.assemble(project,inputs,s.t);
}
function verify(a,b) {
  const left=assembly(a), right=assembly(b);
  if (!equal(left.main.bits,right.main.bits)) return false;
  return left.pieces.every((p,i)=>{
    const q=right.pieces[i];
    return p.x===q.x && p.y===q.y && p.w===q.w && p.h===q.h && equal(p.bits,q.bits);
  });
}
function findCycle() {
  // Алгоритм Брента. Достаточно двух полей и исходного кадра.
  if (!Phases.hasSalut(project)) advance(false);
  const first=state();
  let anchor=state(), hare=state(), power=1, period=0;
  report('search',1,true);
  do {
    if (period===power) {
      anchor=state();
      power*=2;
      period=0;
    }
    step(hare);
    period++;
    if (!(hare.t%64)) report('search',hare.t);
  } while (!same(anchor,hare));

  // Два расчёта со сдвигом на период впервые сходятся на входе в цикл.
  use(first);
  const a=state(), b=state();
  report('locate',1,true);
  for (let i=0;i<period;i++) {
    step(b);
    if (!(i%64)) report('offset',i+1);
  }
  while (!same(a,b)) {
    step(a); step(b);
    if (!(a.t%64)) report('locate',a.t);
  }
  // Включая живые фазы, снимки, скрытые и перекрытые части.
  if (!verify(a,b)) throw new Error('Состояния производных слоёв различаются');
  return {start:a.t,repeat:b.t,period,initial:a.t===first.t};
}

// Проверка визуальных симметрий не влияет на подтверждение цикла.
// Индекс хранит номера, а совпадение проверяется по всем клеткам.
function picture() {
  if (project.layers.length===1) {
    const l=project.layers[0];
    if (!l.phase && !l.route && !l.flip && !l.turn && !l.mirror && l.visible) return raster(fields[0]);
  }
  return assembly({t:cursor,rows:fields}).main.bits;
}
// Для индекса берём клетки через равный шаг.
// Совпадение выборки только назначает полную поклеточную проверку.
function code(bits,kind) {
  const f=fields[0];
  let hash=2166136261;
  for (let i=0;i<W*H;i+=Math.max(1,Math.floor(W*H/1024))) {
    let x=i%W, y=Math.floor(i/W);
    if (kind==='horizontal') x=W-1-x;
    if (kind==='vertical') y=H-1-y;
    let v;
    if (bits) v=bits[y*W+x];
    else {
      const j=y*f.pitch+(x>>5), mask=1<<(x&31);
      v=f.val[j+f.val.length/2]&mask ? Number(Boolean(f.val[j]&mask)) : -1;
    }
    if (kind==='inverse' && v>=0) v=1-v;
    hash=Math.imul(hash^(v+1),16777619);
  }
  return hash>>>0;
}
function matches(old,bits,kind) {
  for (let y=0,i=0;y<H;y++) for (let x=0;x<W;x++,i++) {
    const j=kind==='horizontal' ? y*W+W-1-x : kind==='vertical' ? (H-1-y)*W+x : i;
    const v=bits[j];
    if (old[i] !== (kind==='inverse' && v>=0 ? 1-v : v)) return false;
  }
  return true;
}
function earlier(t) {
  const saved={t:cursor,rows:fields};
  let from=0;
  for (const k of checkpoints.keys()) if (k<=t && k>from) from=k;
  cursor=from;
  fields=fields.map((f,i)=>({...f,val:checkpoints.get(from)[i].slice()}));
  while (cursor<t) advance(false);
  const bits=picture();
  use(saved);
  return bits;
}
function findViews(end) {
  const missing=new Set(['horizontal','vertical','inverse']);
  // По очереди индексируем блоки, чтобы и в долгом поиске память
  // не зависела от числа кадров. Каждый блок сравнивается со всем хвостом.
  const block=65536;
  const layer=project.layers[0];
  const direct=project.layers.length===1 && !layer.phase && !layer.route && !layer.flip &&
    !layer.turn && !layer.mirror && layer.visible;
  const stop=end;
  const start=Phases.hasSalut(project)?0:1;
  for (let from=start;from<=stop;from+=block) {
    setup(project);
    const index=new Map();
    const links=new Uint32Array(block);
    report('views',1,true,from);
    for (let t=start;t<=stop;t++) {
      if (t) advance();
      if (!(t%8)) report('views',t,false,from);
      if (t<from) continue;
      let now=direct ? (fields[0].pitch ? null : fields[0].val) : picture();
      for (const kind of missing) {
        let entry=index.get(code(now,kind));
        while (entry) {
          const before=from+entry-1, other=earlier(before);
          now ??= picture();
          if (matches(other,now,kind)) {
            postMessage({stage:'hit',kind,before,t,identical:equal(other,now)});
            missing.delete(kind);
            break;
          }
          entry=links[entry-1];
        }
      }
      if (!missing.size) return;
      if (t<from+block) {
        const key=code(now,'original');
        links[t-from]=index.get(key) || 0;
        index.set(key,t-from+1);
      }
    }
  }
}
onmessage=({data})=>{
  try {
    setup(data);
    const cycle=findCycle();
    postMessage({stage:'found',cycle});
    findViews(cycle.repeat);
    postMessage({stage:'done'});
  } catch (err) {
    postMessage({stage:'error',reason:err.message});
  }
};
