"use strict";
// Export the actual cycle, including the visibly empty steps of the side assembly.
const fs=require("node:fs"),path=require("node:path");
const sim=require("./field.js")(), cycle=require("./cycle.json"), out=process.argv[2];
fs.mkdirSync(out,{recursive:true});
function count(x){
  x-=(x>>>1)&0x55555555;
  x=(x&0x33333333)+((x>>>2)&0x33333333);
  return (((x+(x>>>4))&0x0f0f0f0f)*0x01010101)>>>24;
}
function segment(y,lo,hi,p){
  const a=(lo+((lo^p)&1))>>1, b=(hi-((hi^p)&1))>>1;
  if(a>b)return 0;
  let n=0;
  for(let j=a>>5;j<=b>>5;j++){
    let word=sim.bits[(p*511+y)*16+j];
    if(j===(a>>5))word&=-1<<(a&31);
    if(j===(b>>5))word&=-1>>>(31-(b&31));
    n+=count(word);
  }
  return n;
}
function stats(){
  const [x,z]=sim.centers, phases=[0,0,0,0];
  let ones=0;
  for(let i=0;i<sim.bits.length;i++)ones+=count(sim.bits[i]);
  // The bottom two diamonds are reflections of the top two. Both tile
  // offsets are odd. A horizontal reflection interchanges the x parities.
  if(sim.frame%2)for(let y=0;y<511;y++){
    const r=Math.min(y,510-y),q=(y&1)*2;
    for(let p=0;p<=1;p++){
      const axis=p && sim.cell(x,y)===1 ? 1 : 0;
      const a=2*segment(y,x-r,x,p)-axis,b=2*segment(y,x,x+r,p)-axis;
      phases[q+p]+=a;phases[3-q-p]+=a;
      phases[q+1-p]+=b;phases[2-q+p]+=b;
    }
  }
  return [sim.frame,x,z,ones,...phases];
}
const csv=fs.openSync(path.join(out,"frames.csv"),"w");
let rows="\ufeffКадр;Центр A;Центр B;Единиц на поле;Единиц Ф1;Единиц Ф2;Единиц Ф3;Единиц Ф4\r\n";
let lastDiff=-1;const prefix=[],short=[];
for(let t=0;t<=cycle.repeat;t++){
  if(t)sim.step();
  const data=stats();
  if(t<=64)short.push(data);
  if(t%2 && (t<=257||t>=cycle.period)){
    const arr=sim.assembly();
    if(t<=257)prefix[t]=arr;
    else if(!Buffer.from(arr.buffer).equals(Buffer.from(prefix[t-cycle.period].buffer)))lastDiff=t-cycle.period;
    if(t===17||t===257||t===cycle.repeat){
      const direct=[0,0,0,0];
      for(let i=0;i<arr.length;i++)if(arr[i]===1)direct[(i&1)+2*(Math.floor(i/1046)&1)]++;
      if(String(direct)!==String(data.slice(4)))throw Error("Bad phase counts "+t);
    }
  }
  if(t===17){
    fs.writeFileSync(path.join(out,"field.bin"),sim.field());
    fs.writeFileSync(path.join(out,"assembly.bin"),sim.assembly());
  }
  rows+=data.join(";")+"\r\n";
  if(t%4096===0||t===cycle.repeat){fs.writeSync(csv,rows);rows=""}
}
fs.closeSync(csv);
console.log({lastDiff,firstSide:lastDiff+1,at17:short[17]});
fs.writeFileSync(path.join(__dirname,"frames.js"),"const inwardFrames="+JSON.stringify(short)+";\n");
