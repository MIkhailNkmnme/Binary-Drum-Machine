// A region is four-connected. Its border includes the diagonals, even at
// concave corners. Missing bits, including the outer edge, never close it.
const SpiralEnclosures=(()=>{
 'use strict';
 function scan({values,width,height,scale=1},mask=3,allowCorner=true,area=0){
  const totals=[0,1].map(()=>({full:0,corner:0,cells:0})),regions=[],points=[];
  const result={totals,regions,points,width,scale};
  if(width<2*scale+1||height<3||!mask)return result;
  // One real cell on either side, also on the doubled source lattice.
  const stride=width+2*scale,grid=new Int8Array(stride*(height+2)).fill(-1);
  const raw=p=>(Math.floor(p/stride)-1)*width+p%stride-scale;
  for(let y=0;y<height;y++)grid.set(values.subarray(y*width,(y+1)*width),(y+1)*stride+scale);
  const edges=[-stride,scale,stride,-scale];
  const corners=[-stride-scale,-stride+scale,stride-scale,stride+scale];
  const state=new Uint8Array(grid.length),queue=new Int32Array(values.length);
  for(let seed=stride;seed<grid.length-stride;seed++){
   const bit=grid[seed];
   if(bit<0||state[seed]||!(mask&(1<<bit)))continue;
   let n=1,closed=true,corner=-1;
   queue[0]=seed;state[seed]=1;
   for(let j=0;j<n;j++){
    const p=queue[j];
    for(let d=0;d<4;d++){
     const q=p+edges[d],other=grid[q];
     if(other<0)closed=false;
     else if(other===bit&&!state[q]){state[q]=1;queue[n++]=q}
    }
   }
   if(area&&area!==n)closed=false;
   // Only now is membership known. A diagonal of the same region is
   // internal. Count each distinct outside cell once for the entire region.
   for(let j=0;closed&&j<n;j++){
    for(let d=0;d<4;d++){
     const q=queue[j]+corners[d],other=grid[q];
     if(other<0){closed=false;break}
     if(other!==bit||state[q]===1)continue;
     if(!allowCorner||(corner!==-1&&corner!==q)){closed=false;break}
     corner=q;
    }
   }
   const start=points.length;
   for(let j=0;j<n;j++){
    state[queue[j]]=2;
    if(closed)points.push(raw(queue[j]));
   }
   if(!closed)continue;
   regions.push({bit,start,end:points.length,corner:corner<0?-1:raw(corner)});
   totals[bit][corner<0?'full':'corner']++;
   totals[bit].cells+=n;
  }
  return result;
 }

 const ink=['#ffae38','#fb65d2'];
 function paint(field,result,layer=null){
  const {points,regions,width,scale}=result,{ctx,u}=field;
  if(!regions.length||u<=0)return;
  const w=layer===null?u:u/2,dx=layer===1?w:0;
  const large=w>=6,pen=Math.min(3,Math.max(1,w/7));
  ctx.save();ctx.lineWidth=pen;
  function draw(tile,x,y,cutX,cutY){
   const left=tile.x+x*u+dx,top=tile.y+y*u;
   if(left+w<=0||top+u<=0||left>=tile.W||top>=tile.H)return;
   if(!large){
    ctx.fillRect(left,top,w,u);return;
   }
   ctx.globalAlpha=.35;ctx.fillRect(left,top,w,u);
   ctx.globalAlpha=1;
   const pad=pen/2+Math.min(1,w/10);
   ctx.strokeRect(left+pad,top+pad,w-2*pad,u-2*pad);
   if(!cutX||w<10)return;
   const cx=left+(cutX>0?w:0),cy=top+(cutY>0?u:0);
   ctx.beginPath();ctx.moveTo(cx,cy);
   ctx.lineTo(cx-cutX*w*.38,cy);ctx.lineTo(cx,cy-cutY*u*.38);
   ctx.closePath();ctx.fillStyle='white';ctx.fill();ctx.fillStyle=ctx.strokeStyle;
  }
  for(const region of regions){
   ctx.fillStyle=ctx.strokeStyle=ink[region.bit];
   const cx=region.corner%width/scale,cy=Math.floor(region.corner/width);
   for(let j=region.start;j<region.end;j++){
    const p=points[j],x=p%width/scale,y=Math.floor(p/width);
    const cut=region.corner>=0&&Math.abs(cx-x)===1&&Math.abs(cy-y)===1;
    if(!field.noBase)draw(field,x,y,cut?cx-x:0,cut?cy-y:0);
    // Project the original result into every visible phase. Adjacent
    // pixels of different phase tiles never become neighbours in scan().
    if(field.corners)for(const tiles of field.groups){
     const {nx,ny}=tiles[0];
     draw(tiles[x%nx+nx*(y%ny)],Math.floor(x/nx),Math.floor(y/ny),0,0);
    }
   }
  }
  ctx.restore();
 }

 function mount(root,plane,schedule){
  const byId=id=>root.getElementById('sp-'+id);
  const bar=byId('surround'),buttons=[byId('zero-in-one'),byId('one-in-zero')];
  const corner=byId('allow-corner'),size=byId('area-size'),output=byId('area-result');
  bar.addEventListener('keydown',e=>{if(e.key===' '&&e.target.tagName==='BUTTON')e.stopPropagation()});
  const cache=new Map(),names=['Исх','A','B','A+B','XOR'];
  let mask=0,allow=true,area=0,geometry=null,stamp='';
  function sync(save){
   cache.clear();
   buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(!!(mask&(1<<i)))));
   corner.setAttribute('aria-pressed',String(allow));
   corner.textContent=allow?'≤1 угол':'Без прорех';
   output.hidden=!mask;
   if(!mask)output.textContent='';
   if(save){
    const url=new URL(location.href);
    for(const [key,value] of [['enclosed',['','0','1','both'][mask]],['corner',allow?'':'0'],['area',area]]){
     if(value)url.searchParams.set(key,value);
     else url.searchParams.delete(key);
    }
    history.replaceState(history.state,'',url);
    schedule();
   }
  }
  function load(params){
   mask=Math.max(0,['','0','1','both'].indexOf(params.get('enclosed')));
   allow=params.get('corner')!=='0';
   const value=Number(params.get('area'));
   area=Number.isInteger(value)&&value>0&&value<=524288?value:0;
   size.value=area||'';sync(false);
  }
  buttons.forEach((button,i)=>button.onclick=()=>{mask^=1<<i;sync(true)});
  corner.onclick=()=>{allow=!allow;sync(true)};
  size.oninput=()=>{
   if(!size.validity.valid)return;
   area=Number(size.value);sync(true);
  };
  size.onchange=()=>{size.value=area||''};
  function render(fields,slots,key,split,exporting=false){
   if(!mask)return;
   // A frame change never moves the source rows.
   if(geometry!==slots){
    cache.clear();geometry=slots;
   }else if(stamp!==key){
    for(const id of cache.keys())if(id!==0)cache.delete(id);
   }
   stamp=key;
   const shown=new Map();
   function apply(field,i,layer){
    if(!cache.has(i))cache.set(i,scan(plane(i),mask,allow,area));
    const result=cache.get(i);
    paint(field,result,layer);
    shown.set(i,result.totals);
   }
   fields.forEach((field,i)=>{
    if(field.section.hidden)return;
    if(i===3&&split){apply(field,1,0);apply(field,2,1)}
    else apply(field,i);
   });
   if(exporting)return;
   const lines=[];
   for(let bit=0;bit<2;bit++)if(mask&(1<<bit)){
    const items=[];
    for(const [id,totals] of shown){
     const {full,corner,cells}=totals[bit];
     items.push(names[id]+' '+(full+corner)+(shown.size===1?' обл. · '+cells+' кл. · без прорех '+full+' · с углом '+corner:''));
    }
    lines.push(bit+' в '+(1-bit)+'  —  '+items.join(' · '));
   }
   const text=lines.join('\n');
   if(output.textContent!==text)output.textContent=text;
  }
  return {load,render,sourceChanged:()=>cache.delete(0),hide:hidden=>{bar.hidden=hidden}};
 }
 return {scan,mount};
})();
