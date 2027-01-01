'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {build,state,size}=require('../center-shells.js');
const colors=[...'ABCDEF'];
const model=(params,opaque)=>build(state(params),colors,opaque);
test('Из центра · шаг 0, полные оболочки и размер 127³',()=>{
 for(let radius=0;radius<=9;radius++){
  const {cubes,count}=model({radius});
  assert.equal(count,(2*radius+1)**3);
  assert.equal(new Set(cubes.map(c=>[c.x,c.y,c.z].join())).size,count);
  for(const {x,y,z,shell} of cubes)assert.equal(Math.max(Math.abs(x),Math.abs(y),Math.abs(z)),shell);
 }
 const full=model({radius:63},true);
 assert.equal(full.count,127**3);
 assert.equal(full.cubes.length,size(63));
 assert.deepEqual([1,3,63].map(mask=>model({radius:1,mask}).count),[9,15,27]);
});
test('Из центра · сравнение всех наборов A–F с шестью направлениями пирамиды',()=>{
 const radius=3;
 for(let mask=0;mask<64;mask++){
  const expected=new Map();
  for(const [i,[dx,dz]] of [[0,0],[0,0],[-1,0],[1,0],[0,-1],[0,1]].entries()){
   if(!(mask&(1<<i)))continue;
   const start=i?1:0;
   for(let d=0;d<=radius-start;d++){
    for(let u=-d;u<=d;u+=2)for(let v=-d;v<=d;v+=2)for(const s of [-1,1]){
     const x=u+dx,y=s*(d+start),z=v+dz;
     for(const p of [[x,y,z],[y,x,z],[x,z,y]]){
      const key=p.join();
      if(!expected.has(key))expected.set(key,new Set());
      expected.get(key).add(colors[i]);
     }
    }
   }
  }
  const {cubes,count}=model({radius,mask});
  assert.equal(count,expected.size);
  for(const {x,y,z,members} of cubes){
   const key=[x,y,z].join();
   assert.equal(members,[...expected.get(key)].join(''));
   expected.delete(key);
  }
  assert.equal(expected.size,0);
 }
});
test('Из центра · скрытие произвольных слоёв, внешней оболочки и центра',()=>{
 const params={radius:4,hidden:[1,3]};
 assert.equal(model(params).count,485);
 const cut=model({...params,slice:true},true);
 assert.equal(cut.count,49);
 assert.ok(cut.cubes.every(c=>c.y===0&&[0,2,4].includes(c.shell)));
 const outer=model({radius:4,hidden:[4,2,0]},true);
 assert.equal(outer.count,244);
 assert.ok(outer.cubes.every(c=>c.shell===3));
 assert.deepEqual(model({radius:2,hidden:[0,1,2]}),{count:0,cubes:[]});
});
