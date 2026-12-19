/* N = 128. Индексы центра клетки от нуля. Координаты исходника 0…254.
   Четыре части задаются на решётке пар соседей, до переноса в экранные координаты. */
(function (host) {
  'use strict';
  const W = 255, H = 127;
  const index = (x,y) => y*W+x;
  const pos = (x,y,layer=0) => ({x,y,layer});
  const spare = n => pos(n%W, H+Math.floor(n/W));
  // Два симметричных участка внутри белого. По 19+17+…+5 = 96.
  function cap(n) {
    const centre = n%2 ? 159 : 95;
    let p = Math.floor(n/2);
    for (let r=9;r>=2;r--) {
      if (p<2*r+1) return pos(centre-r+p,31-r,1);
      p -= 2*r+1;
    }
    throw Error('Переполнение белых треугольников');
  }
  // Длина строки t равна 128−t. Адреса a,b,c от трёх краёв, a+b+c=127.
  function cut(t,i) {
    const a=i,b=127-t-i,c=t;
    if (b>=64) return {part:0,to:c===0 ? null : pos(a,c-1)};
    if (a>=64) return {part:1,to:c===0 ? null : pos(254-b,c-1)};
    if (c>=64) return {part:2,to:c===64 ? null : pos(a,191-c)};
    return {part:3,to:pos(254-(63-a),63+c)};
  }
  // «По строкам» идёт от четырёх внешних углов к центру, по одной клетке.
  function cornerOrder(){
    const cells=[];
    for(let r=0;r<63;r++)for(let x=0;x<63-r;x++){
      cells.push(pos(x,r),pos(254-x,r),pos(x,126-r),pos(254-x,126-r));
    }
    return cells;
  }
  const order=cornerOrder();
  function arrange(mode='corners',limit=128) {
    const moves=[],parts=[0,0,0,0];
    let filled=0,over=0,rest=0;
    for(let t=0;t<limit;t++)for(let i=0;i<128-t;i++){
      const x=63+Math.floor((t+1)/2)+i,y=H+t;
      let {part,to}=cut(t,i);
      if(mode==='white' && part<2){
        const centre=part===0?95:159;
        // Два треугольника шириной 63, 61, …, 1. Строго вверх по тем же X.
        to=Math.abs(x-centre)+t<=31 ? pos(x,t,1) : null;
      } else if(mode==='rectangle' && !to){
        to=cap(over);
      } else if(mode==='rows'){
        to=order[moves.length]||null;
        part=moves.length%4;
      }
      if(!to) to=spare(rest++);
      else if(to.layer) over++;
      else filled++;
      parts[part]++;
      moves.push({x,y,part,from:index(x,y),to:index(to.x,to.y),layer:to.layer});
    }
    return {moves,parts,filled,over,rest,holes:order.length-filled};
  }
  // Без второго слоя. Для двух вычисляемых строк записываем только
  // цвета единиц в порядке чтения. Их адреса при возврате даёт XOR.
  function packXor(cells,limit=128){
    const grid=cells.slice(0,W*H),ink=[];
    for(const {from,to} of arrange('corners',limit).moves){
      if(to<W*H)grid[to]=cells[from];
      else if(cells[from]>1)ink.push(cells[from]);
    }
    return {grid,ink,limit};
  }
  function unpackXor({grid,ink,limit}){
    const cells=Array(W*W).fill(0);
    for(let y=0;y<H;y++){
      const edge=Math.abs(y-63);
      for(let x=edge;x<W-edge;x++)cells[index(x,y)]=grid[index(x,y)];
    }
    let next=0;
    for(const {from,to,y} of arrange('corners',limit).moves){
      if(to<W*H){cells[from]=grid[to];continue}
      // Пропущены k=1 и k=65. На обоих шагах начало строки совпадает с предыдущим.
      if(y!==H && y!==H+64)throw Error('Неверная строка восстановления');
      const a=cells[from-W],b=cells[from-W+1];
      if(!a||!b)throw Error('Отсутствует соседняя пара');
      const bit=Number(a>1)^Number(b>1);
      cells[from]=bit?ink[next++]:1;
      if(bit && !(cells[from]>1))throw Error('Нет цвета для единицы');
    }
    if(next!==ink.length)throw Error('Число цветов не совпадает с числом единиц');
    return cells;
  }
  const api={W,H,index,arrange,packXor,unpackXor,colors:['#45dacd','#c690ff','#f1c464','#6eaeff'],remainder:'#ff755f'};
  if(typeof module==='object')module.exports=api;
  else host.DownFold=api;
})(globalThis);
