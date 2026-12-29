'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const arrivals=require('../spiral-arrivals.js');
const {squarePath}=vm.runInNewContext(fs.readFileSync(require.resolve('../spiral-search.js'),'utf8').split('const kvSearchForm')[0]+'\nKvSearchSource');

// Track the same source index in two consecutive frames, independently of
// the route lookup used by the renderer. Partial last rings are intentional.
for(const n of [1,2,8,9,24,49,131328]){
 test('Откуда пришли A и B · '+n+' бит',()=>{
  const side=2*Math.ceil((Math.sqrt(n)-1)/2)+1;
  const positions=squarePath(side),route=arrivals.path(positions,n,side);
  const slot=(id,k,channel)=>{
   const p=positions[((id+(channel?k:-k))%n+n)%n];
   return channel?(p%side)*side+Math.floor(p/side):p;
  };
  for(const ch of [0,1]){
   const occupied=new Set();
   const k=n===131328?12169:0;
   for(let id=0;id<n;id++){
    const p=slot(id,k,ch),before=slot(id,k-1,ch);
    const x=before%side-p%side,y=Math.floor(before/side)-Math.floor(p/side);
    const seam=(ch?p:before)===positions[0];
    const symbol=n===1?'•':seam?'↩':x===1?'→':y===1?'↓':x===-1?'←':'↑';
    if(!seam)assert.equal(Math.abs(x)+Math.abs(y),1);
    assert.equal(route.describe(p,ch,'both')[0],symbol);
    assert.equal(route.describe(p,ch,'mirror')[0],ch?symbol:'•');
    occupied.add(p);
   }
   assert.equal(occupied.size,n);
   for(let p=0;p<side*side;p++)if(!occupied.has(p))assert.equal(route.code(p,ch,'both'),0);
  }
 });
}
test('На шаг вверх и влево от центра · разные стороны прихода',()=>{
 const side=363,p=180*side+180;
 const route=arrivals.path(squarePath(side),131328,side);
 assert.equal(route.describe(p,0,'both'),'↑ сверху');
 assert.equal(route.describe(p,1,'both'),'→ справа');
 assert.equal(route.describe(p,0,'mirror'),'• на месте');
});
