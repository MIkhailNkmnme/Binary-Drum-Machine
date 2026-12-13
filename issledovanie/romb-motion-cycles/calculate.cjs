// From a full checkout run node issledovanie/romb-motion-cycles/calculate.cjs.
// Only the numerical kernels are loaded. No browser, DOM or player transport.
"use strict";
const fs = require("node:fs"), path = require("node:path");
const {execFileSync} = require("node:child_process");
const {createHash} = require("node:crypto");
const revision = "1ff62c76c410e3c081255cc3c087f9124ecf6676";
const read = file => execFileSync("git", ["show", revision + ":mayatnik/mayatnik-" + file + ".js"],
  {cwd:__dirname,encoding:"utf8",maxBuffer:4000000}).replaceAll("\r","");
function kernel(file) {
  const mod = {exports:{}};
  new Function("module", read(file))(mod);
  return mod.exports;
}
const code = read("rhomb-pendulum");
function routine(name) {
  const start = code.indexOf("  function " + name + "(");
  const end = code.indexOf("\n  }",start);
  if (start < 0 || end < 0) throw Error(name);
  return code.slice(start,end+4);
}
const routines = `horizontalCenter horizontalMargin narrowHorizontal narrowVertical upperTriangleOnly rhombRows
  triangleSide usesVertexRoute usesVertexSides vertexSequence vertexCorner vertexStepPoint offsetPass axisPoint
  lowerPoint moveBranch separation bounceContactDistance updateBounceContactSide recenterReach recenterPhase
  advanceCenteredSweep advanceAxis simultaneousPasses passAt drawRhomb buildPass drawNarrowPass foldsPassHorizontally
  drawBaseUpTriangle drawUpwardPass drawPass drawCornerCone neighboringXor drawLowerPass finishMiddleAndLower`.split(/\s+/);
const declarations = code.slice(code.indexOf("  const clockwiseVertices"), code.indexOf("  const vertexCombinedControls"));
const model = new Function("MAYATNIK", "MayatnikEdgeFlow", `
"use strict";
${declarations}
const no = () => false;
const fractalActive=no, isVertical=no, splitAxis=no, bounceActive=no, insideBounceActive=no,
  outerBounceActive=no, currentWrap=no, currentWrapY=no, alternatesDirection=no, invalidateContourRegions=no;
const openFieldHeight=false, openFieldWidth=false, legacyHorizontalEdges=false, initialApexSeeds=null;
return function create(n, mode, route, triangleOnly, flags, dry=false) {
  const depth=n/2, options={vertexRoute:route, triangleOnly, triangleSide:"both", buildMode:"xor",
    vertexAntistep:!!(flags&1), vertexBothSides:!!(flags&2), singleMiddleRow:true, lowerPairXor:true, middleRowMode:"single"};
  const isHorizontal=()=>mode!=="off", horizontalMode=()=>mode;
  const field=dry ? {W:2*n-1,H:rhombRows()} : MAYATNIK.field(2*n-1,rhombRows(),"empty");
  let column=n-1, frame=0, routeWrap=false, routeWrapY=false, bounceContactSide=0;
  let firstPaintedRow=field.H, endPaintedRow=0, narrowPassField;
  const branches=mode==="inward" ? [{column:field.W-depth,direction:-1},{column:depth-1,direction:1}]
    : [{column,direction:1},{column,direction:-1}];
  ${routines.map(routine).join("\n")}
  if (dry) passAt=simultaneousPasses=no;
  const vertices=vertexSequence(route,triangleOnly).length;
  return {bits:field.val, step(){ advanceAxis(false); },
    key(){return [frame%vertices,mode==="pendulum" || flags&1 ? frame%2 : 0,
      mode==="recenter" ? recenterPhase(frame) : 0,column,bounceContactSide,
      branches[0].column,branches[0].direction,branches[1].column,branches[1].direction].join(",");}};
}`)(kernel("core"), kernel("edge-flow"));

