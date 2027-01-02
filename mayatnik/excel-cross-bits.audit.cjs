// node mayatnik/excel-cross-bits.audit.cjs
// Координаты «Своя», обратная сборка, проекции по Y и дополнительные нули.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'level-scale.js'),'utf8');
function section(first,last){
  const a=source.indexOf(first),b=source.indexOf(last,a);
  assert(a>=0&&b>a,first);
  return source.slice(a,b);
}
const model=new vm.Script(`
  const mode='snakes',fromBits=()=>true,mirroredSnake=()=>true,showTrace=true,showSpiralOnes=true;
  const rangeActive=()=>false,chessActive=()=>false,chessVisible=()=>true,isSnake=()=>true;
  const xorOn=false,sliceDepth='ones',n=lines.length;
  let sliceDirection=1;
  ${section('const rowEnd=',"get('[data-seq-edit]")}
  ${section('let cross=query','function basePoint(')}
  ${section('function pairedCells(','function drawSliceArrows(')}
  const stack=verticalBits()?ruleStack(n,turn,lines):null;
  const center=i=>!stack?i:i>n?stack.height+1:stack.centers[i];
  const cells=[],zeros=[];
  for(let i=0;i<=n+1;i++){
    if(i>0&&i<=n)pairedCells(mode,i,rowEnd(i,mode),1,(_,k,trail,v)=>{
      const p=decrementPoint(i,k,false,mode);
      cells.push([p.x,center(i)+p.y,p.z,v]);
    });
    crossZeros(i,n,(_,k,p)=>zeros.push([p.x,center(i)+(p.y||0),p.z]));
  }
  const views=[1,-1].map(dir=>{
    sliceDirection=dir;
    return projectSlice(dir===1?1:n,1,n).cells;
  });
  ({cells,zeros,views})
`);
const key=(x,y,z)=>[x,y,z].join();
const rows=['0','1','01','10','010','1101','10001','000101','0111','11'];
let cases=0,bits=0;
for(const turn of [1,2,3,4,5,6]){
  const lines=rows.flatMap(row=>{
    const parts=[];
    for(let end=row.length;end>0;end-=turn)parts.unshift(row.slice(Math.max(0,end-turn),end));
    return parts;
  });
  for(const odd of 'XYZ')for(const even of 'XYZ')for(const oddSign of [1,-1])for(const evenSign of [1,-1]){
    const query=new URLSearchParams({excelCross:'1',excelBitAxes:odd+even,excelOddX:oddSign,excelEvenZ:evenSign});
    const {cells,zeros,views}=model.runInNewContext({query,lines,turn});
    const grid=new Map();
    for(const [x,y,z,v] of cells){
      assert(!grid.has(key(x,y,z)));
      grid.set(key(x,y,z),v);
    }
    let start=1,restored='';
    for(const [index,row] of lines.entries()){
      const axis=index%2?even:odd,sign=index%2?evenSign:oddSign;
      const span=row.length+(row.length%2===0),middle=(span-1)/2;
      for(let j=0;j<span;j++){
        const d=sign*(j-middle);
        const v=grid.get(key(axis==='X'?d:0,axis==='Y'?start+middle+d:start,axis==='Z'?d:0));
        if(!d&&row.length%2===0)assert.equal(v,undefined);
        else restored+=v;
      }
      start+=axis==='Y'?span:1;
    }
    assert.equal(restored,rows.join(''));
    assert.equal(grid.size,restored.length);
    const extra=new Set();
    for(const [x,y,z,v] of cells)if(v)for(const dest of [y-1,y+1]){
      const k=key(x,dest,z);
      if(!grid.has(k))extra.add(k);
    }
    assert.equal(zeros.length,extra.size);
    assert.deepEqual(new Set(Array.from(zeros,p=>p.join())),extra);
    for(const [side,view] of views.entries()){
      const rays=new Map();
      for(const [x,y,z,v] of Array.from(cells).sort((a,b)=>side?b[1]-a[1]:a[1]-b[1])){
        const k=[x,z].join();
        if(!rays.has(k))rays.set(k,{digit:v,ones:0});
        rays.get(k).ones+=v;
      }
      assert.equal(view.size,rays.size);
      for(const [k,r] of rays){
        assert.equal(view.get(k).digit,r.digit);
        assert.equal(view.get(k).ones,r.ones);
      }
    }
    cases++;bits+=cells.length;
  }
}
console.log({cases,bits});

