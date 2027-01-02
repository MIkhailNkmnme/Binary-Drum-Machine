'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {positions,copy,groupedIndex,originalIndex,orderAt,exchangeCell,address,nestAddress,nestField,stripShift,columnLift,stripAge,tracks,trail}=require('../spiral-triangles.js');
const {sector,checkerboard}=require('../spiral-layout.js');

test('Шахматка · чётность исходных координат и обратное наведение без потери краёв',()=>{
 for(const n of [1,2,3,4,17,362,363]){
  const board=checkerboard(n),seen=new Uint8Array(n*n);
  for(const q of board.quarters)for(let y=q.y;y<q.y+q.h;y++)for(let x=q.x;x<q.x+q.w;x++){
   const {id,p}=board.source(x,y);
   assert.equal(id,q.id);
   assert.equal(id,1+2*(Math.floor(p/n)%2)+p%n%2);
   assert.equal(seen[p]++,0);
   const pt=board.place(p);
   assert.ok(pt.x===x&&pt.y===y&&pt.id===id);
  }
  assert.ok(seen.every(v=>v===1));
 }
 assert.deepEqual(checkerboard(363).place(181*363+181),{id:4,x:272,y:272});
});

test('4△ · четыре непересекающихся сектора в порядке верх, право, низ, лево',()=>{
 for(const side of [1,3,5,17,91,363,1253]){
  const r=(side-1)/2,seen=new Uint8Array(side*side);
  const parts=positions(side);
  for(let q=0;q<4;q++){
   assert.equal(parts[q].length,r*(r+1));
   for(const p of parts[q]){
    assert.equal(sector(p%side,Math.floor(p/side),side,side),1<<q);
    assert.equal(seen[p]++,0);
   }
  }
  assert.equal(seen.indexOf(0),r*side+r);
  assert.equal(seen.lastIndexOf(0),r*side+r);
 }
 assert.throws(()=>positions(4));
});

test('4△ · вершины вверх, порядок на диагоналях и пустые клетки',()=>{
 const parts=positions(5);
 assert.deepEqual(parts.map(x=>Array.from(x)),[
  [7,6,3,2,1,0],[13,8,19,14,9,4],[17,18,21,22,23,24],[11,16,5,10,15,20]
 ]);
 const pixel=Array.from({length:25},(_,i)=>i+1);
 pixel[17]=0;
 const out=new Uint32Array(8);
 copy(pixel,out,parts[2],5,1,1);
 assert.deepEqual(Array.from(out),[0,0,19,0,22,23,24,25]);
 copy(pixel,out,parts[0],5,1,1,new Map([[8,80]]));
 assert.deepEqual(Array.from(out),[0,80,7,0,4,3,2,1]);
});

test('4△ · при повороте сектора A+B и +Δ порядок данных внутри клетки сохраняется',()=>{
 for(const lines of [1,2]){
  const pixels=Uint32Array.from({length:18*lines},(_,i)=>i+1);
  for(const part of positions(3)){
   const tile=new Uint32Array(4*lines);
   copy(pixels,tile,part,3,2,lines);
   for(const [i,p] of part.entries())for(let y=0;y<lines;y++)for(let x=0;x<2;x++){
    const row=Math.floor(p/3)*lines+y;
    assert.equal(tile[y*4+i*2+x],pixels[row*6+2*(p%3)+x]);
   }
  }
 }
});

test('Увеличение · номера клеток совпадают с обзором во всех четырёх направлениях',()=>{
 for(const side of [3,5,17,91,363]){
  const r=(side-1)/2,src=Uint32Array.from({length:side*side},(_,i)=>i+1);
  for(const part of positions(side)){
   const pixels=new Uint32Array(2*r*r);
   copy(src,pixels,part,side,1,1);
   for(let y=0;y<r;y++)for(let x=0;x<2*r;x++){
    assert.equal(address(part,r,x,y),pixels[y*2*r+x]-1);
   }
  }
 }
});

test('История · реальный порядок, переход через ноль, возврат, пропуск и смена построения',()=>{
 const {frames,record}=trail();
 record('A',1,8,2);assert.deepEqual(frames,[1]);
 record('A',1,8,2);record('A',3,8,2);record('A',1,8,2);record('A',6,8,2);
 assert.deepEqual(frames,[6,1,3,1]);
 record('B',0,5,1);assert.deepEqual(frames,[0]);
 for(let i=0;i<500;i++)record('B',i%5,5,1);
 assert.equal(frames.length,256);assert.equal(frames[0],4);
});

