'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const A=require('../four-assembly.js');
const S=require('../four-signs.js');
const R=require('../four-rectangle.js');
const four=vm.runInNewContext(fs.readFileSync(require.resolve('../four.js'),'utf8')+'\nkvFour',
 {MAYATNIK:require('../../../mayatnik/mayatnik-core.js')});

function sample(k){
 const state=four.decode('xor'+k),pend=four.pendulum(state.rows,767);
 assert.equal(state.k,k);assert.equal(state.turn,false);
 const frames=state.layers.map(l=>({...l,f:pend(l.n)}));
 return four.combine(frames,state.pivot,8,false,state.xor);
}

test('Знаки · цифра 2 на последовательных кадрах XOR 4',()=>{
 const state=four.decode('xor196'),pend=four.pendulum(state.rows,767);
 assert.equal(state.turn,true);
 const two=S.bank.find(p=>p.group==='Цифры'&&p.name==='2');
 for(const [step,count] of [10,8,4,12,14].entries()){
  const frames=state.layers.map(l=>({...l,f:pend(l.n+step)}));
  const model=four.combine(frames,state.pivot,8,false,state.xor);
  const [{hits}]=S.scan(S.plane(model),[two]);
  assert.equal(hits.length,count,'Кадр '+(state.k+step));
  if(!step)assert.equal(hits[0],(model.radius-176)*model.w+model.radius-89);
 }
});

// Reverse every occupied destination, independently of the forward map.
// Check both four-bit masks, the original index and uniqueness, including zeroes.
function verify(f,mode,order,mask,axisRight){
 const {model:{w,radius:R,ink,mask:ones},auto:h,tips}=f;
 const {boards,totals}=A.assemble(f,h,mode,order,mask,axisRight);
 const restored=new Int16Array(4*h*h).fill(-1);
 for(const b of boards)for(let j=0;j<b.map.length;j++){
  const i=b.map[j];
  if(i<0)continue;
  const x=j%b.w,y=Math.floor(j/b.w);
  let q,r,t;
  if(mode==='whole'){
   r=Math.max(h-1-x,x-h,h-1-y,y-h);
   const lo=h-1-r,hi=h+r;
   const part=y===lo&&x<hi?0:x===hi&&y<hi?1:y===hi&&x>lo?2:3;
   q=order[part];t=[x-h+1,y-h+1,h-x,h-y][part];
  }else if(mode==='pairs'){
   q=b.parts[Number(y>=h)];
   r=Math.min(y,2*h-1-y);t=y<h?h-1-x:x-h+1;
  }else{
   q=b.parts[0];r=h-1-y;
   t=x-h+(x<h?1:-1);
   if(!t)assert.equal(x>h,axisRight);
  }
  if(mask&(1<<q))t=-t;
  const d=tips[q]+r,col=[t,d,-t,-d][q],row=[-d,t,d,-t][q];
  assert.equal(i,(R+row)*w+R+col);
  const key=q*h*h+r*r+r+t;
  assert.equal(restored[key],-1);
  restored[key]=(ink[i]<<4)|ones[i];
 }
 assert.equal(restored.includes(-1),false);
 for(let q=0;q<4;q++)for(let r=0;r<h;r++)for(let t=-r;t<=r;t++){
  const i=f.index(q,r,t);
  assert.equal(restored[q*h*h+r*r+r+t],(ink[i]<<4)|ones[i]);
 }
 return totals;
}