function routeLoop(args) {
  const state = model(...args,true), seen = new Map();
  for (let at=1;;at++) {
    state.step();
    const key = state.key();
    if (seen.has(key)) return [seen.get(key),at-seen.get(key)];
    seen.set(key,at);
  }
}
function runTo(args,steps) {
  const run = model(...args);
  for (let i=0;i<steps;i++) run.step();
  return run;
}
const bytes = run => Buffer.from(run.bits.buffer);
function exact(args,limit) {
  // Every full return must have the same route phase. Sample just one phase.
  const [prefix,stride] = routeLoop(args);
  const run = runTo(args,prefix), seen = new Map();
  let at=prefix;
  for (;;) {
    const hash = createHash("sha256").update(run.bits).digest("base64");
    const candidates=seen.get(hash) || [];
    for (const first of candidates) {
      if (!bytes(runTo(args,first)).equals(bytes(run))) continue;
      // The first repeated sample fixes the minimum period. Recover the entry
      // between samples by advancing two trajectories one period apart.
      const period=at-first, start=Math.max(prefix,first-stride);
      const a=runTo(args,start), b=runTo(args,start+period);
      for (let i=start;i<=first;i++) {
        if (bytes(a).equals(bytes(b)) && a.key()===b.key()) return {start:i, period};
        a.step(); b.step();
      }
      throw Error("No entry for " + args);
    }
    candidates.push(at);
    seen.set(hash,candidates);
    if (at+stride>limit) return {through:at};
    for(let i=0;i<stride;i++) run.step();
    at+=stride;
  }
}
function calculate(n,mode,route,triangle,flags) {
  if (!flags && mode==="pendulum" && route==="ordinary")
    return {start:n+1,period:(triangle?1:2)*n*n,formula:true};
  if (!flags && route==="baseUp") {
    if (mode==="pendulum") return {start:n+1,period:4*n,formula:true};
    if (mode==="sync") return {start:3*n/2+1,period:2*n,formula:true};
    if (mode==="recenter") return {start:n+1,period:n+1,formula:true};
    if (mode==="off") return {start:1,period:1,formula:true};
  }
  const main=mode==="pendulum" && !flags;
  const budget=main ? 180000000 : flags ? 2500000 : 12000000;
  const cap=Math.min(main ? 1200000 : flags ? 16000 : 75000,Math.floor(budget/(n*n)));
  if (cap<2 || (mode!=="off" && cap<n+1)) return null;
  return exact([n,mode,route,triangle,flags],cap);
}

