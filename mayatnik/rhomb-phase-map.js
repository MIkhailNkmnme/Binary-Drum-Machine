/* Manual phase editor only. Coordinates are cell indices, with x right and y down. */
(() => {
  "use strict";
  const colors=["#ffa972","#ff88c6","#80beff","#ffdf75"];
  const sum=(a,b)=>a+b;
  // Inclusive diagonal limits. A lattice cell exists only when u and v have equal parity.
  function area([a,b,c,d]) {
    return Math.floor(((b-a+1)*(d-c+1)+Number((a-c)%2===0))/2);
  }
  function profile(tile,flip,width,height,outline) {
    const {freeCells:cells,pitch=flip&4 ? height : width}=tile;
    const rows=[],lo=[],hi=[];
    let a=Infinity,b=-Infinity,c=Infinity,d=-Infinity,count=0;
    for (let y=0;y<height;y++) {
      const v=flip&2 ? height-1-y : y, spans=[];
      let inside=false;
      for (let x=0;x<width;x++) {
        const u=flip&1 ? width-1-x : x;
        const cell=cells[flip&4 ? u*pitch+v : v*pitch+u];
        // Virtual zeros used for empty-cell searches are not part of the piece.
        const occupied=!!(cell&3) && !(cell&16);
        if (occupied!==inside) { spans.push(x); inside=occupied; }
        if (occupied) count++;
      }
      if (inside) spans.push(width);
      rows.push(spans);
      const l=lo[y]=spans[0]??width,r=hi[y]=(spans.at(-1)??0)-1;
      if (r<0) continue;
      a=Math.min(a,l+y); b=Math.max(b,r+y);
      c=Math.min(c,l-y); d=Math.max(d,r-y);
    }
    const uv=[a,b,c,d];
    return {flip,rows,uv,count,full:count>0 && count===area(uv),polygon:count ? outline({lo,hi},width,height) : []};
  }

  // Intersect actual half-open runs, including holes. No allocation over the gap between distant pieces.
  function intersection(parts,span) {
    if (parts.length<2 || parts.some(p=>!p.count)) return null;
    const start=Math.max(...parts.map(p=>p.y)),end=Math.min(...parts.map(p=>p.y+p.rows.length));
    let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity,count=0;
    for (let y=start;y<end;y++) {
      const first=parts[0];
      let row=first.rows[y-first.y].map(x=>x+first.x);
      for (let k=1;k<parts.length && row.length;k++) {
        const p=parts[k], next=p.rows[y-p.y], both=[];
        for (let i=0,j=0;i<row.length && j<next.length;) {
          const l=Math.max(row[i],next[j]+p.x),r=Math.min(row[i+1],next[j+1]+p.x);
          if (r>l) both.push(l,r);
          if (row[i+1]<next[j+1]+p.x) i+=2;
          else j+=2;
        }
        row=both;
      }
      for (let i=0;i<row.length;i+=2) {
        const l=row[i],r=row[i+1];
        left=Math.min(left,l); right=Math.max(right,r);
        top=Math.min(top,y); bottom=y+1; count+=r-l;
        span(l,y,r-l);
      }
    }
    return count ? {x:(left+right)/2,y:(top+bottom)/2,count} : null;
  }

  // 1 below, 2 right, 3 left, 4 above. Each inner edge has a mate.
  function align(parts,original) {
    if (parts.length!==4 || parts.some(p=>!p.full)) return {error:"Нужны четыре заполненных ромба уровня 4"};
    const edges=parts.map(({uv:[a,b,c,d],x,y})=>[a+x+y,b+x+y,c+x-y,d+x-y]);
    const [[a1,,,d1],[a2,,c2],[,b3,,d3],[,b4,c4]]=edges;
    const pairs=[[a1,a2],[b3,b4],[c2,c4],[d1,d3]];
    const width=Math.min(...edges.flatMap(([a,b,c,d])=>[b-a,d-c]));
    if (width<4) return {error:"Слишком малые ромбы"};
    // Nearest integers on each parity lattice. Each edge enters the objective twice.
    const choices=twice=>Array.from({length:4},(_,i)=>Math.floor(twice/2)-1+i);
    function solve(targets) {
      let best;
      const [A,B,C,D]=targets.map(choices);
      for (const a of A) for (const b of B) for (const c of C) for (const d of D) {
        if (b<=a || d<=c || b-a>=width || d-c>=width) continue;
        const moves=[[a-a1,d-d1],[a-a2,c-c2],[b-b3,d-d3],[b-b4,c-c4]];
        if (moves.some(([u,v])=>(u-v)%2)) continue;
        const cost=[a,b,c,d].map((n,i)=>(2*n-targets[i])**2).reduce(sum);
        if (best && best.cost<=cost) continue;
        const points=moves.map(([u,v],i)=>[parts[i].x+(u+v)/2,parts[i].y+(u-v)/2]);
        best={cost,points,count:area([a,b,c,d])};
      }
      return best;
    }
    const local=solve(pairs.map(([a,b])=>a+b));
    if (local) return local;
    // A grid of separate pieces has no inner seam yet. Start a cross at its centre.
    const [u,v]=original?.count ? [original.uv[0]+original.uv[1]+2*(original.x+original.y),
      original.uv[2]+original.uv[3]+2*(original.x-original.y)] :
      [0,2].map(k=>edges.map(e=>e[k]+e[k+1]).reduce(sum)/4);
    const size=Math.floor(2*width/3);
    return solve([u-size,u+size,v-size,v+size]) ?? {error:"Диагонали несовместимы на целой сетке"};
  }

  window.RhombPhaseMap=function(root,outline) {
    const panel=root.querySelector(".romb-phase-map");
    if (!panel || !document.documentElement.classList.contains("romb-draft-two")) return null;
    const canvas=panel.querySelector("canvas"),g=canvas.getContext("2d"),note=panel.querySelector("output");
    function pieces(snapshot,points,orientation,tileSize) {
      const cache=snapshot.mapProfiles??=[];
      const placements=snapshot.fixedSlots ?? snapshot.indices.map(i=>({i,at:points[i]}));
      return placements.map(({i,at})=>{
        const tile=snapshot.tiles[i],flip=snapshot.fixedSlots ? 0 : orientation[i];
        if (cache[i]?.flip!==flip) cache[i]=profile(tile,flip,...(snapshot.fixedSlots ? [tile.width,tile.height] : tileSize(i)),outline);
        const source=snapshot.treeMask && tile.factor===1;
        const number=snapshot.treeMask ? tile.id+1 : i+1;
        const color=source ? "#7995aa" : colors[(number-1)%4];
        return {...cache[i],i,x:at[0],y:at[1],number,source,color,level:tile.factor};
      });
    }
    function paint(snapshot,points,orientation,tileSize,active) {
      panel.hidden=!snapshot || !!snapshot.tipView || snapshot.viewOnly || snapshot.playing || !!snapshot.waveTree;
      if (panel.hidden) return;
      const size=canvas.clientWidth;
      if (!size) return;
      const all=pieces(snapshot,points,orientation,tileSize),parts=all.filter(p=>!p.source);
      const visible=all.filter(p=>p.count),original=visible.find(p=>p.source);
      if (!visible.length) { panel.hidden=true; return; }
      const pixels=Math.round(size*snapshot.ratio);
      if (canvas.width!==pixels || canvas.height!==pixels) canvas.width=canvas.height=pixels;
      g.setTransform(pixels/size,0,0,pixels/size,0,0);
      g.clearRect(0,0,size,size);
      let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
      for (const p of visible) {
        const xs=p.polygon.map(q=>p.x+q[0]),ys=p.polygon.map(q=>p.y+q[1]);
        p.l=Math.min(...xs); p.r=Math.max(...xs); p.t=Math.min(...ys); p.b=Math.max(...ys);
        p.cx=(p.l+p.r)/2; p.cy=(p.t+p.b)/2;
        l=Math.min(l,p.l); r=Math.max(r,p.r); t=Math.min(t,p.t); b=Math.max(b,p.b);
      }
      const radius=size<145 ? 7 : 9,scale=(size-4*radius-4)/Math.max(r-l,b-t);
      const X=x=>size/2+(x-(l+r)/2)*scale,Y=y=>size/2+(y-(t+b)/2)*scale;
      function path(p) {
        g.beginPath();
        for (const [x,y] of p.polygon) g.lineTo(X(x+p.x),Y(y+p.y));
        g.closePath();
      }
      for (const p of visible) {
        path(p); g.fillStyle=p.source ? "#182738" : "#53c6ea35"; g.fill();
      }
      g.beginPath();
      const common=intersection(parts,(x,y,w)=>g.rect(X(x),Y(y),w*scale,scale));
      g.fillStyle="#9de8da"; g.fill();
      for (const p of visible) {
        path(p); g.strokeStyle=p.color; g.lineWidth=p.i===active ? 2 : p.source ? 1 : 1.25; g.stroke();
      }
      const occupied=[];
      if (original) {
        const x=X(original.cx),y=Y(original.cy);
        g.beginPath(); g.moveTo(x-5,y); g.lineTo(x+5,y); g.moveTo(x,y-5); g.lineTo(x,y+5);
        g.strokeStyle="#defbff"; g.lineWidth=4; g.stroke();
        g.strokeStyle="#071520"; g.lineWidth=2; g.stroke();
        occupied.push([x,y]);
      }
      if (common) {
        const x=X(common.x),y=Y(common.y);
        g.beginPath(); g.arc(x,y,3,0,2*Math.PI); g.fillStyle="#08141f"; g.fill();
        g.strokeStyle="#c2fff0"; g.lineWidth=1; g.stroke(); occupied.push([x,y]);
      }
      // Choose the outward tip first. Keep the selected piece legible in dense trees.
      const marked=visible.filter(p=>!p.source && (parts.length<=4 || p.level===2 || p.i===active));
      marked.sort((a,b)=>Number(b.i===active)-Number(a.i===active));
      for (const p of marked) {
        const cx=X(p.cx),cy=Y(p.cy),dx=cx-X(common?.x??(l+r)/2),dy=cy-Y(common?.y??(t+b)/2);
        const tips=[[cx,Y(p.b)+radius,dy],[X(p.r)+radius,cy,dx],[X(p.l)-radius,cy,-dx],[cx,Y(p.t)-radius,-dy]];
        const tip=tips.sort((a,b)=>b[2]-a[2]).find(([x,y])=>occupied.every(([a,b])=>Math.hypot(x-a,y-b)>2*radius));
        if (!tip) continue;
        const [x,y]=tip;
        g.beginPath(); g.arc(x,y,radius,0,2*Math.PI); g.fillStyle=p.color; g.fill();
        if (p.i===active) { g.strokeStyle="white"; g.lineWidth=1.5; g.stroke(); }
        g.textAlign="center"; g.textBaseline="middle"; g.fillStyle="#08121c";
        g.font="bold "+(radius+3)+"px sans-serif"; g.fillText(p.number,x,y,2*radius-2);
        occupied.push(tip);
      }
      const signed=n=>n>0 ? "+"+n : String(n);
      const offset=common && original ? "ΔX "+signed(common.x-original.cx)+"  ΔY "+signed(common.y-original.cy) :
        common ? common.count+" кл." : parts.length>=2 ? "Нет пересечения" : "Фазы";
      const text=snapshot.fixedSlots ? "Серп "+["","2","4","2+4"][snapshot.serp]+" · "+snapshot.mode.toUpperCase()
        : common && original ? offset+" · "+common.count : offset;
      if (note.textContent!==text) note.textContent=text;
      canvas.setAttribute("aria-label","Расположение фаз. Плюс — центр оригинала, точка — центр границ пересечения фаз. "+offset+(common ? ". Клеток в пересечении "+common.count : ""));
    }
    return {paint,fit(snapshot,points,orientation,tileSize) {
      const all=pieces(snapshot,points,orientation,tileSize);
      return align(all.filter(p=>p.level===2),all.find(p=>p.source));
    }};
  };
  // Coordinates are anchored to the full source grid, never to the viewport.
  // For N=512 the two rows begin at y=256,384. At a double tip choose the
  // inner occupied cell, leaving the even-width axis between the two cells.
  window.RhombPhaseMap.serpLayout=function(width,variant) {
    const n=(width+1)/2, mid=n-1, h=n/4;
    const slots=[{i:0,at:[0,0],cap:0}];
    function put(i,x,y) {
      const dx=(i-1)%2,dy=(i-1)>>1;
      const first=dx || dy ? 0 : 1;
      const anchor=dx ? mid>>1 : x<mid ? n/2 : n/2-1;
      slots.push({i,at:[x-anchor,y-first],cap:h});
    }
    if (variant!==2) {
      put(1,mid-2*h,2*h);
      put(4,mid+2*h,2*h);
    }
    if (variant!==1) {
      for (const [j,id] of [3,1,4,2].entries()) put(id,mid+(2*j-3)*h,3*h);
    }
    return slots;
  };
})();
