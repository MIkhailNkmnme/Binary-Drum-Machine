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
function scan(width,height,values,word,phaseSkip) {
  result=null;
  worker.onmessage({data:{settings:{rows:[word],mode:"row"},width,height,values,
    phaseOrigin:{levels},includeUnmasked:true,skip:[],phaseSkip}});
  return result.found;
}
const full=new Int8Array(33*25).fill(1);
assert.equal(scan(33,25,full,"111").length,85);
const skipped=scan(33,25,full,"111",{"4/0":[0]});
assert.equal(skipped.length,84);
assert.ok(skipped.every(h=>h.phaseFactor!==4 || h.phase.some(Boolean)));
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
console.log("OK: 85/85, independent phase skips, both rotations on unequal axes");
