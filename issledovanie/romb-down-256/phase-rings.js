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

// U=x-y+m, V=x+y-m. The diamond is a square in these coordinates,
// containing just the lattice points where U and V have equal parity.
function diamondRings(side,sides,depth) {
  const m=(side-1)/2,rings=[];
  let left=0,top=0,width=side,height=side;
  for(let level=1;level<=depth;level++) {
    const step=1<<level,span=(side+1)/step;
    const groups=()=>Array.from({length:8},()=>[]);
    const phases=groups();
    const type=(du,dv,u,v)=>Number(du<span)+2*Number(dv<span)+4*((u-v)&1);
    for(let b=0;b<step;b++) for(let a=0;a<step;a++) {
      const u=Math.ceil((-m-a+b)/step),v=Math.ceil((m-a-b)/step);
      const du=Math.floor((m-a+b)/step)-u+1,dv=Math.floor((3*m-a-b)/step)-v+1;
      const path=Array.from({length:level},(_,i)=>['I','II','III','IV'][((a>>i)&1)+2*((b>>i)&1)]).join('·');
      phases[type(du,dv,u,v)].push({a,b,path,u,v,du,dv});
    }
    // Try short and long strips. Both the dimensions AND the starting
    // parity must match: translating by half a pixel would lose samples.
    function axis(start,length,low,high,rows,short,layout) {
      const bands=[],count=Math.ceil(length/span),d=count*span-length;
      const first=Math.floor((count-d)*layout/2);
      let at=start;
      for(let i=0;i<count;i++) {
        const narrow=layout===3 ? i<d*2 && i%2===0 : i>=first && i<first+d;
        const len=span-Number(narrow);
        bands.push({at,len,outer:false});at+=len;
      }
      // Layout 3 spreads the two short strips to alternate parity.
      const strip=(i,j)=>span-Number(short===3 ? i===0 || i===Math.floor(rows/2) : j<short);
      for(let i=0;i<rows;i++) {
        if(low) {
          const len=strip(i,i*(high?2:1));
          start-=len;bands.push({at:start,len,outer:true});
        }
        if(high) {
          const len=strip(i,low?2*i+1:i);
          bands.push({at,len,outer:true});at+=len;
        }
      }
      return {start,length:at-start,bands};
    }
    let cols,rows,slots;
    const nx=(sides&1)+((sides>>2)&1),ny=((sides>>1)&1)+((sides>>3)&1);
    search:for(let r=1;r<=2*step+4;r++) {
      for(let su=0;su<=Math.min(3,r*nx);su++) for(let sv=0;sv<=Math.min(3,r*ny);sv++) for(let shift=0;shift<16;shift++) {
        cols=axis(left,width,sides&1,sides&4,r,su,shift%4);
        rows=axis(top,height,sides&2,sides&8,r,sv,Math.floor(shift/4));
        slots=groups();
        for(const y of rows.bands) for(const x of cols.bands) {
          if(!x.outer && !y.outer) continue;
          slots[type(x.len,y.len,x.at,y.at)].push({U:x.at,V:y.at,du:x.len,dv:y.len});
        }
        if(phases.every((group,i)=>slots[i].length>=group.length)) break search;
      }
      if(r===2*step+4) throw Error('Не хватает места для фаз ромба '+step);
    }
    left=cols.start;top=rows.start;width=cols.length;height=rows.length;
    const tiles=[];
    slots.forEach((group,i)=>group.forEach((box,j)=>{
      // At step 2 only square phases exist. Trim one diagonal of a
      // repeated full-size phase for mixed (span × span-1) slots only.
      const trim=!phases[i].length,list=trim?phases[i&4]:phases[i];
      const part=list[j%list.length];
      tiles.push({...part,...box,trim,step,level});
    }));
    rings.push({step,tiles});
  }
  const right=left+width-1,bottom=top+height-1;
  const l=-Math.ceil((left+top)/2),t=-m-Math.ceil((top-right)/2);
  const w=l+1+Math.floor((right+bottom)/2),h=t+1+m+Math.floor((bottom-left)/2);
  const index=new Int32Array(w*h).fill(-1),tiles=rings.flatMap(r=>r.tiles);
  function at(U,V) {return (t+m+(V-U)/2)*w+l+(U+V)/2;}
  for(let y=0;y<side;y++) {
    const r=Math.min(y,side-y-1);
    for(let x=m-r;x<=m+r;x++) index[(t+y)*w+l+x]=y*side+x;
  }
  for(const tile of tiles) {
    const {U,V,u,v,du,dv,step,a,b}=tile;
    for(let j=0;j<dv;j++) for(let i=(U-V-j)&1;i<du;i+=2) {
      const x=a+step*((u+i+v+j)/2),y=b+step*((v+j-u-i)/2);
      index[at(U+i,V+j)]=y*side+x;
    }
    tile.pathD='M'+(l+(U+V)/2)+' '+(t+m+(V-U)/2+0.5)+'l'+du/2+' '+(-du/2)+' '+dv/2+' '+dv/2+' '+(-du/2)+' '+du/2+'Z';
  }
  return {w,h,l,t,index,tiles,rings,at,left,top,right,bottom,diamond:true,data:new Uint32Array(w*h)};
}

