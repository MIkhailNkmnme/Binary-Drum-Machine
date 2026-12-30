'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {sierpinski,fibonacci,fibonacciWords}=require('../spiral-sources.js');

test('Ромб вниз · общий средний ряд и продолжение без отражения',()=>{
 assert.deepEqual(sierpinski('serp-down',1),['1']);
 const top=['1','101','10001','1010101'];
 assert.deepEqual(sierpinski('serp90',4),top);
 assert.deepEqual(sierpinski('serp-rhomb',4),[...top,'10001','101','1']);
 assert.deepEqual(sierpinski('serp-down',4),[...top,'00000','000','0']);
 assert.deepEqual(sierpinski('serp-down',5),[...top,'100000001','1000001','10001','101','0']);
});

test('Ромб вниз · независимый расчёт на общей сетке и восстановление всех рядов',()=>{
 for(const n of [1,2,3,4,5,6,7,8,16,39,40,128,255,256,511,512]){
  const rows=sierpinski('serp-down',n),stream=rows.join('');
  const mid=n-1,width=2*mid+1;
  assert.equal(rows.length,width);
  assert.equal(stream.length,n*n+mid*mid);
  const top=sierpinski('serp90',n);
  assert.deepEqual(rows.slice(0,n),top);
  const a=new Uint8Array(width),b=new Uint8Array(width);
  a[mid]=1;
  let previous=a,current=b,offset=0;
  for(let y=0;y<width;y++){
   const from=Math.abs(y-mid),end=width-from;
   if(y){
    current.fill(0);
    for(let x=from;x<end;x++)current[x]=(previous[x-1]||0)^(previous[x+1]||0);
    [current,previous]=[previous,current];
   }
   const expected=previous.slice(from,end).join('');
   assert.equal(rows[y],expected);
   assert.equal(stream.slice(offset,offset+end-from),expected);
   offset+=expected.length;
  }
  assert.equal(offset,stream.length);
  if((n&(n-1))===0)assert.equal(stream.slice(n*n),'0'.repeat(mid*mid));
 }
});

test('Фибоначчи · двоичная запись F0…F511 без потери старших разрядов',()=>{
 const rows=fibonacci(512);
 assert.deepEqual(rows.slice(0,9),['0','1','1','10','11','101','1000','1101','10101']);
 assert.deepEqual(fibonacci(256),rows.slice(0,256));
 assert.equal(rows.length,512);
 // F(2k) and F(2k+1) from the pair F(k), F(k+1).
 function pair(i){
  if(!i)return [0n,1n];
  const [a,b]=pair(i>>1),even=a*(2n*b-a),odd=a*a+b*b;
  return i%2?[odd,even+odd]:[even,odd];
 }
 rows.forEach((row,i)=>assert.equal(row,pair(i)[0].toString(2)));
});

test('Слово Фибоначчи · полные подстановки до предела поиска',()=>{
 const next=row=>row.replace(/[01]/g,bit=>bit==='0'?'01':'0');
 let expected='0';
 for(const row of fibonacciWords){
  assert.equal(row,expected);
  assert.ok(row.length<=4096);
  expected=next(row);
 }
 assert.ok(expected.length>4096);
});
