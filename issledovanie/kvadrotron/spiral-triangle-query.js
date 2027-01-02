// The four sectors are read with their tips up, exactly as in the history.
// Depth starts at one. The centre of the square is not part of any sector.
const SpiralTriangleQuery=(()=>{
 'use strict';
 const axes=['diag','anti','h','v'];
 function pos(side,q,d,j){
  const r=(side-1)/2,t=d-1-j;
  switch(q){
   case 0:return (r-d)*side+r+t;
   case 1:return (r+t)*side+r+d;
   case 2:return (r+d)*side+r-t;
   case 3:return (r-t)*side+r-d;
  }
 }
 function local(side,p){
  const r=(side-1)/2,x=p%side-r,y=Math.floor(p/side)-r;
  if(!x&&!y)return null;
  const d=Math.max(Math.abs(x),Math.abs(y));
  const q=y===-d&&x<d?0:x===d&&y<d?1:y===d&&x>-d?2:3;
  return {q,x:r-1-[x,y,-x,-y][q],y:d-1};
 }
 function validate(rows,n,r){
  if(!Number.isInteger(n)||n<1||n>r)throw Error('Число строк от вершины должно быть от 1 до '+r+'.');
  if(rows.length<n)throw Error('В образце '+rows.length+' стр. Нужно '+n+'.');
  for(let i=0;i<n;i++){
   if(!/^[01]+$/.test(rows[i]))throw Error('Строка '+(i+1)+' · нужны только 0 и 1.');
  }
 }
 // A row can start at any offset. A missing cell breaks a sequence
 // without invalidating an occurrence elsewhere in the same row.
 function prefix(side,q,n,read,rows,pair=false){
  const result=[];
  for(let d=1;d<=n;d++){
   let line='';
   for(let j=0;j<2*d;j++){
    const bit=read(pos(side,q,d,j));
    if(bit==null&&!rows)return null;
    line+=bit??(pair?'..':'.');
   }
   if(!rows){result.push(line);continue}
   const word=rows[d-1],start=line.indexOf(word);
   if(start<0)return null;
   result.push([start,word.length]);
  }
  return result;
 }
 // Saved records without offsets refer to the entire original row.
 function points(hit){
  const out=[],{q,rows,spans}=hit.tri,step=hit.reading==='pair'?2:1;
  for(let d=1;d<=rows;d++){
   const [start,length]=spans?.[d-1]??[0,2*d*step];
   for(let j=Math.floor(start/step);j*step<start+length;j++){
    const p=pos(hit.width,q,d,j);
    out.push([p%hit.width,Math.floor(p/hit.width)]);
   }
  }
  return out;
 }
 function fields(target,mode,empty){
  const result=[],add=(field,reading)=>result.push({field,reading});
  if(target==='0')throw Error('Для треугольников выберите A, B, A+B или XOR.');
  if(target==='all'||target==='every'){add(1);add(2);add(4)}
  if(target==='3'||target==='every'){
   if(empty)add(3,'empty');
   else if(mode==='separate'){if(target!=='every'){add(1);add(2)}}
   else if(mode==='all'){add(3,'pair');add(3,'or');add(3,'and');if(target!=='every'){add(1);add(2)}}
   else add(3,mode);
  }else if(!result.length)add(+target);
  return result;
 }
 function plan(config,side,sample=false){
  const {rows,nRows:n,target,pairMode,emptyAB}=config;
  const tasks=fields(target,pairMode,emptyAB);
  if(sample){
   if(!Number.isInteger(n)||n<1||n>(side-1)/2)throw Error('Неверное число строк от вершины.');
   return tasks.slice(0,1);
  }
  validate(rows,n,(side-1)/2);
  return tasks;
 }
 function exact(config,side,reader,sample=false){
  const {rows,nRows:n}=config,tasks=plan(config,side,sample);
  const hits=[],bits=sample?0:rows.slice(0,n).reduce((sum,row)=>sum+row.length,0);
  for(const {field,reading} of tasks){
   const pair=reading==='pair';
   for(const axis of field===1?[null]:(config.axes||axes)){
    const read=reader(field,reading,axis);
    for(let q=0;q<4;q++){
     const spans=prefix(side,q,n,read,sample?null:rows,pair);
     if(sample){
      if(!spans)throw Error('В верхнем секторе есть пустоты. Выберите другое поле или уменьшите N.');
      return spans;
     }
     if(!spans)continue;
     const start=pos(side,q,1,Math.floor(spans[0][0]/(pair?2:1)));
     hits.push({field,reading,tri:{q,axis,rows:n,spans},i:0,dir:0,text:rows[0],variantLabel:'Первые '+n+' строк',
      start,step:null,width:side,scale:1,n:bits,c:start%side,r:Math.floor(start/side)});
    }
   }
  }
  return hits;
 }
 // Place every straight line in its own worker row. In particular a
 // match must never cross from one triangle into another or over a frame.
 function lines(grid,second,mode,axis){
  const side=grid.width,r=(side-1)/2,s=second?2:1;
  const dirs=mode==='all'?[0,2,1,-1]:[{row:0,col:2,diag:1,antidiag:-1}[mode]];
  const w=dirs.includes(0)?2*r:r,width=w*s;
  const height=4*dirs.reduce((sum,dir)=>sum+(dir===0?r:dir===2?2*r:3*r-1),0);
  const values=new Int8Array(width*height).fill(-1),meta=[];
  for(const dir of dirs)for(let q=0;q<4;q++){
   const base=meta.length,rows=dir===0?r:dir===2?2*r:3*r-1;
   for(let line=0;line<rows;line++)meta.push({dir,q,line});
   for(let y=0;y<r;y++)for(let j=0;j<2*y+2;j++){
    const x=r-1-y+j,p=pos(side,q,y+1,j);
    const line=dir===0?y:dir===2?x:dir===1?x-y+r-1:x+y;
    const at=(base+line)*width+(dir===0?x:y)*s;
    values[at]=grid.values[p];
    if(second)values[at+1]=second.values[p];
   }
  }
  function decode(hit){
   const {dir,q,line}=meta[Math.floor((hit.cells?.[0]??hit.start)/width)],cells=[],layers=[];
   for(let i=0;i<hit.n;i++){
    const at=hit.cells?hit.cells[i]:hit.start+i*hit.step;
    const t=Math.floor(at%width/s),y=dir===0?line:t;
    const x=dir===0?t:dir===2?line:dir===1?line+y-r+1:line-y;
    cells.push(pos(side,q,y+1,x-r+1+y));
    if(second)layers.push(at%2?'B':'A');
   }
   const start=cells[0];
   return {...hit,tri:{q,axis},dir,start,cells,step:null,c:start%side,r:Math.floor(start/side),
    layers:second?layers.join(''):undefined,width:side,scale:1};
  }
  return {width,height,values,decode};
 }
 return {axes,pos,local,validate,prefix,points,fields,plan,exact,lines};
})();
if(typeof module!=='undefined')module.exports=SpiralTriangleQuery;
