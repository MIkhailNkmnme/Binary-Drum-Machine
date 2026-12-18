// node tools/bitfield-checks/salut.cjs
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const env=vm.createContext({window:{},importScripts(){},onmessage:null,Uint8Array,Int8Array,Uint32Array});
const run=code=>vm.runInContext(code,env);
for(const file of ['mayatnik/mayatnik-core.js','issledovanie/salut/field.js','constructor/engine.js','constructor/phases.js']) run(fs.readFileSync(file,'utf8'));
const ref=run('window.SalutField.frame(0,{centered:true})');
const core=run('MAYATNIK');
for(const n of [8,16,32,64,128,256]){
  const layer={salut:true,seed:'1',rule:90,mode:'xor',hold:1,path:'pend',growth:0,shift:0};
  env.p={n,layers:[layer],duration:'fixed',cycles:1,time:{offset:1,period:1}};
  run('configure(p)');
  const f=core.field(2*n,n,'empty');
  core.seedSalut(f);
  assert.deepEqual(run('raster(fields[0])'),f.val);
  assert.equal(run('Phases.timeline(p).first'),0);
  assert.equal(run('Phases.timeline(p).count'),2*n+1);
  assert.equal(f.val.filter(x=>x===1).length,n*(n+1)/2);
  assert.equal(f.val.filter(x=>x===0).length,n*(n+1)/2);
  if(n===64) for(let r=0;r<n;r++){
    const row=ref.val.slice(r*n,(r+1)*n).filter(b=>b>=0);
    assert.equal(row.length,r+1);
    for(let k=0;k<=r;k++){
      const i=2*r*n+n-1-r+2*k;
      assert.equal(f.val[i],row[k]);assert.equal(f.val[i+1],1-row[k]);
    }
  }
  for(let t=0;t<8;t++){
    core.cone(f,n-1+core.offset('pend',t),n,null,0,null,0,'xor');
    run('advance()');
    assert.equal(Buffer.compare(Buffer.from(run('raster(fields[0])')),Buffer.from(f.val)),0,'N='+n+' step '+(t+1));
  }
  console.log(n,'OK');
}
