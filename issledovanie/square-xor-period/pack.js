// Точная решётка каждого уровня сохраняется. Смещается только целая фаза.
// Двигаем вдоль лучей от центра раскладки до зазора в одну клетку.
function packPhases(tiles,rects) {
  const box = ([x,y,w,h]) => [x+w/2,y+h/2];
  const [x0,y0]=box(rects[0]);
  const list=tiles.flatMap(({dots,f},id)=>{
    if (!dots.length) return [];
    const [x,y]=box(rects[id]),dx=x-x0,dy=y-y0;
    let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
    for (const [i,j] of dots) {l=Math.min(l,i);t=Math.min(t,j);r=Math.max(r,i);b=Math.max(b,j);}
    return [{id,dots,f,dx,dy,midX:(l+r)/2,midY:(t+b)/2,dist:Math.max(Math.abs(dx),Math.abs(dy))}];
  }).sort((a,b)=>a.f-b.f || a.dist-b.dist || a.id-b.id);
  const margin=new Set(), key=(x,y)=>y*65536+x;
  const result=[];
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for (const {dots,dx,dy,midX,midY,dist} of list) {
    let u=-Math.floor(midX),v=-Math.floor(midY);
    if(dist) {
      const start=Math.ceil(Math.max(-left,right,-top,bottom)+Math.max(midX,midY)+4);
      for (let d=start;d>=0;--d) {
        const x=Math.round(dx*d/dist-midX),y=Math.round(dy*d/dist-midY);
        if(dots.some(([i,j])=>margin.has(key(x+i,y+j))))break;
        u=x;v=y;
      }
    }
    for (const [i,j,ink] of dots) {
      const x=i+u,y=j+v;
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
      result.push([x,y,ink]);
      for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)margin.add(key(x+a,y+b));
    }
  }
  return {dots:result,left,right,top,bottom,width:right-left+1,height:bottom-top+1};
}
