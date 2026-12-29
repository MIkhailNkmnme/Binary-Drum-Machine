// Сторона прихода за один сдвиг K−1 → K. Положение в исходной спирали
// не зависит от значений битов, увеличения, цветов или раскладки фаз.
const SpiralArrivals=(()=>{
 'use strict';
 const up=1,right=2,down=3,left=4,still=5,wrap=6;
 const labels=['','↑ сверху','→ справа','↓ снизу','← слева','• на месте','↩ стык цикла'];
 function path(positions,count,side){
  const a=new Uint8Array(side*side),b=new Uint8Array(side*side);
  const reflect=p=>(p%side)*side+Math.floor(p/side);
  function from(p,prev){
   switch(prev-p){
    case -side:return up;
    case 1:return right;
    case side:return down;
    case -1:return left;
    default:throw Error('Несмежные клетки внутри витка');
   }
  }
  for(let s=0;s<count;s++){
   const p=positions[s],q=reflect(p);
   // A traverses its path backwards. B advances along the transpose.
   a[p]=count===1?still:s+1===count?wrap:from(p,positions[s+1]);
   b[q]=count===1?still:s===0?wrap:from(q,reflect(positions[s-1]));
  }
  function code(p,i,motion,step){
   // Кадр 0 — исходная раскладка, в том числе при возврате по циклу.
   if(step===0)return 0;
   if(i===1)return b[p];
   return a[p]&&motion!=='both'?still:a[p];
  }
  function describe(p,i,motion,step){
   const v=code(p,i,motion,step);
   if(v!==wrap)return labels[v];
   const prev=i===0?positions[0]:reflect(positions[count-1]),c=(side-1)/2;
   return labels[v]+' ('+(prev%side-c)+', '+(Math.floor(prev/side)-c)+')';
  }
  return {code,describe};
 }
 // Draw the direction independently of the current font and bit palette.
 function paint(ctx,x,y,w,i,v){
  if(!v||w<=0)return;
  ctx.fillStyle=i?'#381f31':'#0e2b3b';ctx.fillRect(x,y,w,w);
  ctx.fillStyle=i?'#ff94bd':'#6cdaff';
  const cx=x+w/2,cy=y+w/2;
  if(v===still){
   ctx.beginPath();ctx.arc(cx,cy,Math.max(.65,w*.145),0,Math.PI*2);ctx.fill();return;
  }
  if(v===wrap){
   if(w>=7)ctx.fillText('↩',cx,cy,w);
   else{ctx.fillRect(x+.15*w,y+.25*w,w*.7,w*.5);ctx.fillStyle=i?'#381f31':'#0e2b3b';ctx.fillRect(x+.35*w,y+.35*w,w*.3,w*.3)}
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
 return {path,paint};
})();
if(typeof module!=='undefined')module.exports=SpiralArrivals;
