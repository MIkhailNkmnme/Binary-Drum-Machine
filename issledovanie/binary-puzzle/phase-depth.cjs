// Origin (0,0), cell centres x,y=0..1022. The single triangle has 256 rows
// y=0..255 and x=511-y..511+y. The enclosing rectangle is centred at (511,255/2).
// Keep each parent contour. Find the exact optimum at each next step given
// the previous choice, never reoptimise the previous rounds.
"use strict";
const fs=require("node:fs"),path=require("node:path");
const {createCanvas}=require("@napi-rs/canvas");
const {bits,ink}=require("./slots.cjs")(4112);
const W=1023,C=511,N=W*W;
const row=(v,fn)=>Array.from({length:v},(_,i)=>fn(i));
const root=row(256,y=>row(2*y+1,x=>y*W+C-y+x));
const universe=root.flat();
const phase=(s,f)=>s%W%f+f*(Math.floor(s/W)%f);
const cost=(a,b)=>bits[a]!==bits[b]?N:bits[a]===0?-1:0;
const perms=[];
function generate(p){
  if(p.length===4)perms.push(p);
  else for(let i=0;i<4;i++)if(!p.includes(i))generate([...p,i]);
}
generate([]);
function split(parent,f){
  const h=256/f,groups=new Map();
  for(const a of parent.raw){
    const key=phase(a,f);
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key).push(a);
  }
  const kids=[...groups.values()];
  while(kids.length<4)kids.push([]);
  const opts=[];
  for(const perm of perms){
    const raw=perm.map(i=>kids[i]),kind=i=>raw[i].length/h-h;
    if(parent.rows[0].length!==1+kind(0))continue;
    const parts=[parent.rows.slice(0,h),[],[],[]];
    for(let r=0;r<h;r++){
      const a=parent.rows[h+r],l=2*r+1+kind(1),m=a.length-2*r-1-kind(3);
      parts[1].push(a.slice(0,l));parts[2].unshift(a.slice(l,m).reverse());parts[3].push(a.slice(m));
    }
    const src=new Int32Array(parent.raw.length),tiles=[];
    for(let i=0;i<4;i++){
      const rows=parts[i],cells=rows.flat(),input=raw[i];
      if(cells.length!==input.length)throw Error("Bad tiling");
      if(!cells.length)continue;
      const dx=i===2?-parent.dx:parent.dx;
      for(let k=0;k<input.length;k++){
        const x=(input[k]%W-input[0]%W)/f,y=(Math.floor(input[k]/W)-Math.floor(input[0]/W))/f;
        if(cells[k]!==cells[0]+dx*(x+W*y))throw Error("Bad transform");
        src[offset[cells[k]]]=input[k];
      }
      tiles.push({rows,raw:input,dx});
    }
    opts.push({src,tiles,code:perms.indexOf(perm)});
  }
  if(opts.length!==12)throw Error("Expected 12 choices at "+f+" got "+opts.length);
  return opts;
}
const plans={triangle:{},lower:{}};
const owner=new Int32Array(N).fill(-1),offset=new Int32Array(N);
function refine(parents,f,region=universe,edge=null){
  // Order by screen row band, then x. Keep only predecessors with at least
  // one unprocessed neighbour. Skip-over edges occur at zero-width tips.
  const data=parents.map(p=>{
    const cells=p.rows.flat();
    let x=W,y=W;
    for(const k of cells){x=Math.min(x,k%W);y=Math.min(y,Math.floor(k/W));}
    return {p,cells,x,band:Math.floor((y-(edge?767:0))/(512/f))};
  }).sort((a,b)=>a.band-b.band||a.x-b.x);
  owner.fill(-1);
  for(const [i,d] of data.entries()){
    d.cells.forEach((k,j)=>{owner[k]=i;offset[k]=j;});
    d.opts=split(d.p,f);
    d.local=new Int32Array(12);d.left=new Map();d.last=i;
  }
  for(const k of region){
    if(edge)for(const j of [k-1,k+1]){
      if(owner[j]!==-1||edge[j]<0)continue;
      const d=data[owner[k]];
      for(let t=0;t<12;t++)d.local[t]+=cost(d.opts[t].src[offset[k]],edge[j]);
    }
    if(owner[k+1]<0)continue;
    const a=owner[k],b=owner[k+1],u=offset[k],v=offset[k+1];
    if(a===b){
      const d=data[a];
      for(let t=0;t<12;t++){
        const s=d.opts[t].src;
        if(phase(s[u],f)!==phase(s[v],f))d.local[t]+=cost(s[u],s[v]);
      }
    }else{
      const i=Math.min(a,b),j=Math.max(a,b);
      const L=data[i],R=data[j];L.last=Math.max(L.last,j);
      if(!R.left.has(i))R.left.set(i,new Int32Array(144));
      const matrix=R.left.get(i);
      for(let t=0;t<12;t++)for(let r=0;r<12;r++)
        matrix[12*t+r]+=cost(L.opts[t].src[i===a?u:v],R.opts[r].src[i===a?v:u]);
    }
  }
  let states=[{cost:0,trace:null,values:[]}],active=[];
  for(let i=0;i<data.length;i++){
    const d=data[i],next=new Map();
    const keys=[...active,i],keep=keys.map((k,j)=>data[k].last>i?j:-1).filter(j=>j>=0);
    const links=[...d.left].map(([k,m])=>[active.indexOf(k),m]);
    for(const a of states)for(let t=0;t<12;t++){
      let value=a.cost+d.local[t];
      for(const [j,m] of links)value+=m[a.values[j]*12+t];
      const values=keep.map(j=>j===active.length?t:a.values[j]);
      const key=values.join(",");
      if(!next.has(key)||next.get(key).cost>value)
        next.set(key,{cost:value,values,trace:{t,prev:a.trace}});
    }
    states=[...next.values()];active=keep.map(j=>keys[j]);
  }
  let {trace,cost:minimum}=states[0];
  const choices=[];
  for(let i=data.length-1;i>=0;i--){choices[i]=trace.t;trace=trace.prev;}
  const tiles=data.flatMap((d,i)=>d.opts[choices[i]].tiles);
  // One instruction per source parent, addressed by its pair of residues.
  const codes=Array(f*f/4).fill(".");
  for(const [i,d] of data.entries())codes[phase(d.p.raw[0],f/2)]=String.fromCharCode(65+d.opts[choices[i]].code);
  plans[edge?"lower":"triangle"][f]=codes.join("");
  return {tiles,minimum};
}
const back=new Int8Array(N),image=new Int32Array(N);
function measure(tiles,f,minimum){
  image.fill(-1);back.fill(-1);
  const seen=new Set();
  for(const {rows,raw} of tiles){
    const key=phase(raw[0],f);
    if(seen.has(key))throw Error("Repeated phase");
    seen.add(key);
    rows.flat().forEach((k,i)=>{
      const s=raw[i];
      if(image[k]!==-1||back[s]!==-1||bits[s]===-1||phase(s,f)!==key)throw Error("Repeated or missing bit");
      image[k]=s;back[s]=bits[s];
    });
  }
  for(let i=0;i<N;i++){
    const y=Math.floor(i/W),inside=y<256&&Math.abs(i%W-C)<=y;
    if(inside!==(image[i]!==-1)||back[i]!== (inside?bits[i]:-1))throw Error("Reconstruction");
  }
  let contacts=0,old=0,added=0,joined=0;
  const errors=[];
  for(const k of universe){
    const a=image[k],b=image[k+1];
    if(b===-1||phase(a,f)===phase(b,f))continue;
    contacts++;
    if(bits[a]!==bits[b]){
      errors.push(k);
      if(phase(a,f/2)===phase(b,f/2))added++;else old++;
    }else if(bits[a]===0)joined++;
  }
  const breaks=old+added;
  if(breaks*N-joined!==minimum)throw Error("Cost mismatch");
  return {level:f*f,occupied:seen.size,contacts,old,added,breaks,joined,differences:0,errors};
}
let tiles=[{raw:universe,rows:root,dx:1}];
const output=[];
for(let f=1;f<=256;f*=2){
  const next=f===1?{tiles,minimum:0}:refine(tiles,f);
  tiles=next.tiles;
  const {errors,...r}=measure(tiles,f,next.minimum);
  console.log(f,r.level,r.occupied,r.contacts,r.old,r.added,r.breaks,r.contacts?r.breaks/r.contacts:null);
  output.push(r);
}
// A second series keeps the original bottom mask and its two large and six
// medium triangles. Continue the full 256 layout chosen in phase256.cjs.
const data=require("./phase256.json");
require("../../mayatnik/rhomb-blue-layout.js");
require("../../mayatnik/rhomb-tip-layout.js");
const geometry=require("./phase256.js")(window.RhombTipLayout,data.layout);
const mask=[],region=[],edge=new Int32Array(N).fill(-1);
const fixed=geometry.owner,actual=geometry.draw(data.results[16].choices).src;
const required=new Int8Array(N).fill(-1);
for(let k=0;k<N;k++)if(geometry.bottom[fixed[k]]){
  mask.push(k);
  if(geometry.parents.has(fixed[k])){
    region.push(k);required[geometry.base[k]]=bits[geometry.base[k]];
  }else edge[k]=geometry.base[k];
}
const rowsByPhase=new Map();
for(const k of region){
  const s=actual[k],id=phase(s,16);
  if(!rowsByPhase.has(id))rowsByPhase.set(id,[]);
  rowsByPhase.get(id).push([s,k]);
}
tiles=[...rowsByPhase.values()].map(list=>{
  list.sort((a,b)=>a[0]-b[0]);
  const dx=list.at(-1)[1]-list.at(-2)[1];
  const last=Math.floor(list.at(-1)[0]/W),rows=row(16,()=>[]);
  for(const [s,k] of list)rows[15-(last-Math.floor(s/W))/16].push(k);
  return {raw:list.map(([s])=>s),rows,dx};
});
const lower=[];
for(let f=8;f<=256;f*=2){
  const next=f>16?refine(tiles,f,region,edge):null;
  if(next)tiles=next.tiles;
  image.set(edge);back.fill(-1);
  if(f===8)for(const k of region)image[k]=geometry.base[k];
  else for(const t of tiles)t.rows.flat().forEach((k,j)=>{image[k]=t.raw[j];});
  for(const k of region){
    const s=image[k];
    if(s<0||back[s]!==-1||bits[s]<0)throw Error("Repeated or lost bottom cell");
    back[s]=bits[s];
  }
  if(back.some((v,i)=>v!==required[i]))throw Error("Lost bottom coordinate");
  let old=0,added=0,joined=0,contacts=0,constant=0;
  for(const k of mask){
    const a=image[k],b=image[k+1];
    if(b<0)continue;
    if(fixed[k]===fixed[k+1]&&(edge[k]>=0||phase(a,f)===phase(b,f)))continue;
    if(edge[k]>=0&&edge[k+1]>=0)constant+=cost(a,b);
    contacts++;
    if(bits[a]!==bits[b]){
      if(fixed[k]===fixed[k+1]&&phase(a,f/2)===phase(b,f/2))added++;else old++;
    }else if(bits[a]===0)joined++;
  }
  const breaks=old+added;
  if(next&&breaks*N-joined!==next.minimum+constant)throw Error("Bottom cost mismatch");
  const r={level:f*f,occupied:f===8?16:tiles.length,contacts,old,added,breaks,joined,differences:0};
  console.log("Bottom",r.level,r.occupied,r.contacts,r.old,r.added,r.breaks,r.breaks/r.contacts);
  lower.push(r);
}
fs.writeFileSync(path.join(__dirname,"phase-depth.json"),JSON.stringify({triangle:output,lower},null,2));
// The lower series begins with exactly the same choices as the 17-way study.
plans.orders=data.results.map(r=>Object.fromEntries(r.orders.map(([id,order])=>[Number(id.slice(3)),order])));
plans.bottom=[...new Set(data.layout.filter(p=>p.bottom&&p.id.startsWith("64-")).map(p=>Number(p.id.slice(3))))];
fs.writeFileSync(path.join(__dirname,"../../mayatnik/rhomb-puzzle-plans.js"),
  "// Generated by phase-depth.cjs. A..X index the 24 lexicographic permutations.\nwindow.RhombPuzzlePlans="+JSON.stringify(plans)+";\n");
