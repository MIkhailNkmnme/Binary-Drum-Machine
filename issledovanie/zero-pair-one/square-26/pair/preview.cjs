'use strict';
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const runtime=process.env.VIDEO_RUNTIME || path.join(process.env.LOCALAPPDATA,'Zerkalius/video-runtime-20261207');
const {createCanvas,ImageData}=require(require.resolve('@napi-rs/canvas',{paths:[runtime]}));
const data=zlib.gunzipSync(fs.readFileSync(path.join(__dirname,'all.bin')));
const model=require('./spin.js')(data,require('./colors.json'),require('../geometry.js')());
const save=(file,c)=>fs.writeFileSync(path.join(__dirname,file+'.png'),c.toBuffer('image/png'));
const names=['По кадру','По паре','Без поворота пар'];
const modes=['one','pair','fixed'];
function picture(board,n){
  const c=createCanvas(n,n),p=Uint32Array.from(board,k=>model.palette[k]);
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(p.buffer),n,n),0,0);
  return c;
}
const steps=[4,8,136],w=444,h=w+44;
const sheet=createCanvas(3*w+80,3*h+80);
const ctx=sheet.getContext('2d');
ctx.fillStyle='#06151d';ctx.fillRect(0,0,sheet.width,sheet.height);
ctx.textAlign='center';
for(let j=0;j<3;j++){
  const player=model.player(modes[j],892,'over');
  const x=20+(w+20)*j;
  for(let row=0;row<3;row++){
    const t=steps[row],y=20+(h+20)*row;
    const frame=picture(player.seek(t),892);
    if(row===2)save(modes[j]+'-136',frame);
    ctx.fillStyle='#0b2b39';ctx.fillRect(x,y,w,h);
    ctx.fillStyle='#85e7d8';ctx.font='bold 21px Arial';
    ctx.fillText(names[j],x+w/2,y+30);
    ctx.drawImage(frame,x+6,y+45,w-12,w-12);
    ctx.fillStyle='#ffcd77';ctx.font='bold 24px Arial';
    ctx.fillText('0 – '+t,x+w/2,y+h/2+25);
  }
}
save('preview',sheet);
for(const t of [2,4,6,8,134,136])console.log(t,model.contact(t));

