// From the repository root: node issledovanie/binary-puzzle/axis-5893/measure.cjs
// Both original axes run from 0 to 1022, centre (511,511). Rows 0..256 inclusive.
// For each phase use local offsets from the original centre line, positive y down.
'use strict';
const fs=require('node:fs'),scene=require('./scene.json'),W=1023,C=511,d=256;
global.window={};
const {mapColumn}=require('../../../mayatnik/mayatnik-edge-flow.js');
require('../../../mayatnik/rhomb-ink-lab.js');
const palette=window.RhombInkLab.create({storage:null,levelsOnly:true});
palette.load(scene.ink,{persist:false});
const bits=new Int8Array(W*W).fill(-1),levels=new Uint32Array(W*W),field={val:bits,ink:levels};
const turns=new Map(scene.manual.turns.map(t=>[t[0],t]));
function advance(frame){
  const t=turns.get(frame+1),r=Math.ceil(frame/4),a=(frame-1)&3;
  const dx=t?t[1]:a===1?r:a===3?-r:0,dy=t?t[2]:a===0?-r:a===2?r:0;
  const x=d-1+mapColumn(d-dx,513,true),y=mapColumn(d-dy,513,true),at=y*W+x;
  if(bits[at]===-1){bits[at]=1;levels[at]++;}
  const saved=bits[at];bits[at]=1;
  for(let row=1;row<511;row++){
    const radius=row<d?row:510-row,center=at+row*W;
    for(let j=center-radius;j<=center+radius;j+=2){
      const add=(x+j-center>0 && bits[j-W-1]===1)^(x+j-center<W-1 && bits[j-W+1]===1);
      levels[j]+=add;bits[j]=(bits[j]===1)^add;
    }
  }
  bits[at]=saved;
}
const white=k=>bits[k]>=0&&palette.ink(field,k)===0xffffffff;
function scan(i){
  const f=i?2:1,dx=i?(i-1)%2:0,dy=i?(i-1)>>1:0;
  const lines=[],hist={},dots=[];
  for(let x=dx;x<W;x+=f){
    for(let y=dy;y<=d;y+=f){
      if(!white(y*W+x))continue;
      const start=y;
      while(y+f<=d&&white((y+f)*W+x))y+=f;
      const u=(x-C)/f,v=(start-dy)/f,len=1+(y-start)/f;
      if(len===1){dots.push([u,v]);continue;}
      if(white((y+f)*W+x))throw Error('Segment extends across boundary');
      lines.push({x:u,y:v,n:len,edge:Math.abs(u)===v});
      hist[len]=(hist[len]||0)+1;
    }
  }
  const edge=lines.filter(p=>p.edge);
  return {i,dx,dy,lines,hist,dots,edgeCount:edge.length,edgeCells:edge.reduce((s,p)=>s+p.n,0)};
}
// A match requires containment of every cell. For each pair generate all
// translations taking the smaller run into the target. Targets are disjoint.
function measure(original,p){
  const scores=new Map();
  for(const a of p.lines.filter(l=>l.edge)) for(const b of original.lines.filter(l=>l.edge)){
    const x=b.x-a.x;
    for(let y=b.y-a.y;y<=b.y+b.n-a.y-a.n;y++){
      const key=x+','+y;
      if(!scores.has(key))scores.set(key,{x,y,lines:0,cells:0});
      const s=scores.get(key);s.lines++;s.cells+=a.n;
    }
  }
  const best=Math.max(...Array.from(scores.values(),s=>s.lines));
  const missed=[];
  for(const a of p.lines){
    let count=0;
    for(let y=a.y;y<a.y+a.n;y++)if(!white(y*W+C+a.x))count++;
    if(count)missed.push({...a,count});
  }
  return {best:[...scores.values()].filter(s=>s.lines===best),aligned:scores.get('0,0'),missed};
}
const record={};
for(let frame=1;frame<=scene.frame;frame++){
  advance(frame-1);
  if(![scene.frame-scene.settings.step,scene.frame-1,scene.frame].includes(frame))continue;
  const scans=[0,1,2,3,4].map(scan);
  const visited=new Uint8Array(W*257);
  for(const p of scans.slice(1)){
    for(let y=p.dy;y<=256;y+=2)for(let x=p.dx;x<W;x+=2){
      const u=(x-p.dx)/2,v=(y-p.dy)/2,k=y*W+x;
      const j=(2*v+p.dy)*W+2*u+p.dx;
      if(k!==j || visited[j]++ || bits[k]!==bits[j] || levels[k]!==levels[j])throw Error('Phase mapping');
    }
  }
  if(visited.some(v=>v!==1))throw Error('Missing coordinate');
  record[frame]=scans.map(p=>p.lines);
  if(frame===scene.frame){
    const stable=Object.fromEntries(Object.entries(record).map(([k,v])=>[k,JSON.stringify(v)===JSON.stringify(record[frame])]));
    const stats=[2,4].map(i=>measure(scans[0],scans[i]));
    const split=scans[0].lines.filter(l=>l.edge).map(l=>{
      const parts=[2,4].map(i=>scans[i].lines.find(a=>a.x===l.x/2&&a.y===l.y/2)?.n
        ?? Number(scans[i].dots.some(([x,y])=>x===l.x/2&&y===l.y/2)));
      if(l.n!==parts[0]+parts[1])throw Error('Split');
      return {...l,parts};
    });
    console.log(stable,scans.map(p=>[p.i,p.lines.length,p.edgeCount,p.hist]),stats.map(s=>[s.best,s.aligned,s.missed.length]));
    fs.writeFileSync(__dirname+'/lines.json',JSON.stringify({stable,scans,stats,split}));
  }
}
// The diagram uses two screen units per cell. A thicker guide is for legibility only.
const {scans}=JSON.parse(fs.readFileSync(__dirname+'/lines.json'));
const svg=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1216 475" width="1216" height="475" font-family="DejaVu Sans,sans-serif" fill="#dbe8ef"><rect width="1216" height="475" fill="#081521"/>'];
function text(x,y,s,c='#dbe8ef',size=17){
  svg.push(`<text x="${x}" y="${y}" font-size="${size}" fill="${c}" text-anchor="middle">${s}</text>`);
}
for(const [i,x0,title] of [[4,304,'Фаза 4'],[2,912,'Фаза 2']]){
  text(x0,35,title+'   /   '+(i===4?'31 из 31':'1 из 63'),i===4?'#85f4d5':'#ffc088',23);
  const y0=75,scale=2;
  const target=new Set();
  svg.push(`<path d="M${x0} ${y0}l-256 256h512Z" fill="#102e41" stroke="#6392a9"/>`);
  for(const a of scans[0].lines.filter(a=>a.edge&&a.y<=128)){
    const x=x0+scale*a.x,y=y0+scale*a.y;
    svg.push(`<path d="M${x} ${y}v${scale*Math.min(a.n,155-a.y)}" stroke="#547991" stroke-width="4"/>`);
    for(let y=a.y;y<a.y+a.n;y++)target.add([a.x,y].join());
  }
  for(const a of scans[i].lines.filter(a=>a.edge)){
    const x=x0+scale*a.x,y=y0+scale*a.y;
    svg.push(`<path d="M${x} ${y}v${scale*a.n}" stroke="#85f4d5" stroke-width="2"/>`);
    for(let j=0;j<a.n;j++)if(!target.has([a.x,a.y+j].join()))svg.push(`<circle cx="${x}" cy="${y+scale*j+1}" r="3.2" fill="#ff955e"/>`);
    if(a.n>=15)text(x+(a.x<0?-22:22),y+13,String(a.n),'#ffffff',16);
  }
  text(x0,420,i===4?'Все краевые метки внутри белых линий':'62 конца выступают на одну клетку');
}
text(608,457,'Обе вершины в (511, 0)   ·   Показаны только линии от склонов и ось','#89acbf',16);
svg.push('</svg>');
fs.writeFileSync(__dirname+'/edges.svg',svg.join('\n'));
