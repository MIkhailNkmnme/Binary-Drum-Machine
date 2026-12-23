"use strict";
const {createCanvas}=require("@napi-rs/canvas"), fs=require("node:fs"),path=require("node:path");
const {pieces}=require("./data/slots.json"),W=1023,C=511;
const {bits}=require("./slots.cjs")(4112);

for(const [i,p] of pieces.entries()){
  const [x,y]=p.origin;
  p.rows=[];p.longest=0;
  p.blue=0;p.runs=0;
  for(let v=0;v<p.h;v++){
    const pad=p.h-1-v;
    let blue=0,last=false,run=0;
    for(let u=pad;u<p.w-pad;u++){
      const bit=bits[(y+v*p.f)*W+x+u*p.f];
      run=bit===0?run+1:0;p.longest=Math.max(run,p.longest);if(!bit){blue++;if(last)p.runs++;}
      last=bit===0;
    }
    p.rows.push(blue);p.blue+=blue;
  }
}
// A stripe has at least three consecutive blue bits along one original row.
// The cap of the original stays at the top. Axis and edge ticks stay out.
const stripes=pieces.filter(p=>p.f>1 && p.longest>=3);
for(const p of stripes){
  p.kind=p.w-512/p.f+1;
  const [x,y]=p.origin;
  p.bit=(u,v)=>bits[(y+v*p.f)*W+x+u*p.f];
}
console.log("Striped pieces and cells",stripes.length,stripes.reduce((n,p)=>n+p.count,0));
const width=511, height=320, size=width*height;
const row=(y,x,n)=>Array.from({length:n},(_,i)=>y*width+x+i);
function split({rows,kind},reverse=false,plain=false){
  const h=rows.length/2;
  const [a,b,c]=kind===1 && plain===3 ? [1,1,-1] : kind===-1 && plain===2 ? [1,-1,-1] : kind ? [0,kind,0] : plain?[0,0,0]:reverse?[0,-1,1]:[1,-1,0];
  const left=[],right=[],inner=[];
  for(let t=0;t<h;t++){
    const r=rows[h+t],l=2*t+1+a,m=r.length-2*t-1-c;
    left.push(r.slice(0,l));right.push(r.slice(m));
    inner.push(r.slice(l,m).reverse());
  }
  return [rows.slice(0,h),left,inner.reverse(),right].map((rows,i)=>({rows,kind:[kind,a,b,c][i]}));
}
function board(reverse,swap,flip,ear){
  const large=split({rows:Array.from({length:256},(_,r)=>row(319-r,255-r,2*r+1).reverse()),kind:0},reverse);
  const middle=large.filter(s=>!s.kind).flatMap((s,j)=>split(s,flip>>j&1));
  const queue=[...large.filter(s=>s.kind)];
  let plain=0,minus=0;
  for(const m of middle){
    const smaller=m.kind>0 || (m.kind===0?plain++===swap:minus++===(flip>>2&1));
    if(smaller)queue.push(...split(m,false,true));else queue.push(m);
  }
  for(const j of [0,1]){
    const kind=j===ear?-1:0;
    const right=j===1;
    const at=right?383:127;
    queue.push({rows:Array.from({length:64},(_,r)=>row(r,at-r+(right?-kind:0),2*r+1+kind)),kind});
  }
  return queue;
}
const slotKey=s=>[s.rows.length,s.kind].join();
const candidates=new Map();
for(const p of stripes){
  const key=[256/p.f,p.kind].join();
  if(!candidates.has(key))candidates.set(key,[]);
  candidates.get(key).push(p);
}
const blue=0xff7e6221,white=0xffecf2e1,dark=0xff231b0b;
let best;
function arrange(slots){
  const who=new Int16Array(size).fill(-1),offset=new Int32Array(size);
  const picks=slots.map(s=>candidates.get(slotKey(s)));
  const chosen=new Int16Array(slots.length);
  const neighbors=slots.map(()=>[]);
  const pool=new Map();
  slots.forEach((s,i)=>{
    const key=slotKey(s);
    if(!pool.has(key))pool.set(key,[]);
    chosen[i]=pool.get(key).length;
    pool.get(key).push(i);
    if(!picks[i][chosen[i]])throw Error(key);
    let k=0;
    for(const r of s.rows)for(const j of r){
      if(who[j]>=0)throw Error("overlap");
      who[j]=i;offset[j]=k++;
    }
    if(k!==picks[i][0].count)throw Error('area');
  });
  for(let j=64*width;j<size;j++){
    const inside=Math.abs(j%width-255)<=319-Math.floor(j/width);
    if(inside!==(who[j]>=0))throw Error("contour");
  }
  const edges=new Map();
  for(let j=0;j<size;j++){
    if(who[j]<0)continue;
    for(const d of [1,width]){
      if(d===1&&j%width===510 || j+d>=size || who[j+d]<0 || who[j]===who[j+d])continue;
      const a=who[j],b=who[j+d],key=a*100+b;
      if(!edges.has(key)){
        const edge={a,b,cost:new Int32Array(256)};
        neighbors[a].push(edge);neighbors[b].push(edge);
        edges.set(key,edge);
      }
      const {cost}=edges.get(key);
      const u=offset[j],v=offset[j+d];
      for(let x=0;x<picks[a].length;x++)for(let y=0;y<picks[b].length;y++){
        const l=picks[a][x].packed[u],r=picks[b][y].packed[v];
        if(d===1)cost[x*16+y]+=l!==r?4:l?0:-2;
        else if(l!==r)cost[x*16+y]++;
      }
    }
  }
  function at({a,b,cost}){return cost[16*chosen[a]+chosen[b]];}
  const sum=i=>neighbors[i].reduce((n,e)=>n+at(e),0);
  function exchange(i,j){const t=chosen[i];chosen[i]=chosen[j];chosen[j]=t;}
  for(let pass=0;pass<5;pass++){
    let better=false;
    for(const group of pool.values())for(const i of group)for(const j of group){
      if(i>=j)continue;
      const common=neighbors[i].filter(e=>e.a===j||e.b===j);
      const value=()=>sum(i)+sum(j)-common.reduce((n,e)=>n+at(e),0);
      const before=value();
      exchange(i,j);
      if(value()>=before)exchange(i,j);else better=true;
    }
    if(!better)break;
  }
  const score=Array.from(edges.values()).reduce((n,e)=>n+at(e),0);
  if(!best||score<best.score)best={score,slots,who,offset,order:picks.map((a,i)=>a[chosen[i]])};
}
for(const p of stripes){
  p.packed=[];
  for(let v=0;v<p.h;v++)for(let u=p.h-1-v;u<p.w-p.h+1+v;u++)p.packed.push(p.bit(u,v));
}
for(let r=0;r<=1;r++)for(let t=0;t<4;t++)for(let f=0;f<8;f++)for(let e=0;e<2;e++)arrange(board(r,t,f,e));
const {who,offset,order}=best;
const colors=new Uint32Array(size).fill(dark);
for(let j=0;j<size;j++)if(who[j]>=0)colors[j]=order[who[j]].packed[offset[j]]?white:blue;
console.log(order.map(p=>p.id),best.score);
function bitmap(pixels,w,h){
  const c=createCanvas(w,h),ctx=c.getContext("2d"),im=ctx.createImageData(w,h);
  new Uint32Array(im.data.buffer).set(pixels);ctx.putImageData(im,0,0);return c;
}
function save(file,c){fs.writeFileSync(path.join(__dirname,file+".png"),c.toBuffer("image/png"));}
const lower=bitmap(colors,width,height),detail=createCanvas(1070,688),g=detail.getContext("2d");
g.fillStyle="#0b1b23";g.fillRect(0,0,1070,688);g.imageSmoothingEnabled=false;
g.drawImage(lower,24,24,width*2,height*2);save("blue-bottom",detail);

