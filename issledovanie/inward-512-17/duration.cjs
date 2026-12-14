// Run from a full checkout with Node.js. No audio, image export or movie encoding.
"use strict";
const fs=require("node:fs"), path=require("node:path"), model=require("./field.js");
const fps=24, sizes=[8,16,32,64,128,256,512,1024], layouts=[1,4,16,64];
function compare(a,b){
  let changes=0;
  for(let i=0;i<a.length;i++)if(a[i]!==b[i])changes++;
  return changes;
}
function measure(n){
  const sim=model(n), start=n/2+1, route=2*n;
  const forward=t=>{while(sim.frame<t)sim.step()};
  forward(start-2);
  const prior=sim.assembly();
  forward(start-1);
  const before=sim.field();
  forward(start);
  const field=sim.field(), assembly=sim.assembly();
  const entered=field.reduce((k,v,i)=>k+Number(v>=0&&before[i]<0),0);
  if(!entered)throw Error("Unconfirmed entry");
  const now=Buffer.from(sim.bits.buffer), first=Buffer.from(now);
  // N² is the candidate bound, not an assigned period. At each return of the
  // two directed branches compare every packed bit, including the lower half.
  let halfDiff,halfFieldDiff,priorDiff;
  for(let delta=route;delta<=n*n;delta+=route){
    if(delta===n*n){
      forward(start+delta-2);
      priorDiff=compare(prior,sim.assembly());
    }
    forward(start+delta);
    if(delta===n*n/2){
      halfDiff=compare(assembly,sim.assembly());
      halfFieldDiff=compare(field,sim.field());
    }
    if(!first.equals(now))continue;
    if(delta!==n*n||!halfFieldDiff||!priorDiff||compare(field,sim.field())||compare(assembly,sim.assembly()))
      throw Error("Check candidate and entry separately for N="+n);
    const repeat=sim.frame, visible=(repeat-1)/2;
    // To include the first repeated instant append one displayed phase.
    // A separate column includes the entire closing group instead.
    const runs=layouts.map(k=>({perState:k,cycle:k*delta/2,beforeRepeat:visible*k,
      throughFirst:visible*k+1,throughGroup:(visible+1)*k}));
    return {n,start,route,period:delta,repeat,entered,halfDiff,halfFieldDiff,priorDiff,runs};
  }
  throw Error("Increase search bound for N="+n);
}
const requested = process.argv.slice(2).map(Number);
if (requested.some(n => !sizes.includes(n))) throw RangeError("Unsupported size");
const previous = requested.length ? require("./duration.json").results : [];
const results = sizes.map(n => {
  const saved = !requested.includes(n) && previous.find(result => result.n === n);
  if (saved) return saved;
  const result = measure(n);
  console.log(n,result.repeat,result.entered,result.halfDiff,result.halfFieldDiff,result.priorDiff);
  return result;
});
const csv=["N;Начало цикла поля;Период;Первый возврат поля;Кадров на состояние;Только цикл;До повтора;С первым повторным кадром;Со всей повторной группой;Кадров в секунду;Секунд с первым повторным кадром"];
for(const r of results)for(const run of r.runs)csv.push([r.n,r.start,r.period,r.repeat,run.perState,run.cycle,
  run.beforeRepeat,run.throughFirst,run.throughGroup,fps,(run.throughFirst/fps).toFixed(6).replace(".",",")].join(";"));
fs.writeFileSync(path.join(__dirname,"duration.csv"),"\ufeff"+csv.join("\n")+"\n");
fs.writeFileSync(path.join(__dirname,"duration.json"),JSON.stringify({fps,results},null,2)+"\n");
