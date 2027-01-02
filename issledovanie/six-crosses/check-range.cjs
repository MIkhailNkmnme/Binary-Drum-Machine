// node issledovanie/six-crosses/check-range.cjs
// Для каждого N добавляется только оболочка max(|x|, |y|, |z|) = N − 1.
'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'../../mayatnik/level-scale.js'),'utf8');
const start=source.indexOf('let cross=query'),end=source.indexOf('function ruleText(',start);
assert(start>=0&&end>start);
const model='const showTrace=true,turn=8;'+source.match(/const splitCount=i=>.*?;/)[0]+source.slice(start,end);
function rowGenerator(rule){
  return vm.runInNewContext(model+`
    (n=>{
      const out=[];
      ruleCells(n,ruleEnd(n),(i,j,t,v)=>{
        const {x,z}=rulePoint(n,j);
        out.push([z,x,v]);
      });
      return out;
    })
  `,{query:new URLSearchParams('excelCross=1&excelRules='+rule)});
}
// Второй способ получить координаты без функций интерфейса.
function tree(n,flat){
  if(n===1)return [[0,0,1]];
  const bit=n%2,child=tree((n-bit)/2,flat),axis=flat?0:bit;
  const d=1+Math.max(...child.map(p=>p[axis]));
  const side=s=>child.map(p=>{const q=p.slice();q[axis]+=s*d;return q});
  return [...side(-1),[0,0,bit],...side(1)];
}
const limit=256,base=511,offset=(base**3-1)/2;
const index=(x,y,z)=>offset+x+base*y+base*base*z;
const weights=[1,base,base*base];
const ops=[];
for(const a of [0,1,2])for(const b of [0,1,2])if(a!==b){
  const c=3-a-b;
  for(const i of [-1,1])for(const j of [-1,1])for(const k of [-1,1]){
    ops.push([i*weights[a],j*weights[b],k*weights[c]]);
  }
}
assert.equal(new Set(ops.map(op=>op.join())).size,48);
const pop=Array.from({length:4096},(_,i)=>i.toString(2).split('1').length-1);
const csv32=new Map(fs.readFileSync(path.join(__dirname,'cells-12.csv'),'utf8').trim().split(/\r?\n/).slice(1).map(line=>{
  const [x,y,z,v,list]=line.split(',');
  return [index(+x,+y,+z),[+v,list.split('|').length]];
}));
const geometry=require('./geometry.js');
const stored=process.argv.includes('--viewer')?
  geometry.table(fs.readFileSync(path.join(__dirname,'range.csv'),'utf8')):null;
