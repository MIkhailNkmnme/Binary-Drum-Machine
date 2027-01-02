// The centre is always a cell. Only odd squares have such a centre.
const SpiralLayout=(()=>{
 'use strict';
 function plan(n,keepSquare=false){
  const radius=(Math.sqrt(n)-1)/2;
  const side=1+2*(keepSquare?Math.floor(radius):Math.ceil(radius));
  const capacity=Math.min(n,side*side);
  // A slot is a coordinate on the spiral. A visit is an index in the
  // original stream before the two shifts. Rewind without mutating bits.
  function visit(slot,placed=n){
   if(slot<0||slot>=placed||slot>=capacity)return -1;
   if(placed<=capacity)return slot;
   return placed-1-(placed-1-slot)%capacity;
  }
  function write(url){
   if(keepSquare)url.searchParams.set('square','1');
   else url.searchParams.delete('square');
   return url;
  }
  return {side,capacity,visit,write};
 }
 // Keep a lone input in its own column. Equal source indices keep A first.
 function bFirst(i,j){return j>=0&&j<i}
 // Reserve the final odd square before searching. Each stage repeats its
 // own complete prefix, including both the seed and any matching zeros.
 function cyclePlan(rows,seed='010'){
  if(seed!=='01'&&seed!=='010')throw RangeError('Неверное начало цикла');
  const offsets=[seed.length];
  for(const row of rows)offsets.push(offsets.at(-1)+row.length);
  const stream=seed+rows.join(''),side=plan(stream.length).side;
  // The square size is fixed, but each match can change the next period.
  let resolved=seed;
  function append(i,word){
   if(offsets[i]!==resolved.length||word.length!==rows[i].length||!/^[01]+$/.test(word))
    throw RangeError('Неверная строка цикла');
   resolved+=word;
  }
  function prefix(i){
   const end=offsets[i];
   return end<=resolved.length?resolved.slice(0,end):resolved+stream.slice(resolved.length,end);
  }
  return {side,total:stream.length,prefix,append};
 }
 function cycleRows(period,side){
  const n=side*side;
  const bits=period.repeat(Math.floor(n/period.length))+period.slice(0,n%period.length);
  return Array.from({length:side},(_,i)=>bits.slice(i*side,(i+1)*side));
 }
 // Compare exact normalised distances from the two centre axes.
 // On a diagonal, use the sector immediately clockwise. Centre stays fixed.
 function sector(x,y,w,h){
  const dx=(2*x+1-w)*h,dy=(2*y+1-h)*w;
  if(!dx&&!dy)return 0;
  if(Math.abs(dy)>Math.abs(dx)||(Math.abs(dy)===Math.abs(dx)&&dx*dy>0))
   return dy<0?1:4;
  return dx>0?2:8;
 }
 // One-based odd rows/columns come first. Each quadrant takes its
 // own coordinates from A, B, A+B or XOR, in the original window order.
 function checkerboard(n){
  const half=Math.ceil(n/2);
  const quarters=Array.from({length:4},(_,i)=>{
   const x=i%2?half:0,y=i>=2?half:0;
   const w=x?n-half:half,h=y?n-half:half;
   return {id:i+1,x,y,w,h,origin:(i>>1)*n+i%2-2*(y*n+x)};
  });
  function source(x,y){
   const q=quarters[2*Number(y>=half)+Number(x>=half)];
   return {id:q.id,p:q.origin+2*(y*n+x)};
  }
  function place(p){
   const x=p%n,y=Math.floor(p/n);
   const q=quarters[2*(y%2)+x%2];
   return {id:q.id,x:q.x+Math.floor(x/2),y:q.y+Math.floor(y/2)};
  }
  return {quarters,source,place};
 }
 // В поиске участвует сам период, а не повторы до края квадрата.
 function snakePosition(ring,row){
  const tail=ring.repeat(Math.ceil((row.length-1)/ring.length)).slice(0,row.length-1);
  const pos=(ring+tail).indexOf(row);
  return pos<0?null:{pos,wrap:pos+row.length>ring.length};
 }
 // A path is a closed line. A+B reads two consecutive bits per cell.
 function fieldPosition(row,fields,straight=true,paths=[]){
  const pattern=Uint8Array.from(row,Number),m=pattern.length;
  const prefix=new Uint32Array(m);
  for(let i=1,j=0;i<m;i++){
   while(j&&pattern[j]!==pattern[i])j=prefix[j-1];
   if(pattern[j]===pattern[i])j++;
   prefix[i]=j;
  }
  for(const {field,width:n,values,second} of fields){
   const channels=second?2:1;
   function scan(dir,x0,y0,dx,dy,path){
    const len=(path?path.length:n)*channels;
    if(!len)return;
    let j=0,x=x0,y=y0;
    for(let k=0;k<len+m-1;k++){
     const p=path?path[Math.floor(k/channels)%path.length]:y*n+x;
     const bit=second&&k%2?second[p]:values[p];
     while(j&&pattern[j]!==bit)j=prefix[j-1];
     if(pattern[j]===bit)j++;
     if(j===m){
      const start=k+1-m,i=Math.floor(start/channels),span=Math.floor(k/channels)-i;
      const sx=path?path[i]%n:(x0+dx*i)%n,sy=path?Math.floor(path[i]/n):(y0+dy*i+n)%n;
      const wrap=path?k>=len:sx+dx*span>=n||sy+dy*span>=n||sy+dy*span<0;
      return {field,dir,x:sx,y:sy,layer:second?(start%2?'B':'A'):'',wrap};
     }
     if(!path&&(!second||k%2)){
      x+=dx;if(x===n)x=0;
      y+=dy;if(y===n)y=0;else if(y<0)y=n-1;
     }
    }
   }
   if(straight){
    const length=n*channels;
    // A pattern longer than a closed line must agree with its own repeat.
    if(m<=length||row.slice(length)===row.slice(0,m-length)){
     for(const [dir,dx,dy] of [['→',1,0],['↓',0,1],['↘',1,1],['↗',1,-1]]){
      for(let i=0;i<n;i++){
       const hit=scan(dir,dx?0:i,dx?i:0,dx,dy);
       if(hit)return hit;
      }
     }
    }
   }
   for(const [dir,path] of paths){
    const hit=scan(dir,0,0,0,0,path);
    if(hit)return hit;
   }
  }
  return null;
 }
 // A ring hit may span the seam, or cover the same bit several times.
 function matchRanges(hit,length){
  if(hit?.type!=='hit'||hit.grid||!length)return [];
  const end=hit.pos+hit.bits.length;
  if(hit.bits.length>=length)return [[0,length]];
  return end<=length?[[hit.pos,end]]:[[0,end-length],[hit.pos,length]];
 }
 // Reconstruct the pre-append frame, including the original axis and shifts.
 function matchField(before,entry,path,mirror){
  const {field,x,y,dir,layer,frame=0,both=true}=entry.grid;
  const n=Math.sqrt(path.length),count=path.length;
  const slots=new Int32Array(count);
  for(let i=0;i<count;i++)slots[path[i]]=i;
  const pair=field==='A+B',offset=Number(layer==='B');
  const start=y*n+x,back=dir==='↺';
  const route=slots[back?mirror(start):start];
  const dx=dir==='↓'?0:1,dy=dir==='→'?0:dir==='↗'?-1:1;
  const pixels=new Uint8Array(count);
  for(let p=0;p<count;p++){
   const a=Number(before[((slots[p]+(both?frame:0))%count)%before.length]);
   const b=Number(before[((slots[mirror(p)]-frame+count)%count)%before.length]);
   pixels[p]=pair?a+2*b:field==='A'?a:field==='B'?b:a^b;
  }
  const cells=[];
  for(let i=0;i<entry.bits.length;i++){
   const k=pair?Math.floor((offset+i)/2):i;
   let p;
   if(back||dir==='↻'){
    p=path[(route+k)%count];
    if(back)p=mirror(p);
   }else p=((y+dy*(k%n)+n)%n)*n+(x+dx*k)%n;
   const channel=pair?(offset+i)%2:0,bit=(pixels[p]>>channel)&1;
   if(bit!==Number(entry.bits[i]))return null;
   cells.push({x:p%n,y:Math.floor(p/n),layer:pair?(channel?'B':'A'):'',bit});
  }
  return {n,pixels,cells,field};
 }
 // At frame k, A advances by k slots (or stays fixed) and B retreats
 // by k. Keep the search square unchanged until a hit or a complete turn.
 function fieldCycle(row,ring,path,mirror,mode,both){
  const total=path.length,n=Math.sqrt(total);
  const reflected=path.map(mirror);
  const paths=mode&2?[['↻',path],['↺',reflected]]:[];
  const a=new Uint8Array(total),b=new Uint8Array(total),xor=new Uint8Array(total);
  const fields=[{field:'A',width:n,values:a},{field:'B',width:n,values:b},
   {field:'A+B',width:n,values:a,second:b},{field:'XOR',width:n,values:xor}];
  const bits=new Uint8Array(total);
  for(let i=0;i<total;i++)bits[i]=Number(ring[i%ring.length]);
  // If the last copy is complete, later shifts repeat the same pair of planes.
  const period=total%ring.length===0?ring.length:total;
  let checked=0,hit=null;
  function next(){
   if(hit||checked===total)return;
   const frame=checked++;
   for(let p=0,i=both?frame:0,j=frame?total-frame:0;p<total;p++){
    a[path[p]]=bits[i];b[reflected[p]]=bits[j];
    if(++i===total)i=0;
    if(++j===total)j=0;
   }
   for(let p=0;p<total;p++)xor[p]=a[p]^b[p];
   const found=fieldPosition(row,fields,mode&1,paths);
   if(found)hit={...found,frame,width:n,both};
   else if(checked===period)checked=total;
  }
  return {total,period,next,get checked(){return checked},get hit(){return hit},get done(){return !!hit||checked===total}};
 }
 function snakeSide(length,grow){
  return plan(grow?length:256*257/2+1).side;
 }
 function snakePlan(rows,history=[]){
  const seed='0',limit=1001**2;
  if(!rows.length||rows.length>4096||rows.some(r=>!/^[01]{1,4096}$/.test(r)))
   throw Error('Нужны строки из 0 и 1, до 4096 строк по 4096 бит.');
  let ring=seed,index=0,misses=0,shown=0;
  const log=[];
  function commit(e){
   if(!/^[01]+$/.test(e.bits)||(e.type==='edit'?0:ring.length)+e.bits.length>limit)
    throw Error('Нужны биты 0 или 1. Вместимость поля — '+limit+' бит.');
   if(e.type==='hit'){index++;misses=0}
   else if(e.type==='miss')misses++;
   else misses=0;
   ring=e.type==='edit'?e.bits:e.left?e.bits+ring:ring+e.bits;
   log.splice(shown);log.push({...e,index,misses,length:ring.length});shown++;
  }
  // Rebuild only the requested step. In colour mode 1 marks a bit
  // originating in an inverted suffix, including copies in a larger square.
  function valueAt(i,colours=false){
   if(!Number.isInteger(i)||i<0||i>log.length)throw RangeError('Нет такого шага');
   const left=[],right=[seed];
   for(let j=0;j<i;j++){
    if(log[j].type==='edit'){left.length=0;right.length=0}
    const e=log[j];
    if(!colours){(e.left?left:right).push(e.bits);continue}
    if(e.type!=='miss'){(e.left?left:right).push('0'.repeat(e.bits.length));continue}
    right.push('1'.repeat(e.source.length));
    if(e.side&&e.bits.length>e.source.length){
     const period=left.slice().reverse().join('')+right.join('');
     const count=e.bits.length-e.source.length;
     right.push(period.repeat(Math.ceil(count/period.length)).slice(0,count));
    }
   }
   return left.reverse().join('')+right.join('');
  }
  function seek(i){
   ring=valueAt(i);
   shown=i;index=log[i-1]?.index||0;misses=log[i-1]?.misses||0;
  }
  function step(rule,grow=false,findField=null,mode=0,frames=null){
   const row=rows[index];
   if(!row)return;
   const hit=snakePosition(ring,row);
   const grid=hit?null:findField?.(row);
   if(hit||grid)commit({type:'hit',bits:row,left:true,...hit,grid,mode,frames});
   else {
    const source=rule==='invert'?ring:rule==='row'?row:ring[rule==='next'?misses%ring.length:0];
    const extra=source.replace(/[01]/g,b=>b==='1'?'0':'1');
    if(!grow){commit({type:'miss',bits:extra,left:false,mode,frames,rule,source});return}
    // Copy the whole new period, stopping exactly at the last cell.
    const period=ring+extra,side=snakeSide(period.length,true);
    if(side*side>limit)throw Error('Следующий квадрат больше 1001 × 1001. Измените змейку или правило.');
    const bits=extra+period.repeat(Math.ceil(side*side/period.length)-1).slice(0,side*side-period.length);
    commit({type:'miss',bits,left:false,mode,frames,rule,source,side});
   }
  }
  for(const e of history)commit(e);
  return {get ring(){return ring},get index(){return index},get shown(){return shown},
   get misses(){return misses},log,rows,seed,seek,step,valueAt,
   replace(bits){if(bits!==ring)commit({type:'edit',bits})},
   add(bits,left=false){commit({type:'hand',bits,left})}};
 }
 return {plan,bFirst,cyclePlan,cycleRows,sector,checkerboard,snakePlan,snakeSide,snakePosition,fieldPosition,matchRanges,matchField,fieldCycle};
})();
if(typeof module!=='undefined')module.exports=SpiralLayout;