test('История · одна строка на сектор каждой оси B, у A нет дублей',()=>{
 const axes=['diag','anti','h','v'];
 const rows=tracks([{},1,2,3,4],axes);
 assert.equal(rows.length,52);
 assert.deepEqual(rows.filter(t=>t.id===1).map(t=>t.q),[0,1,2,3]);
 for(const axis of axes)for(const id of [2,3,4]){
  assert.deepEqual(rows.filter(t=>t.id===id&&t.axis===axis).map(t=>t.q),[0,1,2,3]);
 }
});

test('Слитно · при каждом шаге у всех четырёх секторов появляется ровно одна левая грань',()=>{
 for(const side of [3,5,17,61]){
  const r=(side-1)/2;
  for(const part of positions(side)){
   for(let y=0;y<r;y++){
    const edge=r-1-y;
    let expected=Array.from(part.slice(y*(y+1),(y+1)*(y+2)));
    for(let tick=0;tick<35;tick++){
     if(tick)expected.unshift(tick*side*side+part[y*(y+1)]);
     const found=[];
     for(let x=0;x<2*r+tick;x++){
      const age=stripAge(r,x,y,tick);
      if(age<0)continue;
      const p=address(part,r,x-age,y);
      if(p>=0)found.push((tick-age)*side*side+p);
     }
     assert.deepEqual(found,expected);
    }
   }
  }
 }
});

test('Слитно · начальный треугольник, шаг, возврат и продолжение после 256 кадров',()=>{
 const {steps,record,clear}=trail();
 record('a',0,10,3);
 assert.equal(steps.length,1);assert.equal(steps.at(0),0);
 for(const t of [3,6,9,2,9,5])record('a',t,10,3);
 assert.deepEqual(Array.from({length:steps.length},(_,i)=>steps.at(i)),[5,9,2,9,6,3,0]);
 record('b',1000001,1100000,3);
 assert.equal(steps.length,333334);
 assert.equal(steps.at(steps.length-1),2);
 record('b',1000001,1100000,1);
 record('b',6,1100000,1);
 assert.equal(steps.length,333335);assert.equal(steps.at(0),6);
 assert.equal(steps.at(1),1000001);assert.equal(steps.at(2),999998);
 clear();assert.equal(steps.length,0);
});

test('Вложить · две границы каждого перевёрнутого сектора стыкуются без пропуска и наложения',()=>{
 for(const r of [1,2,14,30,91,181,626]){
  const parts=positions(2*r+1),pitch=2*(r+1);
  for(const turn of [false,true]){
   const seen=new Set();
   for(let y=0;y<r;y++)for(let x=0;x<2*r;x++){
    const p=nestAddress(parts[2],r,x,y,turn),column=x+r+1;
    const a=address(parts[0],r,column,y),b=address(parts[1],r,column-pitch,y);
    assert.equal(Number(a>=0)+Number(b>=0)+Number(p>=0),1);
    if(p<0)continue;
    assert.equal(seen.has(p),false);
    seen.add(p);
    const depth=r-y;
    assert.equal(p,parts[2][depth*(depth-1)+(turn?2*r-1-x:x)-y]);
   }
   assert.equal(seen.size,r*(r+1));
  }
 }
});

test('Вложить · поле вставки выбирается независимо, A⇄B меняет только A и B',()=>{
 for(let id=1;id<=7;id++){
  assert.equal(nestField(id,'0'),id);
  assert.equal(nestField(id,'swap'),id===1?2:id===2?1:id);
  for(let n=1;n<=4;n++)assert.equal(nestField(id,String(n)),n);
 }
});

test('С начала · сброс обнуляет обе ленты даже на кадре 0, переход через ноль сохраняет их',()=>{
 const {frames,steps,record,clear}=trail();
 record('A',8,10,2);
 assert.deepEqual(frames,[8,6,4,2,0]);
 record('A',0,10,2);
 assert.deepEqual(frames,[0,8,6,4,2,0]);
 assert.equal(steps.length,6);
 for(let i=0;i<2;i++){
  clear();record('A',0,10,2);record('A',0,10,2);
  assert.deepEqual(frames,[0]);
  assert.equal(steps.length,1);assert.equal(steps.at(0),0);
 }
 record('A',2,10,2);
 assert.deepEqual(frames,[2,0]);assert.equal(steps.length,2);
 record('A',0,10,2);
 assert.deepEqual(frames,[0,2,0]);assert.equal(steps.length,3);
});

