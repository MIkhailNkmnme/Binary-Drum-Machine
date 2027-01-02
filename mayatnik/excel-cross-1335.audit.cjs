// node mayatnik/excel-cross-1335.audit.cjs
// Проверка числового креста. Вызываем функции страницы без DOM и без правки приложения.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, 'level-scale.js'), 'utf8');
function section(begin, end) {
  const a = source.indexOf(begin), b = source.indexOf(end, a);
  assert(a >= 0 && b > a, 'Проверьте границы кода страницы ' + begin);
  return source.slice(a, b);
}

function model(custom) {
  const q = new URLSearchParams('excelCross=1');
  if(!custom) q.set('excelRulesOff','1');
  if(custom==='single') q.set('excelRules','1Z1Z');
  return vm.runInNewContext(`
    const mode='snakes', fromBits=()=>false, showTrace=true, showSpiralOnes=true;
    const rangeActive=()=>false, chessActive=()=>false, chessVisible=()=>true;
    const isSnake=()=>true, xorOn=false, sliceDepth='ones';
    let turn=0, sliceDirection=1;
    ${section('const mirroredSnake=', 'const centerValue=')}
    ${section('const rowEnd=', "get('[data-seq-edit]")}
    ${section('let cross=query', 'function basePoint(')}
    ${section('function pairedCells(', 'function drawSliceArrows(')}
    ${section('function crossMotionCell(', 'function drawMotion(')}
    ({
      limit:n=>maxEnd(n,mode),
      end:i=>rowEnd(i,mode),
      row(i,t){
        turn=t;
        const d=Math.min(turn,rowEnd(i,mode)), cells=[];
        pairedCells(mode,i,d,1,(_,j,trail,v)=>{
          const {x,z}=decrementPoint(i,j,false,mode);
          cells.push({x,z,v,j});
        });
        return {cells, text:d?crossMotionCell(i,d).body.replace(/<[^>]*>/g,''):String(i)};
      },
      view(n,t,dir){
        turn=t;
        sliceDirection=dir;
        return projectSlice(dir===1?1:n,1,n).cells;
      }
    })
  `, {query:q});
}

// Независимая сборка от дочерних фигур к родителю.
// Сдвиг равен радиусу поддерева по оси разреза плюс одна клетка.
function reference(n, t, custom) {
  if (!t || n===1) return [{x:0,z:0,v:n}];
  if (!custom && n%2) {
    const middle=reference(n-2,t-1,false);
    const r=middle.at(-1).x;
    const at=(x,v)=>({x,z:0,v});
    return [at(-r-2,1),at(-r-1,0),...middle,at(r+1,0),at(r+2,1)];
  }
  const axis=custom!=='single'&&n%2?'x':'z', child=reference((n-n%2)/2,t-1,custom);
  const offset=1+Math.max(...child.map(c=>c[axis]));
  const side=s=>child.map(c=>({...c,[axis]:c[axis]+s*offset}));
  return [...side(-1),{x:0,z:0,v:n%2},...side(1)];
}

const N=34;
for (const custom of [false,true,'single']) {
  const page=model(custom);
  const end=i=>i===1?0:1+end(custom||i%2===0?(i-i%2)/2:i-2);
  const limit=Math.max(...Array.from({length:N},(_,i)=>end(i+1)));
  assert.equal(page.limit(N),limit);
  let cases=0;
  for(let t=0;t<=limit;t++){
    const layers=[];
    let ones=0, zeros=0;
    for(let i=1;i<=N;i++){
      const label=JSON.stringify({custom,t,i});
      assert.equal(page.end(i),end(i),label);
      const expected=reference(i,t,custom), {cells,text}=page.row(i,t);
      cells.sort((a,b)=>a.j-b.j);
      assert.equal(cells.length,expected.length,label);
      assert.equal(new Set(cells.map(c=>[c.x,c.z].join())).size,cells.length,label);
      assert.equal(cells.reduce((s,c)=>s+c.v,0),i,label);
      assert.equal(text,expected.map(c=>c.v).join(''),label);
      cells.forEach(({x,z,v,j},k)=>{
        const e=expected[k];
        assert(j===k-(cells.length-1)/2 && x===e.x && z===e.z && v===e.v,label);
        if(t>=end(i)) assert(v===0 || v===1,label);
        ones+=Number(v===1);
        zeros+=Number(v===0);
      });
      layers.push(expected);
      cases++;
    }
    for(const dir of [1,-1]){
      const rays=new Map();
      for(const layer of dir===1?layers:[...layers].reverse()){
        for(const {x,z,v} of layer){
          const key=[x,z].join();
          if(!rays.has(key)) rays.set(key,{digit:v,ones:0});
          rays.get(key).ones+=v%2;
        }
      }
      const actual=page.view(N,t,dir);
      assert.equal(actual.size,rays.size);
      for(const [key,{digit,ones}] of rays){
        const cell=actual.get(key);
        assert(cell && cell.digit===digit && cell.ones===ones,JSON.stringify({custom,t,dir,key,digit,ones,cell}));
      }
      if(t===limit && dir===1 && custom==='single') {
        assert.equal(ones,595);
        // По 2^(d+1)−1 клеток в каждом ряду глубины d.
        const cells=1+2*3+4*7+8*15+16*31+3*63;
        assert.equal(zeros,cells-ones);
        assert.equal(rays.size,63);
        for(let z=-31;z<=31;z++) assert(rays.has('0,'+z));
      }
      if(t===limit && dir===1 && !custom) {
        assert.equal(rays.get('0,0').digit,1);
        assert.equal(ones,595);
        assert.equal(zeros,561);
        assert.equal(rays.size,231);
        for(const [z,xMax] of [[0,32],[1,16],[3,6],[5,2],[7,2],[31,0]]){
          for(const side of [-1,1]){
            const row=[...actual.values()].filter(c=>c.z===side*z);
            assert.equal(row.length,2*xMax+1);
            assert(row.every(c=>Math.abs(c.x)<=xMax));
          }
        }
      }
      if(t===limit && dir===1) console.log({custom,limit,cases,ones,zeros,projection:rays.size,
        visibleOnes:[...rays.values()].filter(c=>c.digit===1).length});
    }
  }
}
