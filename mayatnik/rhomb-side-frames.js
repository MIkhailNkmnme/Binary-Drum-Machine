// The same discrete cells feed the field and the draft in the input dialog.
// x is relative to the central column. An unwritten cell stays empty.
window.RhombSideFrames=(()=>{
  function seedCells(row,xnor,baseWidth,axis,write) {
    if (axis) {
      // Same recurrence as Phases.pyramid in the bit-field constructor.
      // Store only the right half and mirror it. The centre is supplied.
      let previous=new Uint8Array(row.length), next=new Uint8Array(row.length);
      for (let y=0;y<row.length;y++) {
        next[0]=Number(row[y]);
        write(0,y,next[0]);
        for (let d=1;d<=y;d++) {
          const bit=d+1<y ? previous[d-1]^previous[d+1]^Number(xnor) : previous[d-1];
          next[d]=bit;
          write(-d,y,bit);
          write(d,y,bit);
        }
        [previous,next]=[next,previous];
      }
      return;
    }
    const line=new Uint8Array(baseWidth || row.length);
    for(let i=0;i<row.length;i++) line[i]=Number(row[i]);
    for(let n=row.length;n>0;n+=baseWidth?1:-1) {
      const y=baseWidth?n-row.length:n-1;
      for(let i=0;i<n;i++) write(2*i-n+1,y,line[i]);
      if(baseWidth) {
        if(n===baseWidth) break;
        // Only one parent reaches an outer edge, even in XNOR mode.
        line[n]=line[n-1];
        for(let i=n-1;i>0;i--) line[i]^=line[i-1]^Number(xnor);
      } else {
        for(let i=0;i<n-1;i++) line[i]^=line[i+1]^Number(xnor);
      }
    }
  }

  function seed({val,W},row,xnor,center,top,baseWidth=0,axis=false) {
    seedCells(row,xnor,baseWidth,axis,(x,y,bit)=>{val[(top+y)*W+center+x]=bit;});
  }

  function preview(canvas,row,xnor,baseWidth,axis) {
    const w=2*(baseWidth || row.length)-1, h=baseWidth ? baseWidth-row.length+1 : row.length;
    const scale=Math.min(24,384/w,192/h);
    const unit=scale>=1 ? Math.floor(scale) : scale;
    canvas.width=Math.ceil(w*unit);
    canvas.height=Math.ceil(h*unit);
    const ctx=canvas.getContext('2d');
    const mid=(w-1)/2;
    if (unit<1) {
      // Keep the preview allocation bounded even for a long column.
      const image=ctx.createImageData(canvas.width,canvas.height);
      seedCells(row,xnor,baseWidth,axis,(x,y,bit)=>{
        const i=4*(Math.floor(y*unit)*canvas.width+Math.floor((mid+x)*unit));
        if (!bit && image.data[i+3]) return;
        image.data[i]=bit ? 122 : 29;
        image.data[i+1]=bit ? 238 : 73;
        image.data[i+2]=bit ? 220 : 94;
        image.data[i+3]=255;
      });
      ctx.putImageData(image,0,0);
    } else {
      ctx.font='bold '+Math.floor(unit*.73)+'px monospace';
      ctx.textAlign='center';
      ctx.textBaseline='middle';
      const size=unit-Number(unit>=8);
      seedCells(row,xnor,baseWidth,axis,(x,y,bit)=>{
        const left=(mid+x)*unit, top=y*unit;
        ctx.fillStyle=bit ? '#7aeedc' : '#1d495e';
        ctx.fillRect(left,top,size,size);
        if (unit>=12) {
          ctx.fillStyle=bit ? '#07141e' : '#ecfaff';
          ctx.fillText(String(bit),left+size/2,top+size/2);
        }
      });
    }
    ctx.strokeStyle='#ffcb73';
    if (axis) ctx.strokeRect(Math.floor(canvas.width/2-unit/2)+.5,.5,Math.max(1,unit-1),canvas.height-1);
    else {
      const left=(mid-row.length+1)*unit;
      ctx.strokeRect(left+.5,baseWidth ? .5 : canvas.height-unit+.5,
        Math.max(1,canvas.width-2*left-1),Math.max(1,unit-1));
    }
    return {w,h};
  }

  // Store a single lossless tile per pair, independent of canvas zoom.
  // The common empty/zero/one case uses two bits per cell.
  function pack(colors,bits) {
    const codes=new Map(),palette=[],values=[];
    const indices=new Uint8Array(colors.length);
    for(let i=0;i<indices.length;i++) {
      const key=colors[i]+(bits[i]+1)*4294967296;
      let code=codes.get(key);
      if(code===undefined) {
        code=codes.size;
        if(code===256) return {colors:colors.slice(),bits:bits.slice()};
        codes.set(key,code);
        palette.push(colors[i]);values.push(bits[i]);
      }
      indices[i]=code;
    }
    const shift=codes.size<=4?2:codes.size<=16?1:0;
    const mask=(1<<shift)-1, size=8>>shift;
    const data=shift?new Uint8Array(Math.ceil(indices.length/(1<<shift))):indices;
    if(shift) for(let i=0;i<indices.length;i++) data[i>>shift]|=indices[i]<<((i&mask)*size);
    return {data,shift,mask,size,palette,values};
  }

  function create() {
    const pairs=[];
    let total=0, last=null;
    function clear() { pairs.length=total=0;last=null; }
    function width(base) { return Math.ceil(base.right)-Math.floor(base.left); }
    function expand(base,mode,key) {
      const extra=mode==="live"?width(base):total+(last===key?0:width(base));
      return {...base,left:base.left-extra,right:base.right+extra,base};
    }
    function paint({base,mode,key,capture,output,w,h,x,y,scale,digit}) {
      const left=x+Math.floor(base.left)*scale, right=left+width(base)*scale;
      function draw(tile,at) {
        const top=y+tile.top*scale;
        const x0=Math.max(0,Math.round(at)),x1=Math.min(w,Math.round(at+tile.width*scale));
        const y0=Math.max(0,Math.round(top)),y1=Math.min(h,Math.round(top+tile.height*scale));
        if(x0>=x1 || y0>=y1) return;
        const {data,shift,mask,size,palette,values,colors,bits}=tile;
        for(let py=y0;py<y1;py++) {
          const row=Math.floor((py+.5-top)/scale);
          for(let px=x0;px<x1;px++) {
            const col=Math.floor((px+.5-at)/scale);
            const src=row*tile.width+col, dst=py*w+px;
            const id=data?(data[src>>shift]>>((src&mask)*size))&((1<<size)-1):0;
            output[dst]=data?palette[id]:colors[src];
            if(digit && output[dst]) {
              const bit=data?values[id]:bits[src];
              if(bit>=0) digit(dst,px,py,at+(col+.5)*scale,top+(row+.5)*scale,bit);
            }
          }
        }
      }
      if(mode==="live") {
        // When the complete original is visible, use its exact pixels,
        // including digits and strobe, without another render.
        const a=Math.round(left),b=Math.round(right),span=b-a;
        if(a>=0 && b<=w && span>0) {
          const l=Math.min(a,span),r=Math.min(w-b,span);
          for(let row=0;row<h;row++) {
            const start=row*w+a,end=start+span;
            output.copyWithin(start-l,end-l,end);
            output.copyWithin(end,start,start+r);
          }
        } else {
          const tile=capture(base);
          draw(tile,left-tile.width*scale);
          draw(tile,right);
        }
        return;
      }
      if(last!==key) {
        const {colors,bits,width,height,top}=capture(base);
        pairs.push({...pack(colors,bits),width,height,top,offset:total});
        total+=width;
        last=key;
      }
      for(const tile of pairs) {
        if(left-tile.offset*scale<=0 && right+tile.offset*scale>=w) break;
        draw(tile,left-(tile.offset+tile.width)*scale);
        draw(tile,right+tile.offset*scale);
      }
    }
    return {expand,paint,clear,get count(){return pairs.length;}};
  }
  return {create,seed,preview};
})();
