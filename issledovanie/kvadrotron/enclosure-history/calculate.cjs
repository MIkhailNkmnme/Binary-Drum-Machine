// node calculate.cjs · reproduce from the same pendulum, compositor and scanner as the viewer.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const source=name=>fs.readFileSync(path.join(__dirname,'..',name+'.js'),'utf8');
const engine=Function('MAYATNIK',source('four')+'\nreturn kvFour')(require('../../../mayatnik/mayatnik-core.js'));
const scan=Function(source('spiral-enclosures')+'\nreturn SpiralEnclosures.scan')();
const {plane}=require('../four-signs.js');
const pend=engine.pendulum(384,767,'pend');
const frames=[],shapes=[],ids=new Map();
const byGap=Array.from({length:17},()=>[]);
function shapeId(points,w){
 let left=w,top=Infinity;
 for(const p of points){left=Math.min(left,p%w);top=Math.min(top,Math.floor(p/w))}
 const cells=points.map(p=>[p%w-left,Math.floor(p/w)-top]).sort(([x,y],[u,v])=>y-v||x-u);
 const key=JSON.stringify(cells);
 if(!ids.has(key)){ids.set(key,shapes.length);shapes.push(cells)}
 return ids.get(key);
}
// Independent flood fill on the unpadded plane. Count distinct diagonal
// neighbours outside each 4-connected component, including concave cases.
function check(bits,w,expected){
 const marked=new Int32Array(bits.length),queue=new Int32Array(bits.length);
 const edges=[1,-1,w,-w],diag=[w+1,w-1,1-w,-1-w];
 const observed=Array.from({length:17},()=>new Map());
 for(let i=0;i<bits.length;i++){
  if(bits[i]!==1||marked[i])continue;
  let n=1,ok=true;
  queue[0]=i;marked[i]=i+1;
  for(let j=0;j<n;j++){
   const p=queue[j];
   if(p%w===0||p%w===w-1||p<w||p>=bits.length-w)ok=false;
   for(const d of edges){
    const t=p+d;
    if((d===1&&t%w===0)||(d===-1&&p%w===0))continue;
    if(bits[t]<0)ok=false;
    if(bits[t]===1&&!marked[t]){queue[n++]=t;marked[t]=i+1}
   }
  }
  if(!ok)continue;
  const holes=new Set();
  for(let j=0;ok&&j<n;j++)for(const d of diag){
   const t=queue[j]+d;
   if(bits[t]<0){ok=false;break}
   if(bits[t]===1&&marked[t]!==i+1)holes.add(t);
   if(holes.size>16){ok=false;break}
  }
  if(ok){
   const h=observed[holes.size],key=n>50?-n:shapeId(Array.from(queue.subarray(0,n)),w);
   h.set(key,(h.get(key)||0)+1);
  }
 }
 assert.deepEqual(observed,expected);
}
const verify=process.argv.includes('--verify');
for(let k=0;k<=767;k++){
 const layers=[0,1,2,3].map(q=>({on:true,q,f:pend(Math.max(0,k-q%2))}));
 const m=engine.combine(layers,383,8,false,0),{bits,w}=plane(m);
 const raw=scan({values:bits,width:w,height:w},2,16,0,false);
 const hist=byGap.map(()=>new Map()),diag=[-w-1,-w+1,w-1,w+1];
 for(const {start,end} of raw.regions){
  const gaps=new Set();
  for(let j=start;j<end;j++){
   const p=raw.points[j],cut=raw.cuts[p];
   for(let d=0;d<4;d++)if(cut&(1<<d))gaps.add(p+diag[d]);
  }
  const h=hist[gaps.size],key=end-start>50?start-end:shapeId(raw.points.slice(start,end),w);
  h.set(key,(h.get(key)||0)+1);
 }
 if(verify)check(bits,w,hist);
 frames.push(hist.map((h,g)=>{
  const counts=new Map(),types=[];
  let large=0;
  for(const [id,n] of h){
   if(id<0){large+=n;continue}
   const size=shapes[id].length;
   counts.set(size,(counts.get(size)||0)+n);
   types.push(id,n);
  }
  byGap[g].push(types);
  return [large,...Array.from(counts).sort(([a],[b])=>a-b).flat()];
 }));
 if(k%128===127)console.log('K',k,'shapes',shapes.length);
}
const save=(name,obj)=>{
 const file=path.join(__dirname,name+'.json'),out=JSON.stringify(obj);
 if(verify)assert.ok(fs.readFileSync(file,'utf8')===out,name);else fs.writeFileSync(file,out);
};
assert.deepEqual(frames[21][0],[0,1,112,2,90,6,118]);
save('counts',frames);
byGap.forEach((array,g)=>{
 const lookup=new Map();
 const lists=array.map(a=>a.map((v,i)=>{
  if(i%2)return v;
  if(!lookup.has(v))lookup.set(v,lookup.size);
  return lookup.get(v);
 }));
 save('forms-'+g,{shapes:Array.from(lookup.keys(),i=>shapes[i]),lists});
});
console.log(verify?'verified':'calculated',frames.length,shapes.length);