test('Слитно · Влево сохраняет порядок битов и кадры, добавляет слева один столбец',()=>{
 for(const side of [3,7,33]){
  const r=(side-1)/2;
  for(const part of positions(side))for(let y=0;y<r;y++){
   const edge=r-1-y;
   assert.equal(stripShift(r,y,''),0);
   let previous=[];
   for(let tick=0;tick<12;tick++){
    const row=[];
    for(let x=0;x<2*r+tick;x++){
     const src=x+stripShift(r,y,'left'),age=stripAge(r,src,y,tick);
     const p=address(part,r,src-age,y);
     if(x>=2*y+2+tick){assert.equal(p,-1);continue}
     assert.ok(p>=0);
     row.push([tick-age,p]);
    }
    assert.deepEqual(row[0],[tick,address(part,r,edge,y)]);
    if(tick)assert.deepEqual(row.slice(1),previous);
    previous=row;
   }
  }
 }
});

test('Слитно · Вправо сохраняет биты и время, последний бит всех рядов в одном столбце',()=>{
 for(const side of [3,7,33]){
  const r=(side-1)/2;
  for(const part of positions(side))for(let y=0;y<r;y++){
   for(const tick of [0,1,8,63]){
    const width=2*r+tick,first=width-2*(y+1)-tick;
    for(let x=0;x<width;x++){
     const src=x+stripShift(r,y,'right'),age=stripAge(r,src,y,tick);
     if(x<first){assert.ok(age<0);continue}
     assert.equal(age,Math.min(tick,x-first));
     assert.equal(address(part,r,src-age,y),part[y*(y+1)+Math.max(0,x-first-tick)]);
    }
   }
  }
 }
});

test('Ромб · у каждой колонки прежние биты по порядку и общая середина с точностью до полклетки',()=>{
 for(const r of [1,2,5,8,30,512])for(const extra of [0,1,13,1024]){
  const width=2*r+extra;
  for(let x=0;x<width;x++){
   const top=Math.max(0,r-1-x,x-r-extra),lift=columnLift(r,x,extra);
   assert.equal(lift,columnLift(r,width-1-x,extra));
   assert.ok(top-lift>=0&&lift>=0);
   assert.ok(Math.abs((top-lift+r-1-lift)/2-(r-1)/2)<=.5);
  }
 }
});

test('Обычные треугольники · четыре выравнивания, возврат и все каналы без потерь',()=>{
 const side=17,r=8;
 for(const [sx,sy] of [[1,1],[2,1],[2,2]]){
  const src=Uint32Array.from({length:side*side*sx*sy},(_,i)=>i+1);
  const out=new Uint32Array(2*r*r*sx*sy).fill(999);
  for(const part of positions(side))for(const layout of ['left','right','diamond','up','']){
   copy(src,out,part,side,sx,sy,null,layout);
   let filled=0;
   for(let y=0;y<r;y++)for(let x=0;x<2*r;x++){
    const row=y+(layout==='up'?Math.max(0,r-1-x,x-r):layout==='diamond'?columnLift(r,x):0);
    const p=address(part,r,x+stripShift(r,row,layout),row);
    if(p>=0)filled++;
    for(let j=0;j<sy;j++)for(let i=0;i<sx;i++){
     const s=(Math.floor(p/side)*sy+j)*side*sx+p%side*sx+i;
     assert.equal(out[((y*sy+j)*2*r+x)*sx+i],p<0?0:src[s]);
    }
   }
   assert.equal(filled,r*(r+1));
  }
 }
});

test('Нечёт / Чёт · порядок столбцов и обратный переход из любого места ленты',()=>{
 for(const width of [1,2,3,4,7,61,1024,1025]){
  const cols=Array.from({length:width},(_,i)=>i);
  const order=cols.filter(i=>i%2===0).concat(cols.filter(i=>i%2===1));
  assert.deepEqual(cols.map(i=>originalIndex(i,width)),order);
  assert.deepEqual(order.map(i=>groupedIndex(i,width)),cols);
 }
});

