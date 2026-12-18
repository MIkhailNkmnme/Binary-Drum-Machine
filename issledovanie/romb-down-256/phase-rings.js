// A phase (a,b) contains exactly cells (a + k*i, b + k*j).
// 2^p - 1 has a short final residue on both axes. Pack those strips as
// real rectangles, never pad them with extra samples or drop edge bits.
function phaseRings(side, sides, depth) {
  const rings=[];
  let w=side,h=side,l=0,t=0;
  for(let level=1;level<=depth;level++) {
    const step=1<<level, span=(side+1)/step;
    // One short strip on the outside of each extended dimension. Partition
    // the inner length into exact spans, with the short ones at the end.
    function axis(length,low,high,rows) {
      const count=Math.ceil(length/span),short=count*span-length;
      const bands=[];
      let at=0;
      function add(len,outer) {
        bands.push({at,len,outer});at+=len;
      }
      if(low) for(let i=0;i<rows;i++) add(span-Number(i===0),true);
      const origin=at;
      for(let i=0;i<count;i++) add(span-Number(i>=count-short),false);
      if(high) for(let i=0;i<rows;i++) add(span-Number(!low && i===rows-1),true);
      return {bands,origin,total:at};
    }
    const phases=[[],[],[],[]];
    // Same nested order I,II,III,IV as in the two square viewer.
    function split(a,b,stride,path) {
      if(stride===step) {
        const type=Number(a===step-1)+2*Number(b===step-1);
        phases[type].push({a,b,path});
        return;
      }
      for(let i=0;i<4;i++) split(a+(i&1)*stride,b+(i>>1)*stride,stride*2,
        path+(path?'·':'')+['I','II','III','IV'][i]);
    }
    split(0,0,1,'');
    let cols,rows,slots;
    // Add complete rows until every phase fits, even for just one side.
    for(let bands=1;bands<=step+1;bands++) {
      cols=axis(w,sides&1,sides&4,bands);
      rows=axis(h,sides&2,sides&8,bands);
      slots=[[],[],[],[]];
      for(const y of rows.bands) for(const x of cols.bands) {
        if(!x.outer && !y.outer) continue;
        const type=Number(x.len<span)+2*Number(y.len<span);
        slots[type].push({x:x.at,y:y.at,w:x.len,h:y.len});
      }
      if(slots.every((group,i)=>group.length>=phases[i].length)) break;
      if(bands===step+1) throw Error('Не хватает места для всех фаз');
    }
    // Positions in older rings are relative to the unchanged central square.
    w=cols.total;h=rows.total;l+=cols.origin;t+=rows.origin;
    const tiles=[];
    slots.forEach((group,i)=>group.forEach((box,j)=>{
      const list=phases[i];
      tiles.push({...box,x:box.x-l,y:box.y-t,...list[j%list.length],step,level});
    }));
    rings.push({step,tiles});
  }
  const index=new Uint32Array(w*h),tiles=rings.flatMap(r=>r.tiles);
  for(let y=0;y<side;y++) for(let x=0;x<side;x++) index[(y+t)*w+l+x]=y*side+x;
  for(const tile of tiles) {
    tile.x+=l;tile.y+=t;
    const {x,y,a,b,step}=tile;
    for(let j=0;j<tile.h;j++) {
      const out=(y+j)*w+x,src=(b+j*step)*side+a;
      for(let i=0;i<tile.w;i++) index[out+i]=src+i*step;
    }
  }
  return {w,h,l,t,index,tiles,rings,data:new Uint32Array(w*h)};
}
