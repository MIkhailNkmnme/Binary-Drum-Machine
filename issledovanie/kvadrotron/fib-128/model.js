const FibTapes=(()=>{
 'use strict';
 const node=typeof module!=='undefined';
 const src=node?require('../spiral-sources.js'):KvSearchSource;
 const lab=node?require('../serp-tapes/model.js'):TapeLab;
 const bits=src.fibonacciWordPage(128,128,1,128).lines[0];
 const scene=lab.create({kind:'custom',text:bits});
 const {width,height,count}=scene;
 function frameAt(x,y){
  return Math.max(0,count-1-(x-(height-1-y)));
 }
 // The tail belongs to frame zero. Only the leading sample per frame cycles.
 function compareShift(row,step){
  const out=new Int8Array(row.length).fill(-1);
  for(let y=0;y<height;y++){
   const start=y*width+height-1-y;
   for(let j=0;j<count;j++){
    const a=row[start+j],b=row[start+(j+step)%count];
    if(a>=0&&b>=0)out[start+j]=a^b;
   }
  }
  return out;
 }
 return {bits,scene,frameAt,compareShift};
})();
if(typeof module!=='undefined')module.exports=FibTapes;
