// Из корня проекта — node tools/bitfield-checks/marks.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const phases = vm.runInNewContext(fs.readFileSync('mayatnik/mayatnik-core.js','utf8')+'\n'+fs.readFileSync('constructor/phases.js','utf8')+'\nPhases');
const p = {n:8,cycles:3,duration:'fixed',time:phases.temporal(),onlyMarks:true,marks:[2,13,32,135]};
for (const [end,count] of [[undefined,3],[15,2],[32,3],[135,4]]) {
  const line=phases.timeline(p,end);
  assert.equal(line.count,count);
  assert.equal(line.snap(3),13);
  assert.equal(line.snap(200),p.marks[count-1]);
  for (let i=1;i<=count;i++) assert.equal(line.position(line.at(i)),i);
}
assert.equal(phases.timeline(p,1).first,1);
p.duration='forever';
assert.equal(phases.timeline(p).last,135);
assert.equal(phases.timeline(p).open,false);
p.onlyMarks=false;
p.finals=true;
p.time={period:4,offset:2};
const line=phases.timeline(p);
assert.equal(line.at(1),30);
assert.equal(line.at(2),90);
assert.equal(line.position(150),3);
assert.equal(line.snap(31),90);
const bits=Int8Array.from({length:120},(_,i)=>i%3-1);
const phase={path:[],t:13,snap:phases.snapshot({bits,w:15,h:8})};
p.layers=[{phase,path:'still',hold:1,visible:true,turn:0,x:0,y:0,blend:'over'}];
bits.fill(-1);
assert.equal(phases.snapshot(phases.assemble(p,[],32).main).data,'.01'.repeat(40));
console.log('Sparse marks, bounds, pass filters and independent full-frame snapshot OK');
