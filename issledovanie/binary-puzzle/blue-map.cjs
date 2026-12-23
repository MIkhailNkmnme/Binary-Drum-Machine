// All positions below are cell indices, zero based. Source x,y in 0..1022,
// centre (511,511). Top cap y=0..255 and x=511-y..511+y inclusive.
"use strict";
const {createCanvas}=require("@napi-rs/canvas");
const fs=require("node:fs"),path=require("node:path");
const {fixedPlacements,placements,order,who,offset,best,bits,colors,split,bitmap,save}=require("./blue.cjs");
const W=1023,C=511;
const levels=[];
for(let f=1;f<=256;f*=2){
  const groups=Array.from({length:f*f},()=>({left:Infinity,right:-Infinity,t:Infinity,b:-1,longest:0,run:0,prev:-2,n:0}));
  const recovered=new Int8Array(W*256).fill(-1);
  for(let dy=0;dy<f;dy++)for(let dx=0;dx<f;dx++){
    const p=groups[dy*f+dx];
    for(let y=dy;y<256;y+=f){
      p.run=0;
      const first=C-y+((dx-C+y)%f+f)%f;
      for(let x=first;x<=C+y;x+=f){
        const i=y*W+x;
        const bit=bits[i];
        if(bit<0||recovered[i]!==-1)throw Error("Lost or repeated bit");
        recovered[i]=bit;
        p.run=bit===0?p.run+1:0;
        p.longest=Math.max(p.longest,p.run);
        p.n++;p.left=Math.min(x,p.left);p.right=Math.max(x,p.right);p.t=Math.min(p.t,y);p.b=y;
      }
    }
  }
  for(let i=0;i<recovered.length;i++)if(recovered[i]!==bits[i])throw Error("Different source cell");
  const used=groups.filter(p=>p.n);
  const stripe=used.filter(p=>p.longest>=3);
  const through=used.filter(p=>((p.right-p.left)/f)%2===0).length;
  levels.push({phases:f*f,step:f,rows:256/f,empty:groups.length-used.length,one:used.filter(p=>p.n===1).length,
    through,between:used.length-through,striped:stripe.length,stripeCells:stripe.reduce((n,p)=>n+p.n,0),
    total:used.reduce((n,p)=>n+p.n,0)});
}
console.table(levels);
const dirs=[1,2,4,8].map(f=>{
  const row=placements.filter(d=>d.p.f===f);
  const strip=row.filter(d=>order.includes(d.p));
  const counts=list=>[0,1,2,3].map(i=>list.filter(d=>d.turn===i).length);
  return {phases:f*f,all:counts(row),bottom:counts(strip)};
});
function score(ids,ink){
  let breaks=0,joined=0;
  for(let i=0;i<ids.length;i++){
    if(i%511===510||ids[i]<0||ids[i+1]<0||ids[i]===ids[i+1])continue;
    if(ink[i]!==ink[i+1])breaks++;else if(ink[i]===0xff7e6221)joined++;
  }
  return {breaks,joined};
}
const seams=score(who,colors);
console.log(JSON.stringify({dirs,seams}));
// Keep every bit of one 64-level part, change only its internal arrangement.
// Try all four-child orders compatible with the same rigid row contours.
function splitTrial(index){
  const parent=best.slots[index],p=order[index],{rows}=parent,kind=p.kind;
  const kids=Array.from({length:4},()=>({ink:[],rows:[]}));
  let k=0;
  for(let v=0;v<32;v++){
    const count=[0,0,0,0];
    for(let u=0;u<rows[v].length;u++){
      const id=2*(v%2)+(31-v+u)%2;
      count[id]++;
      kids[id].ink.push(colors[rows[v][u]]);
      k++;
    }
    for(let id=0;id<4;id++)if(count[id])kids[id].rows.push(count[id]);
  }
  if(k!==p.count)throw Error("Parent size");
  let winner=null,tried=0;
  const options=[];
  function permute(rest,prefix=[]){
    if(!rest.length)options.push(prefix);
    for(const i of rest)permute(rest.filter(j=>j!==i),[...prefix,i]);
  }
  permute([0,1,2,3]);
  for(const perm of options){
    const [top,left,middle,right]=perm.map(i=>kids[i]);
    const sizes=t=>t.ink.length/16-16;
    if(sizes(top)!==kind)continue;
    const children=[rows.slice(0,16),[],[],[]];
    for(let t=0;t<16;t++){
      const r=rows[16+t],l=2*t+1+sizes(left),m=r.length-(2*t+1+sizes(right));
      children[1].push(r.slice(0,l));
      children[2].unshift(r.slice(l,m).reverse());
      children[3].push(r.slice(m));
    }
    if(children.some((c,i)=>c.map(r=>r.length).filter(Boolean).join()!==kids[perm[i]].rows.join()))continue;
    const ids=who.slice(),ink=colors.slice();
    children.forEach((c,i)=>c.flat().forEach((j,u)=>{
      ids[j]=order.length+i;ink[j]=kids[perm[i]].ink[u];
    }));
    tried++;
    const result=score(ids,ink);
    if(!winner||result.breaks<winner.breaks||result.breaks===winner.breaks&&result.joined>winner.joined)
      winner={...result,perm};
  }
  return {id:p.id,tried,...winner};
}
const trials=order.flatMap((p,i)=>p.f===8?[splitTrial(i)]:[]);
trials.sort((a,b)=>a.breaks-b.breaks||b.joined-a.joined);
console.log(trials);
const data={frame:4112,levels,directions:["up","right","down","left"],dirs,seams,trials,
  layout:placements.map(({p,turn,dest})=>({id:p.id,turn:turn*90,first:dest[0],count:dest.length,bottom:order.includes(p)}))};
