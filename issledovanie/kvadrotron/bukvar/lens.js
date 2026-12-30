'use strict';
// Aim points are on a 10 × 5 arrangement per quadrant, measured from the centre.
function targets(scale,mobile=false){
 const p=scale===2?192:100;
 return [[-4.5,-1.5],[8.5,-2.5],[2.5,2.5],[-5.5,3.5],[-7.5,-3.5],[2.5,-2.5],[5.5,1.5],[-2.5,2.5]].map(([x,y])=>mobile?[540+Math.sign(x)*Math.abs(y)*96,960+Math.sign(y)*Math.abs(x)*96]:[1920+x*p,1080+y*p]);
}
function drawLens(ctx,field,aim,scale){
 const [x,y]=aim,cx=ctx.canvas.width/2,cy=ctx.canvas.height/2,r=ctx.canvas.width===1080?336:160*scale,s=r/2;
 // Sample before drawing the dashed guides, including when the visible canvas
 // itself is the source in the interactive quarter mode.
 if(ctx.canvas===field){
  const sample=drawLens.sample??=document.createElement('canvas');
  if(sample.width!==2*s)sample.width=sample.height=2*s;
  sample.getContext('2d').drawImage(field,x-s,y-s,2*s,2*s,0,0,2*s,2*s);
  field=sample;
 }
 const corners=[[0,-1],[1,0],[0,1],[-1,0]];
 function diamond(x,y,r){
  ctx.beginPath();
  for(const [dx,dy] of corners)ctx.lineTo(x+r*dx,y+r*dy);
  ctx.closePath();
 }
 function stroke(color,size){
  ctx.lineWidth=size;ctx.strokeStyle=color;ctx.stroke();
 }
 ctx.save();
 ctx.lineJoin='miter';
 ctx.setLineDash([8,10]);
 ctx.beginPath();
 for(const [dx,dy] of corners){
  ctx.moveTo(x+dx*s,y+dy*s);ctx.lineTo(cx+dx*r,cy+dy*r);
 }
 stroke('#091720bc',4);stroke('#9beaffc0',2);
 ctx.setLineDash([]);
 diamond(x,y,s);stroke('#061019',6);stroke('#c0f6ff',2);
 diamond(cx,cy,r);
 ctx.save();ctx.clip();ctx.imageSmoothingEnabled=false;
 const crop=field===drawLens.sample;
 ctx.drawImage(field,crop?0:x-s,crop?0:y-s,2*s,2*s,cx-r,cy-r,2*r,2*r);
 ctx.restore();
 stroke('#07131d',13);stroke('#96ebff',5);stroke('#173e51',1);
 ctx.restore();
}
if(typeof module!=='undefined')module.exports={drawLens,targets};