test('Нечёт / Чёт · все сектора и выравнивания переносят целые клетки с их цветами',()=>{
 const side=13,r=(side-1)/2;
 for(const map of positions(side))for(const alignment of ['','left','right','diamond','up']){
  for(const [sx,sy] of [[1,1],[2,1],[2,2]]){
   const source=Uint32Array.from({length:side*side*sx*sy},(_,i)=>i+1);
   const w=2*r*sx,normal=new Uint32Array(w*r*sy),grouped=new Uint32Array(normal.length);
   copy(source,normal,map,side,sx,sy,null,alignment);
   copy(source,grouped,map,side,sx,sy,null,alignment,true);
   for(let row=0;row<normal.length;row+=w){
    let dest=row;
    for(const start of [0,sx])for(let offset=start;offset<w;offset+=2*sx){
     for(let i=0;i<sx;i++)assert.equal(grouped[dest++],normal[row+offset+i]);
    }
   }
  }
 }
});

test('Вертикальная чётность · переставляются целые строки, включая двойные клетки и пустоту',()=>{
 for(const r of [1,2,5,6,15,30,181]){
  const side=2*r+1,part=positions(side)[1];
  for(const alignment of ['','left','right','diamond','up'])for(const horizontal of [false,true]){
   const w=4*r,source=Uint32Array.from({length:4*side*side},(_,i)=>i+1);
   const before=new Uint32Array(w*2*r),after=new Uint32Array(before.length);
   copy(source,before,part,side,2,2,null,alignment,horizontal);
   copy(source,after,part,side,2,2,null,alignment,horizontal,true);
   let j=0;
   for(const start of [0,1])for(let i=start;i<r;i+=2){
    assert.deepEqual(after.subarray(j,j+2*w),before.subarray(i*2*w,(i+1)*2*w));
    j+=2*w;
   }
  }
 }
});

test('Начало чётности · нечётный блок остаётся длиннее в обоих порядках',()=>{
 for(const n of [1,2,3,4,5,30,41,181,256,1025])for(const order of [1,2]){
  const indices=Array.from({length:n},(_,i)=>i);
  const even=indices.filter(i=>(i+1)%2===0),odd=indices.filter(i=>(i+1)%2===1);
  const expected=order===2?even.concat(odd):odd.concat(even);
  assert.deepEqual(indices.map(i=>originalIndex(i,n,order)),expected);
  assert.deepEqual(expected.map(i=>groupedIndex(i,n,order)),indices);
 }
});

test('Старт по осям · девять вариантов, в том числе без группировки, сохраняют все подячейки',()=>{
 const r=7,side=2*r+1,w=2*r;
 const source=Uint32Array.from({length:side*side*4},(_,i)=>i+1);
 const indices=(size,order)=>{
  const all=Array.from({length:size},(_,x)=>x);
  if(!order)return all;
  const starts=order===1?[0,1]:[1,0];
  return starts.flatMap(n=>all.filter(i=>i%2===n));
 };
 for(const align of ['','left','right','diamond','up'])for(const part of positions(side)){
  const normal=new Uint32Array(w*r*4),out=new Uint32Array(normal.length);
  copy(source,normal,part,side,2,2,null,align);
  for(const cols of [0,1,2])for(const rows of [0,1,2]){
   copy(source,out,part,side,2,2,null,align,cols,rows);
   let k=0;
   for(const y of indices(r,rows))for(const dy of [0,1]){
    for(const x of indices(w,cols))for(const dx of [0,1]){
     assert.equal(out[k++],normal[((2*y+dy)*w+x)*2+dx]);
    }
   }
   assert.equal(k,out.length);
  }
 }
});

test('Через кадр · каждый новый кадр меняет порядок даже на чётном шаге, прошлые кадры стабильны',()=>{
 const log=trail(),order=(base,j)=>orderAt(base,log.steps.length-1-j);
 log.record('scene',64,100,16);
 assert.deepEqual(log.frames,[64,48,32,16,0]);
 for(const step of [80,96,12,96,25,41]){
  const before=log.frames.map((_,j)=>order(1,j));
  log.record('scene',step,100,16);
  assert.deepEqual(log.frames.slice(1).map((_,j)=>order(1,j+1)),before);
  assert.notEqual(order(1,0),order(1,1));
  assert.equal(order(2,0),order(1,1));
  assert.equal(order(0,0),0);
  const length=log.steps.length;
  log.record('scene',step,100,16);
  assert.equal(log.steps.length,length);
 }
 log.clear();log.record('scene',0,100,16);
 assert.equal(order(1,0),1);assert.equal(order(2,0),2);
});

