const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const c=vm.createContext({performance,postMessage(){},onmessage:null});
const run=code=>vm.runInContext(code,c);
c.importScripts=(...files)=>files.forEach(f=>run(fs.readFileSync('constructor/'+f.split('?')[0],'utf8')));
c.importScripts('cycle.js');
const api=run('Phases');
function part(color) {
  return {visible:true,blend:'xor',x:0,y:0,extra:0,turn:0,path:'still',hold:1,growth:0,
    colors:['#000000','#000000',color,'#0000ff'],
    phase:{drawn:true,path:[],snap:{w:1,h:1,data:'1'}}};
}
const a=part('#ff8000'),b=part('#007fff');
const p={n:8,layers:[a,b]}, pos=3*15+7;
const frame=()=>api.assemble(p,[],1).main;
const bits=api.snapshot(frame()).data;
assert.equal(frame().rgb,undefined);
for (const [mode,color] of Object.entries({lower:0xff8000,top:0x007fff,mean:0x808080,add:0xffffff,xor:0xffffff})) {
  p.paintMix=mode;
  const main=frame();
  assert.equal(main.bits[pos],0);
  assert.equal(main.rgb[pos],color);
  assert.equal(api.snapshot(main).data,bits);
  assert(api.sample(main,[3]).rgb.includes(color));
}
b.colors[2]='#ff8000';
assert.equal(frame().rgb[pos],0);
assert.equal(frame().bits[pos],0);
p.paintMix='add';
assert.equal(frame().rgb[pos],0xffff00);
b.contact='under';
assert.equal(frame().rgb[pos],0xff8000);
b.contact='erase';
assert.equal(frame().bits[pos],-1);
assert.equal(frame().rgb[pos],0);
b.contact='mix';
a.visible=b.visible=false;
p.layers.push({...part(),colors:null,phase:{group:true,ids:[0,1],path:[]}});
assert.equal(frame().rgb[pos],0xffff00);
p.layers=[a];a.visible=true;
a.phase.snap={w:1,h:2,data:'11'};
a.turn=1;p.gradient=true;
assert.deepEqual(Array.from(api.assemble(p,[],1).pieces[0].rgb),[0x0000ff,0xff8000]);
p.gradient=false;
assert.deepEqual(Array.from(api.assemble(p,[],1).pieces[0].rgb),[0xff8000,0xff8000]);
p.paintMix='after';
assert.equal(frame().rgb,undefined);
console.log('Layer RGB, black, emptiness, contacts, groups, phases, rotation and snapshot cache OK');
