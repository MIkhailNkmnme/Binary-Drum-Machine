// node issledovanie/six-crosses/check-menger.cjs
// Единичная клетка, общий центр, наименьшая охватывающая сторона 3^k, k >= 1.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const g=require('./geometry.js');
const read=name=>g.table(fs.readFileSync(path.join(__dirname,name+'.csv'),'utf8'));
const {cross,line}=read('range'),{antenna}=read('antennas');
const csv=['mode,n,side,k,menger_side,occupied,first_cut,later_cuts,solid_zeros,solid_ones'];
// Номер вырезания клетки, 0 для оставшегося материала. Смотрим от старшего троичного разряда.
function removed(x,y,z,side){
  const h=(side-1)/2;
  x+=h;y+=h;z+=h;
  for(let step=1,d=side/3;d>=1;step++,d/=3){
    if(Number(Math.floor(x/d)%3===1)+Number(Math.floor(y/d)%3===1)+Number(Math.floor(z/d)%3===1)>=2)return step;
  }
  return 0;
}
for(let k=1;k<=3;k++){
  const side=3**k,h=(side-1)/2;
  let solid=0;
  for(let x=-h;x<=h;x++)for(let y=-h;y<=h;y++)for(let z=-h;z<=h;z++)solid+=Number(!removed(x,y,z,side));
  assert.equal(solid,20**k);
}
for(const [name,stats] of Object.entries({antenna,cross,line})){
  const model=g.make(name==='line',stats,name==='antenna');
  let k=1,side=3,start=0,first=0,later=0,bits=[0,0],free=0;
  for(let n=1;n<=256;n++){
    const cells=model.build(n);
    if(stats[n].side>side){
      while(stats[n].side>side){side*=3;k++}
      start=first=later=0;bits=[0,0];
    }
    for(let i=start;i<cells.length;i+=5){
      const x=cells[i],y=cells[i+1],z=cells[i+2],v=cells[i+3];
      const step=removed(x,y,z,side);
      // Независимое геометрическое условие для трёх перпендикулярных сквозных каналов.
      const middle=(side/3-1)/2;
      const channels=Number(Math.abs(x)<=middle)+Number(Math.abs(y)<=middle)+Number(Math.abs(z)<=middle)>=2;
      assert.equal(step===1,channels);
      if(step===1)first++;
      else if(step)later++;
      else bits[v]++;
    }
    start=cells.length;
    assert.equal(first+later+bits[0]+bits[1],stats[n].occupied);
    if(n===2)assert.deepEqual([first,later,...bits],[7,0,0,12]);
    if(name==='antenna'&&n>=3)assert.equal(first,stats[n].occupied);
    if(!bits[0]&&!bits[1])free++;
    csv.push([name,n,stats[n].side,k,side,stats[n].occupied,first,later,...bits].join(','));
    if(n<=3||[5,14,32,256].includes(n))console.log(csv.at(-1));
  }
  console.log(name,'without intersection',free);
}
fs.writeFileSync(path.join(__dirname,'menger.csv'),csv.join('\n')+'\n');
