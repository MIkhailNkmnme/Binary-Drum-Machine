'use strict';
// Procedural percussion. No sound files, scores, random numbers or sample banks.
const fs=require('node:fs'),path=require('node:path');
const {bits,offset,side,slots,mirror,total,mode}=require('./render.cjs');
const dir=process.argv[2], rate=48000, frame=rate/60, length=frame*total;
const L=new Float32Array(length),R=new Float32Array(length);
const mid=(side*side-1)/2, second=mode==='XOR-AB';
const pair=(p,t)=>2*bits[slots[p]+t]+bits[mirror[p]-t];
const events=['frame,shift,voice,channel,new_cells'];
const tau=2*Math.PI;
function strike(f,voice,channel,count){
  if(!count)return;
  events.push([f,offset[f],voice,channel,count].join(','));
  const kick=voice==='kick',metal=voice==='metal';
  const gain=kick?.92*Math.sqrt(count/9):metal?.20*count:.105*count;
  const pan=channel===0?0:channel*(kick?.12:.56);
  const dur=kick?.42:metal?.114:.039;
  const start=f*frame,phase=offset[f];
  let prev=0,slow=0;
  for(let j=0;j<Math.round(rate*dur);j++){
    const t=j/rate,k=(start+j)%length;
    let sample;
    if(kick){
      const angle=tau*(54*t+3*(1-Math.exp(-t*48)));
      sample=Math.tanh(1.7*Math.sin(angle))*Math.exp(-11*t);
    }else{
      // Differential of actual bipolar frame bits, scanned across the middle rows.
      const code=pair(mid+j,phase);
      const bit=second?(code===1||code===2):channel<0?(code>>1):(code&1);
      const x=bit?1:-1;
      slow+=.25*(x-slow);
      sample=(metal?(x-slow):(x-prev)/2)*Math.exp((metal?-33:-95)*t);
      prev=x;
    }
    sample*=gain*Math.min(1,j/24,(rate*dur-j)/400);
    L[k]+=sample*(1-pan);R[k]+=sample*(1+pan);
  }
}
for(let f=0;f<total;f+=3){
  const t=offset[f],p=offset[f?f-1:total-1];
  if(f%27===0){
    let a=0,b=0,common=0;
    for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
      const pos=mid+x+y*side,now=pair(pos,t),last=pair(pos,p);
      a+=Number((now&2)&&!(last&2));b+=Number((now&1)&&!(last&1));
      common+=Number(now===3&&last!==3);
    }
    if(second)strike(f,'kick',0,common);
    else {strike(f,'kick',-1,a);strike(f,'kick',1,b);}
  }
  for(const sign of [-1,1]){
    const pos=mid+sign*(f%9===0?27:9);
    const state=s=>second?(s===1||s===2):sign<0?!!(s&2):!!(s&1);
    if(state(pair(pos,t))!==state(pair(pos,p)))strike(f,f%9===0?'metal':'tick',sign,1);
  }
}
const pcm=Buffer.alloc(length*4);
let power=0,peak=0;
for(let j=0;j<length;j++){
  for(let ch=0;ch<2;ch++){
    const v=.84*Math.tanh(1.72*(ch?R[j]:L[j]));
    peak=Math.max(peak,Math.abs(v));power+=v*v;
    pcm.writeInt16LE(Math.round(v*32767),4*j+2*ch);
  }
}
fs.writeFileSync(path.join(dir,mode+'.pcm'),pcm);
fs.writeFileSync(path.join(dir,mode+'-events.csv'),events.join('\n')+'\n');
console.log(mode,'events',events.length-1,'peak',peak,'RMS',Math.sqrt(power/(length*2)));
