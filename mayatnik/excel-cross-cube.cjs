// node mayatnik/excel-cross-cube.cjs
// Четыре числовых креста с единственной общей вершиной в (0,0,0).
'use strict';
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'level-scale.js'),'utf8');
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
const rz=([x,y,z])=>[-y,x,z],rx=([x,y,z])=>[x,-z,y],ry=([x,y,z])=>[z,y,-x];
function build(n){
  const cells=new Map();
  let shared=0;
  for(let i=1;i<=n;i++){
    for(const [x,y,z,v] of row(i)){
      let p=[x,y,z];
      for(let j=0;j<4;j++){
        const k=p.join();
        if(cells.has(k)){
          assert.equal(k,'0,0,0');
          assert.equal(cells.get(k),v);
          shared++;
        }
        cells.set(k,v);
        p=rz(p);
      }
    }
  }
  assert.equal(shared,3);
  const points=[...cells.keys()].map(k=>k.split(',').map(Number));
  const errors=r=>points.filter(p=>cells.get(p.join())!==cells.get(r(p).join())).length;
  const sizes=[0,1,2].map(i=>{
    const a=points.map(p=>p[i]);
    assert.equal(Math.min(...a)+Math.max(...a),0);
    return Math.max(...a)-Math.min(...a)+1;
  });
  assert.deepEqual(sizes,[2*n-1,2*n-1,2**(Math.floor(Math.log2(n))+1)-1]);
  assert.equal(errors(rz),0);
  assert.equal(cells.get('1,0,1'),1);
  assert(!cells.has('1,1,0'));
  console.log({n,sizes,count:cells.size,errorsXYZ:[rx,ry,rz].map(errors)});
  return {cells,points};
}
build(31);
const {cells,points}=build(32);
build(34);
assert.equal(cells.size,2853);
// Две ортогональные проекции. Вдоль луча показываем ближайшую занятую клетку.
const svg=[`<svg xmlns="http://www.w3.org/2000/svg" width="1110" height="670" viewBox="0 0 1110 670" fill="#e2f4ff" font-family="Arial,sans-serif" text-anchor="middle">
<title>Четыре креста при N = 32. Две проекции в кубе 63 × 63 × 63</title>
<rect width="1110" height="670" fill="#08151e"/>
<text x="555" y="37" font-size="26" font-weight="bold">Четыре креста · N = 32 · куб 63 × 63 × 63</text>`];
function view(cx,vertical,depth,title){
  const front=new Map();
  for(const p of points){
    const key=[p[0],p[vertical]].join();
    if(!front.has(key)||front.get(key)[depth]<p[depth])front.set(key,p);
  }
  const draw=['',''];
  for(const p of front.values()){
    const v=cells.get(p.join());
    draw[v]+='M'+(cx+8*p[0]-4)+' '+(348-8*p[vertical]-4)+'h8v8h-8Z';
  }
  svg.push(`<text x="${cx}" y="75" font-size="21">${title}</text>
<rect x="${cx-252}" y="96" width="504" height="504" fill="#101f2b"/>
<path d="${draw[0]}" fill="#47738c" stroke="#08151e" stroke-width=".7"/>
<path d="${draw[1]}" fill="#79e2ea" stroke="#08151e" stroke-width=".7"/>
<rect x="${cx-252}" y="96" width="504" height="504" fill="none" stroke="#fcb46e" stroke-width="2"/>`);
}
view(280,1,2,'Сверху · плоскость XY');
view(830,2,1,'Сбоку · плоскость XZ');
svg.push(`<text x="555" y="642" font-size="20"><tspan fill="#79e2ea">Бирюзовый — 1</tspan>  ·  <tspan fill="#92bcd3">Синий — 0</tspan>  ·  Тёмный фон — пустота  ·  <tspan fill="#fcb46e">Рамка — грань куба</tspan></text></svg>`);
fs.writeFileSync(path.join(__dirname,'excel-cross-cube.svg'),svg.join('\n')+'\n');
