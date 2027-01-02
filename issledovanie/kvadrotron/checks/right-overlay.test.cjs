'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {sierpinski,squarePath}=require('../spiral-sources.js');
const {zeroBottom}=require('../spiral-frame.js');
const {positions,opposite,nestAddress}=require('../spiral-triangles.js');
const {build,W,H,N,origin}=require('../right-overlay/model.js');

test('Правое выравнивание · обе полосы повторяют обход спирали на каждом кольце',()=>{
 const bits=zeroBottom(sierpinski('serp90',256)).join('');
 assert.equal(bits.length,130561);
 const path=squarePath(363),sectors=positions(363),index=new Int32Array(path.length);
 path.forEach((p,i)=>index[p]=i);
 const {top,bottom}=build();
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const rel=x-W+2*(y+1);
  const pos=y*(y+1)+Math.max(0,rel),at=Math.max(0,-rel);
  for(const [q,data] of [[0,top],[1,bottom]]){
   assert.equal(data[y*W+x],Number(bits[index[sectors[q][pos]]+at]));
  }
 }
});

test('Поворот · точная обратная сборка, инверсия и маска пустоты',()=>{
 const {top,bottom,layer,counts}=build(),inv=build(true);
 assert.deepEqual(counts,[12518,2062,1807,125]);
 assert.deepEqual(inv.counts,[2062,12518,125,1807]);
 let inside=0,last=0;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const k=y*W+x;
  if(x<origin||x-origin>=2*(H-y)){
   assert.equal(layer[k],-1);assert.equal(inv.layer[k],-1);continue;
  }
  inside++;
  assert.equal(layer[k],bottom[(H-y-1)*W+W-1-(x-origin)]);
  assert.equal(layer[k]+inv.layer[k],1);
  if(top[k]&&layer[k]){
   last=y+1;assert.equal((x-origin+1)%4,0);
  }
 }
 assert.equal(inside,16512);assert.equal(last,41);
});

test('Вставки ▽ · отражение и поворот сохраняют пустые клетки и допускают двойную инверсию',()=>{
 const part=positions(61)[0],path=squarePath(61),bits=sierpinski('serp',84).join(''),source=[];
 for(let i=0;i<bits.length;i++)source[path[i]]=bits[i];
 for(const turn of [false,true]){
  let present=0;
  for(let y=0;y<30;y++)for(let x=0;x<60;x++){
   const v=source[nestAddress(part,30,x,y,turn)],n=opposite(v);
   assert.equal(opposite(n),v);
   if(v==null)assert.equal(n,undefined);
   else{present++;assert.equal(n,v==='0'?'1':'0')}
  }
  assert.equal(present,929);
 }
});
