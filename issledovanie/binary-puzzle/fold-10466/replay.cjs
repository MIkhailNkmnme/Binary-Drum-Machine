// Run from the repo root with OUT set to a scratch directory. Then run measure.py with the same OUT.
const out=process.env.OUT||__dirname
const fs=require('node:fs'),home=process.cwd()+'/mayatnik/',scene=require('./case.json')
global.window={}
require(home+'rhomb-phase-map.js');require(home+'rhomb-ink-lab.js')
const slots=window.RhombPhaseMap.serpLayout(1023,scene.settings.phaseSerp)
fs.writeFileSync(out+'/slots.json',JSON.stringify(slots));console.log(slots)
const {mapColumn}=require(home+'mayatnik-edge-flow.js'),palette=window.RhombInkLab.create({storage:null,levelsOnly:true});
palette.load(scene.ink,{persist:false})
const W=1023,d=256,turns=new Map(scene.manual.turns.map(t=>[t[0],t]))
for(const dir of [1,-1]){
 const bits=new Int8Array(W*W).fill(-1),levels=new Uint32Array(W*W),ink=new Uint32Array(W*W),field={val:bits,ink:levels};
 for(let frame=0;frame<10466;frame++){
    const t=turns.get(frame+1),r=Math.ceil(frame/4),a=(frame-1)&3;
    const dx=t?t[1]:a===1?r*dir:a===3?-r*dir:0,dy=t?t[2]:a===0?-r:a===2?r:0;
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
    if(frame+1===10466) console.log('apex',x,y)
    if([10450,10465,10466].includes(frame+1)){
      let n=0,ones=0,show=0;
      for(let j=0;j<bits.length;j++)if(bits[j]>=0){n++;ones+=bits[j];ink[j]=palette.ink(field,j);show+=+!!ink[j]}
      console.log(dir,frame+1,n,ones,show)
      for(const [suffix,arr] of Object.entries({bits,ink,levels})) fs.writeFileSync(out+'/'+(dir*(frame+1))+'.'+suffix,Buffer.from(arr.buffer))
    }
 }
}
for(const parityOnly of [{depth:6,side:1,fixed:true},null]){
  palette.load({...scene.ink,parityOnly},{persist:false})
  const read=(key,type)=>new type(Uint8Array.from(fs.readFileSync(out+'/10466.'+key)).buffer)
  const val=read('bits',Int8Array),ink=read('levels',Uint32Array),field={ink,val}
  const words=new Uint32Array(val.length)
  for(let i=0;i<val.length;i++) if(val[i]>=0) words[i]=palette.ink(field,i)
  fs.writeFileSync(out+'/'+(parityOnly?'other':'unfold')+'.ink',Buffer.from(words.buffer))
}
