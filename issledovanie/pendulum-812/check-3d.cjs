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
const shape=new Function('mode','layer', view.slice(view.indexOf('const plus='),view.indexOf('const count='))+
 view.slice(view.indexOf('function geometry()'),view.indexOf('const gl='))+';geometry();return {geo,lines}');
for(const [layer,S] of [['all',256],['centres',176]]){
 const {geo,lines}=shape('bi',layer);
 for(let p=0;p<4;p++){
   assert.deepEqual(lines.slice(18*p+15,18*p+18),[0,-1,0]);
   for(let y=0;y<S;y++)for(let x=0;x<S;x++){
     const offset=((p*S+y)*S+x)*12;
     assert.equal(geo[offset+1],Math.fround((S-1-x-y)/S));
   }
 }
}
console.log('Бирамида · 4 нижних ребра, все высоты оснований на сетках 176 и 256 совпадают.');