fs.writeFileSync(path.join(__dirname,"blue-levels.json"),JSON.stringify(data,null,2));
const page=createCanvas(1590,1072),g=page.getContext("2d");
const bg="#08121c",fg="#e9f5fa",dim="#adc3d3",mint="#58dfc2",gold="#ffd37a";
const paper=[0xffb0906b,0xff7ad3ff,0xfff7a4bc,0xffc2df58];
const glyph=["↑","→","↓","←"];
function text(x,y,label,size=22,color=fg,align="left",bold=false){
  g.font=(bold?"bold ":"")+size+"px DejaVu Sans";
  g.textAlign=align;g.fillStyle=color;g.fillText(String(label),x,y);
}
function rule(x,y,w){g.fillStyle="#2a4557";g.fillRect(x,y,w,1);}
g.fillStyle=bg;g.fillRect(0,0,1590,1072);
text(36,49,"4112    /    Миникарта 85 деталей",34,fg,"left",true);
text(36,87,"Стрелка указывает вершину треугольника",22,dim);
const base=new Uint32Array(W*W).fill(0xff1c1208),owners=new Uint8Array(W*W);
const stats=[];
for(const [i,{p,turn,dest}] of placements.entries()){
  let x=0,y=0;
  for(const k of dest){base[k]=paper[Math.log2(p.f)];owners[k]=i+1;x+=k%W;y+=Math.floor(k/W);}
  stats.push({x:x/dest.length,y:y/dest.length,turn,p});
}
for(let k=0;k<base.length;k++)if(owners[k]&&
  [k-1,k+1,k+W,k-W].some(j=>owners[k]!==owners[j]))base[k]=0xff211606;