for(const k of [85,107]){
 const model=sample(k),f=A.locate(model),h=f.auto;
 test('Кадр '+k+' · вершины, стыки и обратная сборка всех 464 вариантов',()=>{
  assert.equal(h,k===85?43:54);
  assert.deepEqual(f.tips,k===85?[47,45,47,45]:[25,24,25,24]);
  const totals=k===85?[0,4002,3394]:[0,5806,5858];
  const pair=A.assemble(f,h,'pairs',A.pairs[0],12);
  for(const b of pair.boards){
   assert.deepEqual(b.seam,{total:2*h-1,diff:0,empty:0});
   assert.deepEqual(b.inside,{total:h*h,diff:0,empty:0});
  }
  const best=A.best(f,h,'whole',A.orders[0]);
  assert.equal(best,k===85?5:0);
  const whole=A.assemble(f,h,'whole',A.orders[0],best);
  assert.deepEqual(whole.boards[0].seam,{total:h*4,diff:0,empty:0});
  const split=A.assemble(f,h,'split',A.orders[0],0);
  assert.deepEqual(split.boards.map(b=>b.inside.diff),k===85?[478,462,478,462]:[572,656,572,656]);
  assert.equal(A.pairs.length,3);assert.equal(new Set(A.orders.map(o=>o.join(''))).size,24);
  for(let m=0;m<16;m++){
   for(const p of A.pairs)assert.deepEqual(verify(f,'pairs',p,m),totals);
   for(const p of A.orders)assert.deepEqual(verify(f,'whole',p,m),totals);
   for(const axis of [false,true])assert.deepEqual(verify(f,'split',A.orders[0],m,axis),totals);
  }
 });
 test('Кадр '+k+' · проверка каждого найденного знака по строкам поля',()=>{
  const field=S.plane(model),{w}=field;
  const rows=S.capture(field,0,0,w,w);
  const hits=S.scan(field,S.bank);
  const byPattern=new Map(hits.map(p=>[p.rows.join(''),p.hits]));
  for(const p of S.bank){
   const found=[];
   for(let y=0;y<=w-5;y++){
    const line=rows[y];
    for(let x=line.indexOf(p.rows[0]);x!==-1;x=line.indexOf(p.rows[0],x+1)){
     if(p.rows.every((r,i)=>rows[y+i].slice(x,x+r.length)===r))found.push(y*w+x);
    }
   }
   assert.deepEqual(byPattern.get(p.rows.join(''))||[],found,p.name);
  }
  const digits=S.scan(field,S.bank.filter(p=>p.group==='Цифры'));
  assert.equal(digits.reduce((sum,p)=>sum+p.hits.length,0),k===85?61:80);
  const pattern={name:'Фрагмент',rows:S.capture(field,model.radius-6,model.radius-f.tips[0]-13,12,13)};
  const custom=S.custom(field,pattern);
  assert.ok(custom[0].hits.includes((model.radius-f.tips[0]-13)*w+model.radius-6));
 });
}
test('Разные цвета для каждого вхождения, включая повторяющиеся знаки',()=>{
 const tones=Array.from({length:100000},(_,j)=>S.tone(j));
 assert.equal(new Set(tones).size,tones.length);
 assert.ok(tones.every(c=>c>=0&&c<=0xffffff));
});
test('Пустая клетка, ноль, наложение и отсутствие вершин',()=>{
 const field={bits:Int8Array.from([-1,0,0,0,0,0,0,0,0]),w:3};
 assert.deepEqual(S.custom(field,{rows:['00']})[0].hits,[1,3,4,6,7]);
 assert.deepEqual(S.custom(field,{rows:['.0']})[0].hits,[0]);
 const m={radius:1,w:3,ink:new Uint8Array(9),mask:new Uint8Array(9),channels:15,values:[0,1,1,2]};
 assert.equal(A.locate(m).auto,0);m.ink[0]=3;m.mask[0]=3;
 assert.equal(S.plane(m).bits[0],1);m.channels=4;
 assert.equal(S.plane(m).bits[0],-1);
});