function check(flat){
  const viewer=stored&&geometry.make(flat,flat?stored.line:stored.cross);
  const generate=rowGenerator(flat?'1Z1Z':'1Z1X');
  const all=[],counts=[0,0],mismatch=ops.map(()=>0);
  let shared=0,visits=0,bound=0,restored=0;
  for(let n=1;n<=limit;n++){
    const r=n-1,w=2**(Math.floor(Math.log2(n))+1)-1;
    const raw=Array.from(generate(n),p=>Array.from(p,v=>v||0));
    assert.deepEqual(raw,tree(n,flat));
    assert.equal(raw.length,w);
    assert.equal(raw.reduce((s,p)=>s+p[2],0),n);
    const cells=new Map(),copies=[];
    for(let arm=0;arm<12;arm++){
      const axis=arm>>2,swap=arm&1,sign=arm&2?-1:1;
      const copy=[];
      for(const [e,o,v] of raw){
        const p=[0,0,0];
        p[axis]=sign*r;
        p[(axis+1+swap)%3]=e;
        p[(axis+2-swap)%3]=swap?-o:o;
        assert.equal(Math.max(...p.map(Math.abs)),r);
        const key=index(...p),cell=cells.get(key)||{p,v,mask:0};
        assert.equal(cell.v,v,'Конфликт значения при N='+n);
        assert(!(cell.mask&(1<<arm)));
        cell.mask|=1<<arm;cells.set(key,cell);
        copy.push([key,v]);visits++;
      }
      copies.push(copy);
    }
    const sizes=new Uint32Array(12);
    for(const [key,cell] of cells){
      const {p,v,mask}=cell;
      cell.count=pop[mask];counts[v]++;
      if(cell.count>1)shared++;
      for(let i=0;i<12;i++)if(mask&(1<<i))sizes[i]++;
      if(!flat&&n<=32){
        assert.deepEqual(csv32.get(key),[v,cell.count]);
        csv32.delete(key);
      }
    }
    for(const [i,copy] of copies.entries()){
      assert.equal(sizes[i],w);
      for(const [key,v] of copy){
        const c=cells.get(key);
        assert(c.mask&(1<<i));assert.equal(c.v,v);restored++;
      }
    }
    // Знаковые перестановки биективны на оболочке. Равенство на её занятой
    // части сохраняет и всё дополнение. Отсутствующая клетка отличается от 0.
    for(const [j,[a,b,c]] of ops.entries()){
      for(const {p:[x,y,z],v,count} of cells.values()){
        const dest=cells.get(offset+x*a+y*b+z*c);
        if(!dest||dest.v!==v||dest.count!==count)mismatch[j]++;
      }
    }
    assert(mismatch.every(n=>n===0));
    // Сверяем буфер, из которого построена 3D-модель, с клетками исходной программы.
    if(viewer){
      const points=viewer.view(n,'before',[1,-3,2]);
      const from=all.length?all.at(-1).occupied:0;
      assert.equal(points.length,5*(from+cells.size));
      for(let i=from*5;i<points.length;i+=5){
        const key=index(points[i],points[i+1],points[i+2]);
        const cell=cells.get(key);
        assert(cell&&cell.v===points[i+3]&&cell.count===points[i+4]);
        cells.delete(key);
      }
      assert.equal(cells.size,0);
    }
    const occupied=counts[0]+counts[1],side=2*n-1;
    bound+=n===1?1:12*w-6-((n&(n-1))===0?12:0);
    assert.equal(visits,restored);
    assert(occupied<=bound);
    if(flat)assert.equal(occupied,bound);
    else assert.equal(occupied===bound,n<=4);
    all.push({n,side,occupied,ones:counts[1],zeros:counts[0],empty:side**3-occupied,
      shared,visits,restored,symmetries:mismatch.filter(x=>x===0).length,errors:mismatch.reduce((a,b)=>a+b),bound});
  }
  if(viewer){
    const {transforms}=JSON.parse(fs.readFileSync(path.join(__dirname,'results.json'),'utf8'));
    assert.equal(transforms.length,48);
    for(const {axes} of transforms)assert.equal(viewer.view(limit,'diff',axes).length,0);
    for(const n of [256,1,5,32,97,255]){
      assert.equal(viewer.view(n,'shared',[1,2,3]).length,5*all[n-1].shared);
      assert.equal(viewer.view(n,'after',[-2,1,3]).length,5*all[n-1].occupied);
    }
    console.log('3D OK',flat?'line':'cross',limit);
  }
  return all;
}
// Независимый выбор правила для каждой пары из шести направлений.
// Проверяем совпадение сборок вплоть до 4-го ряда. Различия на 5-й
// оболочке нельзя изменить добавлением более дальних оболочек.
function checkChoices(){
  const seeds=['1Z1X','1Z1Z'].map(rowGenerator);
  for(let n=1;n<=5;n++){
    const rows=seeds.map(fn=>fn(n));
    let baseShell,largest=0;
    const full=[],best=[];
    for(let mask=0;mask<64;mask++){
      const shell=new Map();
      for(let i=0;i<6;i++){
        const axis=i>>1;
        for(const [a,b,v] of rows[(mask>>i)&1]){
          for(const [u,w] of [[a,b],[-b,a]]){
            const p=[0,0,0];
            p[axis]=(n-1)*(i%2?-1:1);p[(axis+1)%3]=u;p[(axis+2)%3]=w;
            const k=index(...p);
            if(shell.has(k))assert.equal(shell.get(k)[3],v);
            shell.set(k,[...p.map(x=>x===0?0:x),v]);
          }
        }
      }
      if(!mask)baseShell=shell;
      if(n<5)assert.deepEqual(shell,baseShell);
      const symmetric=ops.every(([a,b,c])=>[...shell.values()].every(([x,y,z,v])=>
        shell.get(offset+a*x+b*y+c*z)?.[3]===v));
      if(symmetric)full.push(mask);
      if(shell.size>largest){largest=shell.size;best.length=0}
      if(shell.size===largest)best.push(mask);
    }
    if(n<5)assert.equal(full.length,64);
    else{
      assert.deepEqual(full,[0,63]);assert.deepEqual(best,[63]);
      assert.deepEqual([baseShell.size,largest],[54,78]);
      console.log('N=5, symmetric masks',full,'maximum',best);
    }
  }
}
checkChoices();
const cross=check(false),line=check(true);
assert.equal(csv32.size,0);
for(const n of [1,2,3,4,5,8,16,32,64,128,255,256]){
  const c=cross[n-1];console.log(n,c.occupied,c.ones,c.zeros,c.empty,c.shared,c.bound,c.bound-c.occupied);
}
const fields=Object.keys(cross[0]);
const csv=['mode,'+fields.join(',')];
for(const [mode,rows] of Object.entries({cross,line}))for(const row of rows)
  csv.push([mode,...fields.map(f=>row[f])].join());
fs.writeFileSync(path.join(__dirname,'range.csv'),csv.join('\n')+'\n');
