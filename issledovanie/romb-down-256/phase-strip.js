// The middle is the existing 4 + 16 image. Farther out, generate a
// strip of residue classes on each side, down to one cell. Keep axes
// instead of millions of tile objects and paint only the viewport.
function phaseStrip(e) {
  const {w,h,core}=e,n=core.w,gap=w/648,levels=[],roman=['I','II','III','IV'];
  const left=Math.min(...e.wings.map(t=>t.x)),right=Math.max(...e.wings.map(t=>t.x+t.w));
  let lo=left,hi=right,order=[0,2,1,3];
  function axis(values,stride,space) {
    const cells=[],groups=[],cuts=[0];
    for(const a of values) {
      if(a>=n)continue;
      if(cells.length)for(let j=0;j<space;j++)cells.push(-1);
      const start=cells.length;
      for(let i=a;i<n;i+=stride)cells.push(i);
      groups[a]={start,size:cells.length-start};
      cuts.push(cells.length);
    }
    return {cells:new Int32Array(cells),groups,cuts};
  }
  for(let step=8;step/2<n;step*=2) {
    order=order.flatMap(i=>[i,i+step/2]);
    const space=Math.min(gap,Math.floor((h-n)/(step-1)));
    const rows=axis(order,step,space);
    for(const side of [-1,1]) {
      const cols=axis(side<0?order.slice(0,step/2):order.slice(step/2),step,space);
      const width=cols.cells.length,height=rows.cells.length;
      const x=side<0?lo-4*gap-width:hi+4*gap,y=Math.floor((h-height)/2);
      if(side<0)lo=x;else hi=x+width;
      levels.push({x,y,width,height,cols,rows,step,side,space});
    }
  }
  const min=lo-left,max=hi-right;
  let offset=0,buffer,image;
  function locate(i,j) {
    const p=levels.find(r=>i>=r.x && i<r.x+r.width && j>=r.y && j<r.y+r.height);
    if(!p)return;
    const {step,rows,cols}=p,a=cols.cells[i-p.x]%step,b=rows.cells[j-p.y]%step;
    if(a<0 || b<0)return;
    const X=cols.groups[a],Y=rows.groups[b],parts=[];
    for(let k=1;k<step;k*=2)parts.push(roman[Number(!!(a&k))+2*Number(!!(b&k))]);
    return {x:p.x+X.start,y:p.y+Y.start,w:X.size,h:Y.size,a,b,step,path:parts.join('·'),wing:true};
  }
  const visible=()=>levels.filter(p=>p.x<offset+w && p.x+p.width>offset);
  const current=()=>visible().filter(p=>Math.min(p.x+p.width,offset+w)-Math.max(p.x,offset)>gap*4).at(-1);
  function draw(canvas,map) {
    const ctx=canvas.getContext('2d'),src=map || e.data;
    if(!offset) {
      if(map)ctx.putImageData(new ImageData(new Uint8ClampedArray(map.buffer),w,h),0,0);
      else ctx.putImageData(e.image,0,0);
      return;
    }
    if(!buffer) {
      buffer=new Uint32Array(w*h);
      image=new ImageData(new Uint8ClampedArray(buffer.buffer),w,h);
    }
    buffer.fill(map?0:e.background);
    const from=Math.max(offset,0),to=Math.min(w,w+offset);
    if(to>from)for(let j=0;j<h;j++){
      buffer.set(src.subarray(j*w+from,j*w+to),j*w+from-offset);
    }
    for(const p of visible()) {
      const {x,y,step,cols,rows,width,height}=p;
      const begin=Math.max(0,offset-x),end=Math.min(width,w+offset-x);
      for(let j=0;j<height;j++) {
        const v=rows.cells[j];
        if(v<0)continue;
        const dest=(y+j)*w+x-offset,base=v*n;
        if(map) {
          const b=v%step;
          for(let i=begin;i<end;){
            const u=cols.cells[i];
            if(u<0){i++;continue;}
            const a=u%step,group=cols.groups[a],stop=Math.min(end,group.start+group.size);
            buffer.fill(phaseMapView.color(a,b,step),dest+i,dest+stop);
            i=stop;
          }
        } else for(let i=begin;i<end;i++){
          const u=cols.cells[i];
          if(u>=0)buffer[dest+i]=core.data[base+u];
        }
      }
    }
    ctx.putImageData(image,0,0);
  }
  function lines(scale) {
    const paths=[];
    for(const p of visible()){
      if(p.space || scale*Math.max(1,Math.floor(n/p.step))<6)continue;
      for(const a of p.cols.cuts)paths.push('M'+(p.x+a)+' '+p.y+'v'+p.height);
      for(const b of p.rows.cuts)paths.push('M'+p.x+' '+(p.y+b)+'h'+p.width);
    }
    return paths.join('');
  }
  function move(value){offset=Math.max(min,Math.min(max,Math.round(value)));}
  function advance(dir) {
    const stops=[min,0,max];
    for(const p of levels)stops.push(p.side<0?p.x-left:p.x+p.width-right);
    const next=stops.filter(v=>dir*(v-offset)>0).sort((a,b)=>dir*(a-b));
    if(next.length)move(next[0]);
  }
  return {min,max,levels,locate,draw,lines,move,advance,current,
    get pixels(){return offset?buffer:e.data;},get offset(){return offset;}};
}
