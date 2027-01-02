'use strict';
// Одна сетка для исходного автомата и для сравнения с Маятником.
function ternaryGrid(code,seed,rows){
  const w=2*rows+seed.length;
  const f=Array.from({length:7},(_,s)=>Math.floor(code/3**s)%3);
  const cells=new Uint8Array(w*rows);
  cells.set(Array.from(seed,Number),rows);
  for(let t=1;t<rows;t++){
    const start=t*w,end=start+w;
    // До последней строки включительно обе крайние клетки принадлежат фону.
    let left=cells[start-1],self=cells[start-w];
    for(let i=start;i<end;i++){
      const right=cells[i===end-1?start-w:i-w+1];
      cells[i]=f[left+self+right];
      left=self;self=right;
    }
  }
  return {w,f,cells};
}
if(typeof module!=='undefined')module.exports=ternaryGrid;
