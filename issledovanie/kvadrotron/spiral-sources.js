// The two workspaces use the same editor, presets, workers and archive format.
const KvSearchSource=(()=>{
 function extend(result,n){
  while(result.length<n){
   const prev=result.at(-1);
   let line='';
   for(let x=0;x<=prev.length;x++)line+=Number(prev[x-1]||0)^Number(prev[x]||0);
   result.push(line);
  }
  return result;
 }
 // F0 = 0, F1 = 1. Keep both ones and the exact bits beyond 2^53.
 function fibonacci(n){
  let a=0n,b=1n;
  return Array.from({length:n},()=>{
   const row=a.toString(2);
   [a,b]=[b,a+b];
   return row;
  });
 }
 // Whole words only. The next substitution would exceed the search row limit.
 const fibonacciWords=['0','01'];
 while(fibonacciWords.at(-1).length+fibonacciWords.at(-2).length<=4096){
  fibonacciWords.push(fibonacciWords.at(-1)+fibonacciWords.at(-2));
 }
 function sierpinski(kind,n){
  if(kind==='serp-carpet'){
   let grid=['1'];
   for(let i=0;i<n;i++){
    const full=grid.map(r=>r.repeat(3));
    grid=full.concat(grid.map(r=>r+'0'.repeat(r.length)+r),full);
   }
   return grid;
  }
  const compact=extend(['1'],n);
  if(kind==='serp-up')return compact.reverse();
  if(kind==='serp-not')return compact.map(line=>line.replace(/[01]/g,b=>b==='0'?'1':'0'));
  if(kind==='serp')return compact;
  const full=compact.map(line=>line.split('').join('0'));
  if(kind==='serp90')return full;
  if(kind==='serp-down'){
   // The new row starts one cell to the right. Its bit x reads the
   // two neighbours at x and x+2 in the previous row, never its centre.
   while(full.at(-1).length>1){
    const prev=full.at(-1);
    let line='';
    for(let x=0;x+2<prev.length;x++)line+=(prev[x]^prev[x+2]);
    full.push(line);
   }
   return full;
  }
  return full.concat(full.slice(0,-1).reverse());
 }
 // The centre is a cell of the odd square. Complete the last ring
 // even if some or all of its positions carry no sample.
 function squarePath(side){
  const r=(side-1)/2,positions=new Int32Array(side*side);
  let x=0,y=0,dx=0,dy=-1,run=1,remaining=1,legs=0;
  for(let i=0;i<positions.length;i++){
   positions[i]=(y+r)*side+x+r;
   x+=dx;y+=dy;
   if(!--remaining){
    [dx,dy]=[-dy,dx];
    if(++legs%2===0)run++;
    remaining=run;
   }
  }
  return positions;
 }
 return {extend,sierpinski,squarePath,fibonacci,fibonacciWords};
})();
if(typeof module!=='undefined')module.exports=KvSearchSource;
