// One logical cell per trit. Empty positions preserve the source geometry
// but only 0 and 1 enter the spiral stream. Three cells fit in a URL letter.
const SpiralFrame=(()=>{
 'use strict';
 const maxBits=1568771,maxCells=3*maxBits;
 const alphabet='abcdefghijklmnopqrstuvwxyz_';
 function validate(width,height,frame){
  if(![width,height,frame].every(Number.isSafeInteger)||width<1||height<1||frame<0||
     width>16384||height>16384||width*height>maxCells)
   throw Error('Для спирали выберите меньше рядов. Предел поля — '+maxCells+' позиций.');
 }
 function encode(width,height,frame,read){
  validate(width,height,frame);
  const packed=new Uint8Array(Math.ceil(width*height/3));
  let count=0,i=0,code=0;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const value=read(x,y);
   if(value!==-1&&value!==0&&value!==1)throw Error('У клетки нет однозначного значения бита.');
   if(value>=0&&++count>maxBits)throw Error('Для спирали выберите до '+maxBits+' бит.');
   code=code*3+value+1;
   if(++i%3===0){packed[i/3-1]=alphabet.charCodeAt(code);code=0}
  }
  if(!count)throw Error('Кадр пуст. Перейдите к построенному кадру Маятника.');
  if(i%3)packed[packed.length-1]=alphabet.charCodeAt(code*3**(3-i%3));
  return {count,token:[width,height,frame,new TextDecoder().decode(packed)].join('.')};
 }
 function decode(token){
  const [w,h,k,data,extra]=String(token).split('.',5),width=+w,height=+h,frame=+k;
  validate(width,height,frame);
  if(extra!==undefined||data?.length!==Math.ceil(width*height/3))throw Error('Неверная длина кадра');
  let count=0,i=0,code=0;
  const rows=[],columns=[];
  for(let y=0;y<height;y++){
   const xs=[],bits=[];
   for(let x=0;x<width;x++,i++){
    if(i%3===0){
     code=alphabet.indexOf(data[i/3]);
     if(code<0)throw Error('Неверная запись кадра');
    }
    const trit=Math.floor(code/9);code=code%9*3;
    if(trit){bits.push(trit-1);xs.push(x);count++}
   }
   rows.push(bits.join(''));columns.push(xs);
  }
  if(!count||count>maxBits||code)throw Error('Неверные данные кадра');
  return {token,width,frame,rows,columns,count};
 }
 function zeroBottom(rows,limit=maxBits){
  const total=rows.reduce((sum,row)=>sum+row.length,0)*2-rows.at(-1).length;
  if(total>limit)throw Error('Для достройки до ромба уменьшите число рядов. Предел — '+limit+' бит.');
  return rows.concat(rows.slice(0,-1).reverse().map(row=>'0'.repeat(row.length)));
 }
 return {encode,decode,zeroBottom};
})();
if(typeof module!=='undefined')module.exports=SpiralFrame;
