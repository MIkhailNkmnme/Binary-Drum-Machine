// Из корня проекта — node tools/bitfield-checks/contact.cjs
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const c=vm.createContext({performance,postMessage(){},onmessage:null});
const run=code=>vm.runInContext(code,c);
c.importScripts=(...files)=>files.forEach(f=>run(fs.readFileSync('constructor/'+f.split('?')[0],'utf8')));
c.importScripts('cycle.js');
const api=run('Phases');
function part(data,x=0) {
  return {visible:true,blend:'over',x,y:0,extra:0,turn:0,path:'still',hold:1,growth:0,
    phase:{drawn:true,path:[],snap:{w:data.length,h:1,data}}};
}
for (const [contact,result] of [['mix','0011'],['under','0111'],['erase','..11'],['zeros','.011']]) {
  const lower=part('01.1'),top={...part('001.'),contact};
  const getRow=s=>api.snapshot(s).data.slice(3*15+5,3*15+9);
  const p={n:8,layers:[lower,top]};
  const {main,pieces}=api.assemble(p,[],1);
  assert.equal(getRow(main),result);
  assert.equal(pieces[1].hits,2);
  lower.visible=top.visible=false;
  p.layers.push({...part('1'),phase:{group:true,ids:[0,1],path:[]}});
  assert.equal(getRow(api.assemble(p,[],1).main),result);
}
for (const [mode,positions,start,period] of [['stop','-3,-2,-1,-1,-1,-1',3,1],['bounce','-3,-2,-1,-2,-3,-2',1,4]]) {
  const wall=part('0'),mover={...part('1',-3),route:{mode:'loop',points:[[0,0],[5,0]]},barrier:{id:0,mode}};
  const p=c.p={n:8,layers:[wall,mover]};
  const pos=t=>api.assemble(p,[],t).pieces[1].x-7;
  assert.equal(Array.from({length:6},(_,i)=>pos(i+1)).join(),positions);
  const r=run('setup(p);findCycle()');
  assert.equal(r.period,period);
  assert.equal(r.start,start);
  wall.x=1; api.clearContacts();
  assert.equal(pos(4),0);
  wall.path='left'; api.clearContacts();
  assert.equal(pos(6),2);
}
console.log('All four contact rules, hidden groups, zero obstacle, stop, bounce, cache and cycle checks passed');
