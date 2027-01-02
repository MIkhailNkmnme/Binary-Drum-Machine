// node issledovanie/six-crosses/check-reversible.cjs
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const g=require('./geometry.js'),mix=require('./combined.js');
const read=name=>g.table(fs.readFileSync(path.join(__dirname,name+'.csv'),'utf8'));
const {cross,line}=read('range'),{antenna}=read('antennas');
const stats=[cross,line,antenna],models=stats.map((s,i)=>g.make(i===1,s,i===2));
const combo=mix.make(models,stats);
const rev=require('./reversible.js');
const minimum=process.argv.includes('--minimum')?require('./check-minimum.cjs'):null;
const pairs=process.argv.includes('--volume')?require('./check-volume.cjs'):
  process.argv.includes('--pairs')?require('./check-axis-pairs.cjs'):null;
const rayMode=!!pairs||!!minimum||process.argv.includes('--ray');
let lastBits=0;
const fields=['n','occupied','conflicts','merged_0','merged_1','orbits','bytes','restored_1','restored_2','restored_3','mismatches','symmetries'];
if(rayMode)fields.splice(5,2,'ray_positions','ray_bits','ray_empty','axis_bits','equal_rays');
const report=[fields.join(',')];
const base=antenna[256].side;
const index=new Map(),addr=(x,y,z)=>x+base*(y+base*z);
const slots=new Uint8Array(stats.reduce((sum,s)=>sum+s[256].occupied,0));
let total=0,conflicts=0,restored=0;
function fail(n,msg,p){throw Error([n,msg,p].join(' '))}
function at(cells,i){return index.get(addr(cells[i],cells[i+1],cells[i+2]))}
for(let n=1;n<=256;n++){
  const {cells,counts}=combo.get(n);
  for(let i=5*index.size;i<cells.length;i+=5){
    const k=addr(cells[i],cells[i+1],cells[i+2]);
    assert(!index.has(k));index.set(k,i/5);
  }
  const file=rayMode?rev.encodeRay(cells):rev.encode(cells);
  // Вход декодера — только текст координат и битов. Удаляем зависимость от порядка строк.
  const readback=pairs?pairs(n,cells,(antenna[n].side-1)/2):minimum?minimum(n,file,rev):rayMode?rev.decodeRay(file):rev.decode(['x,y,z,bit',...file.trim().split('\n').slice(1).reverse()].join('\n'));
  assert.equal(readback.n,n);assert.equal(readback.occupied,index.size);
  rev.verify(readback,cells);
  const merged=rev.expand(readback);
  const radius=(antenna[n].side-1)/2;
  const rays=Array.from({length:6},()=>new Int8Array(radius+1).fill(-1));
  slots.fill(0,0,index.size);
  for(let i=0;i<merged.length;i+=5){
    const j=at(merged,i);
    if(j===undefined||slots[j])fail(n,'повтор или лишняя клетка',i);
    const triple=mix.types[cells[5*j+4]].bits.filter(s=>s!=='·');
    const ones=triple.filter(v=>v==='1').length;
    const expected=2*ones===triple.length?Number(triple[0]):Number(2*ones>triple.length);
    if(merged[i+3]!==expected)fail(n,'голосование',i);
    slots[j]=1;
    if(rayMode){
      const x=merged[i],y=merged[i+1],z=merged[i+2];
      if(!x&&!y&&!z)for(const ray of rays)ray[0]=expected;
      else if(Number(!!x)+Number(!!y)+Number(!!z)===1){
        const d=x||y||z;
        rays[(x?0:y?2:4)+Number(d<0)][Math.abs(d)]=expected;
      }
    }
  }
  if(rayMode){
    for(const ray of rays){
      assert.deepEqual(ray,rays[0]);
      assert.equal(ray.filter(v=>v>=0).join(''),file);
    }
    assert(file.length>lastBits&&file.length>=n);lastBits=file.length;
    assert.equal(readback.radius,radius);
    assert.throws(()=>rev.decodeRay(file.slice(0,-1)+(file.endsWith('1')?'0':'1')));
  }
  // Обе сетки разреженные. Совпадение всех координат и отсутствие повторов
  // при одинаковой мощности проверяет также все пустые места.
  for(let f=0;f<3;f++){
    const src=models[f].build(n),decoded=rev.expand(readback,f+1);
    if(src.length!==decoded.length)fail(n,'размер',f);
    slots.fill(0,0,index.size);
    for(let i=0;i<src.length;i+=5){
      const j=at(src,i);
      if(j===undefined||slots[j])fail(n,'вход',i);
      slots[j]=src[i+3]+1;
    }
    for(let i=0;i<decoded.length;i+=5){
      const j=at(decoded,i);
      if(j===undefined||slots[j]!==decoded[i+3]+1)fail(n,'восстановление',i);
      slots[j]=0;
    }
    restored+=src.length/5;
  }
  total+=counts[0];conflicts+=counts[4];
  report.push([n,counts[0],counts[4],counts[0]-readback.ones,readback.ones,...(rayMode?[radius+1,file.length,radius+1-file.length,2*file.length-1,6]:[readback.cube.size,Buffer.byteLength(file)]),...readback.counts,0,48].join(','));
  if([1,4,5,16,32,64,128,256].includes(n))console.log(report.at(-1));
  if(minimum||pairs)continue;
  if(n===256&&rayMode){
    fs.writeFileSync(path.join(__dirname,"ray-256.txt"),file+"\n");
  }else if(n===256){
    fs.writeFileSync(path.join(__dirname,'cube-256.csv'),file);
    assert.throws(()=>rev.decode(file.replace('0,0,0,1','0,0,0,0')));
    assert.throws(()=>rev.decode(file+'0,0,0,1\n'));
    assert.throws(()=>rev.decode(file.trim().split('\n').slice(0,-1).join('\n')));
  }
}
if(pairs)pairs.finish();
else if(minimum)minimum.finish();
else fs.writeFileSync(path.join(__dirname,rayMode?'rays.csv':'recovery.csv'),report.join('\n')+'\n');
console.log({total,conflicts,restored});
