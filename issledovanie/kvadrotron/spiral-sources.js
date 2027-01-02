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
 // Пресет поиска ограничен 4096 битами на строку. У источника свой генератор.
 const fibonacciWords=['0','01'];
 while(fibonacciWords.at(-1).length+fibonacciWords.at(-2).length<=4096){
  fibonacciWords.push(fibonacciWords.at(-1)+fibonacciWords.at(-2));
 }
 // Ряды нумеруются с 1. W₁=0, W₂=01, Wₖ=Wₖ₋₁Wₖ₋₂.
 // Строим только нужное окно. Все более длинные слова начинаются
 // с того же префикса, поэтому глубина зависит от адреса, а не от N.
 function fibonacciWordPage(total,first=1n,bit=1n,capacity=1568771){
  total=BigInt(total);first=BigInt(first);bit=BigInt(bit);
  if(first<1n||first>total||bit<1n||!Number.isSafeInteger(capacity)||capacity<1||capacity>1568771)
   throw RangeError('Проверьте номер ряда и бита.');
  const end=bit-1n+BigInt(capacity),lens=[0n,1n,2n],words=['','0','01'];
  while(lens.at(-1)<=end&&BigInt(lens.length)<=total){
   const len=lens.at(-1)+lens.at(-2);
   lens.push(len);
   if(len<=capacity)words.push(words.at(-1)+words.at(-2));
  }
  // Срез [from,to) без построения или округления пропущенной части.
  function slice(k,from,to){
   if(k<words.length)return words[k].slice(Number(from),Number(to));
   const split=lens[k-1];
   if(to<=split)return slice(k-1,from,to);
   if(from>=split)return slice(k-2,from-split,to-split);
   return slice(k-1,from,split)+slice(k-2,0n,to-split);
  }
  let room=BigInt(capacity),offset=bit-1n,row=first;
  const lines=[];
  while(row<=total&&room){
   const k=Number(row>=lens.length?lens.length-1:row);
   if(offset>=lens[k])throw RangeError('В ряду '+row+' всего '+lens[k]+' бит.');
   const take=lens[k]-offset<room?lens[k]-offset:room;
   lines.push(slice(k,offset,offset+take));
   room-=take;offset+=take;
   if(offset===lens[k]){row++;offset=0n}
  }
  return {total,first,bit,lines,next:row<=total?[row,offset+1n]:null};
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
 return {maxCarpet:7,extend,sierpinski,squarePath,fibonacci,fibonacciWords,fibonacciWordPage};
})();
if(typeof module!=='undefined')module.exports=KvSearchSource;
