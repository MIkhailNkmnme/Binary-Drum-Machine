// node tools/bitfield-checks/phase-split.cjs
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync('issledovanie/romb-down-256/'+name+'.js','utf8');
const layout=vm.runInNewContext(read('phase-rings')+'\n'+read('phase-split')+'\nsplitLayout');
for(const side of [255,511]) {
 const pixels=Uint32Array.from({length:side*side},(_,i)=>i+1),m=side>>1;
 const raw=pixels.map((p,i)=>Math.abs(i%side-m)+Math.abs(Math.floor(i/side)-m)<=m?p:0);
 for(const kind of ['small','raw','fold','square','diamond-rings','square-rings']){
   const input=kind.startsWith('square')?pixels:raw;
   const e=layout(side,kind);
   e.position(0);e.paint(input);
   const original=e.data.slice(),bits=e.stats.bits;
   if(kind==='small')assert.equal(bits,side===511?480:112);
   if(kind==='raw')assert.equal(bits,(side**2+1)/2);
   if(kind.startsWith('square')) assert.equal(bits,e.size**2);
   for(let t=1;t<=2*e.max;t++){
     e.position(t);e.paint(input);
     for(const {order,cuts,stride} of [e.x,e.y]){
       assert.equal(new Set(order).size,e.size);
       for(let j=1;j<cuts.length;j++){
         const start=cuts[j-1],a=order[start];
         assert(a<stride);
         for(let i=start;i<cuts[j];i++)assert.equal(order[i],a+(i-start)*stride);
       }
     }
     if(side===511 && kind==='small')assert.equal(e.stats.filled,[1,2,4,8,16,32,64,128,256,368,480][t]);
     assert.equal(e.stats.bits,bits);
   }
   assert.equal(e.stats.filled,bits);
   assert.equal(e.stats.high,1);
   for(let t=2*e.max-1;t>=0;t--) e.position(t);
   e.paint(input);assert(e.data.every((v,i)=>v===original[i]));
   e.position(2*e.max);e.position(0);e.paint(input);
   assert(e.data.every((v,i)=>v===original[i]));
   console.log(side,kind,e.size,bits,e.max);
 }
}

// Prove colour propagation and its exact reversal on a split square.
const button=()=>({setAttribute(){},value:0});
const items=Object.fromEntries(['waveOut','waveIn','waveTools','waveLabel','waveRange','waveOff','wavePause'].map(k=>[k,button()]));
const makeWave=vm.runInNewContext(read('phase-wave')+'\nphaseWave',{
  document:{createElement:button},$:k=>items[k],performance:{now:()=>0},
  cancelAnimationFrame(){},requestAnimationFrame(){}
});
const wave=makeWave({querySelector:()=>({after(){}})},()=>{});
const field=layout(511,'square'),source=Uint32Array.from({length:511**2},(_,i)=>i%2?0xffffffff:0xff000000);
field.position(6);field.paint(source);
const initial=field.data.slice();
for(const inward of [false,true]){
  wave.begin(field,inward);
  assert.equal(field.data.reduce((n,p,i)=>n+(p!==initial[i]),0),inward?4:1);
  items.waveRange.value=510;items.waveRange.oninput();
  assert(field.data.every((p,i)=>p!==initial[i] && !!(p&0x808080)===!!(initial[i]&0x808080)));
  wave.stop();assert(field.data.every((p,i)=>p===initial[i]));
}