test('Вверх · первая занятая клетка каждого столбца приходит в нулевую строку',()=>{
 for(const r of [1,2,5,30,181])for(const last of [0,1,7,128]){
  for(let x=0;x<2*r+last;x++){
   let first=0;
   while(x<r-1-first||x>r+first+last)first++;
   assert.equal(columnLift(r,x,last,'up'),first);
  }
 }
});

test('Обмен · одинаковые номера у соседей, пересечения один раз, непарный кадр цел',()=>{
 for(const n of [1,2,5,6])for(const cols of [0,1,2])for(const rows of [0,1,2]){
  const source=Array.from({length:n},(_,i)=>Array.from({length:35},(_,k)=>35*i+k));
  const swap=grid=>grid.map((frame,j)=>frame.map((value,k)=>{
   const x=k%7,y=Math.floor(k/7);
   return exchangeCell(x,y,cols,rows)&&grid[j^1]?grid[j^1][k]:value;
  }));
  const result=swap(source);
  for(let j=0;j<n;j++)for(let k=0;k<35;k++){
   const x=1+k%7,y=1+Math.floor(k/7),peer=j%2?j-1:j+1;
   const move=peer<n&&((cols&&x%2===cols%2)||(rows&&y%2===rows%2));
   assert.equal(result[j][k],source[move?peer:j][k]);
  }
  assert.deepEqual(swap(result),source);
 }
});

const edges=require('../spiral-edges.js');
test('Серп · дробные наклоны двигают целые клетки и выпрямляют выбранную границу',()=>{
 assert.deepEqual(Array.from({length:6},(_,y)=>edges.offset(2,y,6)),[0,0,1,1,2,2]);
 assert.deepEqual(Array.from({length:5},(_,y)=>edges.offset(10,y,5)),[0,2,5,7,10]);
 assert.equal(edges.extension(10,128),317);
 for(const r of [1,2,30,128,181])for(const k of [0,1,2,4,6,8,10,12,14,16,18,20,22,24,26,28,30]){
  const extra=edges.extension(k,r);
  for(let y=0;y<r;y++){
   const x=extra-Math.floor(y*k/4);
   assert.equal(x+edges.offset(k,y,r),extra);
   assert.equal(edges.offset(-k,y,r),x);
  }
 }
});

test('Серп · после выравнивания и группировки каждый ряд сохраняется до последней клетки',()=>{
 const r=17,side=2*r+1,part=positions(side)[1];
 for(const [sx,sy] of [[1,1],[2,1],[2,2]]){
  const source=Uint32Array.from({length:side*side*sx*sy},(_,i)=>i+1);
  for(const align of ['','left','right','up','diamond'])for(const parity of [0,1,2]){
   const w=2*r*sx,prev=new Uint32Array(w*r*sy),args=[part,side,sx,sy,null,align,parity,2];
   copy(source,prev,...args);
   for(const level of [2,-2,10,-10,20]){
    const width=w+Math.floor((r-1)*Math.abs(level)/4)*sx;
    const next=new Uint32Array(width*r*sy),expected=new Uint32Array(next.length);
    copy(source,next,...args,level);
    for(let i=0;i<r*sy;i++){
     const step=Math.floor(Math.floor(i/sy)*Math.abs(level)/4)*sx;
     expected.set(prev.subarray(i*w,(i+1)*w),i*width+(level<0?width-w-step:step));
    }
    assert.deepEqual(next,expected);
   }
  }
 }
});

test('Серп · обе кнопки проходят через ноль и меняют знак',()=>{
 const values=[-6,-4,-2,-1,0,1,2,4,6];
 for(let i=1;i<values.length;i++){
  assert.equal(edges.neighbour(values[i-1],1),values[i]);
  assert.equal(edges.neighbour(values[i],-1),values[i-1]);
 }
 assert.deepEqual(values.map(edges.label),['−1½','−1','−½','−¼','0','¼','½','1','1½']);
});

test('Серп · уровни после 7½, переходы между страницами в обе стороны',()=>{
 for(const sign of [1,-1]){
  let n=0;
  for(const next of [1,2,...Array.from({length:80},(_,i)=>4+i*2)]){
   const value=edges.neighbour(n,sign);
   assert.equal(value,next*sign);
   assert.ok(edges.validLevel(value));
   assert.equal(edges.pageStart(value),Math.floor(next/32)*32);
   assert.equal(edges.neighbour(value,-sign),n);
   n=value;
  }
 }
 assert.deepEqual([32,34,36,40,64].map(edges.label),['8','8½','9','10','16']);
 for(const n of [NaN,Infinity,3,-9,1.2,Number.MAX_SAFE_INTEGER+1])assert.equal(edges.validLevel(n),false);
});