// The enclosure tool must work on the current binary projection before
// palette selection. A hole in the support is different from a zero.
const areas=vm.runInNewContext(fs.readFileSync(require.resolve('../spiral-enclosures.js'),'utf8')+'\nSpiralEnclosures');
const areaGrid=rows=>({width:rows[0].length,height:rows.length,values:Int8Array.from(rows.join(''),c=>c==='.'?-1:+c)});
test('Окружения · один внешний угол, пустоты, граница и точный размер',()=>{
 const rows=['11111','10111','11011','11111','11111'];
 const grid=areaGrid(rows),exact=areas.scan(grid,1,1,1,true);
 assert.equal(exact.regions.length,2);
 assert.equal(exact.cuts[6],8);assert.equal(exact.cuts[12],1);
 const marks=[],ctx={save(){},restore(){},fillRect(){},strokeRect(){},beginPath(){},moveTo(x,y){marks.push([x,y])},lineTo(){},closePath(){},fill(){}};
 const tile={ctx,u:10,x:0,y:0,W:50,H:50};
 areas.paint(tile,exact);
 assert.deepEqual(marks,[[20,20],[20,20]]);
 marks.length=0;
 areas.paint(tile,areas.scan(areaGrid(['11111','11101','11011','11111','11111']),1,1,1,true));
 assert.deepEqual(marks,[[30,20],[30,20]]);
 assert.equal(areas.scan(grid,1,0).regions.length,0);
 assert.equal(areas.scan(grid,1,2,0,true).regions.length,0);
 assert.equal(areas.scan(grid,1,1,2).regions.length,0);
 assert.equal(areas.scan(grid,2,99).regions.length,0);
 assert.equal(areas.scan(areaGrid(['.1111',...rows.slice(1)]),1,1).regions.length,1);
 assert.equal(areas.scan(areaGrid(['111','101','111']),1,0).totals[0].full,1);
 assert.equal(areas.scan(areaGrid(['000','010','000']),2,0).totals[1].full,1);
});
test('Окружения · несмежные прорехи, диапазон, все и одновременный фильтр клеток',()=>{
 const {bits,w}=S.plane(sample(100)),grid={values:bits,width:w,height:w};
 for(const size of [0,1,2]){
  const counts=[0,1,2,3,4].map(n=>areas.scan(grid,3,n,size,true).regions.length);
  assert.ok(counts[1]>0&&counts[2]>0);
  const count=list=>areas.scan(grid,3,list,size).regions.length;
  assert.equal(count([[0,0],[2,4]]),counts[0]+counts[2]+counts[3]+counts[4]);
  assert.equal(count([[1,2]]),counts[1]+counts[2]);
  assert.equal(count([[0,0]]),counts[0]);
  assert.equal(count([]),areas.scan(grid,3,1568771,size).regions.length);
 }
});
const boundary=vm.runInNewContext(fs.readFileSync(require.resolve('../four-enclosures.js'),'utf8')+'\nfourEnclosureBoundary');
test('Граница · внешний участок, внутренний остров, угловая прореха и пустота',()=>{
 const check=(rows,bit,limit=0)=>{
  const g=areaGrid(rows),r=areas.scan(g,1<<bit,limit);
  return boundary({bits:g.values,w:g.width},r,0);
 };
 const ring=check(['11111','10001','10101','10001','11111'],0);
 assert.deepEqual([ring.parts,ring.cells,ring.size,ring.others,ring.ink[12],ring.open],[1,16,8,0,0,true]);
 const split=check(['010','101','010'],0,4);
 assert.deepEqual([split.parts,split.cells,split.size],[4,4,1]);
 const voids=check(['.....','.111.','.101.','.111.','.....'],0);
 assert.deepEqual([voids.open,voids.cells],[true,8]);
});
test('Граница · на кадре 100 проверяем каждую клетку окружающего участка независимо',()=>{
 const field=S.plane(sample(100)),{bits,w}=field;
 const a=areas.scan({values:bits,width:w,height:w},3,0,0,true);
 assert.deepEqual(Array.from(a.totals,t=>[t.full,t.cells]),[[742,1218],[816,1346]]);
 for(const [index,cells,others,otherCells] of [[17,259,2,3],[2,81006,51,161]]){
  const b=boundary(field,a,index),sel=a.regions[index];
  assert.deepEqual([b.cells,b.others,b.otherCells,b.parts],[cells,others,otherCells,1]);
  const cluster=new Set([a.points[sel.start]+w]);
  for(const i of cluster)for(const q of [i-w,i+w,i-1,i+1]){
   if(bits[q]===1-b.bit&&Math.abs(q%w-i%w)<=1)cluster.add(q);
  }
  assert.equal(cluster.size,cells);
  for(const i of cluster)assert.ok(b.ink[i]===1||b.ink[i]===2);
  assert.equal(b.ink.filter(v=>v===3).length,otherCells);
  assert.equal(b.ink.filter(v=>v===4).length,sel.end-sel.start);
 }
});
test('Окружения · кадр 123, только находки без прорех',()=>{
 const {bits,w}=S.plane(sample(123));
 const a=areas.scan({values:bits,width:w,height:w},3,0,0,true);
 assert.deepEqual(Array.from(a.totals,t=>[t.full,t.cells]),[[850,1300],[756,1278]]);
 const unique=new Set(a.points);
 assert.equal(unique.size,2578);
 for(const {bit,start,end} of a.regions)for(let j=start;j<end;j++){
  const i=a.points[j];
  assert.equal(bits[i],bit);
  for(const dy of [-w,0,w])for(const dx of [-1,0,1]){
   const q=i+dy+dx;
   if(!unique.has(q))assert.equal(bits[q],1-bit);
  }
 }
});
test('Окружения · кадр 85, все четыре слоя, по три прорехи',()=>{
 const {bits,w}=S.plane(sample(85));
 const a=areas.scan({values:bits,width:w,height:w},3,3,0,true);
 assert.deepEqual(Array.from(a.totals,t=>[t.full,t.corner,t.cells]),[[0,4048,11624],[0,4028,11718]]);
 // Independently enumerate the outside boundary of each returned component.
 const used=new Set();
 for(const {bit,start,end} of a.regions){
  const component=new Set(a.points.slice(start,end)),outside=new Set();
  for(const i of component){
   assert.equal(bits[i],bit);assert.ok(!used.has(i));used.add(i);
   for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
    const j=i+y*w+x;
    if(component.has(j))continue;
    assert.ok(bits[j]>=0);
    if(bits[j]===bit){assert.ok(x&&y);outside.add(j)}
   }
  }
  assert.equal(outside.size,3);
 }
 assert.equal(used.size,11624+11718);
});