const chart=createCanvas(1320,770),g=chart.getContext("2d");
const bg="#081119",fg="#e9f6fb",dim="#b0c7d1",mint="#7aead3",gold="#ffbd78";
g.fillStyle=bg;g.fillRect(0,0,1320,770);
function label(x,y,s,sz,color=fg,weight=500,align="left"){
  g.fillStyle=color;g.font=weight+" "+sz+"px DejaVu Sans";g.textAlign=align;g.fillText(String(s),x,y);
}
function line(x,y,x1,y1,color,w=1){
  g.strokeStyle=color;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(x1,y1);g.stroke();
}
label(42,54,"Доля несовпадений на горизонтальных стыках",36,fg,700);
label(43,94,"−4 112    /    На каждом шаге число фаз увеличивается вчетверо",23,dim);
label(110,151,"●   Нижняя группа",24,gold,700);
label(550,151,"●   Одна вершина",24,mint,700);
const x=i=>155+150*i,y=p=>544-12.6*p;
for(let i=0;i<=25;i+=5){
  label(93,y(i)+7,i+"%",19,dim,500,"right");line(107,y(i),1260,y(i),"#284350");
}
for(const [series,col,off] of [[output.slice(1),mint,0],[lower,gold,2]]){
  let prev;
  series.forEach((r,i)=>{
    const p=100*r.breaks/r.contacts,a=x(i+off),b=y(p);
    if(prev)line(...prev,a,b,col,4);
    prev=[a,b];
    g.fillStyle=col;g.beginPath();g.arc(a,b,6,0,Math.PI*2);g.fill();
    label(a,b+(col===mint&&i>=2?32:-17),p.toFixed(2).replace(".",",")+"%",20,col,700,"center");
  });
}
for(const [i,r] of output.slice(1).entries()){
  label(x(i),584,r.level.toLocaleString("ru-RU"),22,fg,700,"center");
  label(x(i),631,i<2?"—":lower[i-2].breaks,21,gold,600,"center");
  label(x(i),668,r.breaks,21,mint,600,"center");
}
label(26,584,"Фаз",18,dim);label(26,631,"Низ",18,gold);label(26,668,"Верх",18,mint);
line(36,692,1282,692,"#284350");
label(40,733,"Внизу таблицы — число разрывов. На графике — их доля среди всех пар клеток на швах.",22,dim);
fs.writeFileSync(path.join(__dirname,"phase-depth.png"),chart.toBuffer("image/png"));