test('Серп · уровни отдельных треугольников и выбор момента дробного шага',()=>{
 assert.equal(edges.key(2,3,{id:'anti'}),'2-anti-3');
 assert.notEqual(edges.key(3,0,{id:'anti'}),edges.key(3,0,{id:'diag'}));
 assert.deepEqual([6,10,14,22].map(edges.label),['1½','2½','3½','5½']);
 assert.equal(edges.neighbour(20,1),22);
 assert.equal(edges.neighbour(-18,-1),-20);
 assert.equal(edges.neighbour(30,1),32);
 assert.equal(edges.neighbour(0,-1),-1);
 for(const k of [1,2,6,10,14,18,22,26,30,32,34,40,66]){
  for(const early of [true,false]){
   const rounding=early?Math.ceil:Math.floor;
   const w=rounding(127*k/4);
   assert.equal(edges.extension(k,128,early),w);
   for(let y=0;y<128;y++){
    const x=rounding(y*k/4);
    assert.equal(edges.offset(k,y,128,early),x);
    assert.equal(edges.offset(-k,y,128,early),w-x);
   }
  }
 }
});

test('Серп · сдвиг на строку раньше сохраняет всю полосу после группировки',()=>{
 const side=17,r=8,part=positions(side)[3];
 const source=Uint32Array.from({length:side*side},(_,i)=>i+1);
 const args=[part,side,1,1,null,'',1,2];
 const original=new Uint32Array(2*r*r);
 copy(source,original,...args);
 for(const level of [6,10,14,22]){
  const w=2*r+Math.ceil(level*(r-1)/4),dest=new Uint32Array(w*r);
  copy(source,dest,...args,level,undefined,true);
  for(let y=0;y<r;y++){
   const x=y*w+Math.ceil(level*y/4);
   assert.deepEqual(dest.slice(x,x+2*r),original.slice(2*r*y,2*r*(y+1)));
  }
 }
});

test('Серп · вторая точка переходит в столбец первой с учётом прежнего наклона',()=>{
 for(const [y,z] of [[0,127],[23,94],[115,8]])for(const level of [0,4,-10,22]){
  for(const early of [false,true])for(const x of [61,345,841]){
   const a={x:345,y,shift:edges.offset(level,y,128,early)};
   const b={x,y:z,shift:edges.offset(level,z,128,early)};
   const line=edges.through(a,b);
   assert.equal(edges.atLine(line,y),a.shift);
   assert.equal(b.x-b.shift+edges.atLine(line,z),a.x);
   const [min,max]=edges.lineRange(line,128);
   const padding=Math.max(0,-min);
   for(let i=0;i<128;i++){
    const shift=edges.offset({...line,padding},i,128);
    assert.ok(shift>=0&&shift<=padding+max);
   }
   assert.deepEqual(edges.parseLine([line.dx,line.dy,line.y,line.base].map(String)),line);
  }
 }
 assert.equal(edges.through({y:3},{y:3}),null);
 for(const bad of [['2','0','8','1'],['4','5','x','1'],['2','3','-1','3'],['0','3','4'],['1','','3','0']])
  assert.equal(edges.parseLine(bad),null);
});

test('Серп · ручная линия сохраняет соседний ряд и целые биты при расширении влево',()=>{
 const side=17,r=8,part=positions(side)[2],w=2*r;
 const source=Uint32Array.from({length:side*side},(_,i)=>i+1);
 const args=[part,side,1,1,null,'',1,2],orig=new Uint32Array(w*r);
 copy(source,orig,...args);
 const model=edges.through({x:4,y:1,shift:0},{x:9,y:6,shift:0});
 const padding=6,extra=10;
 for(const level of [{...model,padding},{preset:2,padding}]){
  const dest=new Uint32Array((w+extra)*r);
  copy(source,dest,...args,level,extra);
  for(let i=0;i<r;i++){
   const x=(w+extra)*i+padding+(level.preset?Math.floor(i/2):1-i);
   assert.deepEqual(dest.slice(x,x+w),orig.slice(i*w,i*w+w));
  }
 }
});