// An independent reconstruction in global coordinates. The two opposite
// directions have the same lengths on these two frames only.
for(const [k,rx,ry,heights,totals] of [
 [9,129,129,[6,8,6,8],[0,1420,2892]],
 [65,99,98,[26,34,26,34],[0,3012,3814]]
]){
 test('Периметр +4 · кадр '+k+' · полные стороны, отражения и все стыки',()=>{
  const state=four.decode('side'+k),pend=four.pendulum(state.rows,767);
  assert.equal(state.xor,0);
  const layers=state.layers.map(l=>({...l,f:pend(l.n)}));
  const field=A.locate(four.combine(layers,state.pivot,8,false,state.xor));
  const {model:{w},center,bit,rim}=field;
  assert.equal(field.auto,Math.min(...heights));
  assert.deepEqual(rim.map(s=>s.rows.length),heights);
  assert.deepEqual(rim.map(s=>s.edge),[ry,rx,ry,rx]);
  const expected=new Map();
  // Outside the rectangle, four complete bands without the corner squares.
  for(let y=-ry-3;y<=ry+3;y++)for(let x=-rx-3;x<=rx+3;x++){
   const i=center+y*w+x;
   const q=Math.abs(x)>Math.abs(y)?(x>0?1:3):(y>0?2:0);
   const t=[x,y,-x,-y][q],d=[-y,x,y,-x][q];
   if(Math.abs(x)>=rx||Math.abs(y)>=ry){
    if(Math.abs(x)<rx||Math.abs(y)<ry)expected.set(i,{q,t,d});
   }else if(d>=field.tips[q]&&Math.abs(t)<=d-field.tips[q]||bit(i)===1){
    expected.set(i,{q,t,d});
   }
  }
  assert.equal(expected.size,totals.reduce((a,b)=>a+b));
  for(const flips of Array.from({length:16},(_,i)=>i)){
   for(const parts of [null,...A.pairs]){
    const {boards,totals:got}=A.withSides(field,parts||A.orders[0],flips,!!parts);
    assert.deepEqual(got,totals);
    const used=new Set();
    for(const b of boards){
     const widths=b.parts.map(q=>2*(q%2?ry:rx)-1);
     assert.equal(b.w,Math.max(...widths));
     assert.equal(b.h,b.parts.reduce((sum,q)=>sum+4+heights[q],0));
     for(let p=0;p<b.map.length;p++){
      const i=b.map[p];
      if(i<0)continue;
      const c=expected.get(i);
      assert.ok(c&&!used.has(i),'каждая координата берётся ровно один раз');
      used.add(i);
      const {q,t,d}=c;
      assert.ok(b.parts.includes(q));
      const top=!!parts&&b.parts[0]===q,dir=(flips&(1<<q)?-1:1)*(top?-1:1);
      assert.equal(p%b.w,(b.w-1)/2+t*dir);
      const r=d-field.tips[q];
      assert.equal(Math.floor(p/b.w),top?r:b.h-1-r);
     }
    }
    assert.equal(used.size,expected.size);
   }
  }
 });
}
test('Периметр +4 · за последним рядом нет места для полных полос',()=>{
 const radius=7,w=15,ink=new Uint8Array(w*w).fill(1),mask=new Uint8Array(w*w);
 for(let y=-radius;y<=radius;y++)for(let x=-radius;x<=radius;x++){
  if(Math.max(Math.abs(x),Math.abs(y))===5||Math.abs(x)+Math.abs(y)===2&&x*y===0)
   mask[(y+radius)*w+x+radius]=1;
 }
 const field=A.locate({radius,w,ink,mask,channels:1,values:[0,1]});
 assert.equal(field.rim,null);
 assert.throws(()=>A.withSides(field,A.orders[0],0),RangeError);
});

