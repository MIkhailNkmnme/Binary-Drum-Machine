// Sectors in clockwise order, starting at the top. Each ring contributes
// 2d cells per side. Turn each sector so that the outer edge is at the bottom.
const SpiralTriangles=(()=>{
 'use strict';
 function positions(side){
  const r=(side-1)/2;
  if(!Number.isInteger(r)||r<0)throw RangeError('Нужен нечётный квадрат спирали');
  const parts=Array.from({length:4},()=>new Int32Array(r*(r+1)));
  let i=0;
  for(let d=1;d<=r;d++)for(let x=d-1;x>=-d;x--){
   parts[0][i]=(r-d)*side+r+x;
   parts[1][i]=(r+x)*side+r+d;
   parts[2][i]=(r+d)*side+r-x;
   parts[3][i]=(r-x)*side+r-d;
   i++;
  }
  return parts;
 }
 // Input values are already coloured by the same pass as the square.
 // A+B may use two samples horizontally, +Δ a 2×2 tile per cell.
 function copy(from,to,map,side,sx,sy,swap){
  const r=(side-1)/2,w=2*r*sx;
  let i=0;
  for(let d=1;d<=r;d++){
   let dest=(d-1)*sy*w+(r-d)*sx;
   for(let j=0;j<2*d;j++){
    const p=map[i++];
    if(sx===1){
     const value=from[p];
     to[dest++]=swap?swap.get(value)??value:value;
    }else{
     let src=(p+(sy-1)*Math.floor(p/side)*side)*sx;
     for(let y=0;y<sy;y++,src+=side*sx){
      const a=from[src],b=from[src+1];
      to[dest+y*w]=swap?swap.get(a)??a:a;
      to[dest+y*w+1]=swap?swap.get(b)??b:b;
     }
     dest+=sx;
    }
   }
  }
 }
 function mount(panes,button,refresh){
  const labels=['Верхний','Правый','Нижний','Левый'];
  let side=0,parts,hover=null;
  function set(on){
   hover=null;
   button.setAttribute('aria-pressed',String(on));
   panes.classList.toggle('sp-triangles',on);
  }
  button.onclick=()=>{
   const on=!panes.classList.contains('sp-triangles');
   set(on);
   const url=new URL(location.href);
   if(on)url.searchParams.set('triangles','1');else url.searchParams.delete('triangles');
   history.replaceState(history.state,'',url);
   refresh(on);
  };
  function create(field){
   const row=document.createElement('div');
   row.className='sp-triangle-row';
   row.setAttribute('role','group');
   const tiles=labels.map((label,q)=>{
    const box=document.createElement('div'),canvas=document.createElement('canvas');
    box.dataset.direction='↑→↓←'[q];
    canvas.setAttribute('aria-label',label+' треугольник');
    box.title=label+' сектор · вершина обращена вверх';
    box.onmouseenter=()=>{hover={field,q};refresh()};
    box.onmouseleave=()=>{hover=null;refresh()};
    box.append(canvas);row.append(box);
    return {canvas,ctx:canvas.getContext('2d')};
   });
   field.section.append(row);
   return {row,tiles,overview:{dense:true}};
  }
  function draw(fields,width,paint){
   if(!panes.classList.contains('sp-triangles'))return;
   if(side!==width){side=width;parts=positions(side)}
   const r=(side-1)/2;
   const previews=fields.map((f,i)=>{
    if(!i||!f)return null;
    const {row,overview}=f.triangles??=create(f);
    row.hidden=!r;
    if(!r||f.dense)return null;
    // Zoomed canvases contain just a viewport. Reuse the overview renderer
    // for the complete square so that panning never cuts off a triangle.
    const length=side*side*(f.delta?4:1);
    if(overview.pixels?.length!==length)overview.pixels=new Uint32Array(length);
    else overview.pixels.fill(0);
    overview.dual=!!f.delta;
    return overview;
   });
   if(!r)return;
   if(previews.some(Boolean))paint(previews,0,0,side,side);
   fields.forEach((f,i)=>{
    if(!i||!f)return;
    const {row,tiles}=f.triangles,source=previews[i]||f;
    const sx=source.dual?2:1,sy=f.delta?2:1;
    const w=2*r*sx,h=r*sy;
    if(row.getAttribute('aria-label')!==f.title)row.setAttribute('aria-label',f.title);
    tiles.forEach((tile,q)=>{
     const {canvas,ctx}=tile;
     if(!tile.image||canvas.width!==w||canvas.height!==h){
      canvas.width=w;canvas.height=h;
      tile.image=ctx.createImageData(w,h);
      tile.pixels=new Uint32Array(tile.image.data.buffer);
     }
     copy(source.pixels,tile.pixels,parts[q],side,sx,sy,(f.sectors&(1<<q))?f.triangleSwap:null);
     ctx.putImageData(tile.image,0,0);
    });
   });
  }
  // The source square can be zoomed and panned. Shade the other three
  // sectors by whole cells so that diagonal points match the strip exactly.
  function highlight(){
   if(!hover||side<3)return;
   const {field:f,q}=hover;
   if(f.section.hidden||f.noBase||f.branches)return;
   const {ctx,u}=f,r=(side-1)/2;
   ctx.save();
   ctx.translate(f.x+r*u,f.y+r*u);
   ctx.fillStyle='rgba(5,12,21,.62)';
   for(let d=1;d<=r;d++){
    if(q!==0)ctx.fillRect(-d*u,-d*u,2*d*u,u);
    if(q!==1)ctx.fillRect(d*u,-d*u,u,2*d*u);
    if(q!==2)ctx.fillRect((1-d)*u,d*u,2*d*u,u);
    if(q!==3)ctx.fillRect(-d*u,(1-d)*u,u,2*d*u);
   }
   ctx.restore();
  }
  return {draw,set,highlight};
 }
 return {positions,copy,mount};
})();
if(typeof module!=='undefined')module.exports=SpiralTriangles;
