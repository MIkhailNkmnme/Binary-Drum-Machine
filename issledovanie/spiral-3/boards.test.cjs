const test=require('node:test');
const assert=require('node:assert/strict');
const {build}=require('./boards.js');
const source=require('../kvadrotron/spiral-sources.js');

test('Сжатый Серп, кадр 0: все пары и одиночные биты',()=>{
 const m=build(source.sierpinski('serp',512),131328);
 assert.equal(m.side,363);
 const s=m.frame(0);
 assert.deepEqual(s.groups,[34091,31005,31005,34787]);
 assert.deepEqual(s.xor,[99866,31022]);
 assert.deepEqual(s.single,[440,440]);
});

test('Чётность привязана к строке, поле неподвижно, B отражена',()=>{
 const m=build(['11','101','1000'],9,'v');
 const orig=[1,1,2,2,2,3,3,3,3];
 assert.deepEqual([...m.row],orig);
 m.frame(0);
 const start=[...m.a];
 for(const both of [true,false])for(const step of [0,1,5,-1,9]){
   const s=m.frame(step,{both});
   assert.equal(s.xor[0]+s.xor[1],9);
   for(let p=0;p<9;p++){
     const i=(start[p]+(both?step:0)+9)%9;
     const j=(start[p+2-2*(p%3)]-step+9)%9;
     assert.equal(m.a[p],i);
     assert.equal(m.b[p],j);
     assert.equal(m.field[p],(p%3+Math.floor(p/3))%2);
     assert.equal(m.type[p],2*(1-orig[i]%2)+1-orig[j]%2);
   }
 }
 const layer=m.frame(0,{layers:1});
 assert.deepEqual(layer.single,[6,0]);
 assert.deepEqual(layer.xor,[0,0]);
 assert.equal(m.frame(0,{fields:1}).shown.reduce((a,b)=>a+b),5);
 for(let g=0;g<4;g++){
   const s=m.frame(0,{pairs:1<<g});
   assert.deepEqual(s.shown,s.groups.map((n,k)=>k===g?n:0));
 }
});

test('Пример из Исследований · 8 рядов, ось ↘, кадр 0',()=>{
 const m=build(source.sierpinski('serp',8),36,'diag');
 const all=m.frame(0),center=(m.a.length-1)/2;
 assert.deepEqual(all.xor,[13,12]);
 assert.deepEqual(all.single,[11,11]);
 for(const [p,ra,rb] of [[center,1,1],[center-1,4,2]]){
   assert.deepEqual([m.row[m.a[p]],m.row[m.b[p]]],[ra,rb]);
   assert.deepEqual([m.bits[m.a[p]],m.bits[m.b[p]]],[1,1]);
 }
 assert.deepEqual(m.frame(0,{pairs:2}).xor,[1,3]);
});
