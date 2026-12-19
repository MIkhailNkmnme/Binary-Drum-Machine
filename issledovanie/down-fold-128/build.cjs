/* Из корня опыта: node build.cjs
   Для повторного чтения оригинального снимка 1177×746: node build.cjs снимок.png
   Данные участка хранятся как индексы цветов. Пиксели интерфейса в исследование не входят.
   Зависимости: @napi-rs/canvas, sharp (только для чтения снимка). */
'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {W,H,index,arrange,colors,remainder,packXor,unpackXor}=require('./fold.js');
function support(y) {
  if(y<H)return [Math.abs(y-63),W-2*Math.abs(y-63)];
  const k=y-H+1;
  return [63+Math.floor(k/2),129-k];
}
async function read(file){
  const {data,info}=await require('sharp')(file).removeAlpha().raw().toBuffer({resolveWithObject:true});
  assert.deepEqual([info.width,info.height,info.channels],[1177,746,3]);
  const swatches=['','#000000','#ffffff'],cells=Array(W*W).fill(0),ids=new Map(swatches.map((v,i)=>[v,i]));
  const rgb=(x,y)=>'#'+data.toString('hex',3*(y*info.width+x),3*(y*info.width+x+1));
  for(let y=0;y<W;y++){
    let [l,n]=support(y);
    for(let x=l;x<l+n;x++){
      const px=79+2*x,py=143+2*y,c=rgb(px,py);
      for(let a=0;a<2;a++)for(let b=0;b<2;b++)assert.equal(rgb(px+a,py+b),c);
      if(!ids.has(c)){ids.set(c,swatches.length);swatches.push(c)}
      cells[index(x,y)]=ids.get(c);
    }
  }
  const result={swatches,cells};
  fs.writeFileSync('field.js','const foldField='+JSON.stringify(result)+';\nif(typeof module==="object")module.exports=foldField;\n');
  return result;
}
function calculate({cells,swatches}){
  const bit=id=>Number(id>1);
  for(let y=0;y<W;y++){
    const [l,n]=support(y);
    for(let x=0;x<W;x++){
      const id=cells[index(x,y)];assert.equal(id>0,x>=l && x<l+n);
      if(y<H||!id)continue;
      const j=index(support(y-1)[0]+x-l,y-1);
      assert.equal(bit(id),bit(cells[j])^bit(cells[j+1]));
    }
  }
  console.log('Исходник',cells.filter(Boolean).length,'нулей',cells.filter(v=>v===1).length,'единиц',cells.filter(v=>v>1).length);
  for(let k=0;k<=128;k++){
    const data=packXor(cells,k);
    assert.equal(data.grid.length,W*H);
    if(k===128)assert(data.grid.every(Boolean));
    const result=unpackXor(data);
    for(let i=0;i<W*W;i++)assert.equal(result[i],i<(H+k)*W?cells[i]:0);
    if(k===128)console.log('XOR',data.grid.length,'клеток, дополнительно цветов',data.ink.length,'расхождений 0');
  }
  for(const mode of ['corners','white','rectangle','rows']){
    let previous=[];
    for(let k=0;k<=128;k++){
      const m=arrange(mode,k);
      const slots=new Map(),restored=Array(W*W).fill(0);
      for(let j=0;j<W*H;j++)if(cells[j])slots.set(j,cells[j]);
      m.moves.forEach(({from,to,layer},j)=>{
        assert(cells[from]);assert(!restored[from]);
        if(layer)assert.equal(swatches[cells[to]],'#ffffff');
        const slot=to+W*W*layer;
        assert(!slots.has(slot));slots.set(slot,cells[from]);
        if(j<previous.length)assert.equal(previous[j],slot);
      });
      previous=m.moves.map(q=>q.to+W*W*q.layer);
      for(const {from,to,layer} of m.moves)restored[from]=slots.get(to+W*W*layer);
      for(let j=0;j<W*H;j++)restored[j]=cells[j]?slots.get(j):0;
      for(let j=0;j<W*W;j++)assert.equal(restored[j],j<(H+k)*W?cells[j]:0);
      if(k===128||mode==='rows' && [1,108,109].includes(k))console.log(mode,k,m.parts,'углы',m.filled,'слой',m.over,'остаток',m.rest,'пусто',m.holes);
    }
  }
}
async function main(){
 const data=process.argv[2]?await read(process.argv[2]):require('./field.js');
 calculate(data);
 diagram(data,'corners','corners.png');
 diagram(data,'rectangle','preview.png');
 diagram(data,'white','white.png');
}
main().catch(e=>{console.error(e);process.exitCode=1});

