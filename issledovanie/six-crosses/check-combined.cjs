// node issledovanie/six-crosses/check-combined.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const g=require('./geometry.js'),mix=require('./combined.js');
const read=name=>g.table(fs.readFileSync(path.join(__dirname,name+'.csv'),'utf8'));
const {cross,line}=read('range'),{antenna}=read('antennas');
const stats=[cross,line,antenna],models=stats.map((s,i)=>g.make(i===1,s,i===2));
const combo=mix.make(models,stats);
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../../mayatnik/level-scale.js'),'utf8');
const start=source.indexOf('let cross=query'),end=source.indexOf('function ruleText(',start);
assert(start>0&&end>start);
const limit=256;
const excel=['1Z1X','1Z1Z','1X1Y'].map(rule=>vm.runInNewContext('const showTrace=true;'+source.match(/const splitCount=i=>.*?;/)[0]+
  source.slice(start,end)+`
  (n=>{
    turn=Math.floor(Math.log2(n));
    const stack=ruleStack(n,turn);
    const terms=[];
    ruleCells(n,ruleEnd(n),(_,j,trail,bit)=>{
      const {x,y,z}=rulePoint(n,j);
      terms.push([x,stack.centers[n]-stack.centers[1]+y,z,bit]);
    });
    return {terms,radius:stack.height-1};
  })`,{query:new URLSearchParams('excelCross=1&excelRules='+rule),turn:0}));

// Независимый эталон из функций Excel. Для каждой позиции фиксируем
// номер появления и значение каждой из трёх фигур в орбите куба.
const base=antenna[256].side,orbit=new Map();
const key=(a,b,c)=>a+base*(b+base*c);
function canonical(x,y,z){
  const a=Math.abs(x),b=Math.abs(y),c=Math.abs(z);
  const lo=Math.min(a,b,c),hi=Math.max(a,b,c);
  return key(lo,a+b+c-lo-hi,hi);
}
for(let n=1;n<=limit;n++)for(let f=0;f<3;f++){
  for(const [x,y,z,v] of excel[f](n).terms){
    const k=canonical(x,y,z);
    if(!orbit.has(k))orbit.set(k,{born:[257,257,257],digits:[0,0,0],seen:0});
    const o=orbit.get(k);
    if(o.born[f]!==257)assert(o.born[f]===n&&o.digits[f]===v+1);
    o.born[f]=n;o.digits[f]=v+1;
  }
}
const patterns=Array.from({length:27},(_,i)=>i.toString(3).padStart(3,'0').split('').map(c=>'_01'[c]).join(''));
const labels=['n','side','union','empty','all_equal','two_equal_only','one_only','conflicts','three_conflict',
  'only_1','only_2','only_3','eq12','ne12','eq13','ne13','eq23','ne23','symmetries',...patterns.slice(1).map(s=>'bits_'+s)];
const csv=[labels.join(',')],ref=[],unique=new Set(),saved=[];
let last=0;
for(let n=1;n<=limit;n++){
  const {cells,hist,counts,single,pairs,threeConflict}=combo.get(n);
  for(let i=last;i<cells.length;i+=5){
    const x=cells[i],y=cells[i+1],z=cells[i+2],k=key(x,y,z);
    assert(!unique.has(k));unique.add(k);
    const o=orbit.get(canonical(x,y,z));
    assert(o&&Math.min(...o.born)===n);o.seen++;
    ref.push(o);
  }
  last=cells.length;
  const exact=Array(27).fill(0),rebuilt=[0,0,0],groups=[0,0,0,0,0];
  for(let i=0;i<ref.length;i++){
    const {born,digits}=ref[i];
    const a=born[0]<=n?digits[0]:0,b=born[1]<=n?digits[1]:0,c=born[2]<=n?digits[2]:0;
    const code=9*a+3*b+c;
    if(cells[5*i+4]!==code)throw Error('Биты '+[n,i]);
    if(cells[5*i+3]!==mix.types[code].paint)throw Error('Цвет '+[n,i]);
    exact[code]++;
    rebuilt[0]+=Number(!!a);rebuilt[1]+=Number(!!b);rebuilt[2]+=Number(!!c);
  }
  for(let i=1;i<27;i++){
    const p=patterns[i].replaceAll('_','');
    const group=p.includes('0')&&p.includes('1')?4:4-p.length;
    groups[0]+=exact[i];groups[group]+=exact[i];
    assert.equal(mix.types[i].pattern,patterns[i].replaceAll('_','·'));
  }
  assert.deepEqual(groups,counts);
  assert.deepEqual(rebuilt,stats.map(s=>s[n].occupied));
  assert.deepEqual([...hist],exact);
  assert.equal(counts[0],counts[1]+counts[2]+counts[3]+counts[4]);
  assert.equal(counts[3],single.reduce((a,b)=>a+b));
  assert.equal(counts[4]===0,n<=3);
  assert.equal(counts[1],exact[13]+exact[26]);
  for(const code of [10,11,19,20])assert.equal(exact[code],0);
  if(n===4){
    const bad=mix.filter(cells,'conflict');
    assert.equal(bad.length,30);
    for(let i=0;i<bad.length;i+=5){
      assert.deepEqual(Array.from(bad.slice(i,i+3),Math.abs).sort(),[0,0,3]);
      assert.equal(patterns[bad[i+4]],'001');
    }
  }
  const side=antenna[n].side;
  const row=[n,side,counts[0],side**3-counts[0],...counts.slice(1),threeConflict,...single,...pairs.flat(),48,...exact.slice(1)];
  assert.equal(row.length,labels.length);csv.push(row.join(','));saved[n]=exact;
}
// Каждая орбита присутствует целиком, включая зеркальные копии.
// Вся тройка битов и все три момента появления одинаковы внутри орбиты.
for(const [k,o] of orbit){
  const a=k%base,b=Math.floor(k/base)%base,c=Math.floor(k/(base*base));
  const permutations=a===c?1:a===b||b===c?3:6;
  assert.equal(o.seen,permutations*2**[a,b,c].filter(Boolean).length);
}
for(const n of [256,1,7,142,3,255,128,2,256]){
  const {cells,hist,counts}=combo.get(n);
  assert.deepEqual([...hist],saved[n]);assert.equal(cells.length,5*counts[0]);
  for(let i=0;i<5;i++)assert.equal(mix.filter(cells,mix.groups[i]).length,5*counts[i]);
}
console.log('OK · 256 × 48 ·',unique.size,'позиций,',orbit.size,'орбит');
fs.writeFileSync(path.join(__dirname,'combined.csv'),csv.join('\n')+'\n');
