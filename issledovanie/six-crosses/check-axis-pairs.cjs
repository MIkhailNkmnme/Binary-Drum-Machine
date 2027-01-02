// node check-reversible.cjs --pairs
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const pairs=require('./axis-pairs.js'),rev=require('./reversible.js');
const report=['n,radius,axis_length,ray_occupied,empty_per_ray,empty_cells_xyz,capacity_bits,whole_bytes,remaining_bits,layer_1,layer_2,layer_3,layer_4,filled_layer_4,cases,mismatches,between_cells_bits,old_pairs_now_occupied'];
let sum=0,cases=0,previous='',changed=0;
// Считываем непосредственно шесть лучей модели, до любых операций с данными.
module.exports=function check(n,cells,r){
  const lines=Array.from({length:3},()=>Array(2*r+1).fill('.'));
  for(let i=0;i<cells.length;i+=5){
    const x=cells[i],y=cells[i+1],z=cells[i+2];
    const bit=String(rev.vote[cells[i+4]]);
    if(!y&&!z)lines[0][r+x]=bit;
    if(!x&&!z)lines[1][r+y]=bit;
    if(!x&&!y)lines[2][r+z]=bit;
  }
  const axis=lines[0].join('');
  for(const line of lines)assert.equal(line.join(''),axis);
  const holes=lines[0].filter(c=>c==='.').length/2,c=3*holes;
  const half=axis.slice(r),inside=c-3*(half.length-half.replace(/\.+$/,'').length);
  let lost=0;
  for(let i=1;i<previous.length;i++)if(previous[i]==='.'&&half[i]!=='.')lost+=3;
  if(lost)changed++;
  previous=half;
  assert.equal(pairs.capacity(axis),c);
  assert.throws(()=>pairs.encode(axis,'0'.repeat(c+1)));
  let state=n,random='';
  for(let i=0;i<c;i++){
    state=(Math.imul(1664525,state)+1013904223)>>>0;
    random+=state>>>31;
  }
  const samples=new Set([random,random.slice(0,inside),Array.from(random,b=>String(1-b)).join(''),'0'.repeat(c),'1'.repeat(c),'10'.repeat(c).slice(0,c),'',random.slice(0,-1),random.slice(0,c>>1)]);
  if(c>0&&c<=12)for(let k=0;k<2**c;k++)samples.add(k.toString(2).padStart(c,'0'));
  let base;
  for(const bits of samples){
    const packed=pairs.encode(axis,bits),out=packed.split('\n');
    // Независимая проверка записи. Нельзя менять исходную клетку или
    // заполнять неиспользованную пару. Центр проверяем на всех трёх осях.
    let j=0;
    for(let d=0;d<=r;d++)for(let a=0;a<3;a++){
      let lo=lines[a][r-d],hi=lines[a][r+d];
      if(hi==='.'&&j<bits.length){hi=bits[j++];lo=String(1-Number(hi))}
      if(out[a][r-d]!==lo||out[a][r+d]!==hi)throw Error([n,a,d].join(' '));
    }
    assert.equal(j,bits.length);
    const decoded=bits===random?pairs.restore(packed):pairs.split(packed);
    assert.equal(decoded.bits,bits);
    assert.equal(decoded.axis,axis);
    if(decoded.base)base=decoded.base;
    cases++;
  }
  assert.equal(base.n,n);
  assert.equal(base.radius,r);
  sum+=c;
  report.push([n,r,2*r+1,r+1-holes,holes,c*2,c,Math.floor(c/8),c%8,...base.counts,base.occupied,base.occupied+2*c,samples.size,0,inside,lost].join(','));
  return base;
};
module.exports.finish=()=>{
  assert.equal(report.length,257);
  console.log({sum,cases,changed});
  fs.writeFileSync(path.join(__dirname,'axis-pairs.csv'),report.join('\n')+'\n');
};
