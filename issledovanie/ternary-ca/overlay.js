'use strict';
const PendulumOverlay=(()=>{
  const core=typeof module==='undefined'?MAYATNIK:require('../../mayatnik/mayatnik-core.js');
  const codes=[1635,993,600,1599,2040,1749,588];
  const seed='100110010011001111111111111111';
  // W = (L + 2) + 2(H − 1) = L + 2H. Один и тот же прямоугольник на всех ходах.
  function frame(length,rows,n){
    const limit=length+2;
    if(!Number.isInteger(n)||n<1||n>limit)throw RangeError('Недопустимый ход');
    const {W,anchor}=core.geometry('pend',limit,rows);
    if(W!==length+2*rows)throw Error('Разные границы');
    const field=core.field(W,rows,'empty');
    for(let k=0;k<n;k++)core.cone(field,anchor+core.offset('pend',k),rows);
    return field;
  }
  // Цвет хранит пару (трит,бит). Отрицательная единица всегда означает пустоту.
  function combine(source,states,mask){
    if(source.length!==states.length)throw Error('Разные размеры');
    const bits=source.slice(),color=source.slice(),counts=[0,0,0];
    let up=0,down=0;
    for(let i=0;i<bits.length;i++){
      const b=source[i],t=states[i];
      if(b===-1)continue;
      counts[t]++;
      color[i]=2*t+b;
      if(mask & (1<<t)){
        bits[i]^=1;
        if(b)down++;else up++;
      }
    }
    return {color,bits,counts,up,down};
  }
  return {codes,seed,frame,combine};
})();
if(typeof module!=='undefined')module.exports=PendulumOverlay;
