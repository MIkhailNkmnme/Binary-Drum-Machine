'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../spiral-abcd.js'),{squarePath}=require('../spiral-sources.js');
const blocks=P.tiles(5,'pack-between16',1,'all','center');
const tile=P.joined(P.layout(blocks,'between16',1200,800,true));
const grid={width:5,values:new Int8Array(25)};
squarePath(5).forEach((p,i)=>grid.values[p]=Number('010'[i%3]));

test('Вплотную · адреса и подписи при пересечении трёх границ',()=>{
 const r=P.lines([tile],grid,null,'row');
 assert.equal(r.workerMode,'row');
 assert.equal(r.values.slice(0,8).join(''),'00011000');
 const hit=r.decode({start:0,step:1,n:8,text:'00011000',dir:0});
 assert.equal(hit.joinedLabel,'A1·1 → A1·2 → A2·1 → A2·2');
 assert.deepEqual(hit.cells,[0,1,1,2,2,3,3,4]);
 const pair=P.lines([tile],grid,grid,'row',0);
 const both=pair.decode({start:0,step:1,n:16,text:pair.values.slice(0,16).join('')});
 assert.equal(both.layers,'AB'.repeat(8));
 assert.deepEqual(both.cells,hit.cells.flatMap(p=>[p,p]));
});
test('Вплотную · прямые и обе спирали восстанавливают исходные биты',()=>{
 for(const [mode,start,step] of [['row',0,1],['col',0,8],['diag',0,9],['antidiag',7,7],['spiral',0,1],['spiral',64,1]]){
  const r=P.lines([tile],grid,null,mode),n=mode==='spiral'?64:8;
  const indices=Array.from({length:n},(_,i)=>start+step*i);
  const text=indices.map(i=>r.values[i]).join('');
  const hit=r.decode({start,step,n,text});
  assert.equal(hit.cells.map(i=>grid.values[i]).join(''),text);
  if(n===8)assert.deepEqual(hit.cells,indices.map(i=>tile.at(i%8,Math.floor(i/8))));
  else assert.equal(new Set(hit.cells.map((p,i)=>hit.branchNames[i]+'/'+p)).size,64);
 }
});
test('Вплотную · повторы, пустоты и фильтры сохраняются при повороте экрана',()=>{
 const source={width:9,values:Int8Array.from({length:81},(_,i)=>i%3-1)};
 for(const kind of ['abcd16','between16'])for(const filter of ['all','shared','single'])for(const [w,h] of [[390,844],[1440,900]]){
  const tiles=P.tiles(9,'pack-'+kind,kind==='abcd16'?0:1,filter,'both');
  const box=P.layout(tiles,kind,w,h,true),t=P.joined(box);
  const r=P.lines([t],source,null,'all'),expected=new Int8Array(t.w*t.h).fill(-1);
  assert.equal(box.branches.length,32);
  for(const q of box.branches)for(let y=0;y<q.tile.h;y++)for(let x=0;x<q.tile.w;x++){
   const p=q.tile.at(x,y),u=q.left+x,v=q.top+y;
   assert.equal(t.branch(u,v).name,q.name);
   assert.equal(t.at(u,v),p);
   if(p>=0)expected[v*t.w+u]=source.values[p];
  }
  assert.deepEqual(r.values,expected);
 }
});
test('Обход прямоугольников совпадает с порядком рангов на удвоенной решётке',()=>{
 for(let w=1;w<=14;w++)for(let h=1;h<=14;h++)for(const mode of ['cw','ccw']){
  const source={width:w,values:new Int8Array(w*h)};
  const r=P.lines([{w,h,at:(x,y)=>y*w+x}],source,null,mode);
  const rank=Array.from({length:w*h},(_,p)=>{
   let x=2*(p%w)-(w-1),y=2*Math.floor(p/w)-(h-1);
   if(mode==='ccw')[x,y]=[y,x];
   const d=Math.max(Math.abs(x),Math.abs(y));
   return d===0?0:(2*d-1)**2-1+(y===-d&&x>-d?d+x:x===d?3*d+y:y===d?5*d-x:7*d-y);
  });
  const hit=r.decode({start:0,step:1,n:w*h,text:'0'.repeat(w*h)});
  assert.deepEqual(hit.cells,[...rank.keys()].sort((a,b)=>rank[a]-rank[b]));
 }
});
