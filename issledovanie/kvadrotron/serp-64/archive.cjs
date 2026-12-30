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
 const {keys,start}=region(side,width);
 const saved={frame:0,kind,n,side,width,start,center:(side-1)/2,source:data.rows,fields:{}};
 for(const mode of ['A','B','AB','XOR']){
  const grid=Array.from({length:width},(_,i)=>keys.slice(i*width,(i+1)*width).map(k=>data.coords[k][mode]));
  saved.fields[mode]=grid;
  square(name+'-'+mode,grid,Math.floor(720/width),mode);
  for(let i=0;i<keys.length;i++)assert.equal(grid[Math.floor(i/width)][i%width],cellAt(data,keys[i],0)[mode]);
 }
 fs.writeFileSync(dir+'/'+name+'-t0.json',JSON.stringify(saved)+'\n');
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
  ctx.fillStyle=tone(mode,cellAt(d,k,0)[mode]);
  ctx.fillRect(37+388*index+i%width*u,215+Math.floor(i/width)*u,u-1,u-1);
 });
}
ctx.fillStyle='#def4ff';ctx.font='bold 62px "DejaVu Sans"';ctx.textAlign='center';
ctx.fillText('Середины спиралей',600,136);
ctx.fillStyle='#a2c6dd';ctx.font='32px "DejaVu Sans"';ctx.fillText('Серпинский   /   64 строки   /   кадр 0',600,672);
fs.writeFileSync('cover.png',cover.toBuffer('image/png'));
fs.writeFileSync('results.json',JSON.stringify(results,null,1)+'\n');
const summary=JSON.stringify(results.map(({n,kind,first,width,length})=>({n,kind,first,width,length})));
const html=fs.readFileSync('index.html','utf8');
fs.writeFileSync('index.html',html.replace(/(<script type="application\/json" id="summary">).*?(<\/script>)/,'$1'+summary+'$2'));
fs.writeFileSync('centers/README.txt',[
 'Середины спиралей Серпинского. serp — сжатый, serp90 — Правило 90.',
 'Для каждого размера A, B, AB, XOR — середины кадра 0. AB показывает 00 серым, 01 розовым, 10 голубым, 11 жёлтым и одиночный вход светло-серым.',
 'Сохранён только кадр 0 для шести размеров и обоих источников.',
 'Для каждого варианта четыре PNG и один JSON с матрицами A, B, AB, XOR. В JSON символ · означает отсутствие бита.',
 'Координаты с нуля, x вправо и y вниз. side — сторона полного поля, width — сторона середины, start — отступ по каждой оси, center — координата центра полного поля.'
].join('\n')+'\n');
execFileSync('python3',['-c',`from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
with ZipFile('centers.zip','w',ZIP_DEFLATED) as z:
 for f in sorted(Path('centers').glob('*')):
  if f.name=='README.txt' or f.name.endswith(('-t0.json','-A.png','-B.png','-AB.png','-XOR.png')): z.write(f)
with ZipFile('centers.zip') as z:
 import json
 assert z.testzip() is None and len(z.namelist())==61
 docs=[json.loads(z.read(f)) for f in z.namelist() if f.endswith('.json')]
 assert len(docs)==12 and all(item['frame']==0 for item in docs)
 for item in docs:
  for key in item['fields']: assert f"centers/{item['kind']}-{item['n']}-{key}.png" in z.namelist()`]);
