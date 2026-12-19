'use strict';
const {engine,original}=require('./build.cjs'),{model}=require('./make-3d.cjs'),assert=require('node:assert/strict');
const m=new Function('module',model()+';return makePendulum()')(undefined);
const e=engine(original),stats=require('fs').readFileSync(__dirname+'/fold-812-frames.csv','utf8').trim().split('\n');
const checkpoints=new Map();
function check(t){
 const f=m.read('fold'),[,ones,zeros,,,,corners,rest]=stats[t].split(',').map(Number);
 assert.equal(f.filled,corners);assert.equal(f.rest,rest);
 let a=0,b=0;
 for(const bit of f.val){a+=bit===1;b+=bit===0}
 assert.equal(a,ones);assert.equal(b,zeros);
}
for(let t=1;t<=812;t++){
 e.advance();m.seek(t);const f=m.read('field');
 assert.deepEqual(f.val,e.field.val);assert.deepEqual(f.ink,e.field.ink);
 check(t);
 // Обратное преобразование проверяет каждую клетку, включая пустую и высоту нуля.
 const full=m.read('bi','all');
 for(let i=0;i<full.val.length;i++){
   const x=2*(i&255)+((i>>16)&1),y=2*((i>>8)&255)+(i>>17),k=y*511+x;
   const inside=x<511&&y<511;
   if(full.val[i] !== (inside?f.val[k]:-1)||full.ink[i] !== (inside?f.ink[k]:0))
     throw Error('Кадр '+t+' / X '+x+' Y '+y);
 }
 if([1,127,128,255,384,385,496,812].includes(t)){
   const phases=m.read('bi','xor'),centres=m.read('bi','centres');
   for(let i=0;i<phases.val.length;i++){
     if(phases.val[i]>=0)assert.equal(phases.val[i],phases.ink[i]&1);
     if(centres.val[i]<0)continue;
     const part=(i/30976)|0,u=2*(i%176)+1-(part&1),v=2*((i%30976/176)|0)+1-(part>>1);
     const j=(159+v+u-351)*511+255+u-v;
     assert.equal(f.val[j],centres.val[i]);assert.equal(f.ink[j],centres.ink[i]);
   }
   checkpoints.set(t,[phases,centres]);
 }
}
for(const t of [128,812,1,496,255,385,127,384]){
 m.seek(t);check(t);assert.deepEqual(m.read('bi','xor'),checkpoints.get(t)[0]);assert.deepEqual(m.read('bi','centres'),checkpoints.get(t)[1]);
}
console.log('812 полей и обратных сборок, 812 свёрток, 8 переходов между кадрами, 4 XOR + 4 центра. Расхождений 0.');
// Вершины нижних граней лежат в (0,−1,0), на экваторе высота основания 0.
// Сетка хранит центры клеток. Последний центр отстоит от вершины на 1/сторона по Y.
const view=require('fs').readFileSync(__dirname+'/view-3d.js','utf8');
const shape=new Function('mode','layer','S','H=S','live=false','placement="faces"',
 'const scene={W:S,H},peak=800;'+view.slice(view.indexOf('const plus='),view.indexOf('// A bounded batch'))+
 'let lines=[],place,scaleY,extent,axis,spanX,spanY;const geo=new Float32Array(12);'+
 view.slice(view.indexOf('const faceOrder='),view.indexOf('let visible='))+';geometry();return {geo,lines,place,faceMaps}');
for(const [layer,S] of [['all',256],['centres',176]]){
 const {geo,lines,place}=shape('bi',layer,S);
 for(let p=0;p<4;p++){
   assert.deepEqual(lines.slice(18*p+15,18*p+18),[0,-1,0]);
   for(let y=0;y<S;y++)for(let x=0;x<S;x++){
     place((p*S+y)*S+x,0);
     assert.equal(geo[1],Math.fround((S-1-x-y)/S));
   }
 }
}
console.log('Бирамида · 4 нижних ребра, все высоты оснований на сетках 176 и 256 совпадают.');
const span=new Function('direction','bit','height',view.slice(view.indexOf('function range('),view.indexOf('\nif(live){'))+';return range(bit,height)');
for(const n of [0,1,2,3,769,812,4096])for(const b of [0,1]){
 assert.deepEqual(span(0,b,n),[0,n]);
 assert.deepEqual(span(1,b,n),[n?-n/2:0,n/2]);
 assert.deepEqual(span(2,b,n),b||!n?[0,n]:[-n,0]);
}
console.log('Три направления высоты · обе цифры, уровни 0–3, 769, 812 и 4096.');
// Проверяем адрес клетки до проецирования. Тест не восстанавливает биты по экранным пикселям.
for(const [W,H,live] of [[176,176,false],[256,256,false],[255,63,true],[511,511,true],[64,128,true],[1023,449,true]]){
 const {geo,lines,place,faceMaps}=shape('tetra','all',W,H,live?{at:812}:false);
 assert.equal(lines.length,36);
 assert.equal(faceMaps.length,4);
 assert.equal(new Set(faceMaps.map(f=>f.normal.join(','))).size,4);
 const nx=live?Math.ceil(W/2):W,ny=live?Math.ceil(H/2):H;
 const seen=new Uint8Array(4*nx*ny);
 let visited=0;
 faceMaps.forEach((f,p)=>{
   const original=f.placeCell;
   // Порядок и знаки нормалей для передней, правой, левой и нижней грани.
   assert.deepEqual(f.normal.map(n=>n===0?0:Math.sign(n)),[[0,1,1],[1,1,-1],[-1,1,-1],[0,-1,0]][p]);
   for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
     const c=live?2*x+(p&1):x,r=live?2*y+(p>>1):y;
     if(c>=W||r>=H)continue;
     const id=live?r*W+c:(p*H+r)*W+c;
     original(x,y,0);
     const ref=geo.slice();
     place(id,0);
     for(let i=0;i<12;i++)if(geo[i]!==ref[i])throw Error('Ошибка привязки к грани '+p+' в '+x+','+y);
     assert.equal(seen[id]++,0);visited++;
   }
 });
 assert.equal(visited,W*H*(live?1:4));
 assert.equal(seen.subarray(0,visited).includes(0),false);
}
console.log('Тетраэдр · четыре внешние нормали. Все адреса шести сеток, включая нечётные и прямоугольные, распределены без дублей и пропусков.');
