'use strict';
// Порядок строк X, Y, Z, индексы слева направо от −R до +R.
// Для каждого расстояния сначала X, затем Y, Z. Сохраняем и нули, и пустоты.
const AxisPairs=(()=>{
  const rev=typeof module==='undefined'?Reversible:require('./reversible.js');
  function layout(base){
    const ray=[];
    for(let r=0;r<=base.radius;r++)ray.push(base.cube.get(rev.canonical(0,0,r))??'.');
    return ray.slice(1).reverse().concat(ray).join('');
  }
  function capacity(axis){
    const half=axis.slice((axis.length+1)/2);
    return 3*(half.length-half.replaceAll('.','').length);
  }
  function encode(axis,bits){
    if(!/^[01.]{1,12611}$/.test(axis)||axis.length%2!==1||axis!==Array.from(axis).reverse().join(''))
      throw Error('Нужна зеркальная ось нечётной длины');
    const r=(axis.length-1)/2;
    if(axis[r]!=='1')throw Error('Нарушен центр');
    if(!/^[01]*$/.test(bits)||bits.length>capacity(axis))throw Error('Проверьте биты и вместимость');
    const lines=Array.from({length:3},()=>Array.from(axis));
    let j=0;
    for(let d=1;d<=r&&j<bits.length;d++)if(axis[r+d]==='.'){
      for(const line of lines){
        if(j===bits.length)break;
        line[r+d]=bits[j++];
        line[r-d]=line[r+d]==='1'?'0':'1';
      }
    }
    return lines.map(a=>a.join('')).join('\n');
  }
  function split(text){
    const lines=text.replace(/\r\n/g,'\n').replace(/\n$/,'').split('\n');
    if(lines.length!==3||lines[0].length%2!==1||lines.some(s=>s.length!==lines[0].length||!/^[01.]{1,12611}$/.test(s)))
      throw Error('Нужны три строки одинаковой нечётной длины из 0, 1 и точек');
    const r=(lines[0].length-1)/2;
    if(lines.some(s=>s[r]!=='1'))throw Error('Нарушен центр');
    const source=Array.from(lines[0]),payload=[];
    let end=false;
    for(let d=1;d<=r;d++){
      let original;
      for(const line of lines){
        const a=line[r-d],b=line[r+d];
        if((a==='.')!==(b==='.'))throw Error('Неполная пара');
        const cell=a===b?b:'.';
        if(original!==undefined&&cell!==original)throw Error('Исходные оси различаются');
        original=cell;
        if(cell!=='.')continue;
        if(b==='.')end=true;
        else{
          if(end)throw Error('Пропуск в последовательности пар');
          payload.push(b);
        }
      }
      source[r-d]=source[r+d]=original;
    }
    return {axis:source.join(''),bits:payload.join('')};
  }
  function restore(text){
    const {axis,bits}=split(text);
    const ray=axis.slice((axis.length-1)/2).replaceAll('.','');
    const base=rev.decodeRay(ray);
    if(layout(base)!==axis)throw Error('Координаты не соответствуют исходной фигуре');
    return {base,bits,axis,ray};
  }
  return {layout,capacity,encode,split,restore};
})();
if(typeof module!=='undefined')module.exports=AxisPairs;
