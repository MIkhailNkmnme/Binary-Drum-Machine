// Run node stack.cjs in this directory. Use the same trajectory and colours as measure.cjs.
// Here only the 257 cells of the original upper axis and their operands matter.
const fs=require('node:fs'),scene=require('./scene.json');
const W=1023,center=511,limit=257;
const {mapColumn}=require('../../../mayatnik/mayatnik-edge-flow.js');
global.window={};
require('../../../mayatnik/rhomb-ink-lab.js');
const lab=window.RhombInkLab.create({storage:null,levelsOnly:true});
lab.load(scene.ink,{persist:false});
const val=new Int8Array(W*W).fill(-1),ink=new Uint32Array(val.length);
const turns=new Map(scene.manual.turns.map(t=>[t[0],t]));
// The initial rows of each pass are independent of rows below y=512.
// Last required phase sample is at y=513 (dy=1, row=256).
for(let k=0;k<scene.frame;k++){
 const t=turns.get(k+1),r=Math.ceil(k/4),a=(k-1)&3;
 const dx=t?t[1]:a===1?r:a===3?-r:0,dy=t?t[2]:a===0?-r:a===2?r:0;
 const x=255+mapColumn(256-dx,513,true),y=mapColumn(256-dy,513,true),at=y*W+x;
 if(val[at]===-1){val[at]=1;ink[at]++}
 const save=val[at];val[at]=1;
 for(let j=1;j<=Math.min(510,513-y);j++){
   const h=Math.min(j,510-j),mid=at+W*j;
   for(let u=-h;u<=h;u+=2){
    const n=mid+u;
    const z=(x+u>0&&val[n-W-1]===1)^(x+u<W-1&&val[n-W+1]===1);
    val[n]=(val[n]===1)^z;ink[n]+=z;
   }
 }
 val[at]=save;
}
const axis=Array.from({length:514},(_,y)=>{
 const i=y*W+center;return [val[i],lab.ink({val,ink},i)];
});
const white=0xffffffff;
if(!axis.slice(0,limit).every(([b,c])=>b===1&&c===white))throw Error('Reference axis');
function result(p,q){
 let line='',ones=0,lit=0;
 for(let y=0;y<limit;y++){
   let bit=1,color=white;
   // In AND a zero can never yield white here. The last painted one takes
   // precedence over earlier white unless the sample is hidden or plain.
   for(const [offset,start] of [[0,p],[1,q]]){
     if(y<start)continue;
     const [v,c]=axis[2*(y-start)+offset];
     if(v<0)continue;
     bit&=v;
     if(v&&c&&c!==0xffecf2e1)color=c;
   }
   if(bit)ones++;
   if(bit&&color===white)lit++;
   line+=bit?(color===white?'W':'1'):'0';
 }
 return {p,q,ones,lit,prefix:line.match(/^W*/)[0].length,line};
}
const full=[],top=[];
for(let p=0;p<=128;p++)for(let q=0;q<=129;q++){
 const s=result(p,q);
 if(s.lit===limit)full.push([p,q]);
 if(!p||!q)top.push(s);
}
top.sort((a,b)=>b.lit-a.lit);
const cases=[[0,109],[0,129],[128,0],[128,129]].map(t=>result(...t));
const data={positions:[[209,153],[1027,241],[465,153],[1029,206],[465,262]],full,bestTop:[top[0].p,top[0].q,top[0].lit],cases};
console.log(data.full,data.bestTop,cases.map(s=>[s.ones,s.lit,s.prefix]));
fs.writeFileSync(__dirname+'/stack.json',JSON.stringify(data));