const picture=bitmap(base,W,W);
function plan(x,y,scale,bottom){
  const sx=bottom?256:0,sy=bottom?703:0,w=bottom?511:W,h=bottom?320:W;
  g.drawImage(picture,sx,sy,w,h,x,y,scale*w,scale*h);
  for(const s of stats){
    if(bottom&&!order.includes(s.p))continue;
    const cx=x+(s.x+.5-sx)*scale,cy=y+(s.y+.5-sy)*scale;
    const size=bottom? (s.p.f===8?15:21):s.p.f===8?14:s.p.f===4?20:28;
    text(cx,cy+size*.33,bottom?s.p.number+" "+glyph[s.turn]:glyph[s.turn],size,"#07121b","center",true);
  }
}
plan(20,123,850/W,false);
const all=dirs.reduce((c,d)=>c.map((n,i)=>n+d.all[i]),[0,0,0,0]);
const lower=dirs.reduce((c,d)=>c.map((n,i)=>n+d.bottom[i]),[0,0,0,0]);
text(445,388,"Весь ромб",25,fg,"center",true);
const cols=[293,377,449,516,594];
function cells(y,row,color,bold){row.forEach((v,i)=>text(cols[i],y,v,22,color,"center",bold));}
cells(429,["Уровень",...glyph],dim,false);
rule(250,444,390);
dirs.forEach((d,i)=>cells(478+37*i,[d.phases,...d.all],["#98b8d9",gold,"#cfaaf7",mint][i],true));
rule(250,606,390);cells(642,[85,...all],fg,true);
text(445,692,"В центре "+bits[511*W+511]+"  ·  (511, 511)",21,dim,"center");
text(40,1030,"Контур заполнен полностью. Пустых клеток — 0.",23,mint);
text(916,52,"Нижняя группа",33,fg,"left",true);
text(916,94,"24 детали     ↑ "+lower[0]+"     ↓ "+lower[2],26,mint,"left",true);
plan(915,134,630/511,true);
text(916,568,"Номер внутри своего уровня",21,dim);
for(const [i,c] of [gold,"#cfaaf7",mint].entries()){
  const d=dirs[i+1];
  text(917+i*222,609,["4 фазы","16 фаз","64 фазы"][i],23,c,"left",true);
  text(917+i*222,647,"↑ "+d.bottom[0]+"    ↓ "+d.bottom[2],24,fg);
}
rule(916,679,627);
text(916,721,"Где проходит ось детали",25,fg,"left",true);
const axial=order.filter(p=>p.w%2===1).length;
for(let i=0;i<2;i++){
  const n=i?6:5;
  for(let t=0;t<n;t++){
    g.fillStyle=t%2?"#4e748c":"#d5ebeb";g.fillRect(918+26*t,752+61*i,23,34);
  }
  g.fillStyle=gold;g.fillRect(918+n*13-3,744+i*61,3,50);
  text(1110,777+i*61,i?(24-axial)+" — между столбцами":axial+" — через столбец битов",22,fg);
}
rule(916,877,627);
text(916,920,"Проба с уровнем 256",25,fg,"left",true);
text(916,960,"Деталь 64-19 разбита на четыре части.",22,dim);
text(916,1005,"Разрывы на стыках    "+seams.breaks+"  →  "+trials[0].breaks,25,mint,"left",true);
text(916,1043,"По горизонтали, в группе из 24 деталей.",20,dim);
save("blue-map",page);

// Each entry describes one rigid slot. Two tips change places with pieces
// of the central square. Indices follow RhombTipLayout's source table.
const grid=require("./data/slots.json").pieces.map(({id})=>{
  const {dest,turn,p}=placements.find(v=>v.p.id===id);
  const side=fixedPlacements.get(id);
  const dx=[1,W,-1,-W][turn],dy=[W,-1,-W,1][turn];
  let k=0;
  for(let v=0;v<p.h;v++)for(let u=p.h-1-v;u<p.w-p.h+1+v;u++){
    if(dest[k++]!==dest[0]+v*dy+(u-p.h+1)*dx)throw Error("Not rigid: "+id);
  }
  return [dest[0],turn,...(side[0]===dest[0]?[]:side)];
});
fs.writeFileSync(path.join(__dirname,"../../mayatnik/rhomb-blue-layout.js"),
  "// Generated by issledovanie/binary-puzzle/blue-map.cjs. First cell, quarter turns, optional side slot.\n"+
  "window.RhombBlueLayout=[\n  "+grid.map(r=>JSON.stringify(r)).join(",\n  ")+"\n];\n");
// A compact public #preset=blue-4112 entry uses the same scene as the study.
const scene=require("../../tools/mayatnik-journal/level-bit-6-512/scene.json");
const draft={...scene,frame:4112,lap:0,apexSide:-1,phase:{factor:2,page:1},scrollTop:0,cameras:[],
  ink:{...scene.ink,mode:"off"},settings:{...scene.settings,phaseEditing:true,phaseTree:true,
    phaseDefault:false,treeLevels:3,phaseRecolor:false,allowReducedZoom:true,plainReducedZoom:false,
    fixedExactZoom:false,halfPhaseLayout:"free",seedAxis:false,passSource:"normal",step:16}};
fs.appendFileSync(path.join(__dirname,"../../mayatnik/rhomb-blue-layout.js"),
  "window.RhombBlueScene=()=>("+JSON.stringify(draft)+");\n");