// Полный независимый перебор сборок для малых рядов с сохранением порядка поиска.
const findParts=vm.runInNewContext(section('function* findRowParts(','function mountExcelDepth(')+'\nfindRowParts');
function actual(rows){
  const search=findParts(rows,rows.length-1);
  let step;
  do{step=search.next()}while(!step.done);
  return Array.from(step.value,({row,col,size})=>[row,col,size]);
}
function brute(rows){
  const goal=rows.at(-1),result=[];
  for(let size=goal.length;size;size--){
    if(goal.length%size)continue;
    function tryNext(index){
      if(index===goal.length)return true;
      for(let i=rows.length-2;i>=0;i--){
        for(let j=0;j<=rows[i].length-size;j++){
          if(rows[i].slice(j,j+size)!==goal.slice(index,index+size))continue;
          if(result.some(([r,c])=>r===i&&Math.abs(c-j)<Math.max(2,size)))continue;
          result.push([i,j,size]);
          if(tryNext(index+size))return true;
          result.pop();
        }
      }
      return false;
    }
    if(tryNext(0))return result;
  }
  return [];
}
const strings=n=>Array.from({length:2**(n+1)-2},(_,i)=>(i+2).toString(2).slice(1));
let examples=0;
for(const a of strings(3))for(const b of strings(3))for(const goal of strings(5)){
  const rows=[a,b,goal],parts=actual(rows);
  assert.deepEqual(parts,brute(rows),rows.join('.'));
  if(parts.length)assert.equal(parts.map(([i,j,k])=>rows[i].slice(j,j+k)).join(''),goal);
  examples++;
}
assert.deepEqual(actual(['010','01010','010']),[[1,0,3]]);
assert.deepEqual(actual(['01','010','0110']),[[0,0,2],[1,1,2]]);
assert.deepEqual(actual(['010','00']),[[0,0,1],[0,2,1]]);
assert.deepEqual(actual(['01','10']),[]);
assert.deepEqual(actual(['001','100','001100']),[[0,0,3],[1,0,3]]);
assert.deepEqual(actual(['0',...Array(12000).fill('1'),'0']),[[0,0,1]]);
console.log({examples});

// Граница сохраняет открытый префикс при любом шаге, включая разрыв
// внутри одной исходной строки. Проверяем и адреса, и восстановление после F5.
const wrapped=vm.runInNewContext(`(()=>{
  let sourceRows,sourceLimit,turn,rowIndex=null,cutEnd=null,stripCache='';
  const fromBits=()=>true,rowNumber=i=>i,mode='snakes';
  const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
  ${section('let sourceCount=0;','function setSource(rows,key)')}
  ${section('const bitStarts=[],leftCells=[];','function drawBitLabel(')}
  return (source,width,open,split)=>{
    if(source){
      sourceRows=source;setSourceCount(source.length);openRows=open;wrapBreak=split;
      indexFlatRows(0);
    }else if(open!==undefined)openRows=open;
    turn=width;wrapBits();
    return {lines,open:visibleRows(),split:wrapBreak,bitAddress};
  };
})()`);
let wraps=0,addresses=0;
for(const original of [['010110001101'],['0','11100','010011101','00'],['010101','00','101','0001']]){
  const all=original.join(''),limit=Math.max(...original.map(s=>s.length));
  for(let initial=1;initial<=limit;initial++){
    const rows=wrapped(original,initial,0,0).lines;
    for(let count=1;count<rows.length;count++){
      const prefix=rows.slice(0,count).join('');
      wrapped(original,initial,count,0);
      for(let width=1;width<=limit;width++){
        const state=wrapped(null,width);
        const {lines,open,split,bitAddress}=state;
        assert.equal(lines.slice(0,open).join(''),prefix);
        assert.equal(lines.slice(open).join(''),all.slice(prefix.length));
        assert.equal(lines.join(''),all);
        let serial=0,sourceRow=0,sourceCol=0;
        for(const [r,line] of lines.entries()){
          assert(line.length>0&&line.length<=width);
          for(let col=0;col<line.length;col++){
            if(sourceCol===original[sourceRow].length){sourceRow++;sourceCol=0}
            const a=bitAddress(r+1,col-(line.length-1)/2);
            assert.deepEqual([a.serial,a.row,a.col,a.sourceRow,a.sourceCol],[++serial,r+1,col+1,sourceRow+1,++sourceCol]);
            addresses++;
          }
        }
        const reload=wrapped(original,width,open,split);
        assert.deepEqual(reload.lines,lines);
        assert.equal(reload.open,open);
        wraps++;
      }
    }
  }
}
console.log({wraps,addresses});
