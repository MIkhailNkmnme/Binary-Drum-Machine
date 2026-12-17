// Из корня проекта — node tools/bitfield-checks/parts.cjs
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const c=vm.createContext({performance,postMessage(){},onmessage:null});
const run=code=>vm.runInContext(code,c);
c.importScripts=(...files)=>files.forEach(f=>run(fs.readFileSync('constructor/'+f.split('?')[0],'utf8')));
c.importScripts('cycle.js');
const api=run('Phases');
const layer={visible:true,blend:'over',x:0,y:0,extra:0,turn:0,path:'still',hold:1,growth:0,
  phase:{drawn:true,path:[],snap:{w:3,h:1,data:'10.'}}};
const pts=[[0,0],[2,0],[2,2]];
for (const [mode,expected,start,period] of [
  ['loop','00 10 20 21 22 11 00 10 20',1,12],
  ['bounce','00 10 20 21 22 21 20 10 00',1,16],
  ['stop','00 10 20 21 22 22 22 22 22',9,1]
]) {
  const a={...layer,route:{mode,points:pts},hold:2};
  const sequence=Array.from({length:9},(_,i)=>api.travel(a,1+i*2).join('')).join(' ');
  assert.equal(sequence,expected);
  for (let t=1;t<25;t+=2) assert.equal(api.travel(a,t).join(),api.travel(a,t+1).join());
  c.p={n:8,layers:[a]};
  const r=run('setup(p);findCycle()');
  assert.equal(r.start,start);
  assert.equal(r.period,period);
  assert.equal(r.repeat,start+period);
}
const group=ids=>({...layer,phase:{group:true,path:[],ids}});
const left={...layer,x:-2,visible:false,colors:['#ffffff']};
const right={...layer,x:2,visible:false};
const inner={...group([0,1]),visible:false};
const outer=group([2,3]);
const p={n:8,layers:[left,right,inner,{...layer,visible:false,y:2},outer]};
const frame=t=>api.assemble(p,[],t).main;
const j=3*15+7;
assert.equal(frame(1).bits[j-3],1);
assert.equal(frame(1).bits[j-2],0);
assert.equal(frame(1).bits[j-1],-1);
assert.equal(frame(1).ink[j-3],0);
assert.equal(frame(1).ink[j+1],1);
inner.x=1;
assert.equal(frame(1).bits[j-3],-1);
assert.equal(frame(1).bits[j-2],1);
inner.x=0;
outer.mirror=true;
assert.equal(frame(1).ink[j+3],0);
outer.colors=['#ffffff'];
assert.equal(frame(1).ink[j+3],4);
outer.route={mode:'bounce',points:[[0,0],[7,0]]};
const generator={...layer,phase:null,rule:90,seed:'1',shift:0,path:'pend',mode:'xor'};
c.p={n:8,layers:[...p.layers,generator]};
const full=run('setup(p);findCycle()');
assert.equal(full.period,840);
assert.equal(full.start,15);
console.log('Drawing, nested groups, own colors, 3 routes, hold and combined period OK');
