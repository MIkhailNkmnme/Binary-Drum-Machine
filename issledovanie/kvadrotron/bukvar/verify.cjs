// Verify the uncompressed movie maps in both orientations using the inverse
// residue transform, then compare independent source and display coordinates.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {squarePath}=require('../spiral-sources.js');
const side=363,total=side*side,n=131841;
const walk=squarePath(side),slots=new Int32Array(total);
for(let i=0;i<n;i++)slots[walk[i%total]]=i;
for(const [file,W,H,unit] of [['map.bin',3840,2160,2],['mobile.bin',1080,1920,1]]){
 const map=fs.readFileSync(path.join(process.argv[2],file));
 let next=0;
 for(let row=0;row<=512;row++)for(let j=0;j<=row;j++)assert.equal(map[next++],(j+(row%2===0?row:0))%2);
 assert.equal(next,n);
 const value=(k,j)=>map.readInt32LE(n+4*(k*14+j));
 const occupied=new Uint8Array(W*H);
 for(let panel=0;panel<4;panel++){
  for(const [layer,nx,ny] of [[0,4,4],[1,16,32],[2,32,32]]){
   const reconstructed=new Int32Array(total).fill(-1);
   for(let ry=0;ry<ny;ry++)for(let rx=0;rx<nx;rx++){
    const origin=value(ry*side+rx,2+3*panel+layer);
    for(let y=ry;y<side;y+=ny)for(let x=rx;x<side;x+=nx){
     const k=y*side+x,p=origin+unit*((y-ry)/ny*W+(x-rx)/nx);
     assert.equal(value(k,2+3*panel+layer),p);
     assert.equal(value(k,0),slots[k]);
     assert.equal(value(k,1),slots[x*side+y]);
     assert.equal(Number(p%W>=W/2)+2*Number(p>=W*H/2),panel);
     for(let r=0;r<unit;r++)for(let c=0;c<unit;c++){
      const pixel=p+r*W+c;
      assert.equal(occupied[pixel],0);occupied[pixel]=1;
     }
     reconstructed[k]=value(k,0);
    }
   }
   assert.deepEqual(reconstructed,slots);
  }
 }
 const pixels=occupied.reduce((a,b)=>a+b,0);
 assert.equal(pixels,total*12*unit**2);
 console.log(file,pixels,'пикселей, все три разбиения и четыре поля восстановлены');
}
