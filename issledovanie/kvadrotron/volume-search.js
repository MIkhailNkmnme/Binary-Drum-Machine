// Scan one actual player frame. Iterate rows in the solid, not canvas pixels.
// Volume coordinates and the bit reader are shared with the 3D player.
function volumeSearchPlan(cfg,geometry,search,axis){
 'use strict';
 const {side:n,selection,active,filter,phase,dir,plane,degree}=cfg;
 const r=(n-1)/2,size=n*n,roots=selection?.roots||[];
 const physical=plane===3?2:1;
 const reflect=axis.map(n,cfg.axisId);
 const separate=active.length===1||filter==='pair'||cfg.separate;
 const steps=search.vectors(separate,phase!=='0',dir);
 const partCodes=['','A','B','C','D','E','F','CD','EF'];
 const labels=selection?.parts||partCodes;
 // Keep one membership throughout the line. A selection mask already
 // excludes all cubes outside the chosen rows and intersection.
 const allowed=Object.create(null);
 for(const m of labels){
  let owners=0;
  for(const ch of m)if(active.includes(ch))owners|=1<<'ABCDEF'.indexOf(ch);
  allowed[m]=filter==='pair'&&(m.length!==2||!active.includes(m[0])||!active.includes(m[1]))?0:owners;
 }
 function cell(x,y,z,p){
  if(filter==='branch'&&degree[p]<2)return 0;
  const m=selection?labels[selection.mask[y*size+p]]:geometry.members(x,y,z);
  if(!allowed[m])return 0;
  if(phase!=='0'&&phase!=='each'&&1+((x+r)&1)+2*((z+r)&1)!==Number(phase))return 0;
  return separate?allowed[m]:1;
 }
 function scan(step,word=cfg.word){
  const length=word.length/physical;
  if(!Number.isInteger(length)||!length||length>n)return null;
  const required=Array.from({length},(_,i)=>word.slice(i*physical,i*physical+physical));
  const flow=geometry.stream({...cfg,step,reflect},search.offsets);
  function matches(x,y,z,p,i){
   const depth=y-Math.max(Math.abs(x),Math.abs(z));
   return String(flow.read(p,depth,plane))===required[i];
  }
  const last=length-1;
  for(let y=0;y<=r;y++)for(let z=-y;z<=y;z++)for(let x=-y;x<=y;x++){
   const p=(z+r)*n+x+r,part=cell(x,y,z,p);
   if(!part||!matches(x,y,z,p,0))continue;
   const boards=roots.length?search.boardMask(roots,x,y,z):1;
   if(!boards)continue;
   for(const v of steps){
    const [dx,dy,dz]=v,ey=y+last*dy;
    if(ey>r||ey<0||Math.abs(x+last*dx)>ey||Math.abs(z+last*dz)>ey)continue;
    let owners=part,regions=boards,i=1;
    for(;i<=last;i++){
     const X=x+i*dx,Y=y+i*dy,Z=z+i*dz,P=p+i*(dx+n*dz);
     owners&=cell(X,Y,Z,P);
     if(!owners||!matches(X,Y,Z,P,i))break;
     if(roots.length&&!(regions&=search.boardMask(roots,X,Y,Z)))break;
    }
    if(i<=last)continue;
    const cells=required.map((value,i)=>({x:x+i*dx,y:y+i*dy,z:z+i*dz,value}));
    const names=roots.filter((_,k)=>regions&(1<<k)).map(v=>v.name);
    return {step,word,cells,names,vector:v};
   }
  }
  return null;
 }
 return scan;
}
if(typeof module!=='undefined')module.exports=volumeSearchPlan;
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
 importScripts('spiral-axis.js?v=284','pyramid-search.js?v=279','spiral-pyramid.js?v=285');
 let scan;
 self.onmessage=({data:{config,step,word}})=>{
  if(config)scan=volumeSearchPlan(config,SpiralPyramid,PyramidSearch,SpiralAxis);
  self.postMessage({step,hit:scan(step,word)});
 };
}
