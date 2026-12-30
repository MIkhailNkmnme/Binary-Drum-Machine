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