test('Выделение по битам · углы включены, граница занимает один бит без повторов',()=>{
 for(const w of [1,2,3,8,257])for(const h of [1,2,3,4,21]){
  const r=R.box(w-5,h-10,-4,-9);
  assert.deepEqual(r,{x:-4,y:-9,width:w,height:h});
  const seen=new Uint8Array(w*h);
  for(const [x,y,width,height] of R.strips(r)){
   assert.ok(x>=r.x&&y>=r.y&&x+width<=r.x+w&&y+height<=r.y+h);
   for(let a=x;a<x+width;a++)for(let b=y;b<y+height;b++)seen[(b-r.y)*w+a-r.x]++;
  }
  for(let i=0;i<w*h;i++){
   const x=i%w,y=Math.floor(i/w);
   assert.equal(seen[i],Number(!x||!y||x===w-1||y===h-1));
  }
 }
});

test('Выделение по битам · пусто, 0, 1, скрытый цвет и выход за границу строки',()=>{
 const src={radius:1,w:3,channels:5,values:[0,1,1,0,1],ink:[1,1,2,4,1,0,0,0,1],mask:[0,1,2,4,0,0,0,0,1]};
 const r=R.box(-2,-1,2,0),data=new Uint8ClampedArray(40);
 R.raster(src,[0,0x64bfff],r,false,data);
 const blank=[0,0,0,0],zero=[0,0,0,255],one=[100,191,255,255];
 assert.deepEqual([...data],[blank,zero,one,blank,blank,blank,one,zero,blank,blank].flat());
 const hidden=new Uint8ClampedArray(40);
 R.raster(src,[null,0x64bfff],r,false,hidden);
 assert.deepEqual([...hidden],[blank,blank,one,blank,blank,blank,one,blank,blank,blank].flat());
});

test('Выделение по битам · прямоугольник остаётся на месте при смене радиуса и кадра',()=>{
 const r=R.box(-128,-132,128,-129),palette=[0x263644,0x64bfff,0xffcc66,0xff7694,0x84ffbd];
 for(const k of [9,65,85,107]){
  const state=four.decode((k<85?'side':'xor')+k);
  const pend=four.pendulum(state.rows,767);
  const model=four.combine(state.layers.map(l=>({...l,f:pend(l.n)})),state.pivot,8,false,state.xor);
  for(const edge of [false,true]){
   const data=new Uint8ClampedArray(r.width*r.height*4);
   R.raster(model,palette,r,edge,data);
   for(let y=0;y<r.height;y++)for(let x=0;x<r.width;x++){
    const i=(model.radius+r.y+y)*model.w+model.radius+r.x+x,p=(y*r.width+x)*4;
    const empty=!(model.ink[i]&model.channels)||(edge&&x>0&&x<r.width-1&&y>0&&y<r.height-1);
    assert.equal(data[p+3],empty?0:255);
    if(!empty)assert.equal((data[p]<<16)+(data[p+1]<<8)+data[p+2],palette[model.values[model.mask[i]]]);
   }
  }
 }
});

