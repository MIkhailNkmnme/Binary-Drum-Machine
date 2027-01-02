'use strict';
// Нумерация от центра, X меняется быстрее Y и Z. Все индексы точны
// в Number. Побитовые операторы с 32-битным результатом здесь не подходят.
const VolumePairs=(()=>{
  const address=(s,x,y,z)=>x+s*(y+s*z);
  function xyz(s,d){
    const r=(s-1)/2;
    const z=Math.floor((d+(s*s-1)/2)/(s*s));
    const y=Math.floor((d-z*s*s+r)/s);
    return [d-s*(y+s*z),y,z];
  }
  // Один отсортированный массив занятых мест. Младший разряд хранит бит.
  function map(s,cells,bitAt){
    const r=(s-1)/2,h=(s**3-1)/2;
    if(!Number.isInteger(r)||r<0||r>6305||cells.length%5!==0)throw Error('Размер куба');
    const list=new Float64Array(cells.length/5);
    for(let j=0;j<list.length;j++){
      const i=j*5,x=cells[i],y=cells[i+1],z=cells[i+2],b=bitAt(cells,i);
      if(Math.max(Math.abs(x),Math.abs(y),Math.abs(z))>r||(b!==0&&b!==1))throw Error('Клетка за границей или неверный бит');
      list[j]=2*(h+address(s,x,y,z))+b;
    }
    list.sort();
    const mid=(list.length-1)/2;
    if(!Number.isInteger(mid)||list[mid]!==2*h+1)throw Error('Нарушен центр');
    const offsets=new Float64Array(mid+1);
    let prev=0;
    for(let j=1;j<=mid;j++){
      const a=list[mid-j],b=list[mid+j],d=Math.floor(b/2)-h;
      if(d<=prev||Math.floor(a/2)!==h-d||a%2!==b%2)throw Error('Нарушена центральная симметрия');
      offsets[j]=d;prev=d;
    }
    // rank(d) — сколько занятых пар находится не дальше d.
    function rank(d){
      let lo=0,hi=mid+1;
      while(hi-lo>1){
        const j=Math.floor((lo+hi)/2);
        if(offsets[j]<=d)lo=j;else hi=j;
      }
      return lo;
    }
    function pair(d,bit){
      if(!Number.isSafeInteger(d)||d<0||d>h)throw Error('Неверный адрес');
      const j=rank(d);
      if(offsets[j]===d)return [list[mid-j]%2,list[mid+j]%2,-1];
      const index=d-j-1,b=bit(index);
      if(b!==0&&b!==1)throw Error('Нужен бит');
      return [1-b,b,index];
    }
    function locate(index){
      if(!Number.isSafeInteger(index)||index<0||index>=h-mid)throw Error('Неверный номер бита');
      let lo=0,hi=h;
      while(hi-lo>1){
        const d=Math.floor((lo+hi)/2);
        if(d-rank(d)>index)hi=d;else lo=d;
      }
      return hi;
    }
    return {s,h,mid,list,offsets,capacity:h-mid,pair,locate};
  }
  // Равные пары сохраняют клетку. Разные возвращают пустоту и бит сообщения.
  const split=(a,b)=>a===b?{cell:b,data:null}:{cell:null,data:b};
  return {address,xyz,map,split};
})();
if(typeof module!=='undefined')module.exports=VolumePairs;
