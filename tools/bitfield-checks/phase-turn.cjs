// node tools/bitfield-checks/phase-turn.cjs
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {phaseRings,turnPhaseGrid}=vm.runInNewContext(fs.readFileSync('issledovanie/romb-down-256/phase-rings.js','utf8')+'\n({phaseRings,turnPhaseGrid})');
for(const side of [255,511]) for(const angle of [45,-45]){
 const e=turnPhaseGrid(phaseRings(side,15,4),side,angle),m=side>>1;
 const inside=(x,y)=>Math.abs(x-m)+Math.abs(y-m)<=m;
 let samples=0;
 for(const {x,y,w,h,a,b,step} of e.tiles){
   const seen=new Set();
   for(let j=0;j<h;j++)for(let i=0;i<w;i++){
     const p=e.index[(y+j)*e.w+x+i],u=p%side,v=Math.floor(p/side);
     if(!inside(u,v)||u%step!==a||v%step!==b)throw Error('Sample outside its phase');
     seen.add(p);
   }
   for(let v=b;v<side;v+=step)for(let u=a;u<side;u+=step)if(inside(u,v)){
     if(!seen.has(v*side+u))throw Error('Lost a cell');
     samples++;
   }
 }
 for(let y=0;y<side;y++)for(let x=0;x<side;x++)assert.equal(e.index[(y+e.t)*e.w+e.l+x],y*side+x);
 assert.equal(e.originals,samples);
 assert.equal(e.copies+samples,e.w*e.h-side*side);
 console.log(side,angle,samples,e.copies);
}
