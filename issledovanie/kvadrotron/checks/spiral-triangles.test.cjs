'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {positions,copy,address,tracks,trail}=require('../spiral-triangles.js');
const {sector}=require('../spiral-layout.js');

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
 record('A',1,8,2);assert.deepEqual(frames,[1,7,5,3]);
 record('A',1,8,2);record('A',3,8,2);record('A',1,8,2);record('A',6,8,2);
 assert.deepEqual(frames,[6,1,3,1,7,5,3]);
 record('B',0,5,1);assert.deepEqual(frames,[0,4,3,2,1]);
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