test('Серп · точки зафиксированы на первой и последней строках при любом прежнем сдвиге',()=>{
 assert.equal(edges.endLine(20,15,1,0),null);
 for(const height of [2,17,128,181])for(const level of [0,2,-10,14,{dx:31,dy:17,y:3,base:8,padding:11}]){
  const last=height-1,padding=typeof level==='object'?level.padding:0;
  for(const [a,b] of [[22,81],[57,9],[43,43]])for(const early of [false,true]){
   const line=edges.endLine(a,b,height,level,early,padding);
   assert.equal(line.y,0);assert.equal(line.dy,last);
   const x0=a-edges.offset(level,0,height,early)+padding;
   const x1=b-edges.offset(level,last,height,early)+padding;
   assert.equal(x0+edges.atLine(line,0),a);
   assert.equal(x1+edges.atLine(line,last),a);
  }
 }
});

test('Серп · подстройка нижней точки на одну клетку не меняет верхнюю',()=>{
 const before=edges.endLine(1541,1350,128,4);
 const after=edges.endLine(1541,1351,128,4);
 assert.equal(before.dx,318);
 assert.equal(after.dx,317);
 assert.equal(edges.atLine(before,0),edges.atLine(after,0));
 assert.equal(edges.atLine(before,127)-edges.atLine(after,127),1);
 for(let y=0;y<128;y++)assert.equal(edges.atLine(before,y),Math.ceil(y*2.5));
});

const {transform,encodeTransform,decodeTransform}=require('../spiral-triangles.js');
test('История · локальные наклоны и чётность меняются независимо и возвращаются из ссылки',()=>{
 const common={alignment:'right',firstX:1,firstY:0,alternate:false};
 const a=transform(transform(common,'up'),'row-even');
 const b=transform(transform(common,'diamond'),'alternate');
 assert.equal(encodeTransform(common),'2100');
 assert.equal(encodeTransform(a),'3120');
 assert.equal(encodeTransform(b),'4101');
 assert.equal(encodeTransform(transform(a,'swap')),'3210');
 assert.equal(encodeTransform(transform(a,'up')),'0120');
 for(const v of [common,a,b])assert.deepEqual(decodeTransform(encodeTransform(v)),v);
 for(const s of ['','9000','4358','101','abcd'])assert.equal(decodeTransform(s),null);
});

test('История · общая команда меняет только соответствующую настройку каждого ряда',()=>{
 const common=decodeTransform('0100'),row=decodeTransform('4211');
 const right=transform(common,'right'),even=transform(common,'even');
 assert.equal(encodeTransform(transform(row,'right',right)),'2211');
 assert.equal(encodeTransform(transform(row,'even',even)),'4211');
 const x=transform(common,'parity');
 assert.equal(encodeTransform(transform(row,'parity',x)),'4011');
 assert.equal(encodeTransform(transform(transform(row,'parity',x),'row-parity')),'4000');
 assert.equal(encodeTransform(transform(x,'alternate')),'0111');
});

test('Поле · удаление по чётности и срезы без потери закрашенных нулей',()=>{
 const {selectAxis,compact,crop}=require('../spiral-tape.js');
 const bits=new Uint8Array([0,0,0,0,0, 4,0,5,0,4, 0,0,0,0,0]);
 const {pixels,first,last}=compact(bits,5,3,1,selectAxis(5,'even'),selectAxis(3,''));
 assert.deepEqual([...pixels],[0,0,0,4,5,4,0,0,0]);
 assert.deepEqual([first,last],[1,1]);
 assert.deepEqual(selectAxis(5,'odd'),{first:1,step:2,count:2});
 assert.deepEqual(crop(127,1,1),{top:1,bottom:1,height:125});
 assert.equal(crop(7,12,2).height,1);
});
test('Аниматрица · XOR отдельных битов A+B без подстановки нулей в пустоты',()=>{
 const {difference}=require('../spiral-tape.js');
 for(const a of [0,4,5,8,10,12,13,14,15])for(const b of [0,4,5,8,10,12,13,14,15]){
  let expected=-1;
  for(const bit of [1,2]){
   if(!(a&b&(4*bit)))continue;
   if(expected<0)expected=0;
   if((a&bit)!==(b&bit))expected+=bit;
  }
  assert.equal(difference(a,b),expected);
 }
});
test('Лента · дробная скорость, обороты и точный разворот маятника',()=>{
 const {advance,swing}=require('../tape-motion.js');
 assert.equal(advance(0,2000,7.25,-1,10),5.5);
 assert.equal(advance(1,2000,7.25,1,10),5.5);
 assert.deepEqual(swing(0,3,1,-2,3),[3,-1]);
 assert.deepEqual(swing(0,2,-1,-2,3),[-2,1]);
 assert.deepEqual(swing(0,104.5,1,-2,3),[1.5,-1]);
 assert.deepEqual(swing(1.5,3.5,-1,-2,3),[-2,1]);
});

