// Exact integer translations. 0 = absent, 1 = bit zero, 2 = bit one,
// flag 4 = shared edge. A translation is discarded on the first conflicting bit.
(() => {
  "use strict";

  function profiles(a) {
    const {w,h,bits}=a;
    const rows={lo:new Int32Array(h).fill(w),hi:new Int32Array(h).fill(-1)};
    const cols={lo:new Int32Array(w).fill(h),hi:new Int32Array(w).fill(-1)};
    for (let y=0,i=0;y<h;y++) for (let x=0;x<w;x++,i++) {
      if (!bits[i]) continue;
      if (rows.hi[y]<0) rows.lo[y]=x;
      if (cols.hi[x]<0) cols.lo[x]=y;
      rows.hi[y]=x;
      cols.hi[x]=y;
    }
    return [rows,cols];
  }

  function part(tile) {
    const {width:w,height:h,pitch,freeCells}=tile;
    let l=w,r=-1,t=h,b=-1;
    for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
      if (!(freeCells[y*pitch+x]&3)) continue;
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=y;
    }
    if (r<0) return null;
    const W=r-l+1,H=b-t+1,bits=new Uint8Array(W*H);
    for (let y=0;y<H;y++) for (let x=0;x<W;x++)
      bits[y*W+x]=freeCells[(y+t)*pitch+x+l]&3;
    return {w:W,h:H,bits,places:[{id:tile.id,x:-l,y:-t}],
      center:tile.anchor ? [w-2*l,h-2*t] : null};
  }

  // For each transverse offset, slide the moving part in from both sides.
  // Its nearest occupied cell may coincide with the farthest occupied cell
  // of the assembly on a scan line. All the other cells stay strictly apart.
  function fit(a,b) {
    const base=profiles(a),next=profiles(b);
    let best=null;
    function offer(x,y,count) {
      const w=Math.max(a.w,x+b.w)-Math.min(0,x), h=Math.max(a.h,y+b.h)-Math.min(0,y);
      const area=w*h;
      // Doubled coordinates keep half-cell centres exact. On the field,
      // favour a balanced layout around the original for equal-length seams.
      const radius=a.center ? Math.max(a.center[0]-2*x,2*(x+b.w)-a.center[0],
        a.center[1]-2*y,2*(y+b.h)-a.center[1]) : 0;
      if (!best || count>best.count || count===best.count &&
          (radius<best.radius || radius===best.radius &&
           (area<best.area || area===best.area && Math.abs(w-h)<Math.abs(best.w-best.h))))
        best={x,y,w,h,area,count,radius};
    }
    for (let axis=0;axis<2;axis++) {
      const A=base[axis],B=next[axis],n=A.lo.length,m=B.lo.length;
      const as=axis?a.w:1,bs=axis?b.w:1,ar=axis?1:a.w,br=axis?1:b.w;
      for (let d=1-m;d<n;d++) {
        const from=Math.max(d,0),to=Math.min(d+m,n);
        let high=-Infinity,low=Infinity,plus=0,minus=0;
        for (let i=from;i<to;i++) {
          const j=i-d;
          if (A.hi[i]<0 || B.hi[j]<0) continue;
          const right=A.hi[i]-B.lo[j],left=A.lo[i]-B.hi[j];
          if (right>=high) {
            if (right>high) {high=right;plus=0;}
            const p=a.bits[i*ar+A.hi[i]*as], q=b.bits[j*br+B.lo[j]*bs];
            plus=p===q && !(p&4) ? plus+1 : -Infinity;
          }
          if (left<=low) {
            if (left<low) {low=left;minus=0;}
            const p=a.bits[i*ar+A.lo[i]*as], q=b.bits[j*br+B.hi[j]*bs];
            minus=p===q && !(p&4) ? minus+1 : -Infinity;
          }
        }
        if (plus>0) offer(axis?d:high,axis?high:d,plus);
        if (minus>0) offer(axis?d:low,axis?low:d,minus);
      }
    }
    // A failed join remains visibly separate. Never turn it into a false match.
    if (!best) {offer(a.w+1,0,0);offer(0,a.h+1,0);}
    return best;
  }

  function join(a,b,p) {
    if (p.area>16777216) throw new RangeError("Сборка больше 16 млн клеток");
    const bits=new Uint8Array(p.area);
    const l=Math.min(0,p.x),t=Math.min(0,p.y);
    for (let y=0;y<a.h;y++)
      bits.set(a.bits.subarray(y*a.w,(y+1)*a.w),(y-t)*p.w-l);
    let count=0;
    for (let y=0;y<b.h;y++) for (let x=0;x<b.w;x++) {
      const v=b.bits[y*b.w+x];
      if (!v) continue;
      const i=(y+p.y-t)*p.w+x+p.x-l;
      if (bits[i]) {
        if (bits[i]!==v || (v&4)) throw new Error("Конфликт битов при сборке");
        count++;
        bits[i]=v|4;
      } else bits[i]=v;
    }
    if (count!==p.count) throw new Error("Число общих клеток расходится с расчётом");
    const moved=(part,dx,dy)=>part.places.map(({id,x,y})=>({id,x:x+dx-l,y:y+dy-t}));
    return {bits,w:p.w,h:p.h,places:moved(a,0,0).concat(moved(b,p.x,p.y)),
      center:a.center && [a.center[0]-2*l,a.center[1]-2*t]};
  }

  function assemble(tiles) {
    // Deterministic phase order, no rotation, reflection, XOR or reuse of a seam.
    let skips=0;
    function add(a,b) {
      if (!b) return a;
      if (!a) return b;
      const p=fit(a,b);
      if (!p.count) skips++;
      return join(a,b,p);
    }
    // A grouped join translates every member by exactly the same vector.
    // Shared cells inside a group remain occupied and cannot be reused.
    const groups=new Map();
    for (const tile of tiles) groups.set(tile.group,add(groups.get(tile.group),part(tile)));
    let result=null;
    for (const group of groups.values()) result=add(result,group);
    if (!result) return null;
    let zeros=0,ones=0;
    for (const v of result.bits) {
      if (v===5) zeros++;
      if (v===6) ones++;
    }
    return {...result,zeros,ones,skips};
  }
  if (typeof window==="undefined") {
    self.onmessage=({data})=>{
      try {
        const result=assemble(data);
        self.postMessage({result},result?[result.bits.buffer]:[]);
      } catch (error) { self.postMessage({error:error.message}); }
    };
  } else {
    const src=document.currentScript.src;
    // Only queue work for visible cells. If a row scrolls out, drop the pending
    // job. A local file can still run the same algorithm without a Worker.
    window.RhombPhaseFit = function() {
      const tasks=new Map();
      let worker=null, busy=false, current=null, local=location.protocol==="file:";
      function finish(data) {
        const done=tasks.get(current)?.done;
        tasks.delete(current);
        busy=false;
        current=null;
        done?.(data);
        pump();
      }
      function pump() {
        if (busy || !tasks.size) return;
        current=tasks.keys().next().value;
        const {tiles}=tasks.get(current);
        busy=true;
        if (!local && !worker) {
          try {
            worker=new Worker(src);
            worker.onmessage=event=>finish(event.data);
            worker.onerror=()=>{
              worker.terminate();
              worker=null;
              local=true;
              busy=false;
              pump();
            };
          } catch { local=true; }
        }
        if (worker) worker.postMessage(tiles);
        else setTimeout(()=>{
          if (!tasks.has(current)) return finish({});
          try { finish({result:assemble(tiles)}); }
          catch(e) { finish({error:e.message}); }
        },0);
      }
      return {
        start(key,tiles,done) { tasks.set(key,{tiles,done});pump(); },
        cancel(key) {tasks.delete(key);},
        clear() {tasks.clear();}
      };
    };
  }
})();
