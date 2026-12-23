// Reproducing the cut: x,y=0..1022, C=(511,511). Upper cap y=0..255,
// x=511-y..511+y inclusive. A run is measured in a sampled row, not on the screen.
"use strict";
const fs=require("node:fs"),path=require("node:path");
const levelInk=require("./slots.cjs");
const {pieces}=require("./data/slots.json");
const W=1023,C=511;
function inspect(bits,f){
  const expectedRows=new Set([f-2]);
  for(let d=1;d<f;d*=2)expectedRows.add((2*f-2-d)%f);
  const actual=[],missing=[],extra=[],runs=[],rowCount=Array(f).fill(0);
  for(let ay=0;ay<f;ay++)for(let ax=0;ax<f;ax++){
    const n=ay*f+ax+1,predicted=ax%2===0&&expectedRows.has(ay);
    let longest=0;
    for(let y=ay;y<256;y+=f){
      let run=0;
      for(let x=C-y+((ax-C+y)%f+f)%f;x<=C+y;x+=f){
        run=bits[y*W+x]===0 ? run+1:0;
        if(run>longest)longest=run;
      }
    }
    if(longest>=3){
      actual.push(n);rowCount[ay]++;runs.push(longest);
      if(!predicted)extra.push(n);
    }else if(predicted)missing.push(n);
  }
  return {f,rows:[...expectedRows].sort((a,b)=>a-b),rowCount,
    expected:expectedRows.size*f/2,count:actual.length,actual,missing,extra,
    min:runs.length?Math.min(...runs):0,max:runs.length?Math.max(...runs):0};
}
function summary(bits,frame){
  const groups=[2,4,8,16,32,64].map(f=>inspect(bits,f));
  return {frame,found:groups.map(a=>a.count),wrong:groups.map(a=>a.extra.length+a.missing.length)};
}
function write(data){fs.writeFileSync(path.join(__dirname,"rules.json"),JSON.stringify(data,null,2));}
const cache=path.join(__dirname,"rules.json");
if(process.argv.includes("--frames")||!fs.existsSync(cache)){
  const frames=[];
  for(const frame of [4095,4096,4097,4111,4112,4113,4128,4200,7840,9920]){
    const result=summary(levelInk(frame).bits,frame);
    console.log(result);
    frames.push(result);
  }
  write({frames});
}
main();
function main(){
  const {bits,who,offset,order,best}=require("./blue.cjs");
  const levels=[2,4,8,16,32,64,128,256].map(f=>inspect(bits,f));
  const ids=order.map(p=>p.id),n=ids.length;
  const classes=new Map();
  order.forEach((p,i)=>{
    const key=p.w+"x"+p.h;
    if(!classes.has(key))classes.set(key,[]);
    classes.get(key).push(i);
  });
  const pools=Array.from(classes.values()).sort((a,b)=>a.length-b.length);
  const slots=pools.flat(),rank=order.map((_,i)=>slots.indexOf(i));
  const allowed=order.map((_,i)=>pools.find(a=>a.includes(i)));
  const pairs=new Map();
  for(let k=0;k<who.length;k++)for(const d of [1,511]){
    if(k+d>=who.length||d===1&&k%511===510)continue;
    const a=who[k],b=who[k+d];
    if(a<0||b<0||a===b)continue;
    const key=a*n+b;
    if(!pairs.has(key))pairs.set(key,{a,b,h:new Int32Array(n*n),v:new Int32Array(n*n),j:new Int32Array(n*n)});
    const edge=pairs.get(key);
    for(const i of allowed[a])for(const l of allowed[b]){
      const p=order[i].packed[offset[k]],q=order[l].packed[offset[k+d]];
      const at=i*n+l;
      if(p!==q)(d===1?edge.h:edge.v)[at]++;
      else if(d===1&&p===0)edge.j[at]++;
    }
  }
  const here=slots.map(()=>[]);
  for(const e of pairs.values())here[Math.max(rank[e.a],rank[e.b])].push(e);
  const used=Array(n).fill(false),perm=new Int16Array(n);
  const shape=order.map(p=>p.packed.join(""));
  const prior=order.map((p,i)=>allowed[i].filter(k=>shape[k]===shape[i]));
  const hist={},histScore={},histV={},histJ={};
  let count=0,total=0,current=null,min=null,optimized=null,minCount=0,scoreCount=0;
  function walk(depth,h,v,j){
    if(depth===n){
      const score=4*h+v-2*j;
      count++;total+=h;hist[h]=(hist[h]||0)+1;histScore[score]=(histScore[score]||0)+1;
      histV[v]=(histV[v]||0)+1;histJ[j]=(histJ[j]||0)+1;
      if(!current)current={h,v,j,score};
      if(h>min?.h&&score>optimized?.score)return;
      let changes=0;
      for(let a=0;a<n;a++)changes+=Number(shape[a]!==shape[perm[a]]);
      const save=()=>({h,v,j,score,changes,order:Array.from(perm,i=>ids[i])});
      if(!min||h<min.h){min=save();minCount=1;}
      else if(h===min.h){
        minCount++;if(score<min.score||score===min.score&&changes<min.changes)min=save();
      }
      if(!optimized||score<optimized.score){optimized=save();scoreCount=1;}
      else if(score===optimized.score){
        scoreCount++;
        if(h<optimized.h||h===optimized.h&&changes<optimized.changes)optimized=save();
      }
      return;
    }
    const slot=slots[depth],edges=here[depth];
    // Equivalent copies may trade labels without changing a single pixel.
    // Try the earliest unused representative of each identical bit mask.
    for(const idx of allowed[slot]){
      if(used[idx])continue;
      let skip=false;
      for(const prev of prior[idx]){
        if(prev===idx)break;
        if(!used[prev]){skip=true;break;}
      }
      if(skip)continue;
      used[idx]=true;perm[slot]=idx;
      let dh=0,dv=0,dj=0;
      for(const edge of edges){
        const j0=perm[edge.a]*n+perm[edge.b];dh+=edge.h[j0];dv+=edge.v[j0];dj+=edge.j[j0];
      }
      walk(depth+1,h+dh,v+dv,j+dj);used[idx]=false;
    }
  }
  walk(0,0,0,0);
  if(current.score!==best.score)throw Error("Different baseline");
  const avg=total/count;
  // Does a swap change the local cost, or do local changes cancel globally?
  const edges=order.map(p=>{
    let left="",right="",k=0;
    for(let v=0;v<p.h;v++){
      const w=p.w-2*(p.h-1-v);
      left+=p.packed[k]; right+=p.packed[k+w-1]; k+=w;
    }
    return {left,right,base:p.packed.slice(-p.w).join(""),mask:p.packed.join("")};
  });
  const boundaries=pools.map(pool=>{
    const distinct=key=>new Set(pool.map(i=>edges[i][key])).size;
    return {w:order[pool[0]].w,h:order[pool[0]].h,n:pool.length,
      masks:distinct("mask"),left:distinct("left"),right:distinct("right"),base:distinct("base")};
  });
  const variable=[];
  for(const e of pairs.values()){
    const costs=new Set();
    for(const i of allowed[e.a])for(const j of allowed[e.b]){
      if(i===j)continue;
      const k=i*n+j;
      costs.add([e.h[k],e.v[k],e.j[k]].join(","));
    }
    if(costs.size>1)variable.push([e.a,e.b,costs.size]);
  }
  console.log(boundaries,pairs.size,variable);
  const compare={boundaries,contacts:pairs.size,variable,count,current,min,minCount,optimized,scoreCount,avg,total,ids,hist,histScore,histV,histJ};
  for(const obj of [min,optimized]){
    const names=pieces.map(p=>p.id);
    obj.slots=names.map((name,i)=>{
      const at=ids.indexOf(name);
      return at<0?i:names.indexOf(obj.order[at]);
    });
  }
  console.log(count,current,min.h,min.v,min.j,min.score,minCount,optimized.score,scoreCount,avg);
  console.log(ids.map((id,i)=>id!==min.order[i]?[id,min.order[i]]:null).filter(Boolean));
  const {frames}=require("./rules.json");
  write({frames,levels,compare});
}
