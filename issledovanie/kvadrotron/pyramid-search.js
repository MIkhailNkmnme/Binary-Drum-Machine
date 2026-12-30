// ABCDEF. Each concentric shell starts with its own apex and follows
// the exact square spiral. The outer shell is the original field.
const PyramidSearch=(()=>{
 'use strict';
 const offsets=y=>y*(4*y*y-1)/3;
 const labels='ABCDEF';
 const mask=name=>[...name].reduce((n,ch)=>n|(1<<labels.indexOf(ch)),0);
 const groupNames={parts:[...labels],shared:['CD','EF'],volume:['']};
 const dirs=[];
 for(let y=0;y<=1;y++)for(let z=-1;z<=1;z++)for(let x=-1;x<=1;x++){
  if(y||z>0||!z&&x>0)dirs.push([x,y,z]);
 }
 // Points of one part have constant (X+Y, Z+Y) modulo two.
 // A numbered phase instead fixes the column and row parity on the base.
 function vectors(part,phase,dir){
  const result=[];
  for(const v of dirs){
   const [x,y,z]=v,axes=(x?'X':'')+(y?'Y':'')+(z?'Z':'');
   if(dir!=='all'&&dir!==axes)continue;
   const stride=(part&&((x+y)%2||(z+y)%2))||(phase&&(x||z))?2:1;
   for(const sign of [1,-1])result.push(v.map(t=>t*sign*stride||0));
  }
  return result;
 }
 function geometry(height,cubes,squarePath,include=()=>true){
  if(!Number.isInteger(height)||height<1||height>64)throw Error('Выберите от 1 до 64 рядов.');
  const r=height-1,n=2*r+1,slots=new Int32Array(n*n*height).fill(-1),members=new Uint8Array(slots.length);
  const order=new Int32Array(n*n);
  squarePath(n).forEach((p,i)=>{order[p]=i});
  let count=0;
  for(const d of cubes){
   if(!include(d))continue;
   const {x,y,z}=d,p=(z+r)*n+x+r,k=y*n*n+p;
   if(y<0||y>=height||Math.abs(x)>y||Math.abs(z)>y||members[k])throw Error('Неверный центр ABCDEF');
   // Depth zero is the surface, depth one starts directly under A at B.
   const depth=y-Math.max(Math.abs(x),Math.abs(z));
   slots[k]=offsets(height)-offsets(height-depth)+order[p];
   members[k]=mask(d.members);count++;
  }
  return {n,slots,members,count};
 }
 // Bottom vertices of the tip, then of its four diagonal A children.
 // The first plane below each vertex is a 2×2 square of actual cells.
 function corners(scope){
  const roots=[];
  if(scope!=='between'&&scope!=='between16')return roots;
  const deep=scope==='between16';
  for(let i=0;i<(deep?4:1);i++){
   const x=deep?(i%2?1:-1):0,z=deep?(i<2?-1:1):0,y=deep?1:0;
   for(let j=0;j<4;j++){
    const name='A'+(deep?(i+1)+'·':'')+(j+1);
    roots.push({name,x,y,z,X:x+(j%2 ? .5 : -.5),Y:y+.5,Z:z+(j<2 ? -.5 : .5)});
   }
  }
  return roots;
 }
 function inside(vertex,x,y,z){
  return Math.max(Math.abs(x-vertex.X),Math.abs(z-vertex.Z))<=y-vertex.Y;
 }
 // One bit per corner. A cell shared by several regions is still one cube.
 function boardMask(roots,x,y,z){
  let bits=0;
  for(let i=0;i<roots.length;i++)if(inside(roots[i],x,y,z))bits|=1<<i;
  return bits;
 }
 // Empty selection means overview. Older snapshots store 'common' in board.
 function boardSelection(roots,board='',common=''){
  const names=typeof board==='string'?board.split(','):[];
  const picked=roots.filter(v=>names.includes(v.name));
  const selected=picked.length?picked:roots;
  if(board==='common')common='any';
  if(selected.length<2||!['any','all'].includes(common))common='';
  if(selected.length===2&&common==='all')common='any';
  return {selected,choice:picked.map(v=>v.name).join(','),common};
 }
 function matchesBoards(bits,total,common){
  if(common==='all')return bits===(1<<total)-1;
  if(common==='any')return !!(bits&(bits-1));
  return !!bits;
 }
 function prepare(grid,{scope,phase,dir,board='',common=''}){
  const {n,slots}=grid,groups=[];
  let members=grid.members;
  const roots=corners(scope),r=(n-1)/2;
  const selection=boardSelection(roots,board,common);
  const active=selection.selected.filter(v=>members[(v.y*n+v.z+r)*n+v.x+r]&1);
  if(selection.common&&active.length){
   // Filter the whole route, including intermediate cells. Keep anchors above it.
   members=members.slice();
   for(let k=0;k<members.length;k++)if(members[k]){
    const bits=boardMask(active,k%n-r,Math.floor(k/(n*n)),Math.floor(k/n)%n-r);
    if(!matchesBoards(bits,selection.selected.length,selection.common))members[k]=0;
   }
  }
  const regions=roots.length?active.map(vertex=>({part:'',vertex})):(groupNames[scope]||[scope]).map(part=>({part}));
  for(const {part,vertex} of regions)for(const f of phase==='each'?[1,2,3,4]:[Number(phase)]){
   const required=mask(part),starts=[];
   for(let k=0;k<members.length;k++){
    if(!members[k]||(members[k]&required)!==required)continue;
    if(f&&1+(k%n%2)+2*(Math.floor(k/n)%n%2)!==f)continue;
    if(vertex&&!inside(vertex,k%n-r,Math.floor(k/(n*n)),Math.floor(k/n)%n-r))continue;
    starts.push(k);
   }
   if(!starts.length)continue;
   const steps=vectors(part,f,dir).map(v=>({v,delta:v[0]+n*(v[2]+n*v[1])}));
   groups.push({part,vertex,required,f,starts:Int32Array.from(starts),steps});
  }
  return {n,members,slots,groups};
 }
 function find(plan,period,word,from=0,progress=()=>{}){
  const {n,members,slots,groups}=plan,r=(n-1)/2,last=word.length-1;
  if(!groups.length||last>=n)return null;
  let tick=Date.now();
  for(let shift=from;shift<period.length;shift++){
   let possible=false;
   for(const {part,vertex,required,f,starts,steps} of groups){
    for(const k of starts){
     const x=k%n-r,z=Math.floor(k/n)%n-r,y=Math.floor(k/(n*n));
     if(shift>from&&period[(slots[k]+shift)%period.length]!==word[0])continue;
     for(const {v,delta} of steps){
      const ey=y+last*v[1];
      if(ey>r||Math.abs(x+last*v[0])>ey||Math.abs(z+last*v[2])>ey)continue;
      // A straight segment stays within a convex pyramid if both ends do.
      if(vertex&&!inside(vertex,x+last*v[0],ey,z+last*v[2]))continue;
      // On the first pass also check whether a complete geometric route
      // exists. No shift can repair a missing member or an excluded row.
      let ok=true,i=0;
      for(;i<=last;i++){
       const p=k+i*delta;
       if(!members[p]||(members[p]&required)!==required)break;
       if(period[(slots[p]+shift)%period.length]!==word[i]){
        ok=false;if(possible)break;
       }
      }
      if(i<=last)continue;
      possible=true;
      if(!ok)continue;
      const cells=Array.from({length:last+1},(_,j)=>[x+j*v[0],y+j*v[1],z+j*v[2]]);
      return {part,phase:f,shift,cells,step:v,...(vertex?{vertex}:{})};
     }
    }
   }
   if(!possible&&shift===from)return null;
   if(Date.now()-tick>150){progress(shift+1);tick=Date.now()}
  }
  return null;
 }
 return {geometry,prepare,find,offsets,vectors,corners,boardMask,boardSelection,matchesBoards};
})();
if(typeof module!=='undefined')module.exports=PyramidSearch;
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope){
 let plan;
 self.onmessage=({data})=>{
  const {grid,config,period,word,from}=data;
  if(grid)plan=PyramidSearch.prepare(grid,config);
  const hit=PyramidSearch.find(plan,period,word,from,progress=>self.postMessage({progress}));
  self.postMessage({hit,empty:!plan.groups.length});
 };
}
