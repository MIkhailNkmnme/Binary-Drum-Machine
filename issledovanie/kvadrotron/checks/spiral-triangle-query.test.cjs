'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {positions,address}=require('../spiral-triangles.js');
const {axes,pos,local,exact,lines,plan}=require('../spiral-triangle-query.js');

test('Поиск △ · каждая координата совпадает с рисунком, центр исключён',()=>{
 for(const side of [3,5,17,91]){
  const r=(side-1)/2,parts=positions(side);
  assert.equal(local(side,r*side+r),null);
  for(let q=0;q<4;q++)for(let d=1;d<=r;d++)for(let j=0;j<2*d;j++){
   const x=r-d+j,y=d-1,p=pos(side,q,d,j);
   assert.equal(p,address(parts[q],r,x,y));
   assert.deepEqual(local(side,p),{q,x,y});
  }
 }
});

test('Первые N строк · целиком в одном секторе, пустота отличается от нуля',()=>{
 const config={target:'1',nRows:2,rows:['01','1010','111111']};
 const data=Array(25).fill(null),parts=positions(5);
 const run=()=>exact(config,5,()=>p=>data[p]);
 parts[0].forEach((p,i)=>data[p]='011011'[i]);
 parts[1].forEach((p,i)=>data[p]='111010'[i]);
 assert.equal(run().length,0);
 data[parts[0][5]]=null;
 assert.equal(run().length,0);
 data[parts[0][5]]='0';
 assert.deepEqual(run().map(hit=>hit.tri),[{q:0,axis:null,rows:2}]);
 assert.deepEqual(exact(config,5,()=>p=>data[p],true),['01','1010']);
 assert.throws(()=>plan({...config,rows:['01']},5),/Нужно 2/);
 assert.throws(()=>plan({...config,rows:['01','','1010']},5),/Строка 2/);
 assert.throws(()=>plan({...config,rows:['01','010X']},5),/только 0 и 1/);
 assert.throws(()=>plan({...config,nRows:3},5),/от 1 до 2/);
});

test('Первые N строк · четыре оси B, порядок пар A+B, без повторов полей',()=>{
 const config={target:'3',pairMode:'pair',nRows:2,rows:['0110','10010100']};
 const data=Array(25).fill(null);
 positions(5)[3].forEach((p,i)=>data[p]=['01','10','10','01','01','00'][i]);
 const run=()=>exact(config,5,(field,reading,axis)=>p=>axis==='anti'?data[p]:null);
 assert.deepEqual(run().map(h=>[h.field,h.tri.axis,h.tri.q,h.n]),[[3,'anti',3,12]]);
 config.rows[0]='1001';
 assert.equal(run().length,0);
 const mixed={target:'every',pairMode:'separate',nRows:1,rows:['00']};
 assert.equal(exact(mixed,5,()=>()=>'0').length,4*(1+2*axes.length));
});

test('Поиск по линиям △ · раздельные направления и обратная проекция пар',()=>{
 const width=9,grid={width,values:Int8Array.from({length:81},(_,i)=>i)};
 for(const mode of ['row','col','diag','antidiag','all'])for(const second of [null,grid]){
  const input=lines(grid,second,mode,'h'),seen=new Set();
  for(let i=0;i<input.values.length;i++){
   if(input.values[i]<0)continue;
   const hit=input.decode({cells:[i],n:1,start:i});
   assert.equal(hit.cells[0],input.values[i]);
   assert.equal(local(width,hit.start).q,hit.tri.q);
   assert.equal(hit.layers,second?(i%2?'B':'A'):undefined);
   seen.add([hit.dir,hit.start,hit.layers].join('/'));
  }
  assert.equal(seen.size,80*(mode==='all'?4:1)*(second?2:1));
 }
});
