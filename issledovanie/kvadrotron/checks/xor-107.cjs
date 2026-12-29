// Run with Node.js. Pure diagnostic, no changes to the player or saved scenes.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const M=require('../../../mayatnik/mayatnik-core.js');
const height=384,axis=383,limit=767;
const {W,anchor}=M.geometry('pend',limit,height);
const f=M.field(W,height,'empty');
const frames=[];
for(let k=1;k<=107;k++){
 M.cone(f,anchor+M.offset('pend',k-1),height);
 if(k>=106)frames[k]=f.val.slice();
}
// Coordinates of cell centres. Inverse layer rotations, before the camera.
const R=436,N=2*R+1;
const cell=(x,y)=>(y+R)*N+x+R;
const sample=(k,x,y)=>y+axis<0||y+axis>=height||Math.abs(x)>anchor?-1:frames[k][(y+axis)*W+anchor+x];
const bits=new Int8Array(N*N).fill(-1),ink=new Uint8Array(N*N),ones=new Uint8Array(N*N);
for(let y=-R;y<=R;y++)for(let x=-R;x<=R;x++){
 const i=cell(x,y);
 [sample(107,x,y),sample(106,y,-x),sample(107,-x,-y),sample(106,-y,x)].forEach((v,j)=>{
  if(v<0)return;
  ink[i]|=1<<j;ones[i]|=v<<j;
  bits[i]=Math.max(0,bits[i])^v;
 });
}
const get=(x,y)=>bits[cell(x,y)];
for(let i=0;i<bits.length;i++)assert.equal(bits[i],bits[bits.length-1-i]);
const dirs=[[0,-1],[1,0],[0,1],[-1,0]];
const tip=dirs.map(([dx,dy])=>{
 for(let i=0;i<=R;i++)if(get(dx*i,dy*i)===1)return i;
});
assert.deepEqual(tip,[25,24,25,24]);
// Each successive row includes both endpoints. Keep all diagonal zeros.
const original=(q,r,t)=>{
 const [x,y]=dirs[q],d=tip[q]+r;
 return cell(x*d-y*t,y*d+x*t);
};
const at=(q,r,t)=>bits[original(q,r,t)];
const seams=r=>dirs.map((_,q)=>at(q,r,r)===at((q+1)%4,r,-r));
let H=0;
while(H<120&&seams(H).every(Boolean))H++;
assert.equal(H,54);
assert.deepEqual(seams(H),[false,false,false,false]);
const size=2*H,grid=new Int32Array(size*size).fill(-1),owner=new Int8Array(bits.length).fill(-1);
const folded=new Map();
let adjacent=0,mirror=0,joined=0;
for(let q=0;q<4;q++)for(let r=0;r<H;r++)for(let t=-r;t<=r;t++){
 const i=original(q,r,t);
 assert.notEqual(bits[i],-1);assert.equal(owner[i],-1);
 owner[i]=q;
 assert.equal(bits[i],at((q+2)%4,r,t));
 if(q===0){
  adjacent+=Number(bits[i]!==at(1,r,t));
  mirror+=Number(bits[i]!==at(1,r,-t));
 }
 // New even square, centre ((size-1)/2,(size-1)/2). Four disjoint tips.
 const [x,y]=[[H-1+t,H-1-r],[H+r,H-1+t],[H-t,H+r],[H-1-r,H-t]][q];
 const dst=y*size+x;assert.equal(grid[dst],-1);grid[dst]=i;
 // Alternative: one common tip on an odd square. Count the coincident writes.
 const [dx,dy]=dirs[q],key=(dy*r+dx*t+H-1)*(size-1)+dx*r-dy*t+H-1;
 if(folded.has(key)){assert.equal(folded.get(key),bits[i]);joined++}
 folded.set(key,bits[i]);
}
assert.equal(folded.size,107**2);assert.equal(joined,215);
assert.equal(grid.includes(-1),false);
const restored=bits.slice(),layers=ink.slice(),unit=ones.slice();
for(const i of grid){restored[i]=-2;layers[i]=unit[i]=0}
const pieces=Array.from(grid,i=>[bits[i],ink[i],ones[i]]);
// Reverse from the packed coordinates, without reusing the forward index map.
for(let y=0;y<size;y++)for(let x=0;x<size;x++){
 const r=Math.max(H-1-x,x-H,H-1-y,y-H);
 const lo=H-1-r,hi=H+r;
 const [q,t]=y===lo&&x<hi?[0,x-H+1]:x===hi&&y<hi?[1,y-H+1]:
             y===hi&&x>lo?[2,H-x]:[3,H-y];
 const i=original(q,r,t);
 assert.equal(restored[i],-2);
 [restored[i],layers[i],unit[i]]=pieces[y*size+x];
}
assert.deepEqual(restored,bits);assert.deepEqual(layers,ink);assert.deepEqual(unit,ones);
let left=0,right=0,mismatches=0,spine=[];
for(let y=-R;y< -axis;y++){
 spine.push(get(0,y));
 const n=y+R;
 for(let x=1;x<=R;x++){
  const l=get(-x,y),r=get(x,y);
  assert.equal(l,x<n?1:-1);assert.equal(r,x<=n?1:-1);
  left+=Number(l===1);right+=Number(r===1);mismatches+=Number(l!==r);
 }
}
assert.equal(spine.join(''),'1'+'0'.repeat(52));
assert.deepEqual([left,right,mismatches],[1326,1378,52]);
assert.equal(adjacent,1373);assert.equal(mirror,1077);
assert.equal(pieces.reduce((s,row)=>s+row[0],0),5858);
console.log({N,H,size,adjacent,mirror,joined,left,right,mismatches,ones:pieces.reduce((s,row)=>s+row[0],0)});

