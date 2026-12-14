// The same paths are used by the print generator and by both browser views.
(function(root){
"use strict";
const paths={
  "З":"M0 1L1 0H5L6 1V3L4 5H2M4 5L6 7V9L5 10H1L0 9",
  "е":"M0 7H6V5L5 4H1L0 5V9L1 10H6",
  "р":"M0 13V4H5L6 5V9L5 10H0",
  "к":"M0 4V10M6 4L0 7.4M2.5 6L6 10",
  "а":"M0 4H5L6 5V10H1L0 9V8L1 7H6",
  "л":"M0 10L2 4H6V10",
  "и":"M0 4V10L6 4V10",
  "у":"M0 4V8L1 9H6M6 4V12L5 13H1",
  "с":"M6 4H1L0 5V9L1 10H6",
  1:"M1 2L3 0V10M0 10H6",0:"M0 2L2 0H4L6 2V8L4 10H2L0 8ZM1 9L5 1",
  ".":"M3 9.6V10",o:"M0 5L1 4H5L6 5V9L5 10H1L0 9Z",
  n:"M0 10V4H5L6 5V10",l:"M2 0V9L3 10H5",i:"M3 4V10M3 1V1.4"
};
paths.e=paths["е"];
const fonts=["Чертёжный","Наклонный","Гротеск","С засечками","Без подписи"];
const colors=["auto","#ffffff","#111725","#ffcd72","#7debe6"];
const weights=[.85,1.35,1.82];
const defaults={font:0,color:"auto",weight:1};
function draw(ctx,bright,options=defaults,preview=false,Path=root.Path2D){
  const {width:w,height:h}=ctx.canvas;
  const {font,color,weight}=options;
  if(font===4)return;
  ctx.save();
  ctx.globalAlpha=preview ? .94:.68;
  ctx.fillStyle=ctx.strokeStyle=color==="auto"?(bright?"#102636":"#edfff9"):color;
  ctx.lineJoin=ctx.lineCap="round";
  function line(text,y,unit){
    ctx.save();
    ctx.translate(w/2,y);
    if(font<2){
      ctx.scale(unit,unit);
      if(font===1)ctx.transform(1,0,-.23,1,0,0);
      ctx.lineWidth=weights[weight];
      ctx.translate(-((text.length-1)*10+6)/2,-5);
      for(const c of text){ctx.stroke(new Path(paths[c]));ctx.translate(10,0)}
    }else{
      ctx.font=[400,700,900][weight]+" "+unit*14+"px "+(font===2?"Arial, sans-serif":"Georgia, serif");
      ctx.textAlign="center";ctx.textBaseline="middle";
      ctx.fillText(text,0,0,w*.84);
      if(weight===2){ctx.lineWidth=unit*.52;ctx.strokeText(text,0,0,w*.84)}
    }
    ctx.restore();
  }
  line("Зеркалиус",h*(preview ? .23:.077),w/158);
  line("1001100.online",h*(preview ? .77:.923),w/182);
  ctx.restore();
}
const api={draw,defaults,fonts,colors,weights};
if(typeof module==="object")module.exports=api;
else root.XorMark=api;
})(globalThis);