test('Сборка на поле · кадр 41, четыре треугольника по 110 рядов и две пары без потерь',()=>{
 const state=four.decode('side41'),pend=four.pendulum(state.rows,767);
 const model=four.combine(state.layers.map(l=>({...l,f:pend(l.n)})),state.pivot,8,false,state.xor);
 const field=A.locate(model);
 assert.deepEqual(field.tips,[97,91,97,91]);
 assert.equal(field.max,307);
 const {boards,totals}=A.assemble(field,110,'pairs',A.pairs[0],12);
 assert.deepEqual(totals,[0,13838,34562]);
 const seen=new Set();
 for(const board of boards){
  assert.deepEqual([board.w,board.h],[219,220]);
  assert.deepEqual(board.inside,{diff:0,empty:0,total:12100});
  for(const i of board.map)if(i>=0)seen.add(i);
 }
 assert.equal(seen.size,48400);
 for(let q=0;q<4;q++)for(let r=0;r<110;r++)for(let t=-r;t<=r;t++){
  assert.ok(seen.has(field.index(q,r,t)));
 }
});

test('Цвета · взаимная замена 1 и 2 сохраняет все остальные категории',()=>{
 const p=[0x010203,0x234567,0xfbf001,0xeb7788,0x1cb88a];
 const show=mask=>Array.from(four.countPalette(p,mask,-1,true));
 assert.deepEqual(show(0),p);
 assert.deepEqual(show(11),[null,p[1],p[2],null,p[4]]);
 assert.deepEqual(show(10),[null,p[2],p[2],null,p[4]]);
 assert.deepEqual(show(9),[null,p[1],p[1],null,p[4]]);
 assert.deepEqual(show(8),[null,null,null,null,p[4]]);
 assert.deepEqual(show(16),[p[0],null,null,null,null]);
 assert.deepEqual(Array.from(four.countPalette(p,10,-1,false)),[null,null,p[2],null,p[4]]);
});

test('Цвета · ручной остаток для любого выбора, включая настоящий чёрный и ноль',()=>{
 const p=[0,1,2,3,4];
 for(let m=0;m<=31;m++)for(let rest=0;rest<5;rest++){
  const colors=four.countPalette(p,m,rest,true);
  [16,1,2,4,8].forEach((flag,i)=>assert.equal(colors[i],!m||(m&flag)?i:rest));
 }
 const original=four.decode('side9');
 const link=props=>four.decode(JSON.stringify({...original,...props}));
 assert.equal(link({colorMask:31,rest:0,keepBg:false,link12:true}).rest,0);
 assert.equal(link({rest:5}),null);
 assert.equal(link({colorMask:32}),null);
 assert.equal(link({keepBg:'true'}),null);
 assert.equal(link({rest:1.5}),null);
});

test('Сборка · до появления выступа стена не считается вершиной',()=>{
 const pend=four.pendulum(384,767);
 for(const [k,heights,totals] of [
  [1,[0,0,0,0],[0,0,0]], [2,[0,0,0,0],[0,0,0]],
  [3,[0,2,0,2],[0,4,4]], [4,[3,2,3,2],[0,12,14]]
 ]){
  const model=four.combine([0,1,2,3].map(q=>({on:true,q,f:pend(k-q%2)})),383,8,false);
  const field=A.locate(model),sides=A.cuts(field,0);
  assert.deepEqual(sides.map(s=>s.rows.length),heights);
  const {boards,totals:counts}=A.assemble(field,0,'pairs',A.pairs[0],12);
  assert.deepEqual(counts,totals);
  assert.deepEqual(boards.map(b=>b.h),[heights[0]*2,heights[1]*2]);
  sides.forEach((s,q)=>assert.equal(!!A.opposite(field,s,q),heights[q]>0));
 }
});

