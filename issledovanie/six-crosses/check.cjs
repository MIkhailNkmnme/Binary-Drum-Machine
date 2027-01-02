// node issledovanie/six-crosses/check.cjs
// Шесть и двенадцать объёмных крестов. Проверяем всю решётку, включая пустые клетки.
'use strict';
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'../../mayatnik/level-scale.js'),'utf8');
const begin=source.indexOf('let cross=query'),end=source.indexOf('function ruleText(',begin);
assert(begin>=0 && end>begin);
const model='const showTrace=true,turn=5;'+source.match(/const splitCount=i=>.*?;/)[0]+source.slice(begin,end);
const row=require('node:vm').runInNewContext(model+`
  (n=>{
    const out=[];
    ruleCells(n,ruleEnd(n),(i,j,t,v)=>{
      const {x,z}=rulePoint(n,j);
      out.push([x,n-1,z,v]);
    });
    return out;
  })
`,{query:new URLSearchParams('excelCross=1&excelRules=1Z1X')});

// Независимое восстановление дерева от листьев к центру.
function tree(n){
  if(n===1)return [[0,0,1]];
  const bit=n%2,side=tree((n-bit)/2),axis=1-bit;
  const step=1+Math.max(...side.map(p=>p[axis]));
  const branch=s=>side.map(p=>{const q=p.slice();q[axis]+=s*step;return q});
  return [...branch(-1),[0,0,bit],...branch(1)];
}
const seed=[];
for(let n=1;n<=32;n++){
  const got=Array.from(row(n),p=>Array.from(p,v=>v||0));
  assert.deepEqual(got,tree(n).map(([x,z,v])=>[x,n-1,z,v]));
  for(const [x,y,z,v] of got)seed.push([y,z,x,v]); // расстояние, чётная ось, нечётная ось
}
assert.equal(seed.length,714);
const D=63,V=D**3,center=(V-1)/2;
const index=([x,y,z])=>center+x+D*y+D*D*z;
const xyz=k=>[k%D-31,Math.floor(k/D)%D-31,Math.floor(k/(D*D))-31];
const encode=([x,y,z])=>[x,y,z].join();
const dirs=['+X','−X','+Y','−Y','+Z','−Z'];
const arms=dirs.map((_,i)=>[0,1].map(s=>{
  const a=i>>1;
  const out=seed.map(([r,e,o,v])=>{
    const p=[0,0,0];
    p[a]=i%2?-r:r;
    p[(a+1+s)%3]=e;
    p[(a+2-s)%3]=o;
    return [...p,v];
  });
  const set=new Set(out.map(p=>p.join()));
  assert.equal(set.size,714);
  for(const p of out)for(const j of [(a+1)%3,(a+2)%3]){
    const q=p.slice();q[j]*=-1;
    assert(set.has(q.join())); // знаки поперечных осей не дают новых вариантов
  }
  return out;
}));
// Все перестановки осей со знаками. Определитель +1 для поворота.
const transforms=[];
for(const [x,y,z,parity] of [[1,2,3,1],[2,3,1,1],[3,1,2,1],[1,3,2,-1],[2,1,3,-1],[3,2,1,-1]])
  for(const a of [1,-1])for(const b of [1,-1])for(const c of [1,-1])
    transforms.push({axes:[x*a,y*b,z*c],det:parity*a*b*c});
