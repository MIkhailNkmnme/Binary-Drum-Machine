// Запуск вместе с независимой проверкой сеток: node check-reversible.cjs --volume
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const v=require('./volume.js'),rev=require('./reversible.js');
const report=['n,side,volume,occupied_4,empty_cells,message_bits,whole_bytes,extra_bits,intervals,dense_bits_checked,restored_1,restored_2,restored_3,mismatches'];
let total=0,dense=0,runs=0;
const pattern=[1,0,0,1,1,0,0],message=i=>pattern[i%pattern.length];
for(const b of [0,1]){
  assert.deepEqual(v.split(b,b),{cell:b,data:null});
  assert.deepEqual(v.split(1-b,b),{cell:null,data:b});
}
// Проверка на реальном сплошном массиве. Декодер видит только заполненные
// клетки и размер массива. Сверяем извлечённые биты и адреса исходных клеток.
function exhaustive(m){
  const {h,mid,list,capacity}=m,filled=new Uint8Array(2*h+1).fill(2);
  for(const p of list)filled[Math.floor(p/2)]=p%2;
  let written=0,read=0,j=0;
  for(let d=1;d<=h;d++)if(filled[h+d]===2){
    const bit=message(written++);
    filled[h-d]=1-bit;filled[h+d]=bit;
  }
  assert.equal(filled[h],1);
  for(let d=1;d<=h;d++){
    const a=filled[h-d],b=filled[h+d];
    if(a===b){
      j++;
      if(2*(h-d)+a!==list[mid-j]||2*(h+d)+b!==list[mid+j])throw Error('Исходный бит');
    }else if(a!==1-b||b!==message(read++))throw Error('Бит сообщения');
  }
  assert.equal(j,mid);assert.equal(written,capacity);assert.equal(read,written);
  dense+=read;
}
module.exports=function check(n,cells,r){
  const s=2*r+1,m=v.map(s,cells,(a,i)=>rev.vote[a[i+4]]);
  const {mid,h,offsets,capacity,list}=m;
  // Пробелы между соседними занятыми адресами образуют непересекающиеся
  // интервалы. В них k(d) = d-j-1, а обратная функция d(k) = k+j+1.
  // Оба конца проверяются целыми числами, наклон внутри каждого равен 1.
  let count=0,intervals=0,ray='1';
  for(let j=0;j<=mid;j++){
    const from=offsets[j]+1,to=(j===mid?h:offsets[j+1]-1);
    if(j){
      const d=offsets[j],a=list[mid-j]%2,b=list[mid+j]%2;
      const result=v.split(a,b);
      if(result.cell!==b||result.data!==null)throw Error('Ошибка извлечения фигуры');
      if(d<=r)ray+=result.cell;
    }
    if(to<from)continue;
    if(from-j-1!==count||to-j-1!==count+to-from||h-to<0||h+to>2*h)
      throw Error('Пропуск, повтор или выход за границу интервала');
    count+=to-from+1;intervals++;
  }
  assert.equal(count,capacity);
  assert.equal(BigInt(count)*2n+BigInt(list.length),BigInt(s)**3n);
  for(let k=0;k<Math.min(257,capacity);k++){
    const i=Math.floor((capacity-1)*k/Math.max(1,Math.min(257,capacity)-1));
    const d=m.locate(i),p=v.xyz(s,d);
    assert.equal(v.address(s,...p),d);
    assert(p.every(c=>Math.abs(c)<=r));
    assert.deepEqual(m.pair(d,message),[1-message(i),message(i),i]);
  }
  if(n<=32)exhaustive(m);
  // Вход декодера — луч из равных пар, без N. Дальнейшую развёртку и
  // сверку всех четырёх фигур с исходными моделями делает check-reversible.
  const restored=rev.decodeRay(ray);
  assert.equal(restored.n,n);assert.equal(restored.radius,r);assert.equal(restored.occupied,list.length);
  total+=count;runs+=intervals;
  report.push([n,s,s**3,list.length,2*count,count,Math.floor(count/8),count%8,intervals,n<=32?count:0,...restored.counts,0].join(','));
  return restored;
};
module.exports.finish=()=>{
  assert.equal(report.length,257);
  console.log({total,dense,runs});
  fs.writeFileSync(path.join(__dirname,'volume.csv'),report.join('\n')+'\n');
};

if(require.main===module){
  const source=rev.decodeRay(require('./minimum.js').ray(39));
  const m=v.map(2*source.radius+1,rev.expand(source),(cells,i)=>cells[i+3]);
  assert.equal(m.s,513);assert.equal(m.capacity,67486042);
  exhaustive(m);
  console.log({n:39,radius:source.radius,side:m.s,occupied:source.occupied,dense});
}
