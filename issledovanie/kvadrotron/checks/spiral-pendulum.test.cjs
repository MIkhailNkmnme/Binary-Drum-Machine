'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const core=require('../../../mayatnik/mayatnik-core.js');
const {spiralPendulumSource,spiralPendulumLength}=require('../spiral-pendulum.js');
const {zeroBottom}=require('../spiral-frame.js');

function reference(n,order){
 const {W,anchor}=core.geometry(order,2*n-1,n);
 const field=core.field(W,n,'empty');
 let k=0;
 return frame=>{
  if(k>frame){k=0;field.val.fill(-1)}
  while(k<frame)core.cone(field,anchor+core.offset(order,k++),n);
  const lines=[];
  for(let y=0;y<n;y++){
   let line='';
   for(let i=y*W;i<(y+1)*W;i++)if(field.val[i]!==-1)line+=field.val[i];
   lines.push(line);
  }
  return lines;
 };
}

test('Маятник · оба порядка, границы 32-битных слов, переходы назад и смена размера',()=>{
 const seek=spiralPendulumSource(core);
 for(const order of ['pend','pendR'])for(const n of [1,2,3,15,16,17,31,32,33,63,64,65,129,513]){
  const read=reference(n,order);
  const frames=n===1?[1]:n===513?[1,2,3,9,2]:[1,2,n,2*n-1,n+1,1,2*n-1];
  for(const k of frames){
   const {lines,gap}=seek(n,order,k);
   assert.equal(gap,k===1?2:1);
   assert.deepEqual(lines,read(k),[n,k,order].join('/'));
   assert.equal(lines.join('').length,spiralPendulumLength(n,k,false));
  }
 }
});

test('Маятник · 1024 ряда, последний кадр, зеркальный и нулевой низ',()=>{
 const n=1024,k=2*n-1,seek=spiralPendulumSource(core);
 const {lines}=seek(n,'pend',k);
 assert.equal(lines.length,n);
 assert.equal(lines.at(-1).length,k+2*n-2);
 const diamond=zeroBottom(lines,Number.MAX_SAFE_INTEGER);
 assert.equal(diamond.length,k);
 assert.equal(diamond.join('').length,spiralPendulumLength(n,k,true));
 assert.equal(diamond.at(-1),'0'.repeat(k));
 assert.deepEqual(seek(n,'pend',1).lines,reference(n,'pend')(1));
});