function extend(prior,n,mode,route,triangle,flags) {
  if(prior?.period) return prior;
  if(mode==="inward" && route==="ordinary" && !triangle && !flags) {
    const measured=require("../inward-512-17/duration.json").results.find(r=>r.n===n);
    if(measured) return {start:measured.start,period:measured.period};
  }
  if(mode==="recenter" && route==="ordinary")
    return {start:n+1,period:(n+1)*(triangle?n/2:n),formula:true};
  const args=[n,mode,route,triangle,flags];
  const main=mode==="pendulum" && !flags;
  const regular=["ordinary","lower","baseUp"].includes(route);
  if (n<=16 || (n===32 && !flags) || (n===64 && !flags && (regular || (main && route==="topSides"))) ||
      (n===128 && !flags && ["ordinary","baseUp"].includes(route))) {
    const result=linear(args,n===128?140:n===64?(main?800:220):n===32 && main?1250:540);
    if(result) return result;
  }
  // A single in-place pass is reversible on a full footprint. For paired
  // passes only use the common row order (or a triangle without a lower half).
  const paired=mode==="double" || mode==="inward";
  if(!flags && route!=="opposing" && (!paired || triangle || route==="ordinary")) {
    return {...prior,start:mode==="off"?1:mode==="sync"?3*n/2+1:["inward","double"].includes(mode)?n/2+1:n+1};
  }
  return prior;
}
// After the footprint is filled, an entire route is affine over GF(2).
// With an extra constant bit we can find the minimal polynomial of this
// particular orbit, without constructing a matrix of the whole field.
const degree = x => x===0n ? -1 : x.toString(2).length-1;
function mod(a,b) {
  const d=degree(b);
  for (let k=degree(a)-d;k>=0;k=degree(a)-d) a^=b<<BigInt(k);
  return a;
}
function quotient(a,b) {
  let q=0n;
  const d=degree(b);
  for(let k=degree(a)-d;k>=0;k=degree(a)-d) {
    q|=1n<<BigInt(k);
    a^=b<<BigInt(k);
  }
  return q;
}
function gcd(a,b,poly=false) {
  while(b) [a,b]=[b,poly ? mod(a,b) : a%b];
  return a;
}
const spread=Array.from({length:256},(_,i)=>BigInt("0b"+i.toString(2).split("").join("0")));
function square(a,p) {
  let y=0n;
  for(let k=0n;a;k+=16n,a>>=8n) y|=spread[Number(a&255n)]<<k;
  return mod(y,p);
}
function powerX(k,p) {
  let a=1n;
  for(const bit of k.toString(2)) {
    a=square(a,p);
    if(bit==="1") a=mod(a<<1n,p);
  }
  return a;
}
function intPower(a,n,m) {
  let y=1n;
  for(;n;n>>=1n,a=a*a%m) if(n&1n) y=y*a%m;
  return y;
}
// Deterministic Miller-Rabin only in its certified 64-bit range.
function prime64(n) {
  if(n>=1n<<64n) return false;
  let odd=n-1n;
  while(!(odd&1n)) odd>>=1n;
  return [2n,325n,9375n,28178n,450775n,9780504n,1795265022n].every(a=>{
    if(a%n===0n) return true;
    let y=intPower(a,odd,n);
    if(y===1n) return true;
    for(let k=odd;k<n-1n;k*=2n,y=y*y%n) if(y===n-1n) return true;
    return false;
  });
}
function factor(n,out) {
  if(n===1n) return true;
  if(prime64(n)) {out.add(n);return true;}
  for(let i=3n;i<2000n;i+=2n) if(n%i===0n) return factor(i,out)&&factor(n/i,out);
  for(let a=2n,b=2n,i=0;i<30000;i++) {
    a=(a*a+1n)%n; b=(b*b+1n)%n; b=(b*b+1n)%n;
    const g=gcd(n,a>b?a-b:b-a);
    if(g>1n && g<n) return factor(g,out)&&factor(n/g,out);
    if(g===n) break;
  }
  return false;
}
const cache=new Map();
function primes(d) {
  if(cache.has(d)) return cache.get(d);
  const m=(1n<<BigInt(d))-1n, out=new Set();
  let left=m;
  for(let i=2;i<d;i++) if(d%i===0) {
    for(const p of primes(i)||[]) while(left%p===0n) {out.add(p);left/=p;}
  }
  if(!factor(left,out)) {
    // Lucas-Lehmer for a prime exponent.
    if(left!==m || !prime64(BigInt(d))) return null;
    let s=4n;
    for(let i=2;i<d;i++) s=(s*s-2n)%m;
    if(s!==0n) return null;
    out.add(m);
  }
  cache.set(d,out);
  return out;
}
function order(p) {
  let result=1n, rest=p, x=2n;
  for(let d=1;rest!==1n;d++) {
    x=square(x,rest);
    const part=gcd(rest,x^2n,true);
    if(part===1n) continue;
    // All remaining irreducible divisors of this gcd have degree d.
    let k=(1n<<BigInt(d))-1n;
    const factors=primes(d);
    if(!factors) return null;
    for(const f of factors) while(k%f===0n && powerX(k/f,part)===1n) k/=f;
    let multiplicity=0;
    for(let g=part;g!==1n;g=gcd(rest,part,true)) {
      rest=quotient(rest,g); multiplicity++;
    }
    for(let j=1;j<multiplicity;j*=2) k*=2n;
    result=result/gcd(result,k)*k;
    x=mod(x,rest);
  }
  return result;
}
function linear(args,limit) {
  const [prefix,stride]=routeLoop(args);
  const run=runTo(args,prefix);
  let base=prefix, empty=run.bits.filter(v=>v<0).length;
  for(let i=1;i<=stride;i++) {
    run.step();
    let left=0;
    for(const v of run.bits) if(v<0) left++;
    if(left!==empty) {base=prefix+i;empty=left;}
  }
  const state=runTo(args,base), vectors=[], pivots=new Map();
  let poly;
  for(let i=0;i<=limit;i++) {
    let v=1n;
    for(const bit of state.bits) v=(v<<1n)|BigInt(bit===1);
    vectors.push(v);
    poly=1n<<BigInt(i);
    while(v) {
      const entry=pivots.get(degree(v));
      if(!entry) break;
      v^=entry.v;poly^=entry.poly;
    }
    if(!v) break;
    if(i===limit) return null;
    pivots.set(degree(v),{v,poly});
    for(let j=0;j<stride;j++) state.step();
  }
  let pre=0,q=poly;
  while(!(q&1n)) {q>>=1n;pre++;}
  const laps=order(q);
  let start=base;
  if(pre) {
    start+=(pre-1)*stride;
    const a=runTo(args,start), b=runTo(args,start);
    // Project to the periodic component one sample before entry.
    // x^(a-1)(q+1) vanishes mod x^a and is x^(a-1) mod q.
    let encoded=0n,mask=(q^1n)<<BigInt(pre-1);
    for(let j=0;mask;mask>>=1n,j++) if(mask&1n) encoded^=vectors[j];
    for(let i=b.bits.length-1;i>=0;i--,encoded>>=1n) if(b.bits[i]>=0) b.bits[i]=Number(encoded&1n);
    while(!bytes(a).equals(bytes(b))) {a.step();b.step();start++;}
  }
  return {start,period:laps ? String(laps*BigInt(stride)) : undefined,degree:degree(poly)};
}
const sizes=Array.from({length:10},(_,i)=>8<<i);
const modes={pendulum:"Маятник",recenter:"К центру",sync:"Подряд",double:"Два подряд",inward:"Навстречу",off:"Оси выключены"};
const routes={ordinary:"Обычный",cw:"По часовой",ccw:"Против часовой",cwRhomb:"Ромб по часовой",opposing:"Встречный обход",lower:"Левая ↔ правая",baseUp:"Снизу вверх",topSides:"Верх ↔ бока"};
function readResults() {
  const source=fs.readFileSync(path.join(__dirname,"results.js"),"utf8").trim();
  return JSON.parse(source.replace(/^window\.RhombMotionCycles\s*=\s*/,"").replace(/;$/,""));
}

