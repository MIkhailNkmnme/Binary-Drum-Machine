'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {geometry,prepare,find,offsets,vectors}=require('../pyramid-search.js');
const {squarePath,sierpinski}=require('../spiral-sources.js');
const {members}=require('../spiral-pyramid.js');
function grid(h,include){
 const points=[];
 for(let y=0;y<h;y++)for(let z=-y;z<=y;z++)for(let x=-y;x<=y;x++)
  points.push({x,y,z,members:members(x,y,z)});
 return geometry(h,points,squarePath,include);
}
test('Серп 8 · длины, веса и общие кубики',()=>{
 const bits=sierpinski('serp90',8).join('');
 assert.equal(bits.length,64);assert.equal(bits.replaceAll('0','').length,27);
 assert.equal(sierpinski('serp',8).join('').length,36);
 const g=grid(8);assert.equal(g.count,680);
 const plan=prepare(g,{scope:'shared',phase:0,dir:'all'});
 assert.deepEqual(plan.groups.map(v=>v.starts.length),[112,112]);
 assert.equal(new Set(plan.groups.flatMap(v=>[...v.starts])).size,224);
});
test('Порядок от вершины · точное совпадение с отдельной спиралью каждой оболочки',()=>{
 for(const h of [1,2,8,17,33]){
  const {slots,n,count}=grid(h);let i=0;
  for(let depth=0;depth<h;depth++){
   const edge=n-2*depth;
   for(const p of squarePath(edge)){
    const x=p%edge+depth,z=Math.floor(p/edge)+depth;
    const y=depth+Math.max(Math.abs(x-h+1),Math.abs(z-h+1));
    assert.equal(slots[(y*n+z)*n+x],i++);
   }
  }
  assert.equal(i,count);assert.equal(offsets(h),i);
 }
});
test('Оси, межслойные диагонали, фазы и точные сдвиги',()=>{
 const g=grid(8),r=7;
 assert.equal(new Set(vectors('',0,'all').map(String)).size,26);
 for(const scope of ['A','B','C','D','E','F','CD','EF','volume','shared','parts']){
  for(const phase of [0,1,2,3,4,'each']){
   for(const dir of ['X','Y','Z','XY','XZ','YZ','XYZ']){
    const plan=prepare(g,{scope,phase,dir}),period='01011100',word='011';
    const hit=find(plan,period,word);
    if(!hit){assert.equal(plan.groups.length,0,scope+'/'+phase+'/'+dir);continue}
    if(scope==='shared')assert.ok(['CD','EF'].includes(hit.part));
    if(phase==='each')assert.ok(hit.phase);
    const line=hit.cells.map(([x,y,z])=>{
     const k=(y*g.n+z+r)*g.n+x+r;
     if(hit.phase)assert.equal(1+((x+r)&1)+2*((z+r)&1),hit.phase);
     assert.ok(members(x,y,z).includes(hit.part));
     return period[(g.slots[k]+hit.shift)%period.length];
    });
    assert.equal(line.join(''),word);
   }
  }
 }
});
test('Разрыв в центре не склеивает совпадения, пропуск ряда не меняет адрес',()=>{
 const plan=g=>prepare(g,{scope:'volume',phase:0,dir:'Y'});
 const all=grid(4),cut=grid(4,d=>d.y!==1);
 assert.ok(find(plan(all),'0','0000'));
 assert.equal(find(plan(cut),'0','0000'),null);
 assert.equal(cut.slots.at(-1),all.slots.at(-1));
 assert.equal(find(plan(all),'010','1111'),null);
 assert.equal(find(plan(grid(1)),'010','1').shift,1);
 assert.equal(find(plan(grid(1)),'010','1',2),null);
});

test('Вершина A, первый виток по граням и углам, под ним B',()=>{
 const {slots,n}=grid(2);
 const part=[],ring=[];
 for(let y=0;y<2;y++)for(let z=-y;z<=y;z++)for(let x=-y;x<=y;x++){
  const i=slots[(y*n+z+1)*n+x+1];part[i]=members(x,y,z);ring[i]=[x+0,y,z+0];
 }
 assert.equal(part.join(''),'AEADAFACAB');
 assert.deepEqual(ring[0],[0,0,0]);assert.deepEqual(ring[1],[0,1,-1]);
 assert.deepEqual(ring[9],[0,1,0]);
});
