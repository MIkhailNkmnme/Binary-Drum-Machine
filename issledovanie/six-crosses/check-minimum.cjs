// Запуск вместе с координатной проверкой: node check-reversible.cjs --minimum
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const m=require('./minimum.js');
const rays=Array.from({length:256},(_,i)=>m.ray(i+1));
const {owner,fragments}=m.dictionary(rays);
const words=new Set(),codes=new Set();
for(const a of rays)for(let i=0;i<a.length;i++)for(let len=1;len<=8&&i+len<=a.length;len++)words.add(a.slice(i,i+len));
assert.equal(words.size,250);
assert.equal(owner.size,256);
const prefixes=k=>new Map(rays.map((a,i)=>[a.slice(0,k),i]));
assert.equal(rays[232],rays[233].slice(0,1534));
assert.equal(rays[232].length,1534);
assert.equal(prefixes(1534).size,255);
const prefix=prefixes(1535);
assert.equal(prefix.size,256);
const report=['n,ray_length,bits_kept,code,indices_from_0,fragment,fragment_start_from_0,prefix_length,layer_1,layer_2,layer_3,layer_4,pair_tests,mismatches'];
let tests=0;
module.exports=function check(n,file,rev){
  const {code,indices}=m.select(file,n),fragment=fragments[n-1];
  const recovered=m.unpack(code),regen=m.ray(recovered);
  assert.equal(regen,file);
  assert.equal(recovered,n);assert.equal(code.length,Math.min(n,8));
  assert(!codes.has(code));codes.add(code);
  assert(file.includes(fragment)&&fragment.length<=9);
  assert.equal(m.ray(owner.get(fragment)+1),file);
  const start=file.slice(0,1535);
  assert.equal(m.ray(prefix.get(start)+1),file);
  // Восстанавливаем фигуры из заново вычисленного луча.
  const back=rev.decodeRay(regen);
  for(let j=0;j<16;j++){
    const payload=j.toString(2).padStart(4,'0');
    const layer=m.pairLayer(back.radius,payload);
    assert.equal(layer.size,8);
    let decoded='';
    for(let z=back.radius+1;z<=back.radius+4;z++){
      assert(!back.cube.has(rev.canonical(0,0,z)));
      assert.equal(layer.get(-z)+layer.get(z),1);
      decoded+=layer.get(z);
    }
    assert.equal(decoded,payload);
    tests++;
  }
  report.push([n,file.length,code.length,code,indices.join(' '),fragment,file.indexOf(fragment),start.length,...back.counts,back.occupied,16,0].join(','));
  return back;
};
module.exports.finish=()=>{
  assert.equal(codes.size,256);
  assert.equal(tests,4096);
  console.log({pairTests:tests,wordsUpTo8:words.size,codes:codes.size});
  fs.writeFileSync(path.join(__dirname,'minimum.csv'),report.join('\n')+'\n');
};
