// A sample is 0 for a hole, 1 for a zero bit, 2 for a one bit.
// Keep the engine self-contained so file: previews can use the same Blob worker.
function waveMatchEngine() {
  let real,imag;
  function fft(inverse) {
    const n=real.length;
    for(let i=1,j=0;i<n;i++) {
      let bit=n>>1;
      while(j&bit){j^=bit;bit>>=1;}
      j^=bit;
      if(i<j) {
        const r=real[i],v=imag[i];
        real[i]=real[j];imag[i]=imag[j];real[j]=r;imag[j]=v;
      }
    }
    for(let size=2;size<=n;size*=2) {
      const half=size/2, angle=(inverse?2:-2)*Math.PI/size;
      const cr=Math.cos(angle),ci=Math.sin(angle);
      for(let base=0;base<n;base+=size) {
        let wr=1,wi=0;
        for(let i=base;i<base+half;i++) {
          const j=i+half;
          const r=real[j]*wr-imag[j]*wi,v=real[j]*wi+imag[j]*wr;
          real[j]=real[i]-r;imag[j]=imag[i]-v;
          real[i]+=r;imag[i]+=v;
          const next=wr*cr-wi*ci;
          wi=wi*cr+wr*ci;wr=next;
        }
      }
    }
  }
  function orient(grid) {
    const {width:w,height:h,matrix:[a,b,m,n],cells}=grid;
    if(a===1 && n===1)return grid;
    const width=a?w:h,height=a?h:w;
    const output=new Uint8Array(cells.length);
    const start=(a<0||m<0?width-1:0)+(b<0||n<0?(height-1)*width:0);
    for(let y=0;y<h;y++) {
      let p=start+y*(m+n*width);
      for(let x=0;x<w;x++,p+=a+b*width)output[p]=cells[y*w+x];
    }
    return {width,height,cells:output};
  }
  function count(a,b,dx,dy) {
    let zeros=0,ones=0,different=0;
    const left=Math.max(0,-dx), right=Math.min(a.width,b.width-dx);
    const bottom=Math.min(a.height,b.height-dy);
    for(let y=Math.max(0,-dy);y<bottom;y++) {
      let i=y*a.width+left,j=(y+dy)*b.width+left+dx;
      for(let x=left;x<right;x++,i++,j++) {
        const u=a.cells[i],v=b.cells[j];
        if(!u||!v)continue;
        if(u!==v)different++;
        else if(u===1)zeros++;
        else ones++;
      }
    }
    return {zeros,ones,different};
  }
  function search(a,b,preferX=0,preferY=0) {
    // Padding the row to the sum of the two widths minus one prevents row wrap.
    const width=a.width+b.width-1, height=a.height+b.height-1;
    const n=2**Math.ceil(Math.log2(width*height));
    if(n>16777216)throw new Error("Слишком большой размер для полного поиска");
    if(real?.length!==n) {
      real=new Float64Array(n);imag=new Float64Array(n);
    } else {real.fill(0);imag.fill(0);}
    // -1 and +1 give +1 for equal bits and -1 for unequal bits. Holes give 0.
    const sign=[0,-1,1];
    for(let y=0;y<a.height;y++) {
      let j=(a.height-1-y)*width+a.width-1;
      for(let x=0;x<a.width;x++)real[j--]=sign[a.cells[y*a.width+x]];
    }
    for(let y=0;y<b.height;y++)
      for(let x=0;x<b.width;x++)imag[y*width+x]=sign[b.cells[y*b.width+x]];
    // Imaginary part of (A+iB)^2 is twice the convolution after inversion.
    fft(false);
    for(let i=0;i<n;i++) {
      const r=real[i],v=imag[i];
      real[i]=r*r-v*v;imag[i]=2*r*v;
    }
    fft(true);
    const best=[];
    for(let i=0;i<width*height;i++) {
      const score=Math.round(imag[i]/(2*n));
      if(score<=0 || (best.length===3 && score<best[2].score))continue;
      const dx=i%width-a.width+1,dy=Math.floor(i/width)-a.height+1;
      const distance=(dx-preferX)**2+(dy-preferY)**2;
      let at=0;
      while(at<best.length && (best[at].score>score ||
          (best[at].score===score && best[at].distance<=distance)))at++;
      if(at<3) {
        best.splice(at,0,{dx,dy,score,distance});
        if(best.length>3)best.pop();
      }
    }
    for(const entry of best) {
      const exact=count(a,b,entry.dx,entry.dy);
      if(exact.zeros+exact.ones-exact.different!==entry.score)throw new Error("Не удалось подтвердить сдвиг");
      Object.assign(entry,exact);
    }
    return best;
  }
  function intersections(frames) {
    // Only allocate the bounding box of pairwise intersections, even for distant copies.
    let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
    for(let i=0;i<frames.length;i++)for(let j=0;j<i;j++) {
      const a=frames[i],b=frames[j];
      const l=Math.max(a.left,b.left),t=Math.max(a.top,b.top);
      const r=Math.min(a.left+a.width,b.left+b.width),d=Math.min(a.top+a.height,b.top+b.height);
      if(l>=r || t>=d)continue;
      left=Math.min(left,l);top=Math.min(top,t);right=Math.max(right,r);bottom=Math.max(bottom,d);
    }
    if(left===Infinity)return {left:0,top:0,width:0,height:0,cells:new Uint8Array(0),count:0,total:0};
    const width=right-left,height=bottom-top;
    if(width>32768 || height>32768 || width*height>32*1024*1024)throw new Error("Слишком большая область пересечений");
    // Low two bits count covering rectangles (saturate at 2).
    // Flags 4 and 8 mean a bit supplied by fixed frames and the moving frame respectively.
    const cells=new Uint8Array(width*height);
    for(const f of frames) {
      const dx=f.left-left,dy=f.top-top,flag=f.moving?8:4;
      const x0=Math.max(0,-dx),x1=Math.min(f.width,width-dx);
      const end=Math.min(f.height,height-dy);
      for(let y=Math.max(0,-dy);y<end;y++) {
        let src=y*f.width+x0,dst=(y+dy)*width+dx+x0;
        for(let x=x0;x<x1;x++,src++,dst++) {
          if(!(cells[dst]&2))cells[dst]++;
          if(f.cells[src])cells[dst]|=flag;
        }
      }
    }
    let count=0,total=0;
    for(let i=0;i<cells.length;i++) {
      if(cells[i]&2)total++;
      if(cells[i]===2)count++;
    }
    return {left,top,width,height,cells,count,total};
  }

  function gaps(frames,auto) {
    const initial=intersections(frames);
    let area=initial,move=null,warning="";
    if(auto && initial.count) {
      const moving=frames.find(f=>f.moving);
      // Keep the original overlap fixed. Uncovering a bit that only this layer
      // supplied costs as much as filling a hole gains.
      const target=initial.cells.map(v=>Number((v&6)===2));
      const source=moving.cells.map(v=>Number(v!==0));
      const x=moving.left-initial.left,y=moving.top-initial.top;
      let supplied=0;
      for(const v of initial.cells)if(v===10)supplied++;
      try {
        const candidates=search({...moving,cells:source},{...initial,cells:target},x,y);
        for(const c of candidates) {
          if(c.score<=supplied)break;
          const dx=c.dx-x,dy=c.dy-y;
          const next=intersections(frames.map(f=>f===moving?{...f,left:f.left+dx,top:f.top+dy}:f));
          const remaining=initial.count+supplied-c.score;
          if(!next.total || next.count>=initial.count || (!next.count && remaining))continue;
          const cost=Math.max(next.count,remaining);
          if(!move || cost<move.cost) {
            move={dx,dy,cost,remaining};
            area=next;
          }
        }
      } catch(error){warning=error.message;}
    }
    for(let i=0;i<area.cells.length;i++)area.cells[i]=Number(area.cells[i]===2);
    return {...area,move,warning,before:initial.count};
  }
  return {orient,search,intersections,gaps};
}

function waveMatchWorker() {
  const engine=waveMatchEngine();
  let selected;
  self.onmessage=({data})=>{
    try {
      if(data.frames) {
        const frames=data.frames.map(f=>({...f,...engine.orient(f)}));
        const result=engine.gaps(frames,data.auto);
        self.postMessage(result,[result.cells.buffer]);
        return;
      }
      if(data.selected)selected=engine.orient(data.selected);
      const results=engine.search(selected,engine.orient(data.target));
      self.postMessage({results});
    } catch(error){self.postMessage({error:error.message});}
  };
}

if(typeof module!=="undefined" && module.exports)module.exports=waveMatchEngine;
else window.createWaveMatchWorker=()=>{
  const source=waveMatchEngine.toString()+"\n("+waveMatchWorker.toString()+")();";
  const url=URL.createObjectURL(new Blob([source],{type:"text/javascript"}));
  try{return new Worker(url);}finally{URL.revokeObjectURL(url);}
};
