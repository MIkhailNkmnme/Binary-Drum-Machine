// Сторона прихода за один сдвиг K−1 → K. Положение в исходной спирали
// не зависит от значений битов, увеличения, цветов или раскладки фаз.
const SpiralArrivals=(()=>{
 'use strict';
 const up=1,right=2,down=3,left=4,still=5,wrap=6;
 const labels=['','↑ сверху','→ справа','↓ снизу','← слева','• на месте','↩ стык цикла'];
 function path(positions,count,side,reflect=p=>(p%side)*side+Math.floor(p/side),sourceLength=count){
  const a=new Uint8Array(side*side),b=new Uint8Array(side*side);
  const exitA=new Uint8Array(a.length),exitB=new Uint8Array(b.length);
  function from(p,prev){
   switch(prev-p){
    case -side:return up;
    case 1:return right;
    case side:return down;
    case -1:return left;
    default:throw Error('Несмежные клетки внутри витка');
   }
  }
  // With overwrites, only the last count visits are present. At the
  // seam a bit enters from the stream and another leaves the field.
  const cut=sourceLength>count?sourceLength%count:-1;
  const last=cut<0?-1:(cut+count-1)%count;
  for(let s=0;s<count;s++){
   const p=positions[s],q=reflect(p);
   // A traverses its path backwards. B advances along the selected reflection.
   const start=s===0||s===cut,end=s+1===count||s===last;
   a[p]=sourceLength===1?still:end?wrap:from(p,positions[s+1]);
   b[q]=sourceLength===1?still:start?wrap:from(q,reflect(positions[s-1]));
   exitA[p]=sourceLength===1?still:start?wrap:from(p,positions[s-1]);
   exitB[q]=sourceLength===1?still:end?wrap:from(q,reflect(positions[s+1]));
  }
  function code(p,i,motion,step){
   // Кадр 0 — исходная раскладка, в том числе при возврате по циклу.
   if(step===0)return 0;
   if(i===1)return b[p];
   return a[p]&&motion!=='both'?still:a[p];
  }
  function departure(p,i,motion,step){
   if(step===0)return 0;
   if(i===1)return exitB[p];
   return exitA[p]&&motion!=='both'?still:exitA[p];
  }
  const relative=p=>{const c=(side-1)/2;return '('+(p%side-c)+', '+(Math.floor(p/side)-c)+')'};
  function describe(p,i,motion,step,flow=false){
   const v=code(p,i,motion,step);
   if(!v||v===still)return labels[v];
   const prev=i===0?positions[0]:reflect(positions[count-1]);
   const pos=i===0?p:reflect(p);
   const enters=cut>=0&&pos===positions[i===0?last:cut];
   const leaves=cut>=0&&pos===positions[i===0?cut:last];
   if(!flow)return enters?'↩ из потока':v===wrap?labels[v]+' '+relative(prev):labels[v];
   const out=departure(p,i,motion,step);
   const next=i===0?positions[count-1]:reflect(positions[0]);
   const start=enters?'из потока':v===wrap?'↩ из '+relative(prev):labels[v].slice(2);
   const end=leaves?'в поток':out===wrap?'↩ в '+relative(next):['','вверх','вправо','вниз','влево'][out];
   return start+' → '+end;
  }
  return {code,departure,describe};
 }
 // A single translucent stroke joins the two sides of a cell. Draw
 // the number last so the arrow cannot obscure the value of the bit.
 const dx=[0,0,1,0,-1],dy=[0,-1,0,1,0];
 const sprites=new Map();
 let arrows,bases,lines;
 function setColors(nextArrows,nextBases,nextLines){
  arrows=nextArrows;bases=nextBases;lines=nextLines;
  sprites.clear();
 }
 function overlay(ctx,x,y,w,i,entry,exit){
  if(!entry||!exit||entry===still||w<6)return;
  const size=Math.min(128,Math.ceil(w)),key=size*128+i*64+entry*8+exit;
  let tile=sprites.get(key);
  if(!tile){
   tile=document.createElement('canvas');
   tile.width=tile.height=size;
   const g=tile.getContext('2d');
   g.translate(size/2,size/2);g.scale(size,size);
   g.lineCap='round';g.lineJoin='round';
   g.beginPath();
   if(entry===wrap)g.moveTo(0,0);
   else{g.moveTo(.44*dx[entry],.44*dy[entry]);g.lineTo(0,0)}
   if(exit!==wrap){
    const a=dx[exit],b=dy[exit];
    g.lineTo(.43*a,.43*b);
    g.moveTo(.22*a-.19*b,.22*b+.19*a);
    g.lineTo(.43*a,.43*b);g.lineTo(.22*a+.19*b,.22*b-.19*a);
   }
   g.lineWidth=.15;g.strokeStyle='#04111c';g.stroke();
   g.lineWidth=.083;g.strokeStyle=lines[i];g.stroke();
   if(w>=9){
    // Keep the line faint behind the numeral, even over a dark source row.
    g.globalCompositeOperation='destination-out';
    g.fillStyle='#000d';g.fillRect(-.148,-.195,.296,.39);
    g.globalCompositeOperation='source-over';
   }
   if(entry===wrap||exit===wrap){
    g.font='bold 0.43px system-ui';g.textBaseline='middle';g.textAlign='center';
    g.lineWidth=.055;g.strokeStyle='#04111c';g.strokeText('↩',-.28,-.28,.4);
    g.fillStyle=lines[i];g.fillText('↩',-.28,-.28,.4);
   }
   if(sprites.size>=384)sprites.clear();
   sprites.set(key,tile);
  }
  const alpha=ctx.globalAlpha;
  ctx.globalAlpha=alpha*.67;
  ctx.drawImage(tile,x,y,w,w);
  ctx.globalAlpha=alpha;
 }
 // Draw the direction independently of the current font and bit palette.
 function paint(ctx,x,y,w,i,v){
  if(!v||w<=0)return;
  ctx.fillStyle=bases[i];ctx.fillRect(x,y,w,w);
  ctx.fillStyle=arrows[i];
  const cx=x+w/2,cy=y+w/2;
  if(v===still){
   ctx.beginPath();ctx.arc(cx,cy,Math.max(.65,w*.145),0,Math.PI*2);ctx.fill();return;
  }
  if(v===wrap){
   if(w>=7)ctx.fillText('↩',cx,cy,w);
   else{ctx.fillRect(x+.15*w,y+.25*w,w*.7,w*.5);ctx.fillStyle=bases[i];ctx.fillRect(x+.35*w,y+.35*w,w*.3,w*.3)}
   return;
  }
  const dx=v===right?1:v===left?-1:0,dy=v===down?1:v===up?-1:0;
  const h=w*(w<7 ? .47 : .39),shaft=Math.max(.48,w*.085),tip=h*.8;
  ctx.beginPath();
  ctx.moveTo(cx+dx*h,cy+dy*h);
  ctx.lineTo(cx-dy*tip,cy+dx*tip);
  if(w>=5){
   ctx.lineTo(cx-dy*shaft,cy+dx*shaft);
   ctx.lineTo(cx-dx*h-dy*shaft,cy-dy*h+dx*shaft);
   ctx.lineTo(cx-dx*h+dy*shaft,cy-dy*h-dx*shaft);
   ctx.lineTo(cx+dy*shaft,cy-dx*shaft);
  }
  ctx.lineTo(cx+dy*tip,cy-dx*tip);
  ctx.closePath();ctx.fill();
 }
 return {path,paint,overlay,setColors};
})();
if(typeof module!=='undefined')module.exports=SpiralArrivals;
