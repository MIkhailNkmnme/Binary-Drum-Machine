// The fixed 13-cell support is shared with the earlier diamond-XOR experiment.
const fivePhases = (() => {
  const api = typeof module === 'object' ? require('../diamond-xor/grid.js') : diamondXor;
  const {read,grid,empty} = api;
  const sample=read('diamond'), names='ABCDEFGHIJKLM', cells=[];
  sample.forEach((row,y)=>row.forEach((value,x)=>{
    if(value!==empty)cells.push({x,y,value,name:names[cells.length]});
  }));
  const original=cells.map(c=>c.value);
  const at=(x,y)=>cells.findIndex(c=>c.x===x && c.y===y);
  // u increases down-right, v down-left. The position number is 1+u+4v.
  // The top-left central site (1,1) starts phase I.
  const offsets=[[1,1],[0,1],[1,0],[0,0]];
  const groups=offsets.map(([u,v])=>[0,1,2,3].map(j=>u+2*(j%2)+4*(v+2*(j>>1))));
  const centres=['C','H','F','K'].map(c=>names.indexOf(c));
  const tiles=Array.from({length:16},(_,i)=>{
    const u=i%4,v=i>>2,x=2+u-v,y=u+v-1;
    const corners=[[x,y-1],[x+1,y],[x,y+1],[x-1,y]].map(([a,b])=>at(a,b));
    return {i,u,v,x,y,centre:at(x,y),corners,phase:groups.findIndex(g=>g.includes(i))};
  });
  function split(bits){
    const rows=sample.map(row=>row.slice());
    cells.forEach(({x,y},i)=>{rows[y][x]=bits[i]});
    const edges=grid(rows);
    // One empty row/column on each side aligns groups of four with the chosen perimeter.
    const small=Array(64).fill(empty);
    for(const e of edges)if(e.keep!==empty){
      const u=(e.x+e.y-3)/2+1, v=(e.y-e.x+5)/2+1;
      small[8*v+u]=e.keep;
    }
    const blocks=tiles.map(({u,v})=>[0,1,8,9].map(delta=>small[16*v+2*u+delta]));
    const large=blocks.map(block=>block.reduce((v,b)=>v^Number(b===1),0));
    const parts=groups.map(list=>list.map(i=>large[i]));
    parts.push(centres.map(i=>bits[i]));
    return {bits,rows,edges,small,blocks,large,parts};
  }
  // Only the five arrays and the fixed geometry are available to the decoder.
  function join(parts){
    const p=Array(17);
    groups.forEach((group,k)=>group.forEach((index,j)=>{p[index+1]=parts[k][j]}));
    const A=p[1], E=p[13], I=p[4], M=p[16];
    const B=p[5]^A, D=p[2]^A, J=p[15]^M, L=p[12]^M;
    const G=p[6]^A^B^D;
    const [C,H,F,K]=parts[4];
    return [A,B,C,D,E,F,G,H,I,J,K,L,M];
  }
  return {cells,original,names,empty,groups,tiles,centres,split,join};
})();
if(typeof module==='object')module.exports=fivePhases;
