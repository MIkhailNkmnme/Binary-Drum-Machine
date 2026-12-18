// Render a view of phase addresses, independent of shot colours and bits.
// The low bits choose a family, subsequent pairs choose shades in it.
const phaseMapView=(()=>{
  const families=[[112,218,207],[255,204,126],[160,186,244],[225,152,183]];
  const neutral=0xff48301d,edge=0xff191008;
  function color(a,b,step) {
    if(step===1)return neutral;
    const family=(a&1)+2*(b&1),[r,g,blue]=families[family];
    if(step===2)return (0xff000000|blue<<16|g<<8|r)>>>0;
    // Put the most significant differences in lightness, keeping
    // neighbours visually distinct even at 16, 64 and 256 phases.
    const depth=Math.log2(step)-1,n=step/2;
    const u=a>>1,v=b>>1;
    const shade=((u*5+v*3)%n+.5)/n;
    const tint=((u*2+v*3)%n+.5)/n-.5;
    const level=1-.105*Math.min(depth,3)+.52*(shade-.5);
    const channel=(base,offset)=>Math.min(255,Math.max(0,Math.round(base*level+tint*offset)));
    return (0xff000000|channel(blue,45)<<16|channel(g,-24)<<8|channel(r,32))>>>0;
  }
  function frame(c,w,h,pixels) {
    if(c.width!==w || c.height!==h){c.width=w;c.height=h;}
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer),w,h),0,0);
  }
  function rings(c,e,side,grid) {
    const {w,h,l,t}=e,m=side>>1;
    const pixels=new Uint32Array(w*h);
    const inside=(x,y)=>Math.abs(x-m)+Math.abs(y-m)<=m;
    // The centre is the undivided source for the surrounding phases.
    for(let j=0;j<side;j++)for(let i=0;i<side;i++) {
      if(!e.diamond || inside(i,j)) pixels[(j+t)*w+l+i]=neutral;
    }
    for(const tile of e.tiles) {
      const fill=color(tile.a,tile.b,tile.step);
      if(e.diamond) {
        const {U,V,du,dv}=tile;
        for(let v=V;v<V+dv;v++)for(let u=U+((U-v)&1);u<U+du;u+=2) {
          const boundary=u===U || v===V || u===U+du-1 || v===V+dv-1;
          pixels[e.at(u,v)]=boundary?edge:fill;
        }
      } else {
        const {x,y,w:tw,h:th}=tile;
        for(let j=0;j<th;j++) {
          const start=(y+j)*w+x;
          if(grid && !e.angle) {
            for(let i=0;i<tw;i++) {
              const k=e.index[start+i];
              const distance=Math.abs(k%side-m)+Math.abs(Math.floor(k/side)-m);
              if(distance<=m) pixels[start+i]=distance>m-tile.step?edge:fill;
            }
          } else {
            pixels.fill(j===0 || j===th-1?edge:fill,start,start+tw);
            pixels[start]=pixels[start+tw-1]=edge;
          }
        }
      }
    }
    frame(c,w,h,pixels);
    return pixels;
  }
  // The two-square and reversible views both store a permutation on each axis.
  function blocks(c,w,h,x,y,mask=null) {
    const pixels=new Uint32Array(w*h);
    const stride=Math.max(x.stride,y.stride);
    const thickX=w/(x.count??x.stride)>=8,thickY=h/(y.count??y.stride)>=8;
    for(let j=0,p=0;j<h;j++) {
      const b=y.order[j]%y.stride;
      let last=-1,fill;
      for(let i=0;i<w;i++,p++) {
        const a=x.order[i]%x.stride;
        const border=(thickX && i && a!==last) || (thickY && j && b!==y.order[j-1]%y.stride);
        if(a!==last) {fill=color(a,b,stride);last=a;}
        if(!mask || mask[p]) pixels[p]=border?edge:fill;
      }
    }
    frame(c,w,h,pixels);
  }
  return {rings,blocks,color};
})();
