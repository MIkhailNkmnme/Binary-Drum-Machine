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
