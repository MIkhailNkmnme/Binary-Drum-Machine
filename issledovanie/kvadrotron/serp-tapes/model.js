const TapeLab=(()=>{
 'use strict';
 const node=typeof module!=='undefined';
 const src=node?require('../spiral-sources.js'):KvSearchSource;
 const layout=node?require('../spiral-layout.js'):SpiralLayout;
 const axis=node?require('../spiral-axis.js'):SpiralAxis;
 const tri=node?require('../spiral-triangles.js'):SpiralTriangles;
 const edge=node?require('../spiral-edges.js'):SpiralEdges;
 const frame=node?require('../spiral-frame.js'):SpiralFrame;
 const kinds={'serp90':'Правило 90','serp':'Сжатый','serp-up':'Перевёрнутый','serp-not':'Инверсия','serp-rhomb':'Ромб · 90','serp-down':'Ромб ↓ 90','serp-carpet':'Ковёр',triangle:'Треугольник −1',fib:'Фибоначчи','fib-word':'Слово Фибоначчи',custom:'Своя'};
 function source({kind='serp90',n=64,bottom=false,text=''}={}){
  if(!Object.hasOwn(kinds,kind))throw Error('Выберите исходник');
  const diamond=kind==='serp-rhomb'||kind==='serp-down';
  const max=kind==='serp-carpet'?5:kind==='fib-word'?29:kind==='serp90'?1252:kind==='fib'?2126:1770;
  let rows;
  if(kind==='custom'){
   rows=text.trim().split(/\s+/);
   if(rows.some(s=>!/^[01]+$/.test(s)))throw Error('Введите строки из нулей и единиц.');
   n=rows.length;
  }else{
   if(!Number.isInteger(n)||n<1||n>max)throw Error('Укажите целое число от 1 до '+max+'.');
   if(kind==='triangle')rows=Array.from({length:n+1},(_,i)=>'01'.repeat(Math.ceil((i+1)/2)).slice(0,i+1));
   else if(kind==='fib')rows=src.fibonacci(n);
   else if(kind==='fib-word'){
    const page=src.fibonacciWordPage(n);
    if(page.next)throw Error('Слово не помещается в цикл. Уменьшите число рядов.');
    rows=page.lines;
   }else rows=src.sierpinski(kind,n);
  }
  if(bottom)rows=frame.zeroBottom(diamond?rows.slice(0,n):rows);
  const count=rows.reduce((sum,row)=>sum+row.length,0);
  if(count<2||count>1568771)throw Error('Для полного цикла нужно от 2 до 1 568 771 бита. Измените высоту или исходник.');
  return {kind,n,bottom,rows,text:kind==='custom'?text.trim().split(/\s+/).join('\n'):''};
 }
 function create(options){
 const input=source(options);
 const bits=Uint8Array.from(input.rows.join(''),Number);
 const count=bits.length,{side}=layout.plan(count),height=(side-1)/2,width=2*height+count-1,size=height*width;
 const path=src.squarePath(side),slots=new Int32Array(side*side).fill(-1),parts=tri.positions(side);
 for(let i=0;i<count;i++)slots[path[i]]=i;
 const axes=['diag','anti','h','v'].map(id=>axis.get(id));
 const names=['','A','B','A+B','XOR'];
 const tracks=tri.tracks([null,1,1,1,1],axes).map(({id,q,axis:a})=>({
  id,q,axis:a.id,name:names[id]+(id===1?'':' · '+a.sign)+'  '+'↑→↓←'[q]
 }));
 const cache=new Map();
 function read(index){
  if(cache.has(index))return cache.get(index);
  const {id,q,axis:a}=tracks[index],mirror=axis.map(side,a);
  const lanes=Array.from({length:id===3?2:1},()=>new Int8Array(size).fill(-1));
  for(let y=0;y<height;y++)for(let x=height-1-y;x<width-height+1+y;x++){
   const age=tri.stripAge(height,x,y,count-1),frame=count-1-age;
   const p=tri.address(parts[q],height,x-age,y),i=slots[p],j=slots[mirror(p)];
   const u=i<0?-1:bits[(i+frame)%count],v=j<0?-1:bits[(j+count-frame)%count];
   const k=y*width+x;
   lanes[0][k]=id===2?v:id===4?(u<0||v<0?-1:u^v):u;
   if(id===3)lanes[1][k]=v;
  }
  cache.set(index,lanes);
  return lanes;
 }
 // Compare on the fixed grid of the first tape. A gap is never a zero.
 function shift(level,row,early){
  return Math.sign(level)*edge.offset(Math.abs(level),row,height,early);
 }
 function compare(first,second,dx=0,dy=0,turn=false,level=0,early=false,expand=false){
  if(!Number.isInteger(dx)||!Number.isInteger(dy))throw RangeError('Только целые клетки');
  const a=read(first),b=read(second);
  const end=dx+shift(level,height-1,early);
  const min=expand?Math.min(0,dx,end):0,span=width-min+(expand?Math.max(0,dx,end):0);
  const lanes=[];
  for(let l=0;l<Math.max(a.length,b.length);l++){
   const left=a[l]||a[0],right=b[l]||b[0];
   const rows=Array.from({length:5},()=>new Int8Array(span*height).fill(-1));
   const pairs=[0,0,0,0];
   for(let y=0;y<height;y++)rows[0].set(left.subarray(y*width,(y+1)*width),y*span-min);
   for(let y=0;y<height;y++)for(let x=0;x<span;x++){
    const yy=y-dy,xx=min+x-dx-shift(level,yy,early);
    if(xx<0||xx>=width||yy<0||yy>=height)continue;
    const k=y*span+x,p=yy*width+xx;
    const u=rows[0][k],v=right[turn?size-1-p:p];
    rows[1][k]=v;
    if(u<0||v<0)continue;
    pairs[2*u+v]++;
    rows[2][k]=u^v;rows[3][k]=u&v;rows[4][k]=1-(u^v);
   }
   lanes.push({rows,pairs,span,min});
  }
  return lanes;
 }
 // Packed bit masks keep the complete sweep integer-exact. Each row has
 // two zero guard words so shifts never import bits from the next row.
 const words=Math.ceil(width/32);
 // Read only the cells needed by the viewport. A full 512-row cycle
 // contains more than 67 million cells per ribbon.
 function sampler(index,lane){
  const {id,q,axis:a}=tracks[index],mirror=axis.map(side,a);
  const kind=id===3?lane+1:id;
  return (x,y)=>{
   if(y<0||y>=height||x<height-1-y||x>=width-height+1+y)return -1;
   const age=tri.stripAge(height,x,y,count-1),step=count-1-age;
   const p=tri.address(parts[q],height,x-age,y);
   const i=slots[p],j=slots[mirror(p)];
   const u=i<0?-1:bits[(i+step)%count],v=j<0?-1:bits[(j+count-step)%count];
   return kind===1?u:kind===2?v:u<0||v<0?-1:u^v;
  };
 }
 const laneCount=(a,b)=>tracks[a].id===3||tracks[b].id===3?2:1;
 function project({first,second,dx=0,dy=0,turn=false},level,early){
  const end=dx+shift(level,height-1,early),min=Math.min(0,dx,end),span=width-min+Math.max(0,dx,end);
  const lanes=Array.from({length:laneCount(first,second)},(_,l)=>{
   const a=sampler(first,l),b=sampler(second,l);
   return (x,y)=>{
    const row=y-dy,col=x+min-dx-shift(level,row,early);
    const u=a(x+min,y),v=turn?b(width-1-col,height-1-row):b(col,row);
    // The nine pairs include blanks on either side.
    return (u+1)*3+v+1;
   };
  });
  return {lanes,min,span};
 }
 function packRow(sample,y,turn){
  const valid=new Uint32Array(words+2),ones=new Uint32Array(words+2);
  for(let x=0;x<width;x++){
   const v=turn?sample(width-1-x,height-1-y):sample(x,y);
   if(v<0)continue;
   const j=1+(x>>>5),mask=1<<(x&31);
   valid[j]|=mask;if(v)ones[j]|=mask;
  }
  return {valid,ones};
 }
 function pop(v){
  v-=(v>>>1)&0x55555555;
  v=(v&0x33333333)+((v>>>2)&0x33333333);
  return Math.imul((v+(v>>>4))&0x0f0f0f0f,0x01010101)>>>24;
 }
 function tally(a,b,shift,out){
  if(Math.abs(shift)>=width)return;
  const lo=Math.max(0,shift)>>5,hi=Math.ceil((width+Math.min(0,shift))/32);
  const start=shift>>5,bits=shift&31;
  let n=0,xor=0,and=0,x10=0;
  for(let i=lo+1;i<=hi;i++){
   const j=i-start;
   let mask=b.valid[j]<<bits,v=b.ones[j]<<bits;
   if(bits){mask|=b.valid[j-1]>>>(32-bits);v|=b.ones[j-1]>>>(32-bits)}
   mask&=a.valid[i];
   n+=pop(mask);xor+=pop((a.ones[i]^v)&mask);and+=pop(a.ones[i]&v);x10+=pop(a.ones[i]&~v&mask);
  }
  out.n+=n;out.xor+=xor;out.and+=and;out.x10+=x10;
 }
 const last=height===1?0:2*Math.ceil(width*2/(height-1));
 const levels=last?[0,1]:[0];
 for(let k=2;k<=last;k+=2)levels.push(k);
 const slopes=[...levels.slice(1).reverse().map(n=>-n),...levels],variants=[];
 for(const s of slopes){
  variants.push({s,e:false});
  if(s%4)variants.push({s,e:true});
 }
 // Keep just two packed rows at a time. Yield between batches on large
 // sources, including when only one slope is being measured.
 function* calculate({first,second,dx=0,dy=0,turn=false},choices=variants,separate=false){
  const results=choices.map(({s,e})=>({x:dx,s,e,n:0,xor:0,and:0,x10:0}));
  const total=laneCount(first,second);
  const split=[];
  for(let l=0;l<total;l++){
   if(separate)split.push({...results[0]});
   const a=sampler(first,l),b=sampler(second,l);
   for(let y=0;y<height;y++){
    const row=y-dy;
    if(row<0||row>=height)continue;
    const u=packRow(a,y,false),v=packRow(b,row,turn);
    for(let i=0;i<results.length;i++){
     const d=separate?split[l]:results[i];
     tally(u,v,dx+shift(d.s,row,d.e),d);
     if(i%batch===batch-1)yield (l*height+y+(i+1)/results.length)/(height*total);
    }
    if(results.length<batch)yield (l*height+y+1)/(height*total);
   }
  }
  const out=separate?split:results;
  for(const d of out)d.xnor=d.n-d.xor;
  return out;
 }
 const batch=Math.max(1,Math.floor(250000/words));
 function scan(args){
  const job=calculate(args);
  let part;do{part=job.next()}while(!part.done);
  return part.value;
 }
 return {input,width,height,size,count,tracks,read,compare,scan,levels,slopes,variants,shift,project,calculate,laneCount};
 }
 function copies(above,below){
  const bands=[];
  if(above)bands.push(above);
  bands.push('original');
  if(below)bands.push(below);
  return bands;
 }
 function sourcePoint(band,x,y,w,h){
  return [band==='turn'?w-1-x:x,band==='original'?y:h-1-y];
 }
 return {...create(),create,kinds,copies,sourcePoint};
})();
if(typeof module!=='undefined')module.exports=TapeLab;
