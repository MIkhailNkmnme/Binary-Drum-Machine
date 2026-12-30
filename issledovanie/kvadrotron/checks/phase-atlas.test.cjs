'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const P=require('../spiral-abcd.js');
const {sierpinski,squarePath}=require('../spiral-sources.js');
const {members}=require('../spiral-pyramid.js');
const {views}=require('../phases/views.js');

test('Таблица фаз · охват и совпадения двух стартов',()=>{
 for(const [kind,step,labels,centres,cells,shared] of [
  ['root',0,2,2,81,0],['abcd',0,8,8,81,71],['abcd16',0,32,18,81,71],
  ['between',1,8,6,12,8],['between16',1,32,20,30,26]
 ]){
  const tiles=P.tiles(9,'pack-'+kind,step,'all','both');
  const distinct=P.distinct(tiles),counts=new Uint8Array(81);
  for(const t of distinct)for(let j=0;j<t.h;j++)for(let i=0;i<t.w;i++){
   const p=t.at(i,j);
   if(p>=0)counts[p]+=t.branches.length;
  }
  assert.deepEqual([P.slots(tiles,kind,true).items.length,distinct.length,
   counts.filter(Boolean).length,counts.filter(n=>n>1).length],[labels,centres,cells,shared]);
 }
});
test('Кадр 1296 · пустоты и заполненные адреса',()=>{
 assert.ok(views.tight.endsWith('#spiral/serp90/256/65536/both/1296'));
 const bits=sierpinski('serp90',256).join(''),path=squarePath(257);
 const degree=new Uint8Array(path.length),starts=[[0,0],[0,0]];
 const tiles=P.tiles(257,'pack-abcd16',0,'all','both');
 for(const t of tiles)for(let j=0;j<t.h;j++)for(let i=0;i<t.w;i++){
  const p=t.at(i,j);
  if(p>=0){assert.deepEqual(t.local(p),[i,j]);degree[p]+=t.branches.length}
 }
 let common=0;
 for(let i=0;i<bits.length;i++){
  const p=path[i],parity=(p%257+Math.floor(p/257))%2;
  starts[parity][bits[(i+1296)%bits.length]]++;
  if(degree[p]>1)common++;
 }
 assert.deepEqual(starts,[[30581,2187],[28394,4374]]);
 assert.deepEqual([degree.filter(Boolean).length,degree.filter(n=>n>1).length,common],[66049,66039,65530]);
});
test('Три ряда ABCDEF · принадлежность кубиков',()=>{
 const counts={};
 for(let y=0;y<3;y++)for(let x=-y;x<=y;x++)for(let z=-y;z<=y;z++){
  const key=members(x,y,z);counts[key]=(counts[key]||0)+1;
 }
 assert.deepEqual(counts,{A:14,B:5,C:3,D:3,E:3,F:3,CD:2,EF:2});
});
