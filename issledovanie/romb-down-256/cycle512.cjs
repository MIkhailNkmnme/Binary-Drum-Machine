// Из корня исследования запустите node cycle512.cjs <временный каталог>.
// Штатное построение РомбоМаятника 2, v0.597 (e7bf5e51). Только ручной ход вниз.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const core=path.join(__dirname,'../../mayatnik');
const MAYATNIK=require(path.join(core,'mayatnik-core.js'));
const js=fs.readFileSync(path.join(core,'mayatnik-rhomb-pendulum.js'),'utf8');
const options={singleMiddleRow:true,lowerPairXor:true,buildMode:'xor',middleRowMode:'single'};
const fn=name=>{
  const a=js.indexOf('  function '+name+'(');
  assert(a>0);
  return js.slice(a,js.indexOf('\n  }',a)+4);
};
const draw=new Function('MAYATNIK','options',['addBit','neighboringXor','drawLowerPass','drawPass','finishMiddleAndLower'].map(fn).join('\n')+'\nreturn drawPass;')(MAYATNIK,options);
const dir=process.argv[2];
assert(dir,'Задайте временный каталог');
fs.mkdirSync(dir,{recursive:true});
const side=511,cells=side*side,start=767,period=131068;
const field=MAYATNIK.field(side,side,'empty'),lower=Buffer.from(field.val.buffer);
const both=Buffer.alloc(2*cells,255),file=fs.openSync(path.join(dir,'windows512.raw'),process.argv[3]==='verify'?'r':'w');
const half=period/2,windowFile=path.join(dir,'windows512.raw');
const initial=[],seen=new Map(),changed={};
const digest=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
let first,repeat,firstCycle,repeatCycle;
try {
  for(let t=1;t<=start+period;t++){
    // Прошлая верхняя строка больше не изменится. Её забирает верхнее окно.
    both.copyWithin(0,side,cells);
    lower.copy(both,cells-side,0,side);
    lower.copyWithin(0,side);
    lower.fill(255,cells-side);
    draw(field,256,255,255,'xor',0,0,options,0);
    lower.copy(both,cells);
    if(t<=256)initial.push(Buffer.from(lower));
    const key=digest(lower);
    if(!repeat && seen.has(key)){
      first=seen.get(key);repeat=t;
      assert(lower.equals(initial[first-1]));
    }
    seen.set(key,t);
    if(t===start) firstCycle=Buffer.from(both);
    if(t>=start-side && t<start+half){
      if(process.argv[3]==='verify'){
        const cached=Buffer.allocUnsafe(cells);
        assert.equal(fs.readSync(file,cached,0,cells,null),cells);
        assert(cached.equals(lower));
      }else fs.writeFileSync(file,lower);
    }
    if([start+1,start+2,start+period/2,start+period].includes(t)){
      changed[t]=lower.reduce((n,x,i)=>n+Number(x!==firstCycle[cells+i]),0);
      if(t===start+period)repeatCycle=Buffer.from(both);
    }
  }
} finally {fs.closeSync(file)}
assert.equal(first,256);
assert.equal(repeat,131324);
assert.equal(changed[start+period],0);
assert(firstCycle.equals(repeatCycle));
assert.equal(fs.statSync(path.join(dir,'windows512.raw')).size,(half+side)*cells);
const result={side,first,repeat,start,period,last:start+period-1,changed,
  sha256BothAtStart:digest(firstCycle),sha256BothAfterPeriod:digest(repeatCycle),
  shots:Array.from({length:Math.floor(period/side)},(_,i)=>start+(i+1)*side),remainder:period%side};
fs.writeFileSync(path.join(__dirname,'cycle512.json'),JSON.stringify(result,null,2)+'\n');
console.log(first,repeat,changed,result.sha256BothAtStart);
