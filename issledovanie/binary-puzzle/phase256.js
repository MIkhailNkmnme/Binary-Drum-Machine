// Shared geometry, for Node and the comparison page. Coordinates start at 0.
// Field 0..1022 on each axis, centre (511,511), upper cap y=0..255,
// 511-y <= x <= 511+y. An even-length axis has its centre between cells.
"use strict";
function phase256Geometry(tips,layout) {
  const W=1023,N=W*W;
  const map=tips.make(tips.initial());
  const base=Int32Array.from(map.apply(Uint32Array.from({length:N},(_,i)=>i+1)).words,v=>v-1);
  const owner=map.owner,lower=new Set(layout.filter(p=>p.bottom).map(p=>p.id));
  const bottom=new Uint8Array(86),parents=new Map(),index=new Int16Array(N);
  const rowsFor=(p,w,h)=>{
    const rows=Array.from({length:32},()=>[]);
    const dx=[1,W,-1,-W][p.turn/90],dy=[W,-1,-W,1][p.turn/90];
    for(let v=0;v<h;v++)for(let u=0;u<w-2*(h-v-1);u++)
      rows[32-h+v].push(p.first+v*dy+(u-v)*dx);
    return rows;
  };
  function split(rows,children,perm){
    const kind=i=>children[perm[i]].length/16-16;
    if(rows[0].length!==1+kind(0))return;
    const parts=[rows.slice(0,16),[],[],[]];
    for(let v=0;v<16;v++){
      const row=rows[16+v],left=2*v+1+kind(1),right=row.length-2*v-1-kind(3);
      parts[1].push(row.slice(0,left));
      parts[2].unshift(row.slice(left,right).reverse());
      parts[3].push(row.slice(right));
    }
    const pairs=[];
    for(let i=0;i<4;i++){
      const kid=children[perm[i]],dest=parts[i].flat();
      if(kid.length!==dest.length)return;
      // Every raw coordinate is mapped by one rigid 0/90/180/270 degree turn.
      const dx=dest.at(-1)-dest.at(-2),dy=[W,-1,-W,1][[1,W,-1,-W].indexOf(dx)];
      for(let k=0;k<kid.length;k++){
        const deltaX=(kid[k]%W-kid[0]%W)/16;
        const deltaY=(Math.floor(kid[k]/W)-Math.floor(kid[0]/W))/16;
        if(dest[k]!==dest[0]+dx*deltaX+dy*deltaY)return;
        pairs.push([dest[k],kid[k]]);
      }
    }
    return pairs;
  }
  const perms=[];
  function permutations(seq){
    if(seq.length===4)perms.push(seq);
    else for(let i=0;i<4;i++)if(!seq.includes(i))permutations([...seq,i]);
  }
  permutations([]);
  const phase=src=>1+src%W%16+16*(Math.floor(src/W)%16);
  tips.pieces.forEach(([f,x,y,w,h],i)=>{
    const p=layout[i],key=i+1;
    bottom[key]=Number(lower.has(p.id));
    if(f!==8)return;
    const rows=rowsFor(p,w,h),cells=rows.flat();
    const children=[[],[],[],[]],byPhase=new Map();
    cells.forEach((k,j)=>{
      if(owner[k]!==key)throw Error("Unexpected parent "+p.id);
      index[k]=j;
      const src=base[k],id=phase(src);
      if(!byPhase.has(id))byPhase.set(id,byPhase.size);
      children[byPhase.get(id)].push(src);
    });
    const original=cells.map(k=>base[k]);
    const variants=[{src:original,order:[]}];
    for(const perm of perms){
      const pairs=split(rows,children,perm);
      if(!pairs)continue;
      const src=new Int32Array(cells.length).fill(-1);
      for(const [k,a] of pairs)src[index[k]]=a;
      variants.push({src,order:perm.map(i=>phase(children[i][0]))});
    }
    parents.set(key,{key,id:p.id,cells,variants});
  });
  function draw(choices){
    const src=base.slice(),ids=Uint16Array.from(owner);
    for(const [key,p] of parents){
      const t=choices[p.id]||0;
      if(!t)continue;
      const v=p.variants[t];
      p.cells.forEach((k,i)=>{src[k]=v.src[i];ids[k]=85+phase(src[k]);});
    }
    return {src,ids};
  }
  return {W,base,owner,index,bottom,parents,draw,phase};
}
if(typeof module!=="undefined")module.exports=phase256Geometry;
