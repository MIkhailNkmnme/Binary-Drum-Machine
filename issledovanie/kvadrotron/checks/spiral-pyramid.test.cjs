'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const phases=require('../spiral-abcd.js');
const {members,position,address,compare}=require('../spiral-pyramid.js');
test('ABCDEF · сверка слоёв по независимой сборке шести частей пирамиды',()=>{
 for(const h of [1,2,3,7,17,33]){
  const counts=compare(2*h-1,phases);
  let total=0,shared=0;
  for(let y=0;y<h;y++){
   const layer=new Map();
   for(const [name,dx,dz] of [['A',0,0],['B',0,0],['C',-1,0],['D',1,0],['E',0,-1],['F',0,1]]){
    const r=name==='A'?y:y-1;
    for(let z=-r;z<=r;z+=2)for(let x=-r;x<=r;x+=2){
     const p=address(2*h-1,x+dx,z+dz);layer.set(p,(layer.get(p)||'')+name);
    }
   }
   assert.equal(layer.size,(2*y+1)**2);
   for(const [p,s] of layer){
    const [x,,z]=position(2*h-1,p);
    assert.equal(members(x,y,z),s);total++;if(s.length>1)shared++;
   }
  }
  assert.equal(total,counts.total);assert.equal(shared,counts.shared);
 }
});
test('ABCDEF · проекция и обратная сборка оболочки, включая пустые места',()=>{
 for(const n of [1,3,5,33,65,257,363]){
  const input=Int8Array.from({length:n*n},(_,i)=>i%11?i%2:-1),out=new Int8Array(n*n).fill(-2);
  const seen=new Uint8Array(n*n);
  for(let p=0;p<n*n;p++){
   const [x,y,z]=position(n,p),q=address(n,x,z);
   assert.equal(members(x,y,z).length,1);
   assert.equal(members(x,y-1,z),'');
   assert.equal(q,p);seen[q]++;out[q]=input[p];
  }
  assert.deepEqual(input,out);assert.ok(seen.every(n=>n===1));
 }
});
test('ABCDEF · 33 × 33, точное сравнение общих адресов основания и поля',()=>{
 const {rows,sum,total,shared}=compare(33,phases);
 assert.deepEqual(rows,[[289,0,285,0,60,225],[272,240,270,240,45,225],[272,240,272,240,16,256],[256,0,252,0,56,196]]);
 assert.deepEqual(sum,[1089,480,1079,480,177,902]);assert.equal(total,6545);assert.equal(shared,2720);
});

const {stream,cut}=require('../spiral-pyramid.js');
const {squarePath}=require('../spiral-sources.js');
const {plan}=require('../spiral-layout.js');
const {map}=require('../spiral-axis.js');
const {offsets,geometry}=require('../pyramid-search.js');
function sample(count,axis,keep=false){
 const spec=plan(count,keep),side=spec.side;
 const slots=new Int32Array(side*side).fill(-1);
 squarePath(side).forEach((p,i)=>slots[p]=spec.visit(i));
 const bits=Array.from({length:count},(_,i)=>Number((i*i+3*i+5)%11<6)).join('');
 return {count,side,slots,bits,reflect:map(side,axis)};
}
test('Объём · каждый кубик совпадает с номером АктивПоиска 3D на каждой оболочке',()=>{
 for(const h of [1,2,3,8,17]){
  const n=2*h-1,r=h-1,points=[];
  for(let y=0;y<h;y++)for(let z=-y;z<=y;z++)for(let x=-y;x<=y;x++)
   points.push({x,y,z,members:members(x,y,z)});
  const g=geometry(h,points,squarePath);
  for(const axis of ['diag','anti','v','h']){
   const source=sample(n*n,axis);
   for(const step of [0,1,n*n-1]){
    const f=stream({...source,step,motion:'both'},offsets);
    for(const {x,y,z} of points){
     const p=address(n,x,z),depth=y-Math.max(Math.abs(x),Math.abs(z));
     const a=g.slots[y*n*n+p],b=g.slots[y*n*n+source.reflect(p)];
     assert.equal(f.start[depth]+source.slots[p],a);
     assert.equal(f.index(p,depth,false),(a+step)%(n*n));
     assert.equal(f.index(p,depth,true),(b+n*n-step)%(n*n));
     assert.equal(f.read(p,depth,1),+source.bits[(a+step)%(n*n)]);
     assert.equal(f.read(p,depth,2),+source.bits[(b+n*n-step)%(n*n)]);
    }
   }
  }
 }
});
test('Плеер · обе спирали, пары, XOR, неподвижная A, пустоты и повторные заходы',()=>{
 for(const count of [1,2,8,9,10,25,32,82])for(const keep of [false,true]){
  const s=sample(count,'anti',keep),n=s.side;
  const order=squarePath(n);
  for(const motion of ['mirror','both'])for(let step=0;step<count;step++){
   const f=stream({...s,step,motion},offsets);
   const a=new Int8Array(n*n).fill(-1),b=a.slice();
   for(let i=0;i<count;i++){
    const p=order[i%order.length];
    a[p]=+s.bits[(i+(motion==='both'?step:0))%count];
    b[s.reflect(p)]=+s.bits[(i+count-step)%count];
   }
   for(let p=0;p<n*n;p++){
    assert.equal(f.read(p,0,1),a[p]);
    assert.equal(f.read(p,0,2),b[p]);
    assert.equal(f.read(p,0,3),a[p]<0&&b[p]<0?-1:[a[p],b[p]].map(v=>v<0?'·':v).join(''));
    assert.equal(f.read(p,0,4),a[p]<0||b[p]<0?-1:a[p]^b[p]);
   }
  }
 }
});
test('Срез · все адреса доступны, скрытые ряды и шахматки не сдвигают соседей',()=>{
 const side=15,r=7,area=side*side,seen=new Set();
 const mask=new Uint8Array(area*(r+1));
 mask[6*area+112]=1;
 for(let level=0;level<=r;level++){
  const full=cut(side,level),restricted=cut(side,level,mask);
  const b=cut(side,level,null,(x,y,z)=>members(x,y,z)==='B');
  for(let p=0;p<area;p++){
   const [x,y,z]=position(side,p);
   assert.equal(full[p],Math.max(y,level));
   assert.equal(restricted[p],p===112&&level<=6?6:-1);
   let first=-1;
   for(let k=level;k<=r;k++)if(members(x,k,z)==='B'){first=k;break}
   assert.equal(b[p],first);
   seen.add(full[p]*area+p);
  }
 }
 assert.equal(seen.size,offsets(r+1));
});
