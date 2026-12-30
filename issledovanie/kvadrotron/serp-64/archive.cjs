'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const {createCanvas}=require('@napi-rs/canvas');
const {build,region,catalog,cellAt,sizes,tone}=require('./model.js');
process.chdir(__dirname);
const results=[],dir='centers';
fs.mkdirSync(dir,{recursive:true});
function square(name,rows,unit,mode){
 const w=rows.length,c=createCanvas(w*unit,w*unit),g=c.getContext('2d');
 for(let y=0;y<w;y++)for(let x=0;x<w;x++){
  g.fillStyle=tone(mode,rows[y][x]);g.fillRect(x*unit,y*unit,unit,unit);
 }
 fs.writeFileSync(dir+'/'+name+'.png',c.toBuffer('image/png'));
}
for(const kind of ['serp','serp90'])for(const n of sizes){
 const data=build(n,kind),{bits,side,ones}=data,name=kind+'-'+n;
 const width=Math.min(side,n<16?7:n<32?9:n<64?17:25);
 const keys=region(side,width).keys;
 for(const mode of ['A','B','AB','XOR']){
  const grid=Array.from({length:width},(_,i)=>keys.slice(i*width,(i+1)*width).map(k=>data.coords[k][mode]));
  square(name+'-'+mode,grid,Math.floor(720/width),mode);
 }
 const counts=[];let first=null;
 for(let w=1;w<=width;w+=2){
  const {entries,byStep}=catalog(data,w);
  counts.push([w,entries.length]);
  if(entries.length===bits.length&&first===null)first=w;
  if(w!==width&&!(kind==='serp90'&&n===64&&w===9))continue;
  const {keys:crop}=region(side,w);
  for(let t=0;t<bits.length;t++){
   const {text,frames}=entries[byStep[t]];
   assert.ok(frames.includes(t));
   for(let i=0;i<crop.length;i++){
    const cell=cellAt(data,crop[i],t);
    assert.equal(text[i],cell.XOR);
   }
  }
  const path=dir+'/'+name+'-'+w;
  fs.writeFileSync(path+'.json',JSON.stringify({kind,n,side,width:w,source:data.rows,entries:entries.map(({text,frames})=>({text,frames,repeats:frames.length}))}));
  const cols=Math.ceil(Math.sqrt(entries.length)),pitch=w+1;
  const c=createCanvas(cols*pitch,Math.ceil(entries.length/cols)*pitch),g=c.getContext('2d');
  g.fillStyle='#02070d';g.fillRect(0,0,c.width,c.height);
  entries.forEach(({text},i)=>{
   const ox=i%cols*pitch,oy=Math.floor(i/cols)*pitch;
   for(let j=0;j<w*w;j++){
    g.fillStyle=tone('XOR',text[j]);g.fillRect(ox+j%w,oy+Math.floor(j/w),1,1);
   }
  });
  fs.writeFileSync(path+'-atlas.png',c.toBuffer('image/png'));
 }
 console.log(name,bits.length,first,counts.at(-1));
 results.push({kind,n,width,side,ones,length:bits.length,first,counts});
}
const cover=createCanvas(1200,780),ctx=cover.getContext('2d');
ctx.fillStyle='#0b1721';ctx.fillRect(0,0,1200,780);
const d=build(64,'serp90');
for(const [index,mode] of ['A','B','XOR'].entries()){
 const width=25,u=14;
 const {keys}=region(d.side,width);
 keys.forEach((k,i)=>{
  ctx.fillStyle=tone(mode,cellAt(d,k,528)[mode]);
  ctx.fillRect(37+388*index+i%width*u,215+Math.floor(i/width)*u,u-1,u-1);
 });
}
ctx.fillStyle='#def4ff';ctx.font='bold 62px "DejaVu Sans"';ctx.textAlign='center';
ctx.fillText('Середины спиралей',600,136);
ctx.fillStyle='#a2c6dd';ctx.font='32px "DejaVu Sans"';ctx.fillText('Серпинский   /   64 строки   /   кадр 528',600,672);
fs.writeFileSync('cover.png',cover.toBuffer('image/png'));
fs.writeFileSync('results.json',JSON.stringify(results,null,1)+'\n');
const summary=JSON.stringify(results.map(({n,kind,first,width,length})=>({n,kind,first,width,length})));
const html=fs.readFileSync('index.html','utf8');
fs.writeFileSync('index.html',html.replace(/(<script type="application\/json" id="summary">).*?(<\/script>)/,'$1'+summary+'$2'));
fs.writeFileSync('centers/README.txt',[
 'Середины спиралей Серпинского. serp — сжатый, serp90 — Правило 90.',
 'Для каждого размера A, B, AB, XOR — середины кадра 0. AB показывает 00 серым, 01 розовым, 10 голубым, 11 жёлтым и одиночный вход светло-серым.',
 'Имена данных и атласов составлены из источника, количества строк и стороны середины.',
 'Файлы atlas содержат все различные центры XOR, по строкам слева направо в порядке entries. Клетка — 1 пиксель. Между соседними квадратами зазор 1 пиксель. В конце возможны неиспользованные места.',
 'В JSON text — строки квадрата подряд, · означает отсутствие пары. frames — кадры с нуля, repeats — их количество.',
 'В results.json first — минимальная нечётная сторона, при которой различаются все кадры. null означает, что такой стороны нет. counts — пары [сторона, число разных узоров].'
].join('\n')+'\n');
execFileSync('python3',['-c',`from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
with ZipFile('centers.zip','w',ZIP_DEFLATED) as z:
 for f in sorted(Path('centers').glob('*'))+[Path('results.json')]: z.write(f)
with ZipFile('centers.zip') as z: assert z.testzip() is None`]);
