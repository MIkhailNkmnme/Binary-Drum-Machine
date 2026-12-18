'use strict';
// Run with the same VIDEO_RUNTIME as ../build.cjs.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const {render,close}=require('../build.cjs')();
const write=(name,data)=>fs.writeFileSync(path.join(__dirname,name),data);
const entries=new Map(),palette=[],movie=[];
for(let t=0;t<=256;t++){
  const {bits,pixels,width,height}=render(t);
  const data=Buffer.alloc(bits.length);
  let count=0;
  for(let i=0;i<bits.length;i++){
    const key=pixels[i]*4+bits[i]+1;
    if(!entries.has(key)){
      if(palette.length===256)throw Error('Palette overflow');
      entries.set(key,palette.length);
      palette.push([pixels[i],bits[i]]);
    }
    data[i]=entries.get(key);
    if(bits[i]!==-1)count++;
  }
  if(t<=8||t%32===0)console.log(t,width,height,count);
  movie.push(data);
}
close();
write('all.bin',zlib.gzipSync(Buffer.concat(movie),{level:9}));
write('colors.json',JSON.stringify(palette)+'\n');
