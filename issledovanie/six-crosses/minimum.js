'use strict';
// Луч включает центр. Индексы далее отсчитываются с нуля без пустот.
const RayMinimum=(()=>{
  function antenna(n){
    if(!Number.isInteger(n)||n<1||n>256)throw Error('Нужно N от 1 до 256');
    // Продольная ось антенны. Чётное деление уводит обе ветви вбок.
    const rows=[''];
    let full='';
    for(let i=1;i<=n;i++){
      const child=rows[i>>1],pad='.'.repeat(child.length>>1);
      rows[i]=i%2?child+'1'+child:pad+'0'+pad;
      full+=rows[i];
    }
    return full;
  }
  function ray(n){
    const full=antenna(n);
    // На первых n позициях два поперечных креста голосуют одинаково.
    return ('10'.repeat(128).slice(0,n)+full.slice(n)).replaceAll('.','');
  }
  function select(bits,n){
    const target=n<8?'1010101'.slice(0,n):(n-1).toString(2).padStart(8,'0');
    const indices=[];
    let start=0;
    for(const b of target){
      const i=bits.indexOf(b,start);
      if(i<0)throw Error('Нет нужного бита в луче');
      indices.push(i);start=i+1;
    }
    return {indices,code:indices.map(i=>bits[i]).join('')};
  }
  function unpack(code){
    if(/^[01]{8}$/.test(code)&&parseInt(code,2)>=7)return parseInt(code,2)+1;
    if(code.length>0&&code.length<8&&'1010101'.startsWith(code))return code.length;
    throw Error('Такого кода нет в правиле выбора битов');
  }
  function pairLayer(radius,positive){
    if(!/^[01]*$/.test(positive))throw Error('В парном слое допустимы только 0 и 1');
    const layer=new Map();
    for(let i=0;i<positive.length;i++){
      const z=radius+1+i;
      layer.set(z,Number(positive[i]));layer.set(-z,1-Number(positive[i]));
    }
    return layer;
  }
  // Назначаем каждому лучу отличающийся фрагмент. Переназначение по
  // увеличивающему пути даёт однозначную таблицу для обеих сторон.
  function dictionary(rays){
    const choices=rays.map(a=>{
      const options=new Set();
      for(let len=9;len>0;len--)for(let i=0;i+len<=a.length;i++)options.add(a.slice(i,i+len));
      return options;
    });
    const owner=new Map();
    function assign(i,seen){
      for(const word of choices[i]){
        if(seen.has(word))continue;
        seen.add(word);
        if(!owner.has(word)||assign(owner.get(word),seen)){
          owner.set(word,i);return true;
        }
      }
      return false;
    }
    const fragments=[];
    for(let i=0;i<rays.length;i++)if(!assign(i,new Set()))throw Error('Нет назначения');
    for(const [word,i] of owner)fragments[i]=word;
    return {owner,fragments};
  }
  return {antenna,ray,select,unpack,pairLayer,dictionary};
})();
if(typeof module!=='undefined')module.exports=RayMinimum;
