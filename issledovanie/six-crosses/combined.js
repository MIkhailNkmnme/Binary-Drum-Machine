// Одно N, общий центр. Три троичные цифры хранят пустоту, бит 0 или бит 1.
const Combined=(()=>{
  const groups=['all','same','pair','single','conflict'];
  const names=['Все позиции','Три одинаковых бита','Два равных бита и пустота','Только одна фигура','Конфликт 0 и 1'];
  const color=[0,1,0,3,2];
  const types=Array.from({length:27},(_,code)=>{
    const bits=[9,3,1].map(place=>'·01'[Math.floor(code/place)%3]);
    const count=bits.filter(b=>b!=='·').length;
    const group=bits.includes('0')&&bits.includes('1')?4:4-count;
    return {bits,count,group,pattern:bits.join(''),paint:color[group]};
  });
  function summary(hist){
    const counts=[0,0,0,0,0],pairs=[[0,0],[0,0],[0,0]],single=[0,0,0];
    let threeConflict=0;
    for(let i=1;i<=26;i++){
      const {bits,count,group}=types[i],amount=hist[i];
      counts[0]+=amount;counts[group]+=amount;
      if(group===4&&count===3)threeConflict+=amount;
      if(group===3)single[bits.findIndex(b=>b!=='·')]+=amount;
      for(const [k,a,b] of [[0,0,1],[1,0,2],[2,1,2]]){
        if(bits[a]!=='·'&&bits[b]!=='·')pairs[k][Number(bits[a]!==bits[b])]+=amount;
      }
    }
    return {counts,pairs,single,threeConflict};
  }
  function make(models,stats){
    // В каждой модели ряды только добавляются. Фиксируем адрес каждой клетки при первом появлении.
    const map=new Map(),base=stats[2][256].side;
    const buffer=new Int16Array(5*stats.reduce((v,s)=>v+s[256].occupied,0));
    const ends=new Int32Array(257),hist=new Int32Array(27);
    let n=0,size=0;
    function change(r,delta){
      for(let f=0;f<3;f++){
        const src=models[f].build(r),place=[9,3,1][f];
        for(let i=r===1?0:stats[f][r-1].occupied*5;i<src.length;i+=5){
          const x=src[i],y=src[i+1],z=src[i+2],key=x+base*(y+base*z);
          let at=map.get(key);
          if(at===undefined){
            if(delta!==1)throw Error('Нет позиции');
            at=size;map.set(key,at);size+=5;
            buffer[at]=x;buffer[at+1]=y;buffer[at+2]=z;
          }
          const old=buffer[at+4],next=old+delta*(1+src[i+3])*place;
          if(old)hist[old]--;
          if(next)hist[next]++;
          buffer[at+3]=types[next].paint;
          buffer[at+4]=next;
        }
      }
      if(delta>0&&!ends[r])ends[r]=size;
    }
    function get(next){
      if(!Number.isInteger(next)||next<1||next>256)throw Error('N вне диапазона');
      while(n<next)change(++n,1);
      while(n>next)change(n--,-1);
      return {cells:buffer.subarray(0,ends[n]),hist:hist.slice(),...summary(hist)};
    }
    function lookup(x,y,z){
      const at=map.get(x+base*(y+base*z));
      return at===undefined||at>=ends[n]?0:buffer[at+4];
    }
    return {get,lookup};
  }
  function filter(cells,selection){
    if(selection==='all')return cells;
    const test=types.map(t=>groups[t.group]===selection||t.pattern===selection);
    const out=new Int16Array(cells.length);
    let j=0;
    for(let i=0;i<cells.length;i+=5)if(test[cells[i+4]])
      for(let k=0;k<5;k++)out[j++]=cells[i+k];
    return out.subarray(0,j);
  }
  return {make,filter,groups,names,color,types,summary};
})();
if(typeof module!=='undefined')module.exports=Combined;
