/* Независимые конусы из единицы. Сложение после роста, без обратной связи. */
(() => {
  "use strict";
  const node=typeof module!=="undefined" && module.exports;
  const core=node?require("./mayatnik-core.js"):MAYATNIK;
  const {rules}=node?require("./rhomb-ternary.js"):window.RhombTernary;

  // На строке y у конуса ровно 2y+1 клеток. Сохраняем суммы первых j
  // состояний по модулю 3, включая пустой префикс при j=0.
  function cone(code,H){
    if(!rules.includes(code)||!Number.isInteger(H)||H<1||H>1024)throw RangeError("Правило или глубина");
    const rule=Array.from({length:7},(_,i)=>Math.floor(code/3**i)%3);
    const prefix=new Uint8Array(H*(H+1));
    let a=new Uint8Array(2*H+3),b=a.slice();
    a[2]=1;
    for(let y=0;y<H;y++){
      const base=y*(y+1),len=2*y+1;
      for(let i=0;i<len;i++)prefix[base+i+1]=(prefix[base+i]+a[i+2])%3;
      if(y===H-1)break;
      for(let i=0;i<len+2;i++)b[i+2]=rule[a[i]+a[i+1]+a[i+2]];
      const tmp=a;a=b;b=tmp;
    }
    return {code,H,prefix};
  }

  function create(code,H,N,source=cone(code,H)){
    if(!Number.isInteger(N)||N<1||N>4096||source.code!==code||source.H!==H)throw RangeError("Размер поля");
    const {W,anchor}=core.geometry("pend",N,H);
    const val=new Int8Array(W*H),counts=[0,0,0],{prefix}=source;
    // Один и тот же прямоугольник на всех ходах. Якорь задан геометрией
    // Маятника и при чётном N отличается от центра поля на 1/2 клетки.
    const result={W,H,N,anchor,code,val,counts,seek,source};
    function seek(frame){
      if(!Number.isInteger(frame)||frame<0||frame>N)throw RangeError("Ход вне поля");
      val.fill(-1);counts.fill(0);
      result.frame=frame;
      result.tip=frame?anchor+core.offset("pend",frame-1):null;
      if(frame){
        // 0, −1, +1, −2, +2, ... посещают каждый X между краями один раз.
        // Поэтому вклады в (x,y) образуют один отрезок строки одиночного конуса.
        const first=anchor-Math.floor(frame/2),last=first+frame-1;
        for(let y=0;y<H;y++){
          const base=y*(y+1),len=2*y+1;
          for(let x=first-y,i=y*W+x;x<=last+y;x++,i++){
            const lo=Math.max(0,x-last+y),hi=Math.min(len,x-first+y+1);
            const t=(prefix[base+hi]-prefix[base+lo]+3)%3;
            val[i]=t;counts[t]++;
          }
        }
      }
      result.empty=val.length-counts[0]-counts[1]-counts[2];
      return result;
    }
    return seek(0);
  }
  const api={create,cone};
  if(node)module.exports=api;
  else window.RhombTernaryPendulum=api;
})();
