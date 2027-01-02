// node issledovanie/six-crosses/check.cjs
// Шесть объёмных крестов. Проверяем всю решётку, включая пустые клетки.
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
const variants=[],hist={};
let csv='x,y,z,bit,sources\n';
for(let mask=0;mask<64;mask++){
  // 0 пусто, 1 бит ноль, 2 бит единица. Наложения проверяем до объединения.
  const grid=new Uint8Array(V),sources=new Uint8Array(V);
  for(let i=0;i<6;i++)for(const p of arms[i][(mask>>i)&1]){
    const k=index(p),value=1+p[3];
    assert(!grid[k]||grid[k]===value,'Конфликт битов');
    grid[k]=value;sources[k]|=1<<i;
  }
  assert.equal(sources[center],63);
  let zeros=0,ones=0,shared=0;
  for(let k=0;k<V;k++)if(grid[k]){
    if(grid[k]===2)ones++;else zeros++;
    if(sources[k]&(sources[k]-1))shared++;
    if(!mask)csv+=xyz(k).join()+','+(grid[k]-1)+','+dirs.filter((_,i)=>sources[k]&(1<<i)).join('|')+'\n';
  }
  // Разборка по исходным направлениям с проверкой точного обратного восстановления.
  for(let i=0;i<6;i++){
    const copy=arms[i][(mask>>i)&1];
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
  variants.push({mask,zeros,ones,shared,rot,all,mismatch});
  const key=rot+'/'+all;
  hist[key]=(hist[key]||0)+1;
  if(mask===0){
    console.log({zeros,ones,shared,rot,all});
    for(const a of [[1,-3,2],[3,2,-1],[-2,1,3],[2,3,1]])console.log(a,mismatch[transforms.findIndex(t=>encode(t.axes)===encode(a))]);
    console.log('points',grid[index([2,0,1])],grid[index([2,-1,0])]);
  }
}
assert.deepEqual(variants.filter(v=>v.rot===12&&v.all===24).map(v=>v.mask),[0,63]);
assert.equal(Math.max(...variants.map(v=>v.rot)),12);
assert.equal(Math.max(...variants.map(v=>v.all)),24);
const first=variants[0];
assert.deepEqual([first.ones,first.zeros,first.shared],[3163,1116,1]);
assert(first.mismatch.every(n=>n===0||n===5952));
console.log(hist);
const save=(file,s)=>fs.writeFileSync(path.join(__dirname,file),s);
save('cells.csv',csv.trimEnd()+'\n');
save('results.json',JSON.stringify({dirs,seed,transforms,variants})+'\n');
