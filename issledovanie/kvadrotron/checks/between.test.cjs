'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {tiles,lines,layout,label,coverage,distinct}=require('../spiral-abcd.js');
const {squarePath}=require('../spiral-sources.js');
const {members}=require('../spiral-pyramid.js');
const Pyramid=require('../pyramid-search.js');
function addresses(t){
 const result=[];
 for(let j=0;j<t.h;j++)for(let i=0;i<t.w;i++){
  const p=t.at(i,j);if(p<0)continue;
  assert.deepEqual(t.local(p),[i,j]);result.push(p);
 }
 assert.equal(new Set(result).size,result.length);return result;
}
test('Между битами · удвоенные координаты стыков и обратная сборка без подмены нуля',()=>{
 for(const side of [5,7,9,17,33,257])for(const kind of ['between','between16']){
  const t=tiles(side,kind,1),r=(side-1)/2;
  assert.equal(t.length,kind==='between'?4:16);
  const all=new Map();
  for(const b of t){
   assert.equal(b.cx2%2,1);assert.equal(b.cy2%2,1);
   const a=addresses(b);assert.equal(a.length,4);
   for(const p of a){
    assert.equal(Math.abs((p%side)*2-b.cx2),1);
    assert.equal(Math.abs(Math.floor(p/side)*2-b.cy2),1);
    all.set(p,(all.get(p)||0)+1);
   }
  }
  assert.equal(all.get(r*side+r),4);
  assert.equal(all.size,kind==='between'?9:25);
  for(const f of ['shared','single']){
   const filtered=tiles(side,'pack-'+kind,1,f);
   const ids=new Set(filtered.flatMap(addresses));
   assert.equal(ids.size,f==='single'?4:all.size-4);
   for(const [p,n] of all)assert.equal(ids.has(p),f==='single'?n===1:n>1);
  }
 }
});
test('8 ветвей от соседних битов и 6 геометрических стыков без двойного поиска',()=>{
 const t=tiles(9,'pack-between',1,'all','both');
 assert.equal(t.length,8);assert.equal(distinct(t).length,6);
 assert.deepEqual(distinct(t).map(v=>label(v.id)),['A1','A2/B1','A3','A4/B3','B2','B4']);
 assert.equal(coverage(9,t).count,12);
 assert.equal(coverage(9,tiles(9,'between',1,'shared','both')).count,8);
 assert.equal(tiles(1,'between',1).length,0);
 assert.equal(tiles(3,'between16',1).length,4);
});
test('Шаг и край · адреса внутри поля, у каждого центра собственный блок',()=>{
 for(const width of [5,9,17])for(const step of [0,1,2,(width-1)/2])for(const kind of ['between','between16']){
  const blocks=tiles(width,'pack-'+kind,step);
  for(const b of blocks){
   const ids=addresses(b);
   assert.ok(ids.every(i=>i>=0&&i<width**2));
   if(!step)assert.equal(ids.length,b.w*b.h);
   else assert.equal(b.w,step*2);
  }
  const box=layout(blocks,kind,800,600);
  assert.equal(new Set(box.branches.map(b=>b.name)).size,blocks.length);
  assert.ok(box.branches.every(b=>b.left>=0&&b.top>=b.head&&b.left+b.tile.w<=box.cols&&b.top+b.tile.h<=box.rows));
 }
});
test('Поиск · обе спирали вокруг стыка, по 4 бита в каждом пути, пары и пустоты',()=>{
 const width=5,values=Int8Array.from({length:25},(_,i)=>i%3?0:1);
 const t=tiles(width,'between16',1);
 const g=lines(t,{width,values},null,'spiral');
 assert.equal(g.width,4);assert.equal(g.height,32);
 for(let y=0;y<g.height;y++){
  const cells=[0,1,2,3].map(n=>y*g.width+n),text=cells.map(p=>g.values[p]).join('');
  const hit=g.decode({cells,text,n:4}),b=t[Math.floor(y/2)];
  assert.equal(hit.phaseName,b.id);
  assert.deepEqual(hit.cells,(y%2?[2,3,1,0]:[1,3,2,0]).map(i=>addresses(b)[i]));
 }
 values[12]=-1;
 const pair=lines(t,{width,values},{width,values},'all');
 assert.equal(pair.height,16*10);
 assert.equal(pair.values.filter(v=>v>=0).length,(64-4)*4*2);
});
test('Кватроскоп · центры нижних углов A совпадают в 2D и 3D, поиск ограничен своей ветвью',()=>{
 const grid=[];
 for(let y=0;y<5;y++)for(let z=-y;z<=y;z++)for(let x=-y;x<=y;x++)grid.push({x,y,z,members:members(x,y,z)});
 const g=Pyramid.geometry(5,grid,squarePath);
 for(const scope of ['between','between16']){
  const flat=tiles(9,scope,1),roots=Pyramid.corners(scope);
  const plan=Pyramid.prepare(g,{scope,phase:'0',dir:'all'});
  assert.equal(plan.groups.length,flat.length);
  for(const [i,v] of roots.entries()){
   assert.equal(v.name,flat[i].name);assert.equal(v.X*2,flat[i].cx2-8);assert.equal(v.Z*2,flat[i].cy2-8);
   assert.equal(v.Y,v.y+.5);assert.equal(members(v.x,v.y,v.z),'A');
   const group=plan.groups[i],first=[...group.starts].filter(k=>Math.floor(k/81)===v.y+1);
   assert.deepEqual(first.map(k=>k%81),addresses(flat[i]));
   assert.equal(group.starts.length,v.y?56:120);
   const single={...plan,groups:[group]};
   const hit=Pyramid.find(single,'010','010');
   assert.equal(hit.vertex.name,v.name);
   for(const [x,y,z] of hit.cells)assert.ok(Math.max(Math.abs(x-v.X),Math.abs(z-v.Z))<=y-v.Y);
   assert.equal(Pyramid.find(single,'0','0'.repeat(v.y?7:9)),null);
  }
 }
});
test('В пирамиде выбор шахматки и общих кубиков ограничивает весь маршрут',()=>{
 const grid=[];
 for(let y=0;y<3;y++)for(let z=-y;z<=y;z++)for(let x=-y;x<=y;x++)grid.push({x,y,z,members:members(x,y,z)});
 const g=Pyramid.geometry(3,grid,squarePath);
 for(const [scope,total,shared,solo] of [['between',34,26,20],['between16',25,21,4]]){
  const roots=Pyramid.corners(scope);
  const prepare=board=>Pyramid.prepare(g,{scope,board,phase:'0',dir:'all'});
  const cells=plan=>new Set(plan.groups.flatMap(group=>[...group.starts]));
  assert.equal(cells(prepare('')).size,total);
  const common=prepare('common');
  assert.equal(cells(common).size,shared);
  for(const v of roots){
   const plan=prepare(v.name);
   assert.equal(plan.groups.length,1);
   assert.equal(cells(plan).size,solo);
   assert.equal(Pyramid.find(plan,'0','00').vertex.name,v.name);
  }
  for(const [k,member] of common.members.entries())if(member){
   const bits=Pyramid.boardMask(roots,k%5-2,Math.floor(k/25),Math.floor(k/5)%5-2);
   assert.ok(bits&(bits-1));
  }
  assert.equal(g.members.filter(Boolean).length,35);
 }
});
test('Выбранные шахматки · объединение, пересечения по две и у всех, поиск по тем же адресам',()=>{
 const cubes=[];
 for(let y=0;y<5;y++)for(let z=-y;z<=y;z++)for(let x=-y;x<=y;x++)cubes.push({x,y,z,members:members(x,y,z)});
 const g=Pyramid.geometry(5,cubes,squarePath);
 for(const scope of ['between','between16']){
  const roots=Pyramid.corners(scope);
  const sets=roots.map(v=>new Set(Pyramid.prepare(g,{scope,board:v.name,dir:'all',phase:'0'}).groups[0].starts));
  for(const ids of [[0],[0,1],[1,3],[0,1,2],[0,1,2,3],...(roots.length===16?[[0,15],[0,3,9,12,15],roots.map((_,i)=>i)]:[])]){
   const board=ids.map(i=>roots[i].name).join(',');
   for(const common of ['', 'any','all']){
    const plan=Pyramid.prepare(g,{scope,board,common,phase:'0',dir:'all'});
    const actual=new Set(plan.groups.flatMap(group=>[...group.starts]));
    const expected=new Set();
    for(let k=0;k<g.members.length;k++){
     const count=ids.filter(i=>sets[i].has(k)).length;
     if(count>=(common==='all'?ids.length:common==='any'?Math.min(2,ids.length):1))expected.add(k);
    }
    assert.deepEqual(actual,expected);
    for(const group of plan.groups)assert.ok(ids.includes(roots.findIndex(v=>v.name===group.vertex.name)));
    const hit=Pyramid.find(plan,'0','000');
    if(hit)for(const [x,y,z] of hit.cells)assert.ok(expected.has(y*81+(z+4)*9+x+4));
   }
  }
 }
});
