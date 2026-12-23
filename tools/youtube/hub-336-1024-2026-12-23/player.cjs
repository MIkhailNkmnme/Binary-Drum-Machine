'use strict';
const path=require('node:path'),fs=require('node:fs');
const {createCanvas,GlobalFonts}=require('@napi-rs/canvas');
const fonts=path.resolve(__dirname,'../../../_fonts');
for (const font of ['ZerkSerp','IBMPlexMono-Bold']) {
  if(!GlobalFonts.registerFromPath(path.join(fonts,font+'.ttf'),font))throw Error(font);
}
const dst=path.join(process.argv[2],'labels');
fs.mkdirSync(dst,{recursive:true});
const canvas=createCanvas(960,176), ctx=canvas.getContext('2d');
const poly=(points,fill,stroke)=>{
  ctx.beginPath();
  points.forEach(([x,y],j)=>j?ctx.lineTo(x,y):ctx.moveTo(x,y));
  ctx.closePath();
  if(fill){ctx.fillStyle=fill;ctx.fill()}
  if(stroke){ctx.lineWidth=2;ctx.strokeStyle=stroke;ctx.stroke()}
};
const text=(str,x,y,color,font)=>{
  ctx.font=font;ctx.textAlign='center';ctx.fillStyle=color;ctx.fillText(str,x,y);
};
for(let n=0;n<=1024;n++){
  ctx.clearRect(0,0,960,176);
  const x=80+800*n/1024;
  poly([[22,74],[938,74],[856,156],[104,156]],'rgba(4,13,19,.94)');
  poly([[30,78],[478,78],[478,152],[104,152]],'rgba(24,112,80,.56)');
  poly([[482,78],[930,78],[856,152],[482,152]],'rgba(93,57,142,.62)');
  text('Зеркалиус',264,128,'#b2ffdf','36px ZerkSerp');
  text('1001100.online',699,130,'#e5d6ff','36px ZerkSerp');
  poly([[432,114],[480,66],[528,114],[480,162]],'#0a111a','#cac9eb');
  poly([[444,114],[480,78],[516,114],[480,150]],'#362356','#9477b4');
  if(n!==1024){
    ctx.fillStyle='#f4eaff';
    for(const b of [466,486])ctx.fillRect(b,98,8,32);
  }else poly([[472,96],[498,114],[472,132]],'#faf2ff');
  ctx.fillStyle='#081017';ctx.fillRect(78,60,804,9);
  ctx.fillStyle='#aa8acf';ctx.fillRect(80,63,800,3);
  ctx.fillStyle='#79ffcd';ctx.fillRect(80,63,x-80,3);
  poly([[x-68,7],[x+68,7],[x+68,47],[x+58,57],[x-58,57],[x-68,47]],'#060d16');
  text(String(n).replace(/^1(\d{3})$/,'1 $1'),x,44,'white','bold 34px "IBMPlexMono-Bold"');
  poly([[x-11,55],[x+11,55],[x,67]],'#fff');
  ctx.fillStyle='white';ctx.fillRect(x-1,63,2,13);
  fs.writeFileSync(path.join(dst,String(n).padStart(4,'0')+'.png'),canvas.toBuffer('image/png'));
}
