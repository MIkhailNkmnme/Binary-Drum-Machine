'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {bits,scene,compareShift,frameAt}=require('./model.js');
const {width:w,height:h,count:n,tracks,read}=scene;
const {squarePath}=require('../spiral-sources.js');
assert.deepEqual([n,w,h],[128,139,6]);
// Independent substitution instead of concatenating Wk and Wk−1.
let text='0';
while(text.length<n)text=text.replace(/[01]/g,c=>c==='0'?'01':'0');
assert.equal(bits,text.slice(0,n));
assert.equal([...bits].filter(c=>c==='1').length,49);
const save=(file,rows)=>{
 const body='\ufeff'+rows.map(row=>row.join(';')).join('\n')+'\n';
 const target=path.join(__dirname,file);
 if(process.argv.includes('--write'))fs.writeFileSync(target,body);
 else assert.equal(fs.readFileSync(target,'utf8').replaceAll('\r',''),body);
};
const shifts=[['Сдвиг','Совпало','Различий','Позиции различий от 0']];
for(let d=1;d<n;d++){
 const where=Array.from(bits,(v,i)=>v===bits[(i+d)%n]?-1:i).filter(x=>x>=0);
 shifts.push([d,n-where.length,where.length,where.join(' ')]);
}
assert.equal(Math.min(...shifts.slice(1).map(row=>row[2])),8);
assert.deepEqual(shifts.slice(1).filter(row=>row[2]===8).map(row=>row[0]),[34,94]);
save('shifts.csv',shifts);
const pos=new Int32Array(169).fill(-1);
squarePath(13).slice(0,n).forEach((p,i)=>pos[p]=i);
assert.equal(pos.filter(i=>i<0).length,41);
const axes={diag:(x,y)=>[y,x],anti:(x,y)=>[-y,-x],h:(x,y)=>[x,-y],v:(x,y)=>[-x,y]};
assert.equal(tracks.length,52);
tracks.forEach(({id,q,axis},t)=>{
 const [a,b]=read(t);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  let u=-1,v=-1;
  const col=x-5+y,d=y+1;
  if(col>=0&&col<127+2*d){
   const frame=Math.max(127-col,0);
   assert.equal(frameAt(x,y),frame);
   let i=d-1-Math.max(0,col-127),j=-d;
   for(let k=0;k<q;k++)[i,j]=[-j,i];
   const [ix,iy]=axes[axis](i,j),s=pos[(6+j)*13+6+i],r=pos[(6+iy)*13+6+ix];
   if(s>=0)u=+bits[(s+frame)%128];
   if(r>=0)v=+bits[(r+128-frame)%128];
  }
  assert.equal(a[y*w+x],id===4?(u<0||v<0?-1:u^v):id===2?v:u);
  if(b)assert.equal(b[y*w+x],v);
 }
 if(id===1){
  const diff=compareShift(a,34);
  for(let y=0;y<h;y++){
   const lane=diff.slice(y*w,(y+1)*w).filter(v=>v>=0);
   assert.equal(lane.length,y===5?0:128);
   assert.equal(lane.filter(v=>v===1).length,y===5?0:8);
   assert.equal(lane.filter((v,i)=>v===1&&lane[(i+127)%128]===0).length,y===5?0:4);
  }
 }
});
const csv=[['A','B','Поворот','Серп II','Шаг раньше','Общие клетки','00','01','10','11','AND','XOR','XNOR']];
const high=[0,0];
for(let first=0;first<4;first++)for(let second=0;second<tracks.length;second++){
 if(tracks[second].id!==2)continue;
 for(const turn of [false,true]){
  for(const d of scene.scan({first,second,turn})){
   const [z,l,r,o]=scene.compare(first,second,0,0,turn,d.s,d.e)[0].pairs;
   assert.deepEqual([z+l+r+o,l+r,o,z+o,r],[d.n,d.xor,d.and,d.xnor,d.x10]);
   high[+turn]=Math.max(high[+turn],o);
   csv.push([tracks[first].name,tracks[second].name,turn?180:0,d.s/4,+d.e,d.n,z,l,r,o,o,l+r,z+o]);
  }
 }
}
assert.deepEqual(high,[180,199]);
assert.equal(csv.length-1,22144);
assert.deepEqual(scene.compare(2,7,0,0,true,-4)[0].pairs,[351,51,52,199]);
assert.deepEqual(scene.compare(0,4,0,0,false,4)[0].pairs,[333,71,71,180]);
save('pairs.csv',csv);
console.log('OK · 52 strips, 127 shifts, 22 144 comparisons',high);
