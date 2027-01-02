'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
const {build,zeroAt,maxLevel}=require('./model.js');
test('Ковёр · все шаги, маска замены и проверка всех координат',()=>{
 let previous;
 for(let n=0;n<=maxLevel;n++){
  const grid=build(n),w=3**n;
  assert.equal(grid.length,w);
  let ones=0,fresh=0;
  for(let y=0;y<w;y++){
   assert.equal(grid[y].length,w);
   for(let x=0;x<w;x++){
    const bit=grid[y][x],zero=zeroAt(n,x,y);
    assert.equal(bit,zero?'0':'1');
    if(n)assert.equal(bit,x%3===1&&y%3===1?'0':previous[Math.floor(y/3)][Math.floor(x/3)]);
    if(bit==='1')ones++;
    if(n&&zero===n)fresh++;
   }
  }
  assert.equal(ones,8**n);
  assert.equal(fresh,n?8**(n-1):0);
  previous=grid;
 }
});
