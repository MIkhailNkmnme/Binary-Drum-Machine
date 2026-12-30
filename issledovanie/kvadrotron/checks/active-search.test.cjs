'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {cyclePlan,cycleRows}=require('../spiral-layout.js');
const {sierpinski}=require('../spiral-sources.js');

test('АктвПоиск · повтор всего цикла меняется после каждой полной строки',()=>{
 const rows=['11','00','010','11'],plan=cyclePlan(rows);
 assert.equal(plan.side,5);
 let expected='010';
 for(let i=0;i<=rows.length;i++){
  assert.equal(plan.prefix(i),expected);
  const lines=cycleRows(plan.prefix(i),plan.side);
  assert.equal(lines.length,5);
  for(let y=0;y<5;y++){
   assert.equal(lines[y].length,5);
   for(let x=0;x<5;x++)assert.equal(lines[y][x],expected[(5*y+x)%expected.length]);
  }
  if(i<rows.length)expected+=rows[i];
 }
 assert.equal(plan.total,expected.length);
});

test('АктвПоиск · размер по всем битам, включая 010, минимальный нечётный квадрат',()=>{
 for(const length of [1,5,6,7,21,22,23,65536,1000000]){
  const {side,total}=cyclePlan(['1'.repeat(length)]);
  assert.equal(total,length+3);
  assert.equal(side%2,1);
  assert.ok((side-2)**2<total&&total<=side**2);
 }
 const plan=cyclePlan(sierpinski('serp90',256));
 assert.equal(plan.total,65539);
 assert.equal(plan.side,257);
 for(const i of [0,1,2,127,255,256]){
  const period=plan.prefix(i),bits=cycleRows(period,plan.side).join('');
  assert.equal(period.length,3+i*i);
  assert.equal(bits.length,66049);
  for(let j=0;j<bits.length;j++)assert.equal(bits[j],period[j%period.length]);
 }
});
