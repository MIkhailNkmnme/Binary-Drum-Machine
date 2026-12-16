"use strict";
window.XorLayoutMotion=(()=>{
  const mod=(x,n)=>((x%n)+n)%n;
  const limit=(x,n)=>Math.max(0,Math.min(n,x));
  // In (x+y,x-y) each phase is a pair of overlapping rectangles. For
  // external contact, exclude every translation that overlaps a cell pair.
  function contour(fixed,moving){
    const boxes=moving?fixed.flatMap(a=>moving.map(b=>
      a.map(([lo,hi],i)=>[lo-b[i][1],hi-b[i][0]]))):
      fixed.map(a=>a.map(([lo,hi])=>[lo+.5,hi-.5]));
    const cuts=[...new Set(boxes.flatMap(b=>b[0]))].sort((a,b)=>a-b);
    const low=[],high=[];
    function append(side,u,v){
      const last=side.at(-1),prev=side.at(-2);
      if(last&&last[0]===u&&last[1]===v)return;
      if(prev&&prev[1]===v&&last[1]===v)side.pop();
      side.push([u,v]);
    }
    for(let i=1;i<cuts.length;i++){
      const a=cuts[i-1],b=cuts[i];
      const strip=boxes.filter(([u])=>u[0]<=a&&u[1]>=b);
      if(!strip.length)continue;
      const lo=Math.min(...strip.map(p=>p[1][0])),hi=Math.max(...strip.map(p=>p[1][1]));
      append(low,a,lo);append(low,b,lo);
      append(high,a,hi);append(high,b,hi);
    }
    // Clockwise on the screen. Skip half-cell vertices and count each
    // integer corner once, even on unequal or rotated phase grids.
    const corners=high.concat(low.reverse()),legs=[];
    for(let i=0;i<corners.length;i++){
      const [u,v]=corners[i],[s,t]=corners[(i+1)%corners.length];
      const du=Math.sign(s-u),dv=Math.sign(t-v),skip=mod(u+v,2);
      const length=Math.ceil((Math.abs(s-u)+Math.abs(t-v)-skip)/2);
      if(length<=0)continue;
      const dx=du+dv,dy=du-dv;
      legs.push({x:(u+v+skip*dx)/2,y:(u-v+skip*dy)/2,dx,dy,length});
    }
    return legs;
  }
  function canFollow(tiles,from,to){
    const seen=new Set([from]);
    while(to!==null){
      if(!Number.isInteger(to)||!tiles[to]||seen.has(to))return false;
      seen.add(to);
      to=tiles[to].route?.anchor??null;
    }
    return true;
  }
  function valid(tiles,i,r){
    return r&&["axis","outside","center"].includes(r.mode)&&
      Number.isInteger(r.direction)&&r.direction>=0&&r.direction<8&&
      Number.isInteger(r.length)&&r.length>=1&&r.length<=65536&&
      Number.isInteger(r.speed)&&r.speed>=1&&r.speed<=8192&&
      Number.isFinite(r.travel)&&r.travel>=0&&Number.isSafeInteger(r.x)&&Number.isSafeInteger(r.y)&&
      (r.mode==="axis"?r.anchor===null:r.anchor!==null&&canFollow(tiles,i,r.anchor));
  }
  function plan(r,boxes){
    if(r.mode==="axis"){
      const angle=r.direction*Math.PI/4;
      return {legs:[{x:r.x,y:r.y,dx:Math.round(Math.cos(angle)),dy:Math.round(Math.sin(angle)),
        length:r.length+1}],size:r.length+1,offset:0};
    }
    const legs=contour(boxes(r.anchor),r.mode==="outside"?boxes(null):null);
    let best=Infinity,nearest,offset=0,size=0;
    for(const leg of legs){
      const {x,y,dx,dy,length}=leg;
      const along=limit(Math.round(((r.x-x)*dx+(r.y-y)*dy)/2),length-1);
      const distance=(x+dx*along-r.x)**2+(y+dy*along-r.y)**2;
      if(distance<best){best=distance;nearest=leg;offset=size+along}
      size+=length;
    }
    if(size<2)return null;
    if(r.bounce){
      // Include the far vertex in the return trip if it lies on the grid.
      const next=legs[(legs.indexOf(nearest)+1)%legs.length];
      const {x,y,dx,dy,length}=nearest;
      const extra=Number(next.x===x+dx*length&&next.y===y+dy*length);
      if(length+extra<2)return null;
      return {legs:[{...nearest,length:length+extra}],size:length+extra,
        offset:limit(Math.round(((r.x-x)*dx+(r.y-y)*dy)/2),length+extra-1)};
    }
    return {legs,size,offset};
  }
  function position(r,path){
    const {size,legs,offset}=path;
    const period=r.bounce?2*(size-1):size;
    let n=mod(offset+(r.reverse?-1:1)*Math.floor(r.travel),period);
    if(n>=size)n=period-n;
    for(const leg of legs){
      if(n<leg.length)return [leg.x+n*leg.dx,leg.y+n*leg.dy];
      n-=leg.length;
    }
  }
  // Parents move first. A border route is relative to its reference phase.
  function advance(tiles,seconds){
    const done=new Set();
    function apply(t){
      if(!t.route||!t.path||done.has(t))return;
      done.add(t);
      const r=t.route,ref=tiles[r.anchor];
      if(ref)apply(ref);
      r.travel+=seconds*r.speed;
      const [x,y]=position(r,t.path);
      t.x=x+(ref?.x??0);t.y=y+(ref?.y??0);
    }
    tiles.forEach(apply);
  }
  return {plan,position,advance,canFollow,valid};
})();
