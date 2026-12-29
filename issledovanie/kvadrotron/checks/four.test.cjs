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
