"use strict";
const fs=require("node:fs"), path=require("node:path"), crypto=require("node:crypto");
const model=require("./field.js"), sim=model();
const sha=x=>crypto.createHash("sha256").update(x).digest("hex");
const dir=path.join(__dirname,"../romb-motion-cycles");
const kernel=fs.readFileSync(path.join(dir,"calculate.cjs"),"utf8").split("function routeLoop(")[0];
const native=new Function("__dirname","require",kernel+"\nreturn model;")(dir,require)(512,"inward","ordinary",false,0);
const check=[1,2,3,17,64,256,257,258,513,514,1025,1281];
let start, fieldStart, prev, meeting, repeat, route, halfway;
const result={start:257,routePeriod:1024,reference:check};
const asBytes=x=>Buffer.from(x.buffer,x.byteOffset,x.byteLength);
for(let t=1;t<=524545;t++){
  sim.step();
  if(t<=1281){
    native.step();
    if(check.includes(t)){
      const actual=sim.field();
      if(!asBytes(native.bits).equals(asBytes(actual)))throw Error("Reference mismatch "+t+" at "+actual.findIndex((v,i)=>v!==native.bits[i]));
      if(t===257)route=native.key();
      if(t===1281&&native.key()!==route)throw Error("Route mismatch");
    }
  }
  if(t===17)result.field17=sha(sim.field());
  if(t===256)prev=sim.field();
  if(t===257){
    start=sim.bits.slice();meeting=sim.assembly();
    fieldStart=sim.field();
    result.state257=sha(fieldStart);
    result.lastNew=sim.field().reduce((s,v,i)=>s+(v>=0&&prev[i]<0),0);
    if(!result.lastNew)throw Error("Missing last new cell");
  }
  if(t===257+131072){
    const other=sim.assembly();
    const i=other.findIndex((x,k)=>x!==meeting[k]);
    halfway=[i%1046,Math.floor(i/1046),meeting[i],other[i]];
    result.halfFieldDiff=sim.field().reduce((s,v,i)=>s+(v!==fieldStart[i]),0);
    result.halfAssemblyDiff=other.reduce((s,v,i)=>s+(v!==meeting[i]),0);
  }
  if(t>257&&(t-257)%1024===0&&asBytes(sim.bits).equals(asBytes(start))){
    repeat=t;break;
  }
  if(t%65536===0)console.log(t);
}
if(!repeat)throw Error("Period not found");
Object.assign(result,{period:repeat-257,repeat,returned:sha(sim.field()),halfway});
console.log(result);
fs.writeFileSync(path.join(__dirname,"cycle.json"),JSON.stringify(result,null,2)+"\n");
