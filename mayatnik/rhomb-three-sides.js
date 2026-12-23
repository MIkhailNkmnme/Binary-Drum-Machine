// The three tiers (4, 16 and 64 pieces) are three independent samplings of
// the entire upper cap. Keep a tier tag even where their source cells agree.
(() => {
  "use strict";
  const W=1023,C=511,area=W*W,cap=256*256;
  let cached;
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
    function source(i,u,v){
      const [k,dx,dy]=basis[i],key=tag[k+u*dx+v*dy];
      if(key<0)throw Error("Нет адреса клетки");
      return key%area;
    }
    cached={source,tag,counts};
    return cached;
  }
  window.RhombThreeSides=create;
})();
