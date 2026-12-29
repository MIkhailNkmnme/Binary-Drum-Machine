/* Зазеркалиус · Комбинаторика v0.001. Число упорядоченных выборов (строка, начало, длина). */
'use strict';
function parseLengths(text) {
  const lengths = [];
  for (const token of text.trim().replace(/\s*[xх×*]\s*/gi, '×').split(/[\s,;]+/).filter(Boolean)) {
    const match = /^(?:(\d+)×)?(\d+)$/.exec(token);
    if (!match) throw Error('Запишите длины через пробел или задайте группу, например 6×10.');
    const rows = Number(match[1] ?? 1), length = Number(match[2]);
    if (rows < 1 || rows + lengths.length > 256) throw Error('Укажите от 1 до 256 исходных строк.');
    if (length < 1 || length > 1000000) throw Error('Длина исходной строки от 1 до 1 000 000 символов.');
    for (let i=0; i<rows; i++) lengths.push(length);
  }
  if (!lengths.length) throw Error('Укажите длины исходных строк.');
  return lengths;
}

function calculate({lengths,minParts,maxParts,minLen,maxLen,target,special,anyOrder,reuse}) {
  const limit = special ? Math.max(maxLen, special.max) : maxLen;
  const valid = (n, min=1, max=256) => Number.isInteger(n) && n>=min && n<=max;
  if (!valid(minParts) || !valid(maxParts,minParts)) throw Error('Проверьте число частей. Допустимы значения от 1 до 256, минимум не больше максимума.');
  if (!valid(minLen) || !valid(maxLen,minLen)) throw Error('Проверьте длины частей. Допустимы значения от 1 до 256, минимум не больше максимума.');
  if (!valid(target,0)) throw Error('Длина сборки от 1 до 256. Для всех длин укажите 0.');
  if (special && (!valid(special.min) || !valid(special.max,special.min) || (!anyOrder && !valid(special.position,1,minParts))))
    throw Error('Проверьте длины особой части (1–256) и её место. Оно должно существовать в каждой сборке.');
  const shifts = Array.from({length:limit+1},(_,k)=>k ? lengths.reduce((s,L)=>s+Math.max(0,L-k+1),0) : 0);
  // Полином по суммарной длине. Без ограничения длины достаточно его значения в 1.
  const empty = () => Array(target+1).fill(0n);
  const unit = () => {const a=empty(); a[0]=1n; return a;};
  const range = [minLen,maxLen], extra = special && [special.min,special.max];
  const difference = (a,b) => [[a[0],Math.min(a[1],b[0]-1)],[Math.max(a[0],b[1]+1),a[1]]];
  const onlyNormal = special && anyOrder ? difference(range,extra) : [];
  const marked = special && anyOrder ? difference(extra,range) : [extra];

  // При выборе без возврата каждая строка проходит ровно один раз.
  // Множитель L-k+1 линеен по k. Две скользящие суммы заменяют внутренний цикл по k.
  function add(dest, src, ranges, L) {
    for (let [lo,hi] of ranges) {
      hi = Math.min(hi, L ?? limit, target || limit);
      if (lo>hi) continue;
      if (!target) {
        let sum=0;
        for(let k=lo;k<=hi;k++) sum+=L ? L-k+1 : shifts[k];
        dest[0]+=src[0]*BigInt(sum);
      } else if (L) {
        let sum=0n, weighted=0n;
        const enter=BigInt(L-lo+1), leave=BigInt(L-hi);
        for(let s=lo;s<=target;s++) {
          weighted-=sum;
          weighted+=src[s-lo]*enter;
          sum+=src[s-lo];
          if (s>hi) {
            sum-=src[s-hi-1];
            weighted-=src[s-hi-1]*leave;
          }
          dest[s]+=weighted;
        }
      } else {
        for(let k=lo;k<=hi && shifts[k];k++) {
          const weight=BigInt(shifts[k]);
          for(let s=k;s<=target;s++) if(src[s-k]) dest[s]+=src[s-k]*weight;
        }
      }
    }
  }

  // A — обычные части, B — обычные без пересечения, C — одна выделенная.
  // Для свободного места A-B даёт все сборки с хотя бы одной общей длиной.
  // К ним добавляем C с единственной длиной вне обычного диапазона.
  const states = Array.from({length:maxParts+1},()=>({a:empty(),b:empty(),c:empty()}));
  states[0].a=unit(); states[0].b=unit();
  function append(n,L) {
    const prev=states[n-1], next=states[n];
    add(next.a,prev.a,[range],L);
    if (!special) return;
    if (anyOrder) add(next.b,prev.b,onlyNormal,L);
    add(next.c,prev.a,marked,L);
    if (!reuse) add(next.c,prev.c,[range],L);
  }
  if (reuse) {
    for(let n=1;n<=maxParts;n++) append(n);
  } else {
    lengths.forEach((L,i)=>{
      for(let n=Math.min(maxParts,i+1);n>0;n--) append(n,L);
    });
  }
  const counts=[];
  let total=0n, factorial=1n;
  for(let n=1;n<=maxParts;n++) {
    const {a,b,c}=states[n], N=BigInt(n), perm=reuse ? 1n : factorial*N;
    let value = a[target]*perm;
    if (special && anyOrder) value=(a[target]-b[target])*perm+c[target]*(reuse ? N : perm);
    if (special && !anyOrder) value=c[target]*(reuse ? 1n : factorial);
    factorial*=N;
    if (n>=minParts) {
      counts.push({parts:n,value});
      total+=value;
    }
  }
  return {total,counts,shifts};
}
if (typeof module !== 'undefined') module.exports = {calculate,parseLengths};
if (typeof self !== 'undefined' && typeof document === 'undefined') {
  self.onmessage = ({data}) => {
    try { self.postMessage(calculate(data)); }
    catch(error) { self.postMessage({error:error.message}); }
  };
}