// Split the finished square, including every ring. Each displayed level
// samples the entire centre once. The four children of a phase occupy
// a 2 × 2 block outside their parent, aligned with it vertically.
function phaseSquare(side,depth,step) {
  const core=phaseRings(side,15,depth);
  const both=step==='both',gap=side===511?8:4,gutter=6*gap;
  const w=(both?648:480)*gap,h=(both?216:270)*gap;
  const x0=Math.floor((w-core.w)/2),y0=Math.floor((h-core.h)/2);
  const wings=[],roman=['I','II','III','IV'];
  let left=x0-gutter,right=x0+core.w+gutter;
  for(const stride of both?[2,4]:[step]) {
    const order=stride===2?[0,1]:[0,2,1,3];
    const length=a=>Math.ceil((core.w-a)/stride);
    left-=order.slice(0,stride/2).reduce((s,a)=>s+length(a),0)+gap*(stride/2-1);
    let y=Math.floor((h-core.h-gap*(stride-1))/2);
    for(const b of order) {
      let x=left;
      for(const [col,a] of order.entries()) {
        if(col===stride/2) x=right;
        const path=roman[(a&1)+2*(b&1)]+(stride===4?'·'+roman[(a>>1)+2*(b>>1)]:'');
        wings.push({x,y,w:length(a),h:length(b),a,b,step:stride,path,wing:true});
        x+=length(a)+gap;
      }
      y+=length(b)+gap;
    }
    if(both && stride===2) {
      left-=3*gap;
      right+=length(1)+3*gap;
    }
  }
  const tiles=wings.concat(core.tiles.map(tile=>({...tile,x:tile.x+x0,y:tile.y+y0})));
  const data=new Uint32Array(w*h);
  const image=new ImageData(new Uint8ClampedArray(data.buffer),w,h);
  return {w,h,l:x0+core.l,t:y0+core.t,x0,y0,core,tiles,wings,data,image,step};
}

// Colours of the N=512 indexed PNGs and their violet equivalents in the
// sixteen-phase print. Palette changes never affect the bit or its position.
function paintPhaseSquare(e,source,violet,mono=false) {
  const {w,x0,y0,core,wings,data}=e;
  e.background=violet && !mono?0xff160609:0xff130b04;
  data.fill(e.background);
  for(let i=0;i<core.index.length;i++) {
    let p=source[core.index[i]];
    if(mono) p=(p&0x808080)?0xffffffff:0xff000000;
    else if(violet) {
      switch(p) {
        case 0xff5d7dff:p=0xffff689a;break;
        case 0xffe0df44:p=0xffc55bf0;break;
        case 0xff7ad7ff:p=0xffbfabff;break;
        default:p=p&0x808080?0xffc55bf0:0xff210a10;
      }
    }
    core.data[i]=p;
  }
  for(let j=0;j<core.h;j++) {
    data.set(core.data.subarray(j*core.w,(j+1)*core.w),(y0+j)*w+x0);
  }
  for(const tile of wings) for(let j=0;j<tile.h;j++) {
    const out=(tile.y+j)*w+tile.x,src=(tile.b+j*tile.step)*core.w+tile.a;
    for(let i=0;i<tile.w;i++) data[out+i]=core.data[src+i*tile.step];
  }
}

// Rotate a phase about its own bounds. In screen coordinates, clockwise
// 45° and a scale of sqrt(2) send (i,j) to (i-j,i+j). Their parities match.
// Place the real samples first and only then fill the missing checkerboard.
function turnPhaseGrid(e,side,angle) {
  const m=side>>1,clockwise=angle===45;
  let originals=0,copies=0;
  const project=(p,from,to)=>Math.round(p*(to-1)/(from-1));
  for(const {x,y,w,h,a,b,step} of e.tiles) {
    const u0=Math.ceil((-m-a+b)/step),u1=Math.floor((m-a+b)/step);
    const v0=Math.ceil((m-a-b)/step),v1=Math.floor((3*m-a-b)/step);
    const du=u1-u0+1,dv=v1-v0+1;
    const cols=clockwise?du:dv,rows=clockwise?dv:du;
    // A source span can exceed its slot by one. Adjacent rows/columns
    // interleave without collisions because their parities are opposite.
    const placed=new Int32Array(w*h).fill(-1);
    function source(i,j) {
      const u=clockwise?u0+i:u1-j,v=clockwise?v0+j:v0+i;
      return (b+step*((v-u)/2))*side+a+step*((v+u)/2);
    }
    for(let j=0;j<rows;j++) {
      const row=project(j,rows,h)*w;
      for(let i=((clockwise?u0:u1)+v0+j)&1;i<cols;i+=2) {
        const p=row+project(i,cols,w);
        if(placed[p]>=0)throw Error('При повороте совпали две клетки');
        placed[p]=source(i,j);
        originals++;
      }
    }
    for(let j=0;j<h;j++)for(let i=0;i<w;i++) {
      let ref=placed[j*w+i];
      if(ref<0) {
        let col=project(i,w,cols),row=project(j,h,rows);
        if(((clockwise?u0:u1)+v0+col+row)&1) {
          // Nearest occupied sample. Resolve ties along the screen row.
          const ex=i*(cols-1)/(w-1)-col,ey=j*(rows-1)/(h-1)-row;
          if(Math.abs(ey)>Math.abs(ex)) row+=ey>0?1:-1;
          else col+=ex>0 || col===0?1:-1;
        }
        ref=source(col,row);copies++;
      }
      e.index[(y+j)*e.w+x+i]=ref;
    }
  }
  return {...e,originals,copies,angle};
}
