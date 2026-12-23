// The three tiers (4, 16 and 64 pieces) are three independent samplings of
// the entire upper cap. Keep a tier tag even where their source cells agree.
(() => {
  "use strict";
  const W=1023,C=511,area=W*W,cap=256*256;
  let cached,addresses;
  function origins(){
    if(addresses)return addresses;
    const bytes=atob(window.RhombCopyRuns),out=new Uint16Array(area);
    let offset=0,remaining=0,code=0;
    for(let y=0;y<W;y++)for(let x=Math.abs(y-C);x<W-Math.abs(y-C);x++){
      if(!remaining){
        if(offset+2>bytes.length)throw Error("Неполная карта источников");
        const n=bytes.charCodeAt(offset)|(bytes.charCodeAt(offset+1)<<8);
        offset+=2;
        if(n<32768){code=n+1;remaining=1;}
        else{
          const kind=(n-32768)>>13;
          code=kind?32768+kind:0;
          remaining=(n&8191)+1;
        }
      }
      out[y*W+x]=code;remaining--;
    }
    if(remaining||offset!==bytes.length)throw Error("Размер карты источников не совпал");
    addresses=out;
    return out;
  }
  function donor(n){
    const local=(n-1)%16384,v=Math.floor(Math.sqrt(local)),u=local-v*v-v;
    return n<=16384?(639-u)*W+128+v:(639+u)*W+894-v;
  }
  function mirror(k){const x=k%W;return k+(x<C?512:1534)-2*x;}
  function create(){
    if(cached)return cached;
    const tag=new Int32Array(area).fill(-1),seen=new Uint8Array(3*cap);
    const counts=[0,0,0];
    function put(side,u,v,tier,x,y){
      // u and v are integral, measured from the vertex towards the centre.
      const col=side===0?v:side===1?C-u:2*C-v;
      const row=side===0?C-u:side===1?2*C-v:C+u;
      const j=row*W+col,ordinal=tier*cap+y*y+x-C+y;
      if(y<0||y>255||Math.abs(x-C)>y||v<0||v>255||Math.abs(u)>v||
          tag[j]!==-1||seen[ordinal])throw Error("Нарушена раскладка сторон");
      tag[j]=tier*area+y*W+x;seen[ordinal]=1;counts[side]++;
    }
    // Each half-size cap starts at (0,0), (-128,128) or (128,128).
    // Its inverted middle has the same 128² cells. Each tier supplies
    // three upright caps and one inverted cap, including empty cells.
    for(let tier=0;tier<3;tier++){
      const du=[0,-128,128][tier],dv=tier?128:0;
      for(let v=0;v<128;v++)for(let u=-v;u<=v;u++){
        // Even offset, odd row: the original 4-04, including its apex.
        put(2,du+u,dv+v,tier,C+2*u,2*v+1);
        // Even offset, even row: one full inverted centre per side.
        put(tier,-u,255-v,tier,C+2*u,2*v);
        // Odd offsets on consecutive rows number 2v and 2v+2. Pair the
        // overlapping columns. The two remaining outer cells fill the two
        // central columns. No split bits or padding.
        if(u===0){
          put(0,du,dv+v,tier,C-2*v-1,2*v+1);
          put(1,du,dv+v,tier,C+2*v+1,2*v+1);
        }else{
          const x=C+2*u-Math.sign(u);
          // At -1049 the odd rows of the 4-01 triangle and both edges
          // carry the dark trace. Keep this permutation stable in playback.
          const lower=(v&1)||Math.abs(u)===v;
          put(0,du+u,dv+v,tier,x,2*v+Number(!!lower));
          put(1,du+u,dv+v,tier,x,2*v+Number(!lower));
        }
      }
    }
    if(seen.includes(0)||counts.some(n=>n!==cap))throw Error("Не все клетки размещены");
    // The 85 outlines remain editable. A slot now carries the part of the
    // reconstructed pattern lying under its original footprint.
    const basis=window.RhombBlueLayout.map(([k,q,s,r])=>{
      const a=s??k,b=r??q;
      return [a,[1,W,-1,-W][b],[W,-1,-W,1][b]];
    });
    // Optional second layout. Rotate each inner triangle by 180 degrees
    // into the opposite half of the same flank. The middle row stays put.
    // Precompute the two-way exchange before editing any of the 85 slots.
    let sides;
    function sideMap(){
      if(sides)return sides;
      const map=new Map();
      for(const sign of [-1,1])for(let d=0;d<128;d++){
        const inside=C+sign*(255-d),outside=C+sign*(256+d);
        for(let row=256+d;row<=510-d;row++){
          const a=row*W+inside,b=(2*C-row)*W+outside;
          map.set(a,b);map.set(b,a);
        }
      }
      sides=map;
      return sides;
    }
    // Resolve once when the layout changes. Playback reads the original
    // frame through these addresses, without copying colours between frames.
    function resolve(cell,swap,copies){
      if(copies){
        const map=origins(),code=map[cell];
        if(code===32770&&copies===2)return cell;
        if(code===32769&&copies===2)cell=mirror(cell);
        const n=map[cell];
        if(n&&n<=32768)cell=donor(n);
      }
      if(swap)cell=sideMap().get(cell)??cell;
      return tag[cell]<0?cell:tag[cell]%area;
    }
    function exchangeCenter(dest,copies){
      for(const a of sideMap().keys())if(a<W*C)dest[a]=resolve(a,true,copies);
    }
    function source(i,u,v,swap,copies){
      const [k,dx,dy]=basis[i];
      return resolve(k+u*dx+v*dy,swap,copies);
    }
    cached={source,tag,counts,exchangeCenter,sideMap,origins,donor,mirror};
    return cached;
  }
  window.RhombThreeSides=create;
})();
