// Run from any directory with Node. Original x,y=0..1022, centre 511,511.
// Use the same row recurrence, movement and colours as the Romb-2 white-axis study.
const fs=require('node:fs'),scene=require('./scene.json');
global.window={};
const {mapColumn}=require('../../../mayatnik/mayatnik-edge-flow.js');
require('../../../mayatnik/rhomb-ink-lab.js');
const lab=window.RhombInkLab.create({storage:null,levelsOnly:true});
lab.load(scene.ink,{persist:false});
const W=1023,C=511,F=scene.frame,S=scene.settings.step,points=scene.settings.freePhasePositions;
const [x0,y0]=points[0],origin=x0+C;
const y2=points[2][1]-y0,y4=points[4][1]-y0;
const val=new Int8Array(W*W).fill(-1),ink=new Uint32Array(W*W),field={val,ink};
const turns=new Map(scene.manual.turns.map(t=>[t[0],t]));
function advance(k){
 const r=Math.ceil(k/4),a=(k-1)&3,t=turns.get(k+1);
 const dx=t?t[1]:a===1?r:a===3?-r:0,dy=t?t[2]:a===0?-r:a===2?r:0;
 const x=255+mapColumn(256-dx,513,true),y=mapColumn(256-dy,513,true),at=y*W+x;
 if(val[at]===-1){val[at]=1;ink[at]++}
 const save=val[at];val[at]=1;
 for(let j=1;j<=510;j++){
   const h=Math.min(j,510-j),mid=at+W*j;
   for(let u=-h;u<=h;u+=2){
    const n=mid+u;
    const z=(x+u>0&&val[n-W-1]===1)^(x+u<W-1&&val[n-W+1]===1);
    val[n]=(val[n]===1)^z;ink[n]+=z;
   }
 }
 val[at]=save;
}
function scanProfile(){
 const axis=Array.from({length:514},(_,y)=>{
   const k=y*W+C;return [val[k],lab.ink(field,k)];
 });
 const white=0xffffffff;
 if(!axis.slice(0,257).every(([b,c])=>b===1&&c===white))throw Error('Original axis');
 function count(p,q){
   let line='',ones=0,lit=0;
   for(let y=0;y<=256;y++){
     let bit=1,color=white;
     for(const [row,start] of [[0,p],[1,q]]){
       if(y<start)continue;
       const [b,c]=axis[2*(y-start)+row];
       if(b<0)continue;
       bit&=b;
       if(b&&c&&c!==0xffecf2e1)color=c;
     }
     if(bit)ones++;
     if(bit&&color===white)lit++;
     line+=bit?(color===white?'W':'1'):'0';
   }
   return {p,q,ones,lit,prefix:line.match(/^W*/)[0].length,line};
 }
 return count;
}
function footprint(i,dx,dy=0){
 const cells=new Set(),bounds=[Infinity,-Infinity,Infinity,-Infinity];
 let outside=0;
 for(let y=(i-1)>>1;y<W;y+=2)for(let x=(i-1)%2;x<W;x+=2){
   if(val[y*W+x]<0)continue;
   const X=points[i][0]+(x>>1)+dx,Y=points[i][1]+(y>>1)+dy;
   if(X<x0||Y<y0||X>=x0+W||Y>=y0+W||val[(Y-y0)*W+X-x0]<0)outside++;
   cells.add(Y*4096+X);
   bounds[0]=Math.min(bounds[0],X);bounds[1]=Math.max(bounds[1],X);
   bounds[2]=Math.min(bounds[2],Y);bounds[3]=Math.max(bounds[3],Y);
 }
 return {cells,bounds,outside};
}
function sides(dx1,dx3){
 const a=footprint(1,dx1),b=footprint(3,dx3);
 const common=[...a.cells].filter(c=>b.cells.has(c)).map(c=>[c%4096,Math.floor(c/4096)]);
 return {dx1,dx3,first:a.bounds,third:b.bounds,common,outside:a.outside+b.outside,
   union:a.cells.size+b.cells.size-common.length};
}
function search(count,r){
 const choices=[];
 for(let p=Math.max(0,y2-r);p<=Math.min(128,y2+r);p++)
 for(let q=Math.max(0,y4-r);q<=Math.min(129,y4+r);q++)choices.push(count(p,q));
 const travel=s=>Math.abs(s.p-y2)+Math.abs(s.q-y4);
 choices.sort((a,b)=>b.lit-a.lit||b.prefix-a.prefix||travel(a)-travel(b));
 return {r,n:choices.length,best:choices[0]};
}
const result={near:[]};
let selected;
for(let k=1;k<=F+S;k++){
 advance(k-1);
 if(![F-S,F-1,F,F+1,F+S].includes(k))continue;
 const count=scanProfile();
 if(k===F){
   result.sides=[sides(0,0),sides(1,-2)];
   result.search=[1,2,4,8,16].map(r=>search(count,r));
   result.cases=[count(y2,y4),result.search[0].best,count(0,129),count(128,0),result.search.at(-1).best];
   selected=result.cases;
 }
 result.near.push({frame:-k,base:count(y2,y4),small:count(4,109),end:count(0,129),wide:count(19,126)});
}
console.log(result.sides,result.near.map(r=>[r.frame,r.base.lit,r.small.lit,r.end.lit,r.wide.lit]),selected.map(r=>[r.p,r.q,r.lit]));
fs.writeFileSync(__dirname+'/result.json',JSON.stringify(result));
