// Run in this directory with Node.js, jszip and @napi-rs/canvas.
"use strict";
const fs=require("node:fs"),path=require("node:path");
const {createCanvas}=require("@napi-rs/canvas");
const {bits,ink}=require("./slots.cjs")(4112);
const {pieces}=require("./data/slots.json");
const prev=require("./blue-levels.json");
require("../../mayatnik/rhomb-blue-layout.js");
require("../../mayatnik/rhomb-tip-layout.js");
const layout=pieces.map(p=>prev.layout.find(q=>q.id===p.id));
const {W,base,owner,index,bottom,parents,draw,phase}=require("./phase256.js")(window.RhombTipLayout,layout);
const N=W*W;
const groups=new Set();
for(const p of parents.values()){
  const raw=p.variants[0].src;
  const sorted=[...raw].sort((a,b)=>a-b);
  for(const {src,order} of p.variants.slice(1)){
    const back=[...src].sort((a,b)=>a-b);
    if(back.some((a,j)=>a!==sorted[j])||new Set(order).size!==4)throw Error("Bad split "+p.id);
    order.forEach(n=>groups.add(n));
  }
  if(p.variants.length!==13)throw Error("Bad option count "+p.id+" "+p.variants.length);
}
console.log("Phases",groups.size);
// Cost h is dominant, then maximise the number of 00 joins (always below N).
const compare=(a,b)=>bits[a]!==bits[b]?N:bits[a]===0?-1:0;
const costs=new Map(),edges=new Map();
for(const [k,p] of parents)if(bottom[k])costs.set(k,new Int32Array(p.variants.length));
let fixed=0;
for(let i=0;i<N;i++){
  const a=owner[i],b=owner[i+1];
  if(i%W===W-1||!bottom[a]||!bottom[b])continue;
  const u=parents.get(a),v=parents.get(b);
  if(a===b){
    if(u)u.variants.forEach(({src},t)=>{
      if(t&&phase(src[index[i]])!==phase(src[index[i+1]]))
        costs.get(a)[t]+=compare(src[index[i]],src[index[i+1]]);
    });
  }else if(!u&&!v)fixed+=compare(base[i],base[i+1]);
  else if(!u||!v){
    const p=u||v;
    p.variants.forEach(({src},t)=>costs.get(p.key)[t]+=compare(src[index[u?i:i+1]],base[u?i+1:i]));
  }else{
    const key=a*100+b;
    if(!edges.has(key))edges.set(key,{a,b,matrix:new Int32Array(13*13)});
    const {matrix}=edges.get(key);
    u.variants.forEach((x,t)=>v.variants.forEach((y,r)=>{
      matrix[t*13+r]+=compare(x.src[index[i]],y.src[index[i+1]]);
    }));
  }
}
// Connected components interact only through the number of divided parents.
// Exhaust each component, then minimise over all allocations of that number.
const unseen=new Set(costs.keys()),components=[];
let opt=[{cost:fixed,choices:{}}];
function keep(table,k,cost,build){
  if(!table[k]||table[k].cost>cost)table[k]={cost,choices:build()};
}
while(unseen.size){
  const group=[unseen.values().next().value];
  for(const key of group){
    unseen.delete(key);
    for(const {a,b} of edges.values()){
      if(a!==key&&b!==key)continue;
      const other=a===key?b:a;
      if(!group.includes(other))group.push(other);
    }
  }
  const links=[...edges.values()].filter(e=>group.includes(e.a));
  components.push(group.map(k=>parents.get(k).id));
  const local=[],selected={};
  function walk(i,k,sum){
    if(i===group.length){
      for(const {a,b,matrix} of links)sum+=matrix[selected[a]*13+selected[b]];
      keep(local,k,sum,()=>Object.fromEntries(group.filter(x=>selected[x]).map(x=>[parents.get(x).id,selected[x]])));
      return;
    }
    const id=group[i];
    costs.get(id).forEach((value,t)=>{selected[id]=t;walk(i+1,k+Number(t!==0),sum+value);});
  }
  walk(0,0,0);
  const next=[];
  opt.forEach((a,i)=>local.forEach((b,j)=>keep(next,i+j,a.cost+b.cost,()=>({...a.choices,...b.choices}))));
  opt=next;
}
console.log(components);
function measure(choices){
  const {src,ids}=draw(choices);
  const errors=[],original=[],inside=[];
  let joined=0,contacts=0;
  for(let i=0;i<N;i++){
    if(i%W===W-1||!bottom[owner[i]]||!bottom[owner[i+1]]||ids[i]===ids[i+1])continue;
    contacts++;
    if(bits[src[i]]!==bits[src[i+1]]){
      errors.push(i);(owner[i]===owner[i+1]?inside:original).push(i);
    }else if(bits[src[i]]===0)joined++;
  }
  return {breaks:errors.length,old:original.length,added:inside.length,joined,contacts,errors};
}
const results=opt.map(({cost,choices},k)=>{
  // Outside the scored area, use the first legal tiling for the other 48 parents.
  if(k===16)for(const [key,p] of parents)if(!bottom[key])choices[p.id]=1;
  const m=measure(choices);
  if(m.breaks*N-m.joined!==cost)throw Error("Cost mismatch");
  console.log(k,m.breaks,m.old,m.added,m.joined,m.contacts,Object.keys(choices).slice(0,16).join(" "));
  return {k,choices,...m};
});
const winner=results.reduce((a,b)=>a.breaks<=b.breaks?a:b);
console.log("Best",winner.k,winner.breaks);
// Reverse the cut of the whole 64-level layer, including the 48 lateral parents.
// The contents of the other levels and empty positions must not change.
for(const result of results){
  const {src,ids}=draw(result.choices);
  const back=new Int8Array(N).fill(-1);
  const seen=new Set();
  let n=0;
  for(let k=0;k<N;k++){
    if(!parents.has(owner[k])){
      if(base[k]!==src[k]||ids[k]!==owner[k])throw Error("Changed exterior");
      continue;
    }
    const raw=src[k];
    if(raw<0||bits[raw]<0||back[raw]!==-1)throw Error("Bad origin "+k);
    if(ids[k]>85){
      if(ids[k]!==phase(raw)+85)throw Error("Wrong child");
      seen.add(ids[k]);
    }
    back[raw]=bits[raw];n++;
  }
  let diff=0;
  for(let k=0;k<N;k++){
    const x=k%W,y=Math.floor(k/W);
    const expected=y<=255&&Math.abs(x-511)<=y?bits[k]:-1;
    diff+=Number(expected!==back[k]);
  }
  if(n!==65536||diff!==0||seen.size!==4*Object.keys(result.choices).length)throw Error("Reassembly failed");
  result.rebuilt=n;result.differences=diff;result.children=seen.size;
  const old=new Set(results[0].errors);
  result.kept=result.errors.filter(k=>old.has(k)).length;
  result.removed=old.size-result.kept;
  result.introduced=result.breaks-result.kept;
  result.orders=Object.entries(result.choices).map(([id,t])=>[id,parents.get(1+layout.findIndex(q=>q.id===id)).variants[t].order]);
  console.log(result.k,result.kept,result.removed,result.introduced);
}
// A baseline pair is unavoidable exactly when the sets of possible bits
// on its two sides are disjoint. Its parents can be selected independently.
function possible(k){
  const p=parents.get(owner[k]);
  return p?new Set(p.variants.map(v=>bits[v.src[index[k]]])):new Set([bits[base[k]]]);
}
const forced=results[0].errors.filter(k=>{
  const right=possible(k+1);
  return ![...possible(k)].some(b=>right.has(b));
});
const fixedBreaks=Math.max(0,Math.ceil(fixed/N));
console.log("Forced positions",forced.length);
console.log("Unchanged coarse seams",fixedBreaks);
const out=(name,content)=>fs.writeFileSync(path.join(__dirname,name),content);
out("phase256.json",JSON.stringify({frame:-4112,layout,components,fixedBreaks,forced,best:winner.k,results}));
function pixels(result){
  const {src}=draw(result.choices);
  const tile=createCanvas(W,W),g=tile.getContext("2d"),im=g.createImageData(W,W);
  const words=new Uint32Array(im.data.buffer);
  for(let k=0;k<N;k++)words[k]=src[k]<0||bits[src[k]]<0?0xff070707:ink[src[k]]||0xff070707;
  g.putImageData(im,0,0);
  return tile;
}
out("phase256-levels.png",pixels(results[16]).toBuffer("image/png"));
// Comparison of the very same crop in the movie palette. Draw markers in a separate pass.
const sheet=createCanvas(1665,562),g=sheet.getContext("2d");
g.fillStyle="#081119";g.fillRect(0,0,sheet.width,sheet.height);
const mint="#78ebd4",white="#eff8ff",dim="#abc0d0",orange="#ffb060",pink="#ff66ad";
function text(x,y,s,size,colour=white,weight=500){
  g.font=weight+" "+size+"px DejaVu Sans";g.fillStyle=colour;g.fillText(String(s),x,y);
}
text(28,41,"−4 112   /   Горизонтальные разрывы в нижней группе",26,white,700);
for(const [i,r] of [results[0],winner,results[16]].entries()){
  const x=28+550*i,y=147;
  text(x,94,r.breaks,40,i===1?mint:white,700);
  text(x+103,91,["Исходная сборка","Деление трёх деталей","Все 256 фаз"][i],22);
  text(x,128,"Между родителями   "+r.old+"     Внутри   "+r.added,18,dim);
  g.drawImage(pixels(r),256,703,511,320,x,y,511,320);
  for(const k of r.errors){
    const xx=x+k%W-256+1,yy=y+Math.floor(k/W)-703;
    g.fillStyle=owner[k]===owner[k+1]?pink:orange;
    g.fillRect(xx-1,yy-1,3,3);
  }
  text(x,496,r.contacts+" пар клеток на швах",18,dim);
}
text(28,539,"■  Между исходными деталями",19,orange);
text(578,539,"■  На новых внутренних швах",19,pink);
text(1128,539,"Палитра фильма   /   один бит на клетку",18,dim);
out("phase256.png",sheet.toBuffer("image/png"));
