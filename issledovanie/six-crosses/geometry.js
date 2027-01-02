// Сборки из 12 крестов. Целые координаты до ±255 у поперечных крестов и ±6305 у антенн.
const CrossGeometry=(()=>{
  const memo=[new Map(),new Map()];
  function branch(n,line){
    const map=memo[+line];
    if(map.has(n))return map.get(n);
    if(n===1)return [[0,0,1]];
    const bit=n%2,axis=line?0:bit,child=branch((n-bit)/2,line);
    const step=1+Math.max(...child.map(p=>p[axis]));
    const out=[[0,0,bit]];
    for(const p of child)for(const s of [-1,1]){
      const q=p.slice();q[axis]+=s*step;out.push(q);
    }
    map.set(n,out);
    return out;
  }
  function table(csv){
    const rows=csv.trim().split(/\r?\n/),fields=rows.shift().split(',').slice(1);
    const result={cross:[],line:[],antenna:[]};
    for(const raw of rows){
      const [mode,...values]=raw.split(',');
      const row=Object.fromEntries(fields.map((f,i)=>[f,Number(values[i])]));
      result[mode][row.n]=row;
    }
    return result;
  }
  // Один слой занимает только поверхность куба. На каждом ребре и в каждом
  // углу выбираем единственную грань, сначала X, затем Y, затем Z.
  function face(x,y,z,r){
    const d=2*r+1;
    if(Math.abs(x)===r)return ((x<0?d:0)+y+r)*d+z+r;
    if(Math.abs(y)===r)return ((y<0?3:2)*d+x+r)*d+z+r;
    return ((z<0?5:4)*d+x+r)*d+y+r;
  }
  function make(line,stats,antenna=false){
    // Каждая запись — x, y, z, бит, число наложений.
    const stride=5,buffer=new Int16Array(stats[256].occupied*stride);
    // У антенн новый ряд может занимать несколько оболочек. Храним только занятые позиции ряда.
    const index=antenna?new Map():new Int32Array(6*511*511);
    const base=stats[256].side;
    const key=antenna?(x,y,z)=>x+base*(y+base*z):face;
    const reset=antenna?()=>index.clear():r=>index.fill(-1,0,6*(2*r+1)**2);
    const find=antenna?k=>index.get(k)??-1:k=>index[k];
    const put=antenna?(k,i)=>index.set(k,i):(k,i)=>{index[k]=i};
    let height=0;
    let built=0,size=0,ones=0,shared=0;
    const tested=new Map();
    function build(n){
      while(built<n){
        const r=built++,terms=branch(built,line);
        reset(r);
        const half=antenna?Math.max(...terms.map(t=>t[1])):0,center=height+half;
        height+=2*half+1;
        if(2*height-1!==stats[built].side)throw Error("Размер ряда "+built);
        for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
          const p=[0,0,0];
          for(let s=0;s<2;s++)for(const [e,o,v] of terms){
            p[axis]=sign*(center+(antenna?o:0));
            p[(axis+1+s)%3]=e;
            p[(axis+2-s)%3]=antenna?0:(s?-o:o);
            const [x,y,z]=p,k=key(x,y,z,r),at=find(k);
            if(at===-1){
              put(k,size);
              buffer[size++]=x;buffer[size++]=y;buffer[size++]=z;
              buffer[size++]=v;buffer[size++]=1;ones+=v;
            }else{
              if(buffer[at+3]!==v)throw Error('Конфликт при N = '+built);
              if(++buffer[at+4]===2)shared++;
            }
          }
        }
        const row=stats[built];
        if(size!==row.occupied*stride||ones!==row.ones||shared!==row.shared||
          row.zeros!==row.occupied-ones||row.errors!==0||row.symmetries!==48)
          throw Error('Расхождение с таблицей при N = '+built);
      }
      return buffer.subarray(0,stats[n].occupied*stride);
    }
    function view(n,mode,axes){
      const cells=build(n),op=axes.join(),verified=tested.get(op)||0;
      const [a,b,c]=axes.map(v=>Math.abs(v)-1),[sx,sy,sz]=axes.map(Math.sign);
      // Проверка нового диапазона для выбранной перестановки, включая кратность.
      for(let r=verified;r<n;r++){
        const begin=r?stats[r].occupied*stride:0,end=stats[r+1].occupied*stride;
        reset(r);
        for(let i=begin;i<end;i+=stride)put(key(cells[i],cells[i+1],cells[i+2],r),i);
        for(let i=begin;i<end;i+=stride){
          const j=find(key(sx*cells[i+a],sy*cells[i+b],sz*cells[i+c],r));
          if(j<0||cells[j+3]!==cells[i+3]||cells[j+4]!==cells[i+4])
            throw Error('Нарушена симметрия на ряду '+(r+1));
        }
      }
      if(n>verified)tested.set(op,n);
      if(mode==='before')return cells;
      if(mode==='diff')return cells.subarray(0,0);
      if(mode==='shared'){
        const out=new Int16Array(stats[n].shared*stride);
        let j=0;
        for(let i=0;i<cells.length;i+=stride)if(cells[i+4]>1)
          for(let k=0;k<stride;k++)out[j++]=cells[i+k];
        return out;
      }
      const out=cells.slice();
      for(let i=0;i<cells.length;i+=stride){
        out[i]=sx*cells[i+a];out[i+1]=sy*cells[i+b];out[i+2]=sz*cells[i+c];
      }
      return out;
    }
    return {build,view};
  }
  return {branch,table,make};
})();
if(typeof module!=='undefined')module.exports=CrossGeometry;
