// ▽ Вниз. Все координаты — индексы клеток. На оси W центр равен (W−1)/2.
// Первые B строк остаются на своих местах. Угол с катетом R имеет R(R+1)/2 мест.
(function(host){
  "use strict";
  const states=new WeakMap();
  function reset(field){states.delete(field)}
  function storage(field,B,R){
    let p=states.get(field);
    if(p && p.W===field.W && p.H===field.H && p.B===B && p.R===R)return p;
    const W=field.W, positions=new Uint32Array(2*R*(R+1));
    // Чередуем четыре угла, от внешнего ряда к оси. Индекс внутри пары (r,x).
    let k=0;
    for(let r=0;r<R;r++)for(let x=0;x<R-r;x++){
      const u=r*W,v=(B-1-r)*W;
      positions[k++]=u+x;positions[k++]=u+W-1-x;
      positions[k++]=v+x;positions[k++]=v+W-1-x;
    }
    p={W,H:field.H,B,R,positions,
      dest:new Int8Array(field.val.length),buffers:{},pin:null};
    states.set(field,p);
    return p;
  }
  // Разрез как в опыте down-fold-128. Три внешние части теряют по длинному
  // ряду, центральная входит целиком. Широкое поле даёт такой же центральный
  // участок, все остальные значения последовательно уходят под основание.
  function cut(t,i,d){
    const a=i,b=2*d-1-t-i,c=t;
    if(a<0 || b<0 || c>=2*d)return -1;
    const R=d-1;
    let part,r,x;
    if(b>=d){part=0;r=c-1;x=a}
    else if(a>=d){part=1;r=c-1;x=b}
    else if(c>=d){part=2;r=c-d-1;x=a}
    else {part=3;r=R-c;x=R-a}
    return r<0?-1:4*(r*R-r*(r-1)/2+x)+part;
  }
  function project(field,B,R,at,mode,hold=-1){
    const {W,H,val}=field;
    if(!R || B<2*R || W<=2*R || H<=B || !at)return null;
    const p=storage(field,B,R),{dest,positions}=p;
    const offset=B*W,d=R+1;
    let left=0,right=W-1;
    while(left<W && val[offset-W+left]<0)left++;
    while(right>=left && val[offset-W+right]<0)right--;
    const span=right-left,full=span>=2*d && H-B>=span;
    const xor=mode==='xor',compact=xor && full && span===2*d && W===4*d-1 && B===2*d-1;
    const pin=hold>=0 && at>=hold && p.pin?.at===hold?p.pin:null;
    const capture=hold>=0 && at===hold && !pin;
    if(hold<0)p.pin=null;
    const axes=[];
    for(const key of ['ink','relief','phaseZeroAge','voidLevels']){
      const a=field[key];
      if(!a || a.length!==val.length)continue;
      let b=p.buffers[key];
      if(!b || b.constructor!==a.constructor)b=p.buffers[key]=new a.constructor(a.length);
      b.set(a.subarray(0,offset));b.fill(0,offset);
      axes.push({key,a,b});
    }
    dest.set(val.subarray(0,offset));dest.fill(-1,offset);
    let filled=0,rest=0,recovered=0,next=0;
    if(pin){
      for(let j=0;j<positions.length;j++){
        const target=positions[j];
        if(pin.bits[j]<0||val[target]>=0)continue;
        dest[target]=pin.bits[j];filled++;
        for(const {key,b} of axes)b[target]=pin[key]?.[j]??0;
      }
    }
    const central=left+Math.floor((span-2*d)/2);
    for(let t=0;t<H-B;t++){
      const start=offset+t*W,mid=central+Math.floor((t+1)/2);
      for(let x=0;x<W;x++){
        const src=start+x,bit=val[src];
        if(bit<0)continue;
        const j=xor && full?cut(t,x-mid,d):next++;
        // В точном квадрате 2N−1 строки 1 и N/2+1 однозначно
        // определены предыдущей строкой. Проверяем каждый бит перед свёрткой.
        if(compact && (t===0||t===d) && j<0){
          const a=val[src-W],b=val[src-W+1];
          if(a>=0 && b>=0 && (a^b)===bit){recovered++;continue}
        }
        let target=j>=0 && j<positions.length?positions[j]:-1;
        if(target>=0 && val[target]<0){
          if(pin){
            // Сохранённый угол представляет текущую клетку лишь при полном совпадении.
            if(pin.bits[j]===bit && axes.every(({key,a})=>pin[key]?.[j]===a[src]))continue;
          }else{
            dest[target]=bit;filled++;
            for(const {a,b} of axes)b[target]=a[src];
            continue;
          }
        }
        target=offset+rest++;
        dest[target]=bit;
        for(const {a,b} of axes)b[target]=a[src];
      }
    }
    if(capture){
      const snapshot={at,bits:Int8Array.from(positions,i=>dest[i])};
      for(const {key,a,b} of axes)snapshot[key]=a.constructor.from(positions,i=>b[i]);
      p.pin=snapshot;
    }
    const rows=B+Math.ceil(rest/W);
    const view={...field,H:rows,val:dest.subarray(0,W*rows)};
    for(const {key,b} of axes)view[key]=b.subarray(0,W*rows);
    return {view,positions,filled,rest,recovered,rows};
  }
  // Лишь во время следующего прохода соседние пары могут читать заполненные
  // углы. Убираем временные клетки до расчёта новой нижней части.
  function withCorners(field,fold,pass){
    if(!fold)return pass();
    const {positions,view}=fold,bits=field.val;
    const placed=[];
    try{
      for(let k=0;k<positions.length;k++){
        const i=positions[k];
        if(bits[i]<0 && view.val[i]>=0){placed.push(i);bits[i]=view.val[i]}
      }
      return pass();
    }finally{for(const i of placed)bits[i]=-1}
  }
  const api={project,reset,withCorners};
  if(typeof module==='object')module.exports=api;else host.RhombBottomFold=api;
})(globalThis);
