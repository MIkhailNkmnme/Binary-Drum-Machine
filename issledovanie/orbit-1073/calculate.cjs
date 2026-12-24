'use strict';
const fs=require('node:fs'),path=require('node:path');
const scene=require('./scene.json'), p=scene.settings.rhombBuilder.items[0];
const core=require('../../mayatnik/mayatnik-core.js'),builder=require('../../mayatnik/mayatnik-rhomb-builder.js');

const W=2047,N=1023;
function create(){
const field=core.field(W,W,'empty'),levels=new Uint32Array(W*W);
const render=builder.makeRenderer(core);
const apex=new Set([0]),offsets=[0],items=[p];
function draw(tile,d,corner,dx,counts){
  core.cone(tile,d,d,null,undefined,null,undefined,'xor',false,null,false,false,counts);
  // lowerPairXor: the first narrowing row reads the shared middle row.
  const {val,W:w,H:h}=tile;
  for(let r=d;r<h;r++){
    const radius=h-1-r,center=r*w+d;
    for(let i=center-radius;i<=center+radius;i+=2){
      const incoming=(val[i-w-1]===1)^(val[i-w+1]===1);
      counts[i]+=incoming;
      val[i]=core.accumulateBit(val[i],incoming,'xor');
    }
  }
}
let current=0;
function advanceTo(t){
 if (t<current) throw Error("Frames must be in ascending order");
 while(current<t){
   render(field,items,current,'xor',draw,apex,offsets,null,0,false,false,false,false,levels);
   current++;
 }
 return {field,levels,W,N};
}
return {advanceTo,field,levels};
}
module.exports={create};
if(require.main===module){
const {advanceTo,field,levels}=create();
const out=path.resolve(process.argv[2]);fs.mkdirSync(out,{recursive:true});
const selected=new Set([1,5,65,129,257,513,769,1024,1025,1026,1073,1089,1153,1281,1537,1793,2049,2050,2051,2561,3075,3601,4097,4100,4101,5125,6150,7175,7199,7200]);
const data=new Uint16Array(N*N),timeline=[];
console.log('period',builder.period(p));
for(let t=1;t<=7200;t++){
  advanceTo(t);
  const still=selected.has(t)||t%256===1;
  const video=t>=833&&t<=1311&&t%2===1;
  if(!still && !video)continue;
  let ones=0,zeros=0,max=0,mismatch=0,visible=0,total=0;
  const hist=new Uint32Array(7201);
  for(let y=0,j=0;y<N;y++){
    for(let k=y*W;k<y*W+N;k++,j++){
      const b=field.val[k],v=levels[k];
      data[j]=b<0?65535:v;
      if(b<0)continue;
      if(b)ones++;else zeros++;
      mismatch+=Number(b!==(v&1));
      total+=v;
      if(v<100)visible++;
      hist[v]++;
      if(v>max)max=v;
    }
  }
  if(mismatch)throw Error('Parity mismatch in '+t);
  fs.writeFileSync(path.join(out,t+'.u16'),data);
  if(still){
    const pos=builder.positions(p,t-1)[0];
    timeline.push({t,...pos,ones,zeros,empty:N*N-ones-zeros,max,visible,total,mismatch});
    if(t===1073)fs.writeFileSync(path.join(__dirname,'levels.csv'),'level,cells\n'+Array.from(hist.slice(0,max+1),(count,i)=>i+','+count).join('\n'));
  }
}
fs.writeFileSync(path.join(__dirname,'frames.json'),JSON.stringify(timeline,null,2));
console.log(timeline.filter(r=>[1025,1073,7199].includes(r.t)));
}
