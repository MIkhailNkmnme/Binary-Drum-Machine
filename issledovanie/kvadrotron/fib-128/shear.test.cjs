'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {scene}=require('./model.js'),shear=require('./shear.js');
const {width:w,height:h,tracks,read}=scene;
test('Серп · у XOR ↗ ← максимум равных пар при +3, цепочек из пяти при −1',()=>{
 assert.equal(tracks[27].name.replaceAll(' ',''),'XOR·↗←');
 const {base,best,tall,contrast,rows}=shear.scan(27);
 assert.deepEqual([base.n,base.same,base.five],[528,283,2]);
 assert.deepEqual([best.s,best.n,best.same,best.five],[12,520,367,19]);
 assert.deepEqual([tall.s,tall.five,contrast.s,contrast.different],[-4,27,20,324]);
 assert.deepEqual([rows[0].s,rows[0].width,rows[0].n],[-668,974,0]);
 const xor=read(27)[0];
 assert.equal(xor.filter(v=>v===1).length,344);
 assert.equal(xor.filter(v=>v===0).length,321);
 assert.ok(xor.slice(-w).every(v=>v===-1));
});
test('Круговой Серп · соседи XOR ↗ ←',()=>{
 const {rows,best,tall}=shear.scan(27,true);
 assert.ok(rows.every(r=>r.n===528));
 assert.deepEqual([rows[0].same,best.s,best.same,tall.s,tall.five],[258,12,365,-382,31]);
});
for(const wrap of [false,true])test((wrap?'Круговой ':'')+'Серп · прямая проверка сетки, обратной сборки и соседей всех 52 лент',()=>{
 const csv=['Лента;Серп;Шаг раньше;Ширина;00;11;Совпадают;Разные;Всего пар;Цепочки по пять'];
 for(let i=0;i<tracks.length;i++){
  const lanes=read(i),{rows}=shear.scan(i,wrap);
  const spans=Array.from({length:h},(_,y)=>{
   const occupied=[];
   for(let x=0;x<w;x++)if(lanes.some(a=>a[y*w+x]>=0))occupied.push(x);
   return [occupied[0],occupied.at(-1)];
  });
  assert.equal(rows.length,1007);
  for(const d of rows){
   const {width:W,s,early}=d;
   const offsets=Array.from({length:h},(_,y)=>Math.sign(s)*(early?Math.ceil:Math.floor)(Math.abs(s)*y/4));
   const left=Math.min(...offsets);
   assert.equal(W,wrap?w:w+Math.max(...offsets)-left);
   const bands=wrap?shear.wrapRows(lanes,s,early):lanes.map(a=>shear.move(a,s,early));
   if(wrap){
    const reverse=shear.wrapRows(bands,-s,early);
    for(let k=0;k<lanes.length;k++)assert.deepEqual(reverse[k],lanes[k]);
   }
   let zero=0,one=0,diff=0,five=0;
   for(const [k,a] of lanes.entries()){
    const grid=bands[k];
    for(let y=0;y<h;y++){
     const start=y*W+(wrap?0:offsets[y]-left),[lo,hi]=spans[y],len=hi-lo+1;
     for(let p=y*W;p<start;p++)if(grid[p]!==-1)assert.fail('left');
     for(let x=0;x<w;x++){
      const p=start+x,v=grid[p];
      const src=wrap&&x>=lo&&x<=hi?lo+((x-lo-offsets[y])%len+len)%len:x;
      if(v!==a[y*w+src])assert.fail([i,s,y,x]);
      if(v<0||y===0||grid[p-W]<0)continue;
      if(grid[p-W]!==v)diff++;
      else{
       if(v===0)zero++;else one++;
       if(y>=4&&grid[p-2*W]===v&&grid[p-3*W]===v&&grid[p-4*W]===v)five++;
      }
     }
     for(let p=start+w;p<(y+1)*W;p++)if(grid[p]!==-1)assert.fail('right');
    }
   }
   assert.deepEqual([d.zeros,d.ones,d.same,d.different,d.n,d.five],[zero,one,zero+one,diff,zero+one+diff,five]);
   csv.push([tracks[i].name,s/4,+early,W,zero,one,d.same,diff,d.n,five].join(';'));
  }
 }
 assert.equal(csv.length-1,52364);
 const body='\ufeff'+csv.join('\n')+'\n',file=path.join(__dirname,wrap?'circle.csv':'serp.csv');
 if(process.argv.includes('--write'))fs.writeFileSync(file,body);
 else assert.ok(fs.readFileSync(file,'utf8').replaceAll('\r','')===body);
});