// Independent return search: retain every complete state, without sampling
// by route stride, polynomial reduction, formulas or hash comparisons.
function verify({revision:version,rows,sizes}) {
  const assert=require("node:assert/strict");
  assert.equal(version,revision);
  let checked=0,steps=0;
  for (const [key,values] of Object.entries(rows)) {
    const [mode,shape,route,flags]=key.split("/");
    for (const [i,n] of sizes.entries()) {
      const r=values[i];
      if (n>64 || !r?.period || Number(r.period)>20000) continue;
      const seen=new Map(), run=model(n,mode,route,shape==="triangle",Number(flags));
      const start=Number(r.start), period=Number(r.period);
      let firstRepeat=null;
      for (let t=0;t<=start+period;t++) {
        const state=run.key()+"|"+bytes(run).toString("base64");
        if (seen.has(state)) {
          firstRepeat=[seen.get(state),t-seen.get(state)];
          break;
        }
        seen.set(state,t);
        run.step();
        steps++;
      }
      assert.deepEqual(firstRepeat,[start,period],key+" N="+n);
      checked++;
    }
  }
  assert.ok(checked>0);
  console.log({checked,steps});
}
if (process.argv.includes("--verify")) {
  verify(readResults());
  return;
}
const rows={};
const previous=process.argv.includes("--extend") ? readResults().rows : {};
for(const mode in modes) for (const triangle of [false,true]) {
  for(const route in routes) {
    if ((triangle && route==="cwRhomb") || (!triangle && route==="baseUp") || (mode==="off" && route==="ordinary")) continue;
    for(const flags of mode==="pendulum" && route!=="ordinary" ? [0,1,2,3] : [0]) {
      const id=[mode,triangle?"triangle":"rhomb",route,flags].join("/");
      const same=route==="cwRhomb" ? rows[id.replace("cwRhomb","cw")] : null;
      rows[id]=same || sizes.map((n,i)=>{
        const saved=previous[id]?.[i];
        if(saved?.period || saved?.degree) return saved;
        const prior=previous[id] ? (saved?.through ? {through:saved.through} : null) : calculate(n,mode,route,triangle,flags);
        return extend(prior,n,mode,route,triangle,flags);
      });
      if (!flags) console.log(id,rows[id].map(x=>x?.period || "-").join(" "));
    }
  }
}
const output = {revision,sizes,modes,routes,rows};
fs.writeFileSync(path.join(__dirname,"results.js"),"window.RhombMotionCycles = "+JSON.stringify(output)+";\n");
console.log("Exact results",Object.values(rows).flat().filter(x=>x?.period).length);
