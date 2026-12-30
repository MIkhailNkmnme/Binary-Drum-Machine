// Все адреса целочисленные. Пустое место имеет номер -1, у нуля есть номер.
const SerpStudy=(()=>{
 'use strict';
 const node=typeof module!=='undefined';
 const {sierpinski,squarePath}=node?require('../spiral-sources.js'):KvSearchSource;
 const {plan}=node?require('../spiral-layout.js'):SpiralLayout;
 const {map}=node?require('../spiral-axis.js'):SpiralAxis;
 const sizes=[2,4,8,16,32,64];
 function build(n,kind){
  if(!sizes.includes(n)||!['serp','serp90'].includes(kind))throw RangeError('Источник');
  const rows=sierpinski(kind,n),bits=rows.join(''),{side}=plan(bits.length);
  const path=squarePath(side),mirror=map(side,'diag');
  const source=[],coords=[],at=new Int32Array(side*side).fill(-1);
  rows.forEach((row,y)=>{
   for(let x=0;x<row.length;x++){
    const i=source.length;
    source.push({x,y,value:row[x]});at[path[i]]=i;
   }
  });
  for(let k=0;k<side*side;k++){
   const a=at[k],b=at[mirror(k)],left=bits[a]??'·',right=bits[b]??'·';
   coords.push({x:k%side,y:Math.floor(k/side),a,b,A:left,B:right,
    AB:left+right,XOR:a<0||b<0?'·':String(Number(left)^Number(right))});
  }
  return {n,kind,rows,bits,side,path,mirror,source,coords,ones:bits.split('1').length-1};
 }
 function axis(side,n){
  // Разбиваем каждую прежнюю группу пополам. Младший бит идёт первым.
  const starts=[],parts=[];let next=0;
  function split(r,step){
   if(step<n){split(r,step*2);split(r+step,step*2);return}
   const count=Math.floor((side-1-r)/n)+1;
   starts[r]=next;parts.push({r,start:next,count});next+=count;
  }
  split(0,1);
  return {starts,parts};
 }
 function layout(side,level){
  const nx=2**Math.floor(level/2),ny=2**Math.ceil(level/2);
  if(!Number.isInteger(level)||level<0||level>6||ny>side)throw RangeError('Уровень');
  const xs=axis(side,nx),ys=axis(side,ny),points=[];
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
   const rx=x%nx,ry=y%ny,col=Math.floor(x/nx),row=Math.floor(y/ny);
   points.push({rx,ry,row,col,x:xs.starts[rx]+col,y:ys.starts[ry]+row});
  }
  return {nx,ny,xs:xs.parts,ys:ys.parts,points};
 }
 function cellAt(data,k,step){
  const {coords,bits}=data,{x,y,a,b}=coords[k],n=bits.length;
  const ia=a<0?-1:(a+step)%n,ib=b<0?-1:(b+n-step)%n;
  const A=bits[ia]??'·',B=bits[ib]??'·';
  return {x,y,a:ia,b:ib,A,B,AB:A+B,XOR:ia<0||ib<0?'·':A===B?'0':'1'};
 }
 function region(side,width){
  if(!Number.isInteger(width)||width<1||width>side||!(width%2))throw RangeError('Середина');
  const start=(side-width)/2,keys=[];
  for(let y=start;y<start+width;y++)for(let x=start;x<start+width;x++)keys.push(y*side+x);
  return {start,keys};
 }
 function catalog(data,width){
  const {coords,side,bits}=data,{keys}=region(side,width),n=bits.length;
  const addr=keys.map(k=>coords[k]),groups=new Map(),entries=[],byStep=[];
  const numbers=Uint8Array.from(bits,Number);
  for(let step=0;step<n;step++){
   const buf=new Uint8Array(addr.length);let j=0;
   for(const {a,b} of addr){
    buf[j++]=a<0||b<0?183:numbers[(a+step)%n]===numbers[(b+n-step)%n]?48:49;
   }
   const text=String.fromCharCode(...buf);
   if(!groups.has(text)){
    groups.set(text,entries.length);
    entries.push({text,frames:[]});
   }
   const id=groups.get(text);
   entries[id].frames.push(step);byStep.push(id);
  }
  return {width,entries,byStep};
 }
 const levels=side=>Math.min(6,2*Math.floor(Math.log2(side)));
 const colors={A:'#62d4ff',B:'#ff8fb6',XOR:'#cbb1ff',AB:'#ffdb75'};
 function tone(field,v){
  if(v==='·'||v==='··')return '#0b1721';
  if(v==='0'||v==='00')return field==='XOR'?'#1d1d1d':'#526977';
  if(v.includes('·'))return '#91a6b2';
  return v==='01'?colors.B:v==='10'?colors.A:colors[field];
 }
 return {sizes,build,layout,levels,cellAt,region,catalog,colors,tone};
})();
if(typeof module!=='undefined')module.exports=SerpStudy;
