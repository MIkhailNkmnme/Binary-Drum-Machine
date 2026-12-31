'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const plan=require('../volume-search.js'),search=require('../pyramid-search.js');
const G=require('../spiral-pyramid.js'),axis=require('../spiral-axis.js');
const {sierpinski,squarePath}=require('../spiral-sources.js'),B=require('../face-boards.js');
const parts=['','A','B','C','D','E','F','CD','EF'];
function model(h){
 const cubes=[];
 for(let y=0;y<h;y++)for(let x=-y;x<=y;x++)for(let z=-y;z<=y;z++)
  cubes.push({x,y,z,members:G.members(x,y,z),band:{first:y+1,last:y+1},bit:1});
 return cubes;
}
test('A1 · пристыкованные B сохраняют адреса, расстояния и пустоты',()=>{
 for(const h of [1,2,5,8,17]){
  const base=model(h).filter(d=>d.members==='A'||d.members==='B');
  const b=base.filter(d=>d.members==='B').length;
  for(const mask of [0,1,3,7,15,31,63,32,42]){
   const list=B.build(base,mask),coords=new Set();
   for(const {x,y,z,face,band} of list){
    const v=[x,y,z],radius=Math.max(...v.map(Math.abs));
    assert.equal(radius,band.first-1);
    assert.ok(v.every(Number.isInteger)&&radius<h);
    if(face!==undefined){
     const [i,sign]=[[1,1],[0,1],[2,1],[0,-1],[2,-1],[1,-1]][face];
     assert.equal(v[i],sign*radius);
     assert.ok(v.every((n,j)=>j===i||Math.abs(n)<radius));
    }
    coords.add(v.join(','));
   }
   assert.equal(coords.size,list.length);
   assert.equal(coords.size,base.length-b+b*mask.toString(2).replaceAll('0','').length);
   if(h===5&&mask===31)assert.equal(9**3-coords.size,524);
   if(h===5&&mask===63)assert.equal(9**3-coords.size,494);
  }
 }
 let m=1;for(const n of [3,7,15,31,31])assert.equal(m=B.advance(m,true),n);
 m|=32;for(const n of [47,39,35,33,33])assert.equal(m=B.advance(m,false),n);
});
const side=9,r=4,count=81,bits=sierpinski('serp90',side).join(''),slots=new Int32Array(count);
squarePath(side).forEach((p,i)=>slots[p]=i);
const base={side,slots,bits,count,axisId:'diag',motion:'both',plane:1,active:'ABCDEF',dir:'all',phase:'0',filter:'all'};
const scan=cfg=>plan({...base,...cfg},G,search,axis);
function pick(scope,limit,common){
 const roots=search.corners(scope).slice(0,limit),mask=new Uint8Array(5*count);
 for(const d of model(5)){
  if(!search.matchesBoards(search.boardMask(roots,d.x,d.y,d.z),roots.length,common))continue;
  mask[d.y*count+(d.z+r)*side+d.x+r]=parts.indexOf(d.members);
 }
 return {roots,parts,mask};
}
test('Подвижный объём · первое совпадение на третьем кадре внутри пересечения трёх шахматок',()=>{
 const selection=pick('between',3,'all'),find=scan({selection,word:'000111'});
 assert.equal(selection.mask.filter(Boolean).length,84);
 for(let s=0;s<3;s++)assert.equal(find(s),null);
 const hit=find(3);assert.deepEqual(hit.names,['A1','A2','A3']);
 assert.deepEqual(hit.cells.map(c=>[c.x,c.y,c.z]),[3,2,1,0,-1,-2].map(z=>[-1,4,z]));
 const grid=search.geometry(5,model(5),squarePath);
 assert.equal(hit.cells.map(({x,y,z})=>bits[(grid.slots[y*count+(z+r)*side+x+r]+3)%count]).join(''),'000111');
 selection.mask[4*count+4*side+3]=0;
 assert.equal(scan({selection,word:'000111'})(3),null);
});
test('Поиск в 16 фазах · маршрут одной шахматки, фильтр общих клеток, все виды и отражения',()=>{
 const selection=pick('between16',4,'any');
 for(const plane of [1,2,3,4])for(const axisId of ['diag','anti','h','v']){
  const cfg={...base,selection,plane,axisId,word:plane===3?'0000':'00'};
  const find=scan(cfg);let found=0;
  for(let step=0;step<8;step++){
   const hit=find(step);if(!hit)continue;
   found++;
   const flow=G.stream({...cfg,step,reflect:axis.map(side,axisId)},search.offsets);
   assert.ok(hit.names.length);
   for(const {x,y,z,value} of hit.cells){
    const p=(z+r)*side+x+r;
    assert.ok(selection.mask[y*count+p]);
    const m=search.boardMask(selection.roots,x,y,z);
    assert.ok(m&(m-1));
    assert.equal(value,String(flow.read(p,y-Math.max(Math.abs(x),Math.abs(z)),plane)));
   }
  }
  assert.ok(found);
 }
});
test('Движущийся поиск · фазы, оси, отсутствие данных и неподвижная A',()=>{
 const fixed=scan({motion:'mirror',word:'00001101'});
 assert.equal(fixed(0),null);assert.equal(fixed(3),null);
 const real=scan({word:'00001101'});assert.equal(real(0),null);assert.equal(real(3).step,3);
 assert.equal(scan({word:'0',slots:new Int32Array(count).fill(-1)})(0),null);
 assert.equal(scan({word:'00',active:'C',filter:'pair'})(0),null);
 assert.equal(scan({word:'001',plane:3})(0),null);
 for(const phase of ['1','2','3','4']){
  const hit=scan({phase,dir:'X',word:'00'})(0);
  assert.equal(Math.abs(hit.vector[0]),2);
  for(const {x,z} of hit.cells)assert.equal(1+((x+r)&1)+2*((z+r)&1),+phase);
 }
});
test('Список на движущихся кадрах · одна маска, смена строки и возврат к первой',()=>{
 const selection=pick('between',3,'all'),find=scan({selection});
 for(const [step,word] of [[0,'000111'],[3,'000111'],[4,'00'],[5,'11'],[6,'000111']]){
  const hit=find(step,word);
  assert.deepEqual(hit,scan({selection,word})(step));
  if(step>=3&&step<=5)assert.equal(hit.word,word);
 }
});
