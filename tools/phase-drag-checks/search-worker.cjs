const fs=require("node:fs");
const vm=require("node:vm");
const assert=require("node:assert/strict");
const path=require("node:path");
const file=name=>path.resolve(__dirname,"../../mayatnik",name+".js");
let result;
const worker=vm.createContext({
  MayatnikVariants:require(file("mayatnik-variants")),
  MayatnikLargeSearch:require(file("mayatnik-large-search")),
  Uint32Array, importScripts(){}, onmessage:null,
  postMessage(message){if(message.error)throw Error(message.error);if(message.result) result=message.result;}
});
vm.runInContext(fs.readFileSync(file("mayatnik-rhomb-sequence-search"),"utf8"),worker);
const levels=[1,2,4,8].map(factor=>({factor,origin:[0,0],flips:Array(factor*factor).fill(0)}));
function scan(width,height,values,word,scopes=levels,skip=[]) {
  result=null;
  worker.onmessage({data:{settings:{rows:[word],mode:"row"},width,height,values,
    phaseOrigin:{levels:scopes},includeUnmasked:true,skip}});
  return result.found;
}
const full=new Int8Array(33*25).fill(1);
// The search now records the first hit per query across all active phases.
const first=scan(33,25,full,"111");
assert.equal(first.length,1);
assert.equal(first[0].phaseFactor,1);
assert.equal(scan(33,25,full,"111",levels,[0]).length,0);
for (const level of levels) {
  const {factor}=level;
  for(let id=0;id<factor*factor;id++){
    const [hit]=scan(33,25,full,"111",[{...level,ids:[id]}]);
    assert.equal(hit.phaseFactor,factor);
    assert.deepEqual(Array.from(hit.phase),[id%factor,Math.floor(id/factor)]);
  }
}
// A vertical column becomes a row only after a quarter turn.
// Its source indexes must stay in reading order despite the swapped axes.
const bits=new Int8Array(13*9).fill(-1);
bits[1]=1;bits[27]=0;bits[53]=0;bits[79]=1;bits[105]=1;
const tile=hits=>hits.find(h=>h.phaseFactor===2 && h.phase.join()==="1,0");
assert.ok(!tile(scan(13,9,bits,"11001")));
levels[1].flips[1]=5;
assert.deepEqual(Array.from(tile(scan(13,9,bits,"11001")).cells),[105,79,53,27,1]);
levels[1].flips[1]=6;
assert.deepEqual(Array.from(tile(scan(13,9,bits,"10011")).cells),[1,27,53,79,105]);
console.log("OK: 85/85, shared skips, both rotations on unequal axes");

// The six occupied bits are 100110. Neither alternating subsequence
// occurs in the full line, so each hit identifies one reading mode.
for(let flags=1;flags<8;flags++){
  const values=Int8Array.from([1,-1,0,0,-1,1,1,0]);
  const settings={mode:"row",rows:["100110","010","101"],mask01:!!(flags&2),mask10:!!(flags&4)};
  result=null;
  worker.onmessage({data:{settings,width:values.length,height:1,values,includeUnmasked:!!(flags&1),skip:[]}});
  const expected=settings.rows.filter((_,i)=>flags&(1<<i)).sort();
  assert.deepEqual(Array.from(result.found,h=>h.text).sort(),expected);
}
console.log("OK: full, even and odd occupied positions in all seven combinations");
