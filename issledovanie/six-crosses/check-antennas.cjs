// node issledovanie/six-crosses/check-antennas.cjs [--viewer]
// Извлекаем построение из Excel · 3D и отдельно сверяем буфер 3D, полученный рекурсией.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../../mayatnik/level-scale.js'),'utf8');
const start=source.indexOf('let cross=query'),end=source.indexOf('function ruleText(',start);
assert(start>0&&end>start);
const limit=256;
const excel=vm.runInNewContext('const showTrace=true;'+source.match(/const splitCount=i=>.*?;/)[0]+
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
  })`,{query:new URLSearchParams('excelCross=1&excelRules=1X1Y'),turn:0});
const radius=excel(limit).radius,base=2*radius+1,offset=(base**3-1)/2;
assert(Number.isSafeInteger(base**3)&&radius<32768);
const index=(x,y,z)=>offset+x+base*y+base*base*z;
const ops=[];
for(const [i,j,k] of [[0,1,2],[1,2,0],[2,0,1],[1,0,2],[2,1,0],[0,2,1]]){
  const weights=[1,base,base*base];
  for(const a of [-1,1])for(const b of [-1,1])for(const c of [-1,1])
    ops.push([a*weights[i],b*weights[j],c*weights[k]]);
}
assert.equal(new Set(ops.map(op=>op.join())).size,48);
const rows=[],cells=[],pop=Array.from({length:4096},(_,i)=>i.toString(2).split('1').length-1);
let prev=-1,ones=0,occupied=0,shared=0,visits=0,restored=0;
for(let n=1;n<=limit;n++){
  const {terms,radius:r}=excel(n),shell=new Map();
  assert.equal(terms.reduce((s,t)=>s+t[3],0),n);
  assert.equal(terms.length,2**(1+Math.floor(Math.log2(n)))-1);
  assert.equal(Math.min(...terms.map(t=>t[1])),prev+1);
  assert.equal(Math.max(...terms.map(t=>t[1])),r);
  // Пары вдоль +X, −X, +Y, −Y, +Z, −Z. Вторая копия повёрнута на четверть оборота.
  function copies(emit){
    for(const [t,h,z,v] of terms){
      assert(z===0&&Math.abs(t)<=h&&(v===0||v===1));
      const pts=[[h,t,0],[h,0,t],[-h,t,0],[-h,0,-t],
        [t,h,0],[0,h,-t],[t,-h,0],[0,-h,t],
        [t,0,h],[0,t,h],[t,0,-h],[0,-t,-h]];
      for(let a=0;a<12;a++)emit(...pts[a],v,1<<a);
    }
  }
  copies((x,y,z,v,mask)=>{
    const key=index(x,y,z),p=shell.get(key);
    if(p){
      assert.equal(p[3],v,'Конфликт при N = '+n+' в '+[x,y,z]);
      assert.equal(p[4]&mask,0);p[4]|=mask;
    }else shell.set(key,[x,y,z,v,mask]);
    visits++;
  });
  copies((x,y,z,v,mask)=>{
    const p=shell.get(index(x,y,z));
    assert(p[3]===v&&(p[4]&mask));restored++;
  });
  assert.equal(visits,restored);
  // Слои не пересекаются по max(|x|,|y|,|z|). Все 48 преобразований сохраняют этот максимум.
  // Равенство на занятых клетках при биекции обеспечивает также равенство на пустых.
  for(const [x,y,z,v,mask] of shell.values()){
    const d=Math.max(Math.abs(x),Math.abs(y),Math.abs(z)),count=pop[mask];
    assert(prev<d&&d<=r);
    for(const [a,b,c] of ops){
      const dst=shell.get(offset+a*x+b*y+c*z);
      if(!dst||dst[3]!==v||pop[dst[4]]!==count)throw Error('N = '+n+' · '+[x,y,z]+' · '+[a,b,c]);
    }
    if(count>1)shared++;
    assert(d===0?count===12:count<=2);
    occupied++;ones+=v;
  }
  prev=r;
  const side=2*r+1;
  rows.push({n,side,occupied,ones,zeros:occupied-ones,empty:side**3-occupied,shared,visits,restored,
    symmetries:ops.length,errors:0,conflicts:0});
  if(process.argv.includes('--viewer'))cells.push(shell);
}
const fields=Object.keys(rows[0]);
const csv=['mode,'+fields.join(','),...rows.map(row=>['antenna',...fields.map(f=>row[f])].join(','))].join('\n')+'\n';
if(cells.length){
  const geo=require('./geometry.js'),stats=geo.table(csv).antenna;
  const model=geo.make(false,stats,true);
  for(let n=1;n<=limit;n++){
    const out=model.build(n),shell=cells[n-1];
    assert.equal(out.length,stats[n].occupied*5);
    for(let i=n===1?0:stats[n-1].occupied*5;i<out.length;i+=5){
      const k=index(out[i],out[i+1],out[i+2]),p=shell.get(k);
      assert(p&&p[3]===out[i+3]&&pop[p[4]]===out[i+4]);shell.delete(k);
    }
    assert.equal(shell.size,0);
  }
  const {transforms}=JSON.parse(fs.readFileSync(path.join(__dirname,'results.json'),'utf8'));
  assert.equal(new Set(transforms.map(t=>t.axes.join())).size,48);
  for(const {axes} of transforms)assert.equal(model.view(limit,'diff',axes).length,0);
  console.log('3D OK · 256 × 48');
}
fs.writeFileSync(path.join(__dirname,'antennas.csv'),csv);
for(const n of [1,2,3,4,5,8,16,32,64,128,255,256])console.log(csv.split('\n')[n]);
