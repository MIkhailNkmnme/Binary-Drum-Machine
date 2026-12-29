'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const A=require('../four-assembly.js');
const S=require('../four-signs.js');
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
