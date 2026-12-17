// Из корня проекта — node tools/bitfield-checks/ink.cjs
const assert=require('node:assert/strict');global.window={};
require('../../mayatnik/rhomb-ink-lab.js');const {settings,contact,mix}=window.RhombInkLab;
const Z=1<<24,U=2<<24,A=4<<24|255,B=4<<24|0xff00, C=4<<24|0xff0000,o=settings();
const target=[0,U,U|B,Z,Z|B],src=[0,U,U|A,Z,Z|A],expect=[target,[U,Z,Z|B,Z,Z|B],[U,Z|A,Z|mix(o,A,B),Z|A,Z|A],[Z,U,U|B,Z,Z|B],[Z,U,U|B,Z,Z|B]];
for(let x=0;x<5;x++)for(let y=0;y<5;y++)
assert.equal(contact(o,src[x],0,target[y],0),expect[x][y],x+' -> '+y);
for(const a of src)for(const b of src)for(const c of target)assert.equal(contact(o,a,b,c,0),contact(o,b,a,c,0));
for(const [mode,expect] of Object.entries({mean:0x008080,max:0x00ffff,sum:0x00ffff,xor:0x00ffff,first:0x0000ff,last:0x00ff00}))assert.equal(mix(settings({mix:mode}),A,B)&0xffffff,expect);
assert.equal(contact(settings({mix:'sum',palette:'roles',a:'#ff0000',b:'#00ff00',c:'#0000ff'}),U|A,U|A,U|A,0),Z|A|B|C);
assert.equal(contact(o,Z|A,0,U|B,0),U|B);
assert.equal(contact(settings({zeroOne:'kill'}),Z|A,0,U|B,0),Z|B);
console.log('25 contact combinations, 125 symmetric input comparisons, RGB and passive checks OK')

// A swept column has one moving neighbour and one stationary target.
const {nextValue}=require('../../mayatnik/mayatnik-rhomb-animatrix.js');
for(const up of [false,true])for(const mode of ['color','bits']) {
  global.localStorage={getItem:()=>JSON.stringify({mode,empty:'keep',charge:'first',palette:'roles'})};
  const lab=window.RhombInkLab.create();
  const val=Int8Array.from([1,-1,1]), ink=Uint32Array.from([U|A,0,U|A]);
  const block={seed:{val,ink},source:{W:1,H:3}};
  const reset=lab.waveStep(block,null,true,0,up,false,0);
  val.forEach((bit,i)=>reset(i,-1,-1,bit));
  assert.deepEqual(block.source.ink,ink);
  const before=block.source.ink;
  const step=lab.waveStep(block,block.source,false,1,up,false,0);
  const [start,end]=up?[2,0]:[0,2];
  assert.equal(step(start,-1,1,1),1);
  assert.equal(step(1,1,-1,1),1);
  assert.equal(block.source.ink[1],U|(up?B:A));
  assert.equal(step(end,1,1,nextValue(1,1,'xor')),mode==='color'?-1:0);
  assert.equal(block.source.ink[end],mode==='color'?0:Z|mix(o,up?B:A,C));
  assert.deepEqual(before,ink);
}
delete global.localStorage;
console.log('Animatrix up/down, color/bit, rewind and source isolation OK');
