"use strict";
const fs = require("node:fs"), path = require("node:path");
const {createModel, readScene, revision} = require("../../tools/youtube/animatrix-333-cycle/model.cjs");
const {sha, exact, stateAt, firstDifference, counts} =
  require("../../tools/mayatnik-journal/animatrix-letters-cycle-20261211/cycle.cjs");

// Enumerate states in order. Digests only select comparison candidates.
// Reconstruct each candidate and compare all bytes, including empty cells.
function firstRepetition(model) {
  const {seed,step} = model, seen = new Map(), values = seed.slice();
  for (let pass = 0; pass <= 100000; pass++, step(values)) {
    const key = sha(values), candidates = seen.get(key) || [];
    for (const first of candidates) {
      if (exact(stateAt(seed,step,first),values)) return {mu:first, lambda:pass-first, firstRepeatedPass:pass};
    }
    candidates.push(pass);
    seen.set(key,candidates);
    if (pass % 256 === 0) console.log(JSON.stringify({stage:"orbit",pass,width:model.W,height:model.H}));
  }
  throw Error("Orbit exceeded calculation budget");
}
function calculate(file, runtime) {
  const scene = readScene(file), model = createModel(scene,runtime);
  try {
    const cycle = firstRepetition(model), {mu,lambda,firstRepeatedPass} = cycle;
    const state = at => stateAt(model.seed,model.step,at), entry = state(mu);
    const pass = scene.animatrix.pass, representative = pass<mu ? pass : mu+(pass-mu)%lambda;
    const requested = state(pass), matching = state(representative);
    if (!exact(requested,matching)) throw Error("Pass comparison failed");
    const prior = mu ? firstDifference(state(mu-1),state(firstRepeatedPass-1),model.W) : null;
    return {revision,sceneURL:path.basename(file),algorithm:scene.animatrix.algorithm,mode:scene.animatrix.mode,
      apexSeed:scene.animatrix.apexSeed,source:scene.animatrix.sources[0],transportFrame:scene.frame,
      nativeField:{width:model.W,height:model.H,cells:model.seed.length,firstRow:model.firstRow,counts:counts(model.seed),sha256:sha(model.seed)},
      nativeView:model.geometry,cycle,
      proof:{method:"earliest exact repeated full Int8 state; SHA-256 lookup with byte equality of replayed candidates",
        uniqueStates:firstRepeatedPass,entryCounts:counts(entry),entryAndRepeatSha256:sha(entry),precedingDifference:prior},
      requested:{pass,inCycle:pass>=mu,representative,offset:pass<mu?null:(pass-mu)%lambda,allCellsEqual:true,sha256:sha(requested)},
      video:{first:1,last:mu?firstRepeatedPass-1:lambda,rate:3,duplicateClosingPass:false}};
  } finally {model.close();}
}
if (require.main === module) {
  const file = process.argv[2] || path.join(__dirname,"scene-877-url.txt");
  const report = calculate(file,process.env.ROMB_RUNTIME);
  fs.writeFileSync(process.argv[3] || path.join(__dirname,"cycle-877.json"),JSON.stringify(report,null,2)+"\n");
  console.log(JSON.stringify(report));
}
module.exports = {calculate};
