'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const load=(file,name)=>vm.runInNewContext(fs.readFileSync(require.resolve(file),'utf8')+'\n'+name,{window:{}});
const app=load('./rhomb-enclosures.js','window.RhombEnclosures');
const scanner=load('../issledovanie/kvadrotron/spiral-enclosures.js','SpiralEnclosures');
const boundary=load('../issledovanie/kvadrotron/four-enclosures.js','fourEnclosureBoundary');
function sample(rows){
 const val=Int8Array.from(rows.join(''),b=>b==='.'?-1:Number(b));
 return {field:{W:rows[0].length,H:rows.length,val},origin:2,rowOrigin:3,frame:'0/1/64'};
}
function detect(scene,mask,limit,exact=true){
 const {bits,w,h}=app.plane(scene);
 return scanner.scan({values:bits,width:w,height:h},mask,limit,0,exact);
}

test('Ромб-2 · прямоугольник, нули и пустоты в кадре с прокруткой',()=>{
 const scene=sample(['.....','.....','.....','.....','.....','.....','.111.','.101.','.111.','.....']);
 const result=detect(scene,3,0);
 assert.deepEqual(Array.from(result.points),[37]);
 const b=boundary(app.plane(scene),result,0);
 assert.deepEqual([b.minX,b.minY,b.maxX,b.maxY,b.cells,b.open],[1,6,3,8,8,true]);
 const original=app.plane(scene);
 assert.ok(app.matches(original,scene));
 scene.field.val[31]=-1;
 assert.equal(original.bits[31],1);
 assert.ok(!app.matches(original,scene));
 assert.equal(detect(scene,3,1,false).points.length,0);
});
test('Ромб-2 · фильтры, прямой и обратный, на том же номере кадра',()=>{
 const scene=sample(['11111111','10111111','11001111','11111111']);
 assert.equal(detect(scene,3,0).points.length,0);
 assert.deepEqual(Array.from(detect(scene,1,1).points),[9,18,19]);
 assert.equal(detect(scene,2,1).points.length,0);
 const old=app.plane(scene);
 scene.field.val=scene.field.val.map(n=>1-n);
 assert.equal(app.matches(old,scene),false);
 assert.deepEqual(Array.from(detect(scene,2,1).points),[9,18,19]);
 assert.equal(detect(scene,2,2).points.length,0);
});
test('Ромб-2 · обратное попадание в клетку при сдвиге, повороте и смене масштаба',()=>{
 const scene={...sample(['01001','1.101','00000']),x:27,y:-34};
 for(const square of [true,false])for(const scale of [.25,1,6,24]){
  Object.assign(scene,{square,scale});
  for(let y=0;y<3;y++)for(let x=-1;x<6;x++){
   const c=x+.5-scene.origin,r=y+.5;
   const u=(square?(c+r)*Math.SQRT1_2:c)*scale+scene.x;
   const v=(square?(r-c)*Math.SQRT1_2:r)*scale+scene.y;
   assert.equal(app.cellAt(scene,u,v),x<0||x>=5?-1:y*5+x);
  }
 }
});