assert.equal(new Set(transforms.map(t=>encode(t.axes))).size,48);
assert.equal(transforms.filter(t=>t.det===1).length,24);
const maps=transforms.map(({axes})=>{
  const m=new Uint32Array(V),seen=new Uint8Array(V);
  for(let k=0;k<V;k++){
    const p=xyz(k);
    const j=index(axes.map(a=>Math.sign(a)*p[Math.abs(a)-1]));
    if(seen[j]!==0)throw Error('Перестановка не взаимно однозначна');
    seen[j]=1;m[k]=j;
  }
  return m;
});
// У двух ориентаций одного направления поперечные оси меняются местами.
// Сохраняем маску всех источников. Ни XOR, ни приоритет одного из них не применяются.
const variants=[],hist={};
const save=(file,s)=>fs.writeFileSync(path.join(__dirname,file),s);
function verify(copies,labels,file){
  const grid=new Uint8Array(V),sources=new Uint16Array(V),multiplicity=new Uint8Array(V);
  for(const [i,copy] of copies.entries())for(const p of copy){
    const k=index(p),value=1+p[3];
    assert(!grid[k]||grid[k]===value,'Конфликт битов в '+xyz(k));
    assert(!(sources[k]&(1<<i)));
    grid[k]=value;sources[k]|=1<<i;multiplicity[k]++;
  }
  assert.equal(sources[center],(1<<copies.length)-1);
  let zeros=0,ones=0,shared=0;
  const overlaps={};
  let csv='x,y,z,bit,sources\n';
  for(let k=0;k<V;k++)if(grid[k]){
    if(grid[k]===2)ones++;else zeros++;
    const m=multiplicity[k];
    if(m>1)shared++;
    overlaps[m]??=[0,0];
    overlaps[m][grid[k]-1]++;
    if(file)csv+=xyz(k).join()+','+(grid[k]-1)+','+labels.filter((_,i)=>sources[k]&(1<<i)).join('|')+'\n';
  }
  // Проверяем обратную сборку с сохранением всех общих клеток.
  for(const [i,copy] of copies.entries()){
    assert.equal(copy.length,sources.reduce((s,b)=>s+((b>>i)&1),0));
    for(const p of copy){
      const k=index(p);assert(sources[k]&(1<<i));assert.equal(grid[k],p[3]+1);
    }
  }
  const mismatch=maps.map(map=>{
    let count=0;
    for(let k=0;k<V;k++)count+=Number(grid[k]!==grid[map[k]]);
    return count;
  });
  const rot=mismatch.filter((n,i)=>!n&&transforms[i].det===1).length;
  const all=mismatch.filter(n=>!n).length;
  if(file)save(file,csv);
  const stats={zeros,ones,shared,rot,all,mismatch};
  if(copies.length===12){
    stats.empty=V-zeros-ones;
    // Координаты 6 граничных плоскостей. На каждой ровно две осевые линии.
    for(let a=0;a<3;a++)for(const side of [-31,31]){
      for(let u=-31;u<=31;u++)for(let v=-31;v<=31;v++){
        const p=[u,v];p.splice(a,0,side);
        const expected=u===0||v===0?1+Math.abs(u+v)%2:0;
        assert.equal(grid[index(p)],expected);
      }
    }
    stats.overlaps=overlaps;
    stats.multiplicityMismatch=maps.map(map=>{
      let count=0;
      for(let k=0;k<V;k++)count+=Number(multiplicity[k]!==multiplicity[map[k]]);
      return count;
    });
    assert(stats.multiplicityMismatch.every(n=>n===0));
    assert.equal(grid[index([2,0,1])],2);
    assert.equal(grid[index([2,-1,0])],2);
  }
  return stats;
}
for(let mask=0;mask<64;mask++){
  const copies=arms.map((pair,i)=>pair[(mask>>i)&1]);
  const stats=verify(copies,dirs,mask===0?'cells.csv':null);
  variants.push({mask,...stats});
  const key=stats.rot+'/'+stats.all;
  hist[key]=(hist[key]||0)+1;
}
assert.deepEqual(variants.filter(v=>v.rot===12&&v.all===24).map(v=>v.mask),[0,63]);
assert.equal(Math.max(...variants.map(v=>v.rot)),12);
assert.equal(Math.max(...variants.map(v=>v.all)),24);
const first=variants[0];
assert.deepEqual([first.ones,first.zeros,first.shared],[3163,1116,1]);
assert(first.mismatch.every(n=>n===0||n===5952));
// В CSV буква после / означает ось чётного деления. Оставшаяся ось — нечётная.
const labels=dirs.flatMap((dir,i)=>[1,2].map(step=>dir+'/'+('XYZ'[((i>>1)+step)%3])));
const twelve=verify(arms.flat(),labels,'cells-12.csv');
assert.deepEqual([twelve.rot,twelve.all,twelve.zeros,twelve.ones,twelve.empty],[24,48,2088,5167,242792]);
assert.deepEqual(twelve.overlaps,{1:[1944,4008],2:[144,1158],12:[0,1]});
assert(twelve.mismatch.every(n=>n===0));
console.log(twelve);
save('results.json',JSON.stringify({dirs,seed,transforms,variants,twelve})+'\n');
