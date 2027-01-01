'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {sierpinski,fibonacci,fibonacciWords}=require('../spiral-sources.js');

const frame=require('../spiral-frame.js');
test('Снимок Маятника · нули и пропуски различаются, строки и столбцы сохраняются',()=>{
 const bits=['..1..','.0.1.','.....','01010'];
 const {token,count}=frame.encode(5,4,19,(x,y)=>bits[y][x]==='.'?-1:+bits[y][x]);
 const result=frame.decode(token);
 assert.deepEqual(result.rows,['1','01','','01010']);
 assert.deepEqual(result.columns,[[2],[1,3],[],[0,1,2,3,4]]);
 assert.equal(result.frame,19);assert.equal(result.count,8);assert.equal(count,8);
 for(let width=1;width<=9;width++){
  const row='011010011'.slice(0,width);
  assert.deepEqual(frame.decode(frame.encode(width,1,0,x=>+row[x]).token).rows,[row]);
 }
 assert.throws(()=>frame.encode(5,1,0,()=>-1));
 assert.throws(()=>frame.decode(token.slice(0,-1)));
 assert.throws(()=>frame.decode('999999.999999.1.a'));
});
test('Низ нулями · ряды сужаются в обратном порядке без повтора середины',()=>{
 const top=['10','0110','101001'];
 assert.deepEqual(frame.zeroBottom(top),[...top,'0000','00']);
 assert.deepEqual(frame.zeroBottom(['101']),['101']);
 const big=Array.from({length:512},(_,i)=>'1'.repeat(1023+2*i));
 assert.equal(frame.zeroBottom(big).join('').length,1568771);
 assert.throws(()=>frame.zeroBottom(['0'.repeat(800000),'0']));
});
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

const {fibonacciWordPage}=require('../spiral-sources.js');
test('Слово Фибоначчи · полные ряды 1–28 и продолжение без пропуска бита',()=>{
 const expected=['0'];
 for(let i=1;i<29;i++)expected.push(expected.at(-1).replace(/[01]/g,b=>b==='0'?'01':'0'));
 for(const n of [1,2,17,18,20,28]){
  const page=fibonacciWordPage(n);
  assert.deepEqual(page.lines,expected.slice(0,n));
  assert.equal(page.next,null);
 }
 const a=fibonacciWordPage(29),b=fibonacciWordPage(29,...a.next);
 assert.equal(a.lines.join('').length,1568771);
 assert.equal(b.next,null);
 assert.equal(a.lines.join('')+b.lines.join(''),expected.join(''));
 assert.deepEqual(fibonacciWordPage(29,29,832040).lines,[expected[28].at(-1)]);
 assert.throws(()=>fibonacciWordPage(29,29,832041),RangeError);
});

test('Слово Фибоначчи · малые окна и переходы на границах рядов',()=>{
 for(const cap of [1,2,3,5,13,31,144]){
  let address=[1n,1n],stream='';
  while(address){
   const page=fibonacciWordPage(12,...address,cap);
   stream+=page.lines.join('');
   address=page.next;
  }
  assert.equal(stream,fibonacciWords.slice(0,12).join(''));
 }
 assert.throws(()=>fibonacciWordPage(12,13),RangeError);
 assert.throws(()=>fibonacciWordPage(0),RangeError);
});

test('Слово Фибоначчи · адрес за пределами точных целых Number',()=>{
 let a=1n,b=2n;
 for(let i=1;i<100;i++)[a,b]=[b,a+b];
 // W101 = W100 W99, после W100 начинается точная копия начала W99.
 const n=10n**30n;
 for(const row of [101n,n]){
  const page=fibonacciWordPage(n,row,a+1n,100);
  assert.equal(page.lines[0],fibonacciWords[10].slice(0,100));
  assert.deepEqual(page.next,[row,a+101n]);
 }
});
