// node issledovanie/six-crosses/check-sponge.cjs
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const g=require('./geometry.js'),m=require('./sponge.js');
const read=file=>fs.readFileSync(path.join(__dirname,file+'.csv'),'utf8');
const {cross,line}=g.table(read('range')),{antenna}=g.table(read('antennas'));
const expected=g.table(read('menger')),sets=[];
for(const [name,stats] of Object.entries({cross,line,antenna})){
  const model=g.make(name==='line',stats,name==='antenna');
  for(let n=1;n<=256;n++){
    const side=m.size(stats[n].side),cells=model.build(n),s=m.classify(cells,side);
    const row=expected[name][n];
    assert.equal(row.menger_side,side);
    assert.deepEqual(s.counts,[row.solid_zeros,row.solid_ones]);
    assert.equal(cells.length/5-s.total,row.first_cut+row.later_cuts);
    if(stats[n].side===9){
      const set=new Map();
      for(let i=0;i<cells.length;i+=5)if(!s.solid[i/5])set.set(cells.slice(i,i+3).join(),cells[i+3]);
      sets.push(set);
    }
  }
}
const [a,b,c]=sets;
assert.deepEqual(sets.map(q=>q.size),[169,169,37]);
assert.equal([...a].filter(([p,v])=>b.get(p)===v).length,121);
assert.equal([...a].filter(([p,v])=>b.get(p)===1-v).length,24);
assert.equal([...a.keys()].filter(p=>!b.has(p)).length,24);
assert.equal([...b.keys()].filter(p=>!a.has(p)).length,24);
assert([...c.keys()].every(p=>a.has(p)&&b.has(p)));
// Сравнение ускоренного поиска поверхности с перебором всех кубиков губки.
const blocks=[];
for(let i=0;i<9;i++)for(let j=0;j<9;j++)for(let k=0;k<9;k++){
  if([1,3].every(d=>[i,j,k].filter(v=>Math.floor(v/d)%3===1).length<2))blocks.push([i,j,k]);
}
assert.equal(blocks.length,400);
function brute(origin,dir){
  let first=Infinity;
  for(const cell of blocks){
    let lo=-Infinity,hi=Infinity;
    for(let i=0;i<3;i++){
      if(!dir[i]){
        if(origin[i]<cell[i]||origin[i]>=cell[i]+1){hi=-Infinity;break}
        continue;
      }
      const t=(cell[i]-origin[i])/dir[i],s=(cell[i]+1-origin[i])/dir[i];
      lo=Math.max(lo,Math.min(s,t));hi=Math.min(hi,Math.max(s,t));
    }
    if(lo<hi)first=Math.min(first,lo);
  }
  return first;
}
for(let i=0;i<1200;i++){
  const p=[4.5+5*Math.cos(i*1.31),4.5+5*Math.sin(i*3.17),4.5+4*Math.sin(i*2.5)];
  const d=i<200?[0,0,1]:[Math.cos(i*.741),Math.sin(i*.741),Math.sin(i*1.019)];
  const hit=[],t=brute(p,d);
  assert.equal(m.ray(...p,...d,9,hit),isFinite(t));
  if(isFinite(t))assert(Math.abs(hit[0]-t)<1e-9);
}
console.log('OK · 768 сборок, куб 9³, 1200 лучей');