// Cell-by-cell diagnostic. The picture uses only coordinates from the model.
const out=['<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="680" viewBox="0 0 1280 680">',
 '<title>Квадроромб. Проверка стыка на кадрах 107 и 106</title>',
 '<rect width="1280" height="680" fill="#09121c"/>',
 '<g font-family="Segoe UI,Arial,sans-serif" fill="#e5edf8">'];
function text(x,y,msg,font=17,tone='#bdd0e1',weight=400,anchor='middle'){
 out.push('<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" font-size="'+font+'" font-weight="'+weight+'" fill="'+tone+'">'+msg+'</text>');
}
function bitmap(cols,rows,bit,transform){
 out.push('<g transform="'+transform+'">');
 for(let v=0;v<=2;v++){
  const commands=[];
  for(let y=0;y<rows;y++){
   for(let x=0;x<cols;){
    if(bit(x,y)!==v){x++;continue}
    let e=x+1;while(e<cols&&bit(e,y)===v)e++;
    commands.push('M'+x+' '+y+'h'+(e-x)+'v1H'+x+'Z');x=e;
   }
  }
  if(commands.length)out.push('<path fill="'+['#263644','#cbb1ff','#ffcf72'][v]+'" d="'+commands.join('')+'"/>');
 }
 out.push('</g>');
}
text(32,47,'Квадроромб  /  Проверка стыка',30,'#f4f7fb',700,'start');
text(1248,44,'Маятник · ЛевПрав     /     K 107 и 106     /     Ось 383     /     XOR 4',17,'#acc3d9',500,'end');
out.push('<path d="M32 74H1248M32 607H1248M420 102V580M860 102V580" stroke="#324659"/>');
const light='#ebf4ff',amber='#ffcf72',mint='#89ebc8';
text(220,120,'1   Четыре треугольника',21,light,600);
text(640,120,'2   Стык без наложения',21,light,600);
text(1060,120,'3   Верхняя вершина',21,light,600);
bitmap(164,162,(x,y)=>get(x-83,y-80),'translate(53 180) scale(2)');
for(let q=0;q<4;q++){
 const [x,y]=dirs[q],d=tip[q];
 const pts=[[0,0],[53,-53],[53,53]].map(([r,t])=>[220+2*(x*(d+r)-y*t),341+2*(y*(d+r)+x*t)].join(',')).join(' ');
 out.push('<polygon points="'+pts+'" fill="none" stroke="'+(q%2?amber:mint)+'" stroke-width="1.5"/>');
}
text(220,550,'Верх ↔ низ   ·   Лево ↔ право',17,mint,600);
text(220,578,'При повороте на 180° всё совпадает');
out.push('<g transform="translate(640 341) rotate(45) scale(2.5) translate(-54 -54)">',
 '<rect width="108" height="108" fill="#263644"/>');
bitmap(size,size,(x,y)=>bits[grid[y*size+x]],'translate(0 0)');
out.push('</g>');
text(640,550,'108 × 108   ·   11 664 клетки',18,mint,600);
text(640,578,'В центре 2 × 2 единицы. Потерь нет.');
bitmap(111,56,(x,y)=>{
 const value=get(x-55,y-R);
 return value===1&&x>55&&y<53&&get(55-x,y-R)<0?2:value;
},'translate(893.5 172) scale(3)');
text(979,376,'1 326',25,'#cbb1ff',700);text(1140,376,'1 378',25,'#cbb1ff',700);
text(979,402,'слева');text(1140,402,'справа');
text(1060,462,'Разница 52 единицы',20,amber,600);
text(1060,495,'В каждом из 52 рядов у правого края');
text(1060,519,'на одну единицу больше.');
text(1060,568,'Осевая колонка учтена отдельно',15);
text(32,648,'Все четыре шва совпадают на 54 рядах. На 55-м все четыре пары краёв расходятся.',18,light,500,'start');
text(1248,648,'Сравнение до поворота на 45°',15,'#9fb6cb',400,'end');
out.push('</g></svg>');
fs.writeFileSync(path.join(__dirname,'xor-107.svg'),out.join('\n')+'\n');