// Two exact constructions. Either keep the square, or exchange two triangles
// of its lower edge with the two tips. Every input cell appears once.
const remaining=pieces.filter(p=>p.f!==1&&!stripes.includes(p));


const palette=Uint32Array.from(bits,b=>b<0?dark:b?white:blue);
const placements=[],fixedPlacements=new Map();
function scene(exchange){
  function record(p,dest){
    if(!p)return;
    const step=dest.at(-1)-dest.at(-2);
    const turn=[1,W,-1,-W].indexOf(step);
    if(turn<0)throw Error("Unexpected row direction");
    if(exchange)placements.push({p,turn,dest});
    else fixedPlacements.set(p.id,[dest[0],turn]);
  }
  const out=new Uint32Array(W*W);
  const occurrences=new Uint8Array(W*W);
  function paint(k,src){
    if(out[k]||bits[src]<0||!Number.isInteger(src))throw Error("bad site "+k+" from "+src);
    out[k]=palette[src];
    occurrences[src]++;
  }
  const extras=[];
  const inside=j=>(703+Math.floor(j/width))*W+256+j%width;
  const part=(p,k)=>{
    const [x,y]=p.origin;
    const list=[];
    for(let v=0;v<p.h;v++)
      for(let u=p.h-1-v;u<p.w-p.h+1+v;u++)list.push((y+p.f*v)*W+x+p.f*u);
    if(k!==undefined&&k!==list.length)throw Error("piece area");
    return {p,key:[256/p.f,p.w-512/p.f+1].join(),list};
  };
  for(let y=0;y<767;y++)for(let x=256;x<=766;x++){
    const k=y*W+x;
    if(Math.abs(x-C)+Math.abs(y-C)>C)continue;
    if(exchange&&y>=703&&who[(y-703)*width+x-256]>=0)continue;
    paint(k,k);
  }
  record(pieces[0],part(pieces[0]).list);
  for(const [i,p] of order.entries()){
    const dest=best.slots[i].rows.flat().map(inside);
    const item=part(p,dest.length);
    record(p,dest);
    if(i<22 || exchange)dest.forEach((k,n)=>paint(k,item.list[n]));
    if(i>=22)extras.push(exchange?{key:item.key,list:dest}:item);
  }
  const queue=remaining.map(p=>part(p));
  const counts={"64,-1":4,"64,0":5,"64,1":3};
  const small=[];
  // The two spare triangles land in the nearest available lower side slots.
  const medium=[];
  for(const side of [-1,1]){
    const rows=Array.from({length:256},(_,r)=>Array.from({length:2*r+1},(_,j)=>
      (C+side*(j-r))*W+C+side*(C-r)));
    const blocks=split({rows,kind:0},side===1);
    small.push(blocks[0]);for(const b of blocks.slice(1))medium.push(...split(b,side===1,side===1&&b.kind===1?3:false));
  }
  function fill(s,p){
    const dest=s.rows.flat();
    if(!p||p.list.length!==dest.length)throw Error('shape '+slotKey(s));
    record(p.p,dest);
    dest.forEach((k,n)=>paint(k,p.list[n]));
  }
  const bottom=s=>Math.max(...s.rows.flat().map(k=>Math.floor(k/W)));
  medium.sort((a,b)=>bottom(b)-bottom(a));
  for(const [i,p] of extras.entries()){
    const n=medium.findIndex(s=>slotKey(s)===p.key&&((s.rows.flat()[0]%W<C)===(i===0)));
    const s=medium.splice(n,1)[0];
    fill(s,p);
  }
  let special=true;
  for(const s of medium){
    if(counts[slotKey(s)]>0){
      counts[slotKey(s)]--;
      const extra=s.kind===-1&&special;
      if(extra)special=false;
      small.push(...split(s,false,extra?2:false));
    }else small.push(s);
  }
  for(const s of small){
    const n=queue.findIndex(p=>p.key===slotKey(s));
    if(n<0)throw Error("unmatched "+slotKey(s));
    fill(s,queue.splice(n,1)[0]);
  }
  let moved=0;
  for(let k=0;k<out.length;k++){
    const x=k%W,y=Math.floor(k/W),valid=Math.abs(x-C)+Math.abs(y-C)<=C;
    if(!!out[k]!==valid||occurrences[k]!==(!valid?0:y<256?4:Math.max(Math.abs(x-C),Math.abs(y-C))<=255?1:0))throw Error("accounting "+k);
    if(out[k]&&Math.max(Math.abs(x-C),Math.abs(y-C))<=255&&out[k]!==palette[k])moved++;
    if(!out[k])out[k]=dark;
  }
  console.log("square changes",moved,"unused",queue.length);
  return bitmap(out,W,W);
}
const fixed=scene(false),swapped=scene(true);
save("blue-4112",swapped);
const comparison=createCanvas(2130,1150),cg=comparison.getContext("2d");
cg.fillStyle="#0b1b23";cg.fillRect(0,0,2130,1150);
cg.font="600 32px DejaVu Sans";cg.textAlign="center";cg.fillStyle="#e1f2ec";
cg.fillText("22 внизу  ·  квадрат целиком",535,62);
cg.fillText("Все 24 вместе  ·  обмен с квадратом",1595,62);
cg.drawImage(fixed,24,100);cg.drawImage(swapped,1084,100);
save("blue-compare",comparison);

module.exports={fixedPlacements,placements,order,who,offset,best,bits,colors,split,bitmap,save};
