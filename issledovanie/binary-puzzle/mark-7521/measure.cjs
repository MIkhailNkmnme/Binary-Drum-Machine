// Run with node measure.cjs. Original grid 0..1022, centre (511,511).
const fs=require("node:fs");
global.window={};
require('../../../mayatnik/rhomb-ink-lab.js');
require('../../../mayatnik/rhomb-blue-layout.js');
const {mapColumn}=require('../../../mayatnik/mayatnik-edge-flow.js');
const lab=window.RhombInkLab.create({storage:null,levelsOnly:true});
const scene=window.RhombBlueScene();
lab.load({...scene.ink,parityOnly:{depth:5,side:0,fixed:true}},{persist:false});
const W=1023,F=7521;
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
// Crop near X=511. Only phases 2 and 4 overlap here. Reflect the whole original vertically.
function cell(x,y){
 const p2=2*y*W+2*(x-256)+1,p4=(2*(y-110)+1)*W+2*(x-256)+1,orig=(1022-y)*W+x;
 const a=val[p2],b=val[p4],c=val[orig];
 if(Math.min(a,b,c)<0)throw Error("Outside the overlap");
 const result=(a&b)^c;
 const inks=[0,0],palette=[0xff7e6221,0xffecf2e1];
 for(const j of [p2,p4,orig]){
  const bit=val[j],color=lab.ink(field,j);
  if(color&&(!inks[bit]||color!==palette[bit]))inks[bit]=color;
 }
 const out=[a,b,c].includes(result)?inks[result]:(inks[0]||inks[1]?palette[result]:0);
 const hex=out?[0,8,16].map(n=>((out>>>n)&255).toString(16).padStart(2,'0')).join(''):'0b1923';
 return [hex,result,a,b,c];
}
// Inclusive output coordinates X=500..535, Y=155..190, centre (517.5,172.5).
const x0=500,y0=155,size=36,frames=[],palette=[];
for(let k=1;k<=F+16;k++){
 advance(k-1);
 if(k<F-16)continue;
 let rgb='',bits='';
 for(let y=y0;y<y0+size;y++) for(let x=x0;x<x0+size;x++){
   const [hex,result,a,b,c]=cell(x,y);
   if(!palette.includes(hex))palette.push(hex);
   rgb+=String.fromCharCode(65+palette.indexOf(hex));
   bits+=(result+2*a+4*b+8*c).toString(16);
 }
 frames.push({n:-k,rgb,bits});
}
const data={x0,y0,size,palette,frames};
fs.writeFileSync(__dirname+'/data.js','const mark='+JSON.stringify(data)+';\n');
