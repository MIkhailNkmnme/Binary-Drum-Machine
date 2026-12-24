'use strict';
const fs=require('fs'), path=require('path'),{create,mask}=require('./xor.cjs');
const frames=require('./frames.json');
const a=create();
let incorrect=0,compared=0;
for(const {t} of frames){
 const rawField=a.advanceTo(t);
 const values=new Uint32Array(1023*1023);
 for(let y=0;y<1023;y++)values.set(rawField.subarray(y*1025+1,y*1025+1024),y*1023);
 const raw=fs.readFileSync(path.join(process.argv[2],t+'.u16'));
 const orig=new Uint16Array(raw.buffer,raw.byteOffset,values.length);
 for(let i=0;i<values.length;i++){
  const v=values[i]===0?65535:values[i]&mask;
  incorrect+=Number(v!==orig[i]);compared++;
 }
}
console.log({incorrect,compared,count:frames.length});
if(incorrect)throw Error('Different fields');