for(const [k,starts,heights,totals,ends] of [
 [3,[128,126],[0,2],[0,4,4],[384,384]],
 [6,[125,124],[5,5],[0,14,86],[385,386]],
 [16,[119,120],[5,4],[0,32,54],[390,391]],
 [32,[100,99],[15,16],[0,524,438],[398,399]]
])test('Авто · кадр '+k+' · все ряды, зеркальная рамка и точная ось до полуклетки',()=>{
 const state=four.decode('side'+k),pend=four.pendulum(state.rows,767);
 const model=four.combine(state.layers.map(l=>({...l,f:pend(l.n)})),state.pivot,8,false,state.xor);
 const f=A.locate(model),sides=A.cuts(f,0),expected=new Set();
 const {w,radius}=model;
 const at=(q,d,t)=>{
  const [x,y]=[[t,-d],[d,t],[-t,d],[-d,-t]][q];
  return (radius+y)*w+radius+x;
 };
 sides.forEach((s,q)=>{
  const start=starts[q%2],n=heights[q%2],end=ends[q%2];
  assert.equal(s.start,start);
  assert.equal(s.edge,start+n);
  const mirror=A.opposite(f,s,q);
  if(!n){assert.equal(mirror,null);return}
  assert.equal(mirror.end,end);
  assert.equal(2*mirror.mid,start+end);
  const stats={total:0,empty:0,diff:0};
  for(let r=0;r<n;r++){
   const [l,u]=k===16&&q%2?[[-1,0],[-1,1],[-3,2],[-3,3]][r]:[-r,r];
   assert.ok(s.rows[r][0]===l&&s.rows[r][1]===u);
   assert.deepEqual(mirror.rows[n-r-1],s.rows[r]);
   assert.equal(mirror.start+n-1-r,end-r);
   for(let t=l;t<=u;t++){
    const i=at(q,start+r,t),j=at(q,end-r,t);
    expected.add(i);
    stats.total++;
    if(!model.ink[i]||!model.ink[j])stats.empty++;
    else if(Boolean(model.mask[i])!==Boolean(model.mask[j]))stats.diff++;
   }
  }
  assert.deepEqual(mirror.stats,stats);
 });
 for(const mode of ['pairs','whole','split']){
  for(const order of mode==='pairs'?A.pairs:[A.orders[0],A.orders[7]]){
   for(const flips of [0,5,12,15]){
    const result=A.assemble(f,0,mode,order,flips,!!(flips&1)),seen=new Set();
    assert.deepEqual(result.totals,totals);
    for(const board of result.boards)for(let j=0;j<board.map.length;j++){
     if(board.map[j]<0)continue;
     for(const i of board.overlaps?.get(j)??[board.map[j]]){
      assert.ok(!seen.has(i));seen.add(i);
     }
    }
    assert.deepEqual(seen,expected);
   }
  }
 }
 if(k===16){
  assert.equal(A.assemble(f,0,'whole',A.orders[0],0).boards[0].overlaps.size,4);
  assert.equal(A.assemble(f,3,'pairs',A.pairs[0],0).totals.reduce((a,b)=>a+b),36);
 }
});

test('Авто · нулевой ряд не расширяется до стенок, внешний 0 отличим от пустоты',()=>{
 const radius=12,w=25,c=radius*(w+1),ink=new Uint8Array(w*w).fill(1),mask=new Uint8Array(w*w);
 for(const step of [-w,1,w,-1]){
  const across=Math.abs(step)===1?w:1;
  mask[c+4*step]=1;
  for(const t of [-2,2])mask[c+6*step+t*across]=1;
  for(let t=-5;t<=5;t++)mask[c+7*step+t*across]=1;
 }
 ink[c-12*w]=0;
 const field=A.locate({radius,w,ink,mask,channels:1,values:[0,1]});
 const sides=A.cuts(field,0);
 for(const side of sides)assert.deepEqual(side.rows[1],[-1,1]);
 const mirror=A.opposite(field,sides[0],0);
 assert.equal(mirror.end,11);
 assert.equal(mirror.mid,7.5);
 assert.deepEqual(mirror.stats,{total:9,diff:3,empty:0});
});