// Схема переноса. Данные рисунка берутся из восстановленной таблицы клеток.
function diagram({cells,swatches},mode,file) {
 const {createCanvas}=require('@napi-rs/canvas');
 const c=createCanvas(1420,828),g=c.getContext('2d');
 const onWhite=mode==='white',plain=mode==='corners',fold=arrange(mode),bg='#07131b',base='#103040',fg='#e2f1f5',dim='#a1b9c6';
 function box(x,y,w,h,col){g.fillStyle=col;g.fillRect(x,y,w,h)}
 function text(x,y,str,size=20,col=fg,bold=false){g.fillStyle=col;g.font=(bold?'bold ':'')+size+'px DejaVu Sans';g.fillText(str,x,y)}
 box(0,0,c.width,c.height,bg);
 text(38,46,'РОМБОВЫЙ МАЯТНИК    /    N = 128    /    ВНИЗ',17,'#80c9c4',true);
 text(38,104,plain?'Четыре угла и отдельная строка':onWhite?'Два треугольника наверх и два по бокам':'Четыре угла и 192 клетки второго слоя',41,fg,true);
 const sx=40,sy=187,tx=615,ty=187;
 text(sx,159,'Как разрезана достройка',23,fg,true);
 text(tx,159,onWhite?'Белые клетки под верхним слоем сохранены':'Прямоугольник 255 × 127',23,fg,true);
 box(sx,sy,510,510,base);box(tx,ty,765,381,base);
 if(plain)box(tx,ty+381,765,3,base);
 for(let i=0;i<W*H;i++){
   if(!cells[i])continue;
   const x=i%W,y=Math.floor(i/W);
   box(sx+x*2,sy+y*2,2,2,swatches[cells[i]]);
   box(tx+x*3,ty+y*3,3,3,swatches[cells[i]]);
 }
 for(const m of fold.moves){
   const x=m.to%W,y=Math.floor(m.to/W),excess=y>=H;
   const mark=excess||(!onWhite&&m.layer)?remainder:colors[m.part];
   box(sx+m.x*2,sy+m.y*2,2,2,mark);
   if(excess){
     box(tx+x*3,(plain?ty+381:658)+(y-H)*3,3,3,swatches[cells[m.from]]);
     if(plain)box(tx+x*3,578,3,2,remainder);
     continue
   }
   box(tx+x*3,ty+y*3,3,3,swatches[cells[m.from]]);
   if(m.layer) {
     box(tx+x*3,ty+y*3,3,1,mark);
     if(!onWhite)box(tx+x*3,ty+y*3,1,3,mark)
   }
 }
 text(sx,744,'Цветом выделены части нижнего треугольника.',18,dim);
 text(sx,778,onWhite?'Красным — остаток, 2 176 клеток.':'Красным — три ряда по 64 клетки.',19,remainder,true);
 if(plain){
   text(tx,618,'В четырёх углах заняты все 8 064 места.',23,colors[0],true);
   text(tx,657,'В нижней строке 192 клетки и 63 свободных места.',20);
   text(tx,704,'Белые участки остались открытыми.',20,dim);
   text(tx,748,'Один слой  ·  255 × 128  ·  32 577 клеток',21,fg,true);
 }else if(onWhite){
   text(tx,611,'На белых участках 2 × 1 024, в нижних углах 2 × 2 016.',20);
   text(tx,642,'Остаток отдельно',17,dim);
   text(tx,744,'Не заняты два верхних угла, всего 4 032 места.',20,dim);
   text(tx,778,'Исходные клетки сохранены на двух слоях.',20,colors[0],true);
 }else{
   text(tx,614,'Четыре угла заполнились без пропусков.',23,colors[0],true);
   text(tx,655,'В каждом углу 2 016 клеток. Остаток — 192.',21);
   text(tx,706,'В верхних белых участках по 96 клеток второго слоя.',20,dim);
   text(tx,748,'32 385 мест  +  192 во втором слое  =  32 577 клеток',21,fg,true);
 }
 fs.writeFileSync(file,c.toBuffer('image/png'));
}
