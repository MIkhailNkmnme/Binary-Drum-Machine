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

test('АктивПоиск2 · 01 → 011, полная искомая строка справа, без изменения первого режима',()=>{
 const rows=['1','101','0001','10','1'],plan=cyclePlan(rows,'01');
 assert.equal(plan.prefix(0),'01');
 assert.equal(plan.prefix(1),'011');
 assert.equal(plan.prefix(2),'011101');
 for(let i=0;i<=rows.length;i++){
  const prefix='01'+rows.slice(0,i).join('');
  assert.equal(plan.prefix(i),prefix);
  const stream=cycleRows(prefix,plan.side).join('');
  assert.equal(stream.length,plan.side**2);
  for(let j=0;j<stream.length;j++)assert.equal(stream[j],prefix[j%prefix.length]);
 }
 assert.equal(cyclePlan(rows).prefix(0),'010');
 assert.equal(cyclePlan(['1111111'],'01').side,3);
 assert.equal(cyclePlan(['1111111']).side,5);
 const full=cyclePlan(sierpinski('serp90',256),'01');
 assert.equal(full.total,65538);assert.equal(full.side,257);
 assert.equal(full.prefix(256),'01'+sierpinski('serp90',256).join(''));
});

test('Оба цикла · реверс, инверсия и совместный вариант меняют следующие префиксы',()=>{
 const rows=['100','101','001','000'];
 for(const seed of ['01','010']){
  const plan=cyclePlan(rows,seed);
  plan.append(0,'001');plan.append(1,'010');plan.append(2,'011');
  assert.equal(plan.prefix(0),seed);
  assert.equal(plan.prefix(1),seed+'001');
  assert.equal(plan.prefix(2),seed+'001010');
  assert.equal(plan.prefix(3),seed+'001010011');
  assert.equal(plan.prefix(4),seed+'001010011000');
  assert.throws(()=>plan.append(3,'00'));
  assert.equal(cycleRows(plan.prefix(3),plan.side).join('').slice(0,seed.length+9),seed+'001010011');
 }
 assert.deepEqual(rows,['100','101','001','000']);
});
