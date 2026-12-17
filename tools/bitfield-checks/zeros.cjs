// node tools/bitfield-checks/zeros.cjs
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const core=vm.runInNewContext(fs.readFileSync('mayatnik/mayatnik-core.js','utf8')+'\nMAYATNIK');
for(const mode of ['xor','xnor','or','and']){
  for(const old of [-1,0,1])for(const incoming of [0,1]) {
    const plain=core.accumulateBit(old,incoming,mode);
    for (const pair of [true,false]) for (const empty of [true,false]) {
      const skip=incoming===0 && (old===-1 && empty || old===0 && pair);
      assert.equal(core.accumulateBit(old,incoming,mode,pair,null,0,empty),skip ? -1 : plain);
    }
    assert.equal(core.accumulateBit(old,incoming,mode,true), old===0 && incoming===0?-1:plain);
  }
}
for(const dx of [1,-1])for(const rear of [false,true])for(const front of [false,true]){
  for(const a of [-1,0,1])for(const b of [-1,0,1]){
    const row=Int8Array.from(dx>0?[a,0,b]:[b,0,a]);
    const gate=core.zeroGate(row,3,dx,dx,3,false,rear,front);
    row.fill(1);
    const blocked=(rear&&a!==1)||(front&&b!==1);
    assert.equal(gate(1+dx),blocked);
    assert.equal(core.accumulateBit(b,0,'xnor',true,gate,1+dx),blocked?b:core.accumulateBit(b,0,'xnor',true));
    assert.equal(core.accumulateBit(b,1,'xor',true,gate,1+dx),core.accumulateBit(b,1,'xor'));
  }
}
const m=Int8Array.from([1,1,1,0,0,-1]);
assert(core.zeroGate(m,3,1)(4));
assert.equal(core.zeroGate(m,3,1,1,6,true)(4),true);
const sparse=core.field(7,4,'empty');
core.cone(sparse,3,4,null,0,null,0,'xor',false,null,true);
assert.equal(sparse.val[17],-1);
assert.equal(sparse.val[15],1);
core.cone(sparse,3,4,null,0,null,0,'xor',false,null,true);
assert.equal(sparse.val[9],0); // 1 XOR 1 всё ещё даёт занятый ноль
const f=core.field(7,4,'empty');
core.cone(f,3,4);
assert.equal(f.val[17],0);
core.cone(f,3,4,null,0,null,0,'xor',true);
assert.equal(f.val[17],-1);
console.log('Zero accumulation, directions, row edges, frozen neighbours and cone OK');
