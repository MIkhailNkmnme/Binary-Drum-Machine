'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {rotate,encode,decode}=require('../spiral-overlay.js');

test('Слои · поворот прямоугольника 3 × 2 по часовой стрелке, против и на 180°',()=>{
 const source=['1','0',null,'a','b','c'];
 const expected=[source,['a','1','b','0','c',null],['c','b','a',null,'0','1'],[null,'c','0','b','1','a']];
 expected.forEach((result,t)=>{
  const dest=[];
  source.forEach((v,i)=>{
   const [x,y]=rotate(i%3,Math.floor(i/3),3,2,t);
   dest[y*(t%2?2:3)+x]=v;
  });
  assert.deepEqual(dest,result);
 });
});

test('Слои · обратный поворот возвращает каждую клетку при чётной и нечётной высоте',()=>{
 for(const h of [1,2,15,30,181])for(const t of [0,1,2,3]){
  const w=h*2,W=t%2?h:w,H=t%2?w:h;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const [i,j]=rotate(x,y,w,h,t);
   assert.ok(i>=0&&j>=0&&i<W&&j<H);
   const [xx,yy]=rotate(i,j,W,H,(4-t)%4);
   assert.equal(xx,x);assert.equal(yy,y);
  }
 }
});

test('Слои · ссылка сохраняет порядок, целые смещения, углы и прозрачность',()=>{
 const layers='8,98,-206,2,35_6,0,45,3,100_15,-80,51,0,0';
 assert.equal(encode(decode(layers)),layers);
 assert.equal(decode('1,2,3,0,0_8,3.5,5,1_5,0,0,0,101_8,0,0,4_9,NaN,0,1').size,0);
});
