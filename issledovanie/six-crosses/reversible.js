// Самостоятельный декодер. Не требует исходных моделей, номера N и таблиц.
// node reversible.js cube.csv 1 > first.csv   (1, 2, 3 или all)
// node reversible.js ray.txt all > restored.csv
'use strict';
const Reversible=(()=>{
  const B=8192;
  const key=(x,y,z)=>(x*B+y)*B+z;
  function canonical(x,y,z){
    const a=Math.abs(x),b=Math.abs(y),c=Math.abs(z);
    const lo=Math.min(a,b,c),hi=Math.max(a,b,c);
    return key(lo,a+b+c-lo-hi,hi);
  }
  function coords(k){return [Math.floor(k/B/B),Math.floor(k/B)%B,k%B]}
  function weight(k){
    const [x,y,z]=coords(k);
    return (x===z?1:x===y||y===z?3:6)*2**((x>0)+(y>0)+(z>0));
  }
  // Троичные цифры входа: 0 = пусто, 1 = нулевой бит, 2 = единица.
  // При равенстве голосов побеждает первая из присутствующих фигур.
  const vote=Array.from({length:27},(_,code)=>{
    const a=Math.floor(code/9),b=Math.floor(code/3)%3,c=code%3;
    const score=[a,b,c].reduce((s,d)=>s+(d?2*d-3:0),0);
    return score===0?(a||b||c)-1:Number(score>0);
  });
  // Все перестановки модулей координат и все знаки несут одно значение.
  // Файл хранит ровно одну строку на орбиту, без масок источников.
  function encode(cells){
    const lines=['x,y,z,bit'];
    for(let i=0;i<cells.length;i+=5){
      const x=cells[i],y=cells[i+1],z=cells[i+2];
      if(x>=0&&x<=y&&y<=z)lines.push([x,y,z,vote[cells[i+4]]].join(','));
    }
    return lines.join('\n')+'\n';
  }
  // Положительная полуось Z, от центра наружу. Пустоты пропускаем, нули сохраняем.
  function encodeRay(cells){
    const ray=[];
    for(let i=0;i<cells.length;i+=5)if(!cells[i]&&!cells[i+1]&&cells[i+2]>=0)
      ray[cells[i+2]]=vote[cells[i+4]];
    return ray.join('');
  }
  function decodeRay(text){
    const ray=text.trim();
    if(!/^[01]{1,1890}$/.test(ray))throw Error('Нужен луч из 1…1890 битов');
    return rebuild(new Map(),0,ray);
  }
  function decode(csv){
    const lines=csv.trim().split(/\r?\n/);
    if(lines.shift()!=='x,y,z,bit'||!lines.length||lines.length>53653)throw Error('Нужен CSV объединённого куба');
    const cube=new Map();
    let radius=0;
    for(const line of lines){
      if(!/^\d{1,4},\d{1,4},\d{1,4},[01]$/.test(line))throw Error('Неверная строка куба');
      const [x,y,z,bit]=line.split(',').map(Number),k=key(x,y,z);
      if(x>y||y>z||z>6305||cube.has(k))throw Error('Неверные координаты или повтор');
      cube.set(k,bit);radius=Math.max(radius,z);
    }
    return rebuild(cube,radius,null);
  }
  function rebuild(cube,radius,ray){
    const original=new Map();
    let occupied=0,ones=0,axisCount=0;
    // Берём биты с оси. У двух поперечных фигур там всегда совпадают центры.
    // Уровень j ряда n читает центр ряда floor(n/2^j).
    const axis=[null],trees=[null];
    let height=0,n=0;
    const put=(r,u,v,f,bit)=>{
      const k=canonical(r,u,v);
      if(!ray&&!cube.has(k))throw Error('В объединении отсутствует клетка');
      // Канонический ключ (0,0,z) меньше B. Считаем только первое занятие позиции.
      if(k<B&&!original.has(k))axisCount++;
      const code=original.get(k)||0,power=[9,3,1][f],prev=Math.floor(code/power)%3;
      if(prev&&prev!==bit+1)throw Error('Внутренний конфликт');
      if(!prev)original.set(k,code+power*(1+bit));
    };
    while(ray?axisCount<ray.length:height<=radius){
      if(++n>256)throw Error('Выход за диапазон N');
      const bit=ray?Number(ray[n-1]):cube.get(key(0,0,n-1));
      if(bit===undefined)throw Error('Пропуск на оси');
      axis.push(bit);
      const row=[[0,0,0,bit]];
      let half=0;
      if(n>1){
        // Координаты в двух поперечных осях и в одноосном ряду.
        const child=trees[Math.floor(n/2)];
        let step=1;
        for(const p of child)step=Math.max(step,1+Math.abs(p[bit]));
        for(const [a,b,t,value] of child)for(const sign of [-1,1]){
          const x=a+(bit?0:sign*step),y=b+(bit?sign*step:0);
          row.push([x,y,t+sign*((child.length+1)/2),value]);
          half=Math.max(half,Math.abs(y));
        }
      }
      trees.push(row);
      for(const [x,y,t,value] of row){
        put(n-1,x,y,0,value);
        put(n-1,t,0,1,value);
        put(height+half+y,x,0,2,value);
      }
      height+=2*half+1;
    }
    if(ray){
      if(axisCount!==ray.length)throw Error('Длина луча не соответствует целому числу рядов');
      radius=height-1;
      for(const [k,code] of original)cube.set(k,vote[code]);
      let i=0;
      for(let z=0;z<=radius;z++)if(cube.has(z)&&cube.get(z)!==Number(ray[i++]))
        throw Error('Бит луча не соответствует построению');
    }
    if(height!==radius+1||original.size!==cube.size)throw Error('Размер или состав куба нарушен');
    for(let i=1;i<=n;i++)if(2*Math.floor(i/2)+axis[i]!==i)throw Error('Нарушена чётность ряда '+i);
    const counts=[0,0,0];
    for(const [k,code] of original){
      if(vote[code]!==cube.get(k))throw Error('Итоговый бит не совпал');
      const size=weight(k);occupied+=size;ones+=size*cube.get(k);
      for(let i=0,p=9;i<3;i++,p/=3)if(Math.floor(code/p)%3)counts[i]+=size;
    }
    return {n,radius,cube,original,axis,occupied,ones,counts};
  }
  function verify(result,cells){
    if(5*result.occupied!==cells.length)throw Error('Разная мощность объединения');
    for(let i=0;i<cells.length;i+=5){
      const k=canonical(cells[i],cells[i+1],cells[i+2]);
      if(result.original.get(k)!==cells[i+4]||result.cube.get(k)!==vote[cells[i+4]])
        throw Error('Расхождение в '+cells.subarray(i,i+3).join(','));
    }
  }
  // Развёртка из файла по 48 симметриям, без обращения к исходной сетке.
  const signs=[-1,1];
  function expand(result,layer=0){
    const out=new Int16Array((layer?result.counts[layer-1]:result.occupied)*5);
    let j=0;
    for(const [k,code] of result.original){
      const d=layer?Math.floor(code/[0,9,3,1][layer])%3:result.cube.get(k)+1;
      if(!d)continue;
      const p=coords(k);
      for(let i=0;i<3;i++){
        if(i&&p[i]===p[i-1])continue;
        for(let u=0;u<3;u++){
          if(u===i||(u&&u-1!==i&&p[u]===p[u-1])||(u===2&&i===1&&p[2]===p[0]))continue;
          const a=p[i],b=p[u],c=p[3-i-u];
          for(const x of a?signs:[1])for(const y of b?signs:[1])for(const z of c?signs:[1]){
            out[j++]=a*x;out[j++]=b*y;out[j++]=c*z;out[j++]=d-1;out[j++]=code;
          }
        }
      }
    }
    if(j!==out.length)throw Error('Ошибка развёртки');
    return out;
  }
  return {vote,encode,encodeRay,decode,decodeRay,canonical,verify,expand};
})();
if(typeof module!=='undefined'){
  module.exports=Reversible;
  if(require.main===module){
    const [, ,file,mode='all']=process.argv;
    if(!file||!['all','1','2','3'].includes(mode))throw Error('node reversible.js cube.csv [all|1|2|3]');
    const text=require('node:fs').readFileSync(file,'utf8');
    const result=text.includes(',')?Reversible.decode(text):Reversible.decodeRay(text);
    const all=mode==='all',cells=Reversible.expand(result,all?0:Number(mode));
    let part=all?'x,y,z,merged,first,second,third\n':'x,y,z,bit\n';
    for(let i=0;i<cells.length;i+=5){
      part+=cells.subarray(i,i+4).join(',');
      if(all)for(const p of [9,3,1])part+=','+['','0','1'][Math.floor(cells[i+4]/p)%3];
      part+='\n';
      if(part.length>262144){process.stdout.write(part);part=''}
    }
    process.stdout.write(part);
  }
}