test('Поле лент · вписывание, стартовый масштаб и подпись используют степени двойки',()=>{
 const {snapPitch,fitPitch,scaleText}=require('../spiral-tape.js');
 assert.deepEqual([.125,.25,.5,1,2,4,8].map(scaleText),['1/8×','¼×','½×','1×','2×','4×','8×']);
 assert.deepEqual([.362,.999,1,1.9,3,7.9,96,128,190].map(snapPitch),[.25,.5,1,1,2,4,64,128,128]);
 const stack=[127,128,127,128].map(height=>({height}));
 assert.equal(fitPitch(1792,700,4951,stack,3),.25);
 assert.equal(fitPitch(2600,800,4951,stack,3),.5);
 assert.equal(fitPitch(2600,765,4951,stack,3),.25);
 for(const w of [360,1024,1920,3840])for(const h of [240,600,1080])for(const count of [1,2,3]){
  const u=fitPitch(w,h,4951,stack,count);
  assert.ok(Number.isInteger(Math.log2(u)));
  assert.ok(u*4951<=w);
  assert.ok(count*stack.reduce((s,r)=>s+Math.max(1,Math.round(r.height*u)),0)<=h);
 }
});

test('Лента · у каждой строки собственный период без пустых краёв и потери нулей',()=>{
 const {cyclicColumn}=require('../spiral-tape.js');
 const values=[null,null,0,0,1,0,1,null];
 const shifted=d=>values.slice(2,7).map((_,i)=>values[cyclicColumn(i+2,2,7,d)]);
 assert.deepEqual(shifted(1),[1,0,0,1,0]);
 assert.deepEqual(shifted(-1),[0,1,0,1,0]);
 assert.deepEqual(shifted(8),shifted(3));
 for(const n of [1,3,127,2048,4095,4159])for(const d of [-8753,-1,0,1,2057,4159]){
  const seq=Array.from({length:n},(_,i)=>cyclicColumn(i+3,3,n+3,d));
  assert.equal(new Set(seq).size,n);
  assert.ok(seq.every((x,i)=>x>=3&&x<n+3&&cyclicColumn(x,3,n+3,-d)===i+3));
 }
});

test('Совместить · отражения примыкают по столбцам, нули и внутренние пустоты сохраняются',()=>{
 const {joinCopies,originalRow}=require('../tape-motion.js');
 const blank=0,zero=0xff405561,one=0xff123456;
 for(const f of [1,2])for(const count of [2,3]){
  const w=5,h=7,n=w*h*count*f*f,bits=new Uint32Array(n),map=new Int32Array(3*w*count);
  const pos=(x,y)=>(y*w*f+x)*f;
  for(let b=0;b<count;b++)for(let x=0;x<w-1;x++){
   const a=(b+x)%3,end=h-1-((2*b+x)%3);
   for(let y=a;y<=end;y++){
    if(y===a+1&&y<end)continue;
    bits[pos(x,b*h+y)+(f===2&&y===a?2*w+1:0)]=y===a?zero:one;
   }
  }
  const src=bits.slice();
  joinCopies(bits,w,h,count,f,map);
  for(let x=0;x<w;x++){
   const seen=[];
   for(let y=0;y<h*count;y++){
    const sy=originalRow(map,count,x,y);
    if(sy>=0)seen.push(sy);
    for(let i=0;i<f;i++)for(let j=0;j<f;j++){
     const k=i*w*f+j;
     assert.equal(bits[pos(x,y)+k],sy<0?blank:src[pos(x,sy)+k]);
    }
   }
   const expected=[];
   if(x!==w-1)for(let b=0;b<count;b++){
    for(let y=(b+x)%3;y<h-((2*b+x)%3);y++)expected.push(b*h+y);
   }
   assert.deepEqual(seen,expected);
   if(x!==w-1&&count===2){
    assert.equal(originalRow(map,count,x,h-1),h-1-x%3);
    assert.equal(originalRow(map,count,x,h),h+(1+x)%3);
   }
  }
 }
});
