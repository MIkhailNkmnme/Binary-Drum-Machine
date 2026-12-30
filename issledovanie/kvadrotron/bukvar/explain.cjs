// Букварь Битполя. Самостоятельный финал, 30 с, 60 кадров/с.
// node explain.cjs OUT SCALE [номера кадров для просмотра]
'use strict';
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {squarePath}=require('../spiral-sources.js');
const out=process.argv[2],scale=Number(process.argv[3]),phone=scale===1;
const W=phone?1080:1920,H=phone?1920:1080;
const canvas=createCanvas(W*scale,H*scale),g=canvas.getContext('2d');
const map=fs.readFileSync(path.join(out,phone?'mobile.bin':'map.bin'));
const n=131769,side=363,cap=side*side,seq=map.subarray(0,n);
const data=(k,j)=>map.readInt32LE(n+(14*k+j)*4);
const bg='#0b1721',white='#e6f4ff',muted='#99b4c7',blue='#62d4ff',pink='#ff8fb6',gold='#ffdc79',purple='#cbb1ff',ink='#08131c',grid='#2a4759';
const clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>clamp(x)**2*(3-2*clamp(x)),mix=(a,b,t)=>a+(b-a)*t;
const pathA=Array.from(squarePath(5)),pathB=pathA.map(k=>k%5*5+Math.floor(k/5));
const A=pathA.map((_,k)=>seq[pathA.indexOf(k)]),B=pathB.map((_,k)=>seq[pathB.indexOf(k)]);
const pairs=A.map((a,k)=>2*a+B[k]),xor=A.map((a,k)=>a^B[k]);
const examples=[1,2,6,0];assert.deepEqual(examples.map(i=>pairs[i]),[2,1,0,3]);
const labels=['A','B','A+B','XOR'],tints=[blue,pink,white,purple];
function text(s,x,y,size,col=white,bold=true,mono=false,align='center'){
 g.font=(bold?'bold ':'')+size+'px "DejaVu Sans'+(mono?' Mono':'')+'"';
 g.fillStyle=col;g.textAlign=align;g.textBaseline='middle';g.fillText(String(s),x,y);
}
function line(x1,y1,x2,y2,col,w=2){
 g.beginPath();g.moveTo(x1,y1);g.lineTo(x2,y2);g.strokeStyle=col;g.lineWidth=w;g.stroke();
}
function border(x,y,w,h,col,l=2){
 g.strokeStyle=col;g.lineWidth=l;g.strokeRect(x,y,w,h);
}
function box(x,y,w,h,col){g.fillStyle=col;g.fillRect(x,y,w,h)}
function dot(x,y,r,col){g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=col;g.fill()}
function title(s,sub){
 text(s,W/2,phone?97:62,phone?55:52);
 text(sub,W/2,phone?185:127,phone?34:31,muted,false);
}
function coord([x,y,u],k){return [x+(k%5-2)*u,y+(Math.floor(k/5)-2)*u]}
function digit(x,y,u,v,col,highlight=false){
 const d=u-4;
 box(x-d/2,y-d/2,d,d,v===1?col:'#152b3b');
 if(v!==null)text(v,x,y+1,Math.round(u*.57),v===1?ink:col,true,true);
 if(highlight)border(x-u/2+1,y-u/2+1,u-2,u-2,gold,5);
}
function board(pos,id,shown=25,current=-1){
 const [x,y,u]=pos,col=tints[id],walk=id===0?pathA:pathB;
 for(let k=0;k<25;k++){
  const [cx,cy]=coord(pos,k);
  if(id<2&&walk.indexOf(k)>=shown){
   border(cx-u/2+2,cy-u/2+2,u-4,u-4,grid,1.5);continue;
  }
  if(id===2){
   const v=pairs[k];
   if(v===0||v===3){
    border(cx-u/2+2,cy-u/2+2,u-4,u-4,current===k?gold:grid,current===k?5:1);
   }else{
    box(cx-u/2+2,cy-u/2+2,u-4,u-4,v===2?blue:pink);
    text(v===2?1:0,cx,cy+1,Math.round(u*.57),ink,true,true);
    if(current===k)border(cx-u/2+1,cy-u/2+1,u-2,u-2,gold,5);
   }
  }else digit(cx,cy,u,[A,B,null,xor][id][k],col,k===current);
 }
}
function source(t){
 const slide=smooth((t-3)/1.1),cx=mix(W*.5,phone?244:500,slide),cy=mix(phone?950:539,phone?880:526,slide);
 const u=mix(phone?77:76,phone?40:68,slide);
 const v=Math.max(0,(t-4.2)/.3),idx=Math.min(24,Math.floor(v)),f=v-idx,show=t>=4.2;
 const count=show?Math.min(25,idx+Number(f>=.74)):0;
 const t0=show&&v<25;
 const pts=[];
 if(t<3.7)title('Исходная последовательность','Читаем строки слева направо, сверху вниз');
 else title('Один поток, две спирали','Начинаем в центре каждого квадрата');
 for(let row=0,j=0;row<7;row++){
  const y=cy+(row-3)*u;
  const x=cx-(row%2?row:0)*u;
  for(let col=0;col<=row;col++,j++){
   const px=x+col*u;
   pts.push([px,y]);
   const active=t0&&j===idx;
   const dim=j>=25||(!show&&t<3&&j>Math.floor(11*t));
   const bit=seq[j];
   box(px-u/2+2,y-u/2+2,u-4,u-4,active?gold:dim?'#11202c':j<count?'#1d3a48':'#223746');
   text(bit,px,y,Math.floor(u*.65),active?ink:dim?'#395264':j<count?blue:white,true,true);
  }
 }
 if(t<3.7){
  text('0   01   010   0101   01010   010101   0101…',W/2,cy+4.6*u,phone?36:35,gold,true,true);
  text('Первые 25 бит из 131 769',W/2,cy+5.7*u,phone?36:29,muted,false);
 }
 if(slide<=0)return;
 g.save();g.globalAlpha=slide;
 const panels=phone?[[765,612,88],[765,1325,88]]:[[1332,374,62],[1332,809,62]];
 for(let id=0;id<2;id++){
  const pos=panels[id],walk=id?pathB:pathA,col=tints[id];
  const [x,y,p]=pos;
  text(id?'B   ↺':'A   ↻',x,y-p*2.5-(phone?50:32),phone?48:36,col);
  if(phone)text(id?'влево, затем вниз':'вверх, затем вправо',x,y+p*2.5+47,33,col,false);
  else{
   text(id?'Влево':'Вверх',x+234,y-23,30,col,true,false,'left');
   text(id?'затем вниз':'затем вправо',x+234,y+24,28,muted,false,false,'left');
  }
  board(pos,id,count,t0&&f>=.74?walk[idx]:-1);
  if(t0){
   const [sx,sy]=pts[idx],[ex,ey]=coord(pos,walk[idx]);
   const m=smooth((f-.08)/.65),px=mix(sx,ex,m),py=mix(sy,ey,m);
   g.save();g.globalAlpha=.55;g.setLineDash([7,10]);line(sx,sy,ex,ey,col,2.5);g.restore();
   if(f<.74){
    dot(px,py,p*.46,col);text(seq[idx],px,py,Math.round(p*.53),ink,true,true);
   }
  }
 }
 text('Бит '+Math.min(25,idx+1)+' из 25',cx,cy+4.8*u,phone?38:36,gold);
 if(!phone)text('Один и тот же бит идёт в A и B',cx,cy+5.65*u,26,muted,false);
 else text('Один и тот же бит идёт в A и B',W/2,1745,40,muted,false);
 g.restore();
}
function combine(t){
 const pos=phone?[[273,508,76],[807,508,76],[273,1430,76],[807,1430,76]]:
  [[350,348,61],[350,777,61],[1570,348,61],[1570,777,61]];
 const index=Math.min(3,Math.floor((t-12)/2)),k=examples[index];
 title('Сравниваем A и B','Жёлтая рамка отмечает одну и ту же клетку');
 for(let id=0;id<4;id++){
  const [x,y,u]=pos[id];
  text(labels[id],x,y-u*2.5-(phone?49:30),phone?47:34,tints[id]);
  board(pos[id],id,25,k);
 }
 const tx=W/2,ty=phone?801:339,dx=phone?204:184,dy=phone?74:81;
 const lineY=ty+dy*(index+1);
 if(!phone)for(let id=0;id<4;id++){
  const [x,y,u]=pos[id],sign=id<2?-1:1;
  line(x-sign*(u*2.5+14),y,tx+sign*(dx*2+10),lineY,'#6c6245',2);
 }
 box(tx-dx*2,lineY-dy*.46,dx*4,dy*.92,'#363629');
 for(let id=0;id<4;id++)text(labels[id],tx+dx*(id-1.5),ty,phone?36:32,tints[id]);
 for(let i=0;i<4;i++){
  const j=examples[i],p=pairs[j],y=ty+dy*(i+1);
  const values=[A[j],B[j],p===1?0:p===2?1:'пусто',xor[j]];
  for(let id=0;id<4;id++){
   const c=id===2?(p===2?blue:p===1?pink:muted):tints[id];
   g.globalAlpha=i===index?1:.52;
   text(values[id],tx+dx*(id-1.5),y,phone?42:37,c);g.globalAlpha=1;
  }
 }
 const equal=A[k]===B[k];
 text(equal?'Биты совпали':'Биты различаются',tx,phone?1724:824,phone?43:37,gold);
 text(equal?'A+B пусто, XOR равен 0':'A+B берёт бит A, XOR равен 1',tx,phone?1781:887,phone?37:31,white,false);
}
const rgba=hex=>parseInt('ff'+hex.slice(5,7)+hex.slice(3,5)+hex.slice(1,3),16);
const colors=[bg,'#2b2a2a',blue,'#212020',pink,'#1d1d1d',purple].map(rgba);
const art=[];
function makeArt(){
 const w=W*scale,h=H*scale;
 const dataCanvas=createCanvas(w,h),c=dataCanvas.getContext('2d');
 const image=c.createImageData(w,h),pixels=new Uint32Array(image.data.buffer);
 const paths=[[],[],[],[]];
 for(let k=0;k<cap;k++){
  const a=seq[data(k,0)],b=seq[data(k,1)];
  paths[0].push(1+a);paths[1].push(3+b);
  paths[2].push(a===b?0:a?2:4);paths[3].push(5+(a^b));
 }
 for(let layer=-1;layer<3;layer++){
  if(layer<1)pixels.fill(colors[0]);
  for(let i=0;i<4;i++)for(let k=0;k<cap;k++){
   const x=(i%2)*w/2+Math.floor((w/2-side*scale)/2)+k%side*scale;
   const y=Math.floor(i/2)*h/2+Math.floor((h/2-side*scale)/2)+Math.floor(k/side)*scale;
   const p=layer<0?y*w+x:data(k,2+3*i+layer),val=colors[paths[i][k]];
   pixels[p]=val;
   if(scale===2)pixels[p+1]=pixels[p+w]=pixels[p+w+1]=val;
  }
  const picture=createCanvas(w,h);picture.getContext('2d').putImageData(image,0,0);
  art.push(picture);
 }
}
function phases(t){
 if(!art.length)makeArt();
 const stage=t<21.7?0:t<23?1:t<24.3?2:3;
 const z1=smooth((t-25.8)/1.25),z2=smooth((t-28)/1.32);
 const width=phone?946:1424,r=width/W;
 const y0=phone?1030:573;
 const u=phone?96:96;
 const cx=W/2-1.5*u,cy=H/2-1.5*u;
 const focus=phone?918:733;
 const zoom=mix(r,focus/u,z1)*(1+3*z2);
 const x=W/2-zoom*mix(W/2,cx,z1),y=y0-zoom*mix(H/2,cy,z1);
 const name=['Полный квадрат 363 × 363','16 фаз','16 и 512 фаз','16, 512 и 1024 фазы'][stage];
 const hint=['Берём первые 131 769 бит. Центр сохраняется.','В каждой фазе берём каждую 4-ю строку и колонку','Шаг по строкам 32, по колонкам 16','Шаг по строкам и колонкам 32'][stage];
 const layer=art[stage];
 g.save();g.beginPath();
 const clipWidth=mix(width,focus,z1),clipHeight=mix(r*H,focus,z1);
 g.rect(W/2-clipWidth/2,y0-clipHeight/2,clipWidth,clipHeight);g.clip();
 g.imageSmoothingEnabled=false;g.drawImage(layer,x,y,W*zoom,H*zoom);g.restore();
 if(t>25.12){
  const selection=t<27.4?u:u/4;
  const px=x+cx*zoom,py=y+cy*zoom,d=selection*zoom;
  border(px-d/2,py-d/2,d,d,ink,8);
  border(px-d/2,py-d/2,d,d,gold,4);
 }
 if(t<25.8){
  title(name,hint);
  if(!stage){
   for(let j=0;j<4;j++){
    const cx=W/2+(j%2?1:-1)*width/4,cy=y0+(j>1?1:-1)*H*r/4;
    text(labels[j],cx,cy-(363*r/2)-28,phone?40:26,tints[j]);
   }
  }
 }else title(t<27.4?'Одна из 16 фаз A':'Квадрат внутри квадрата',t<27.4?'Увеличиваем выделенный участок':'Ещё в 4 раза крупнее');
}
async function main(){
 const mark=await loadImage(path.join(__dirname,'mark.png'));
 const stills=process.argv.slice(4).map(Number);
 g.scale(scale,scale);
 for(const i of stills.length?stills:Array.from({length:1800},(_,i)=>i)){
  const t=i/60;
  box(0,0,W,H,bg);
  if(t<12)source(t);else if(t<20)combine(t);else phases(t);
  box(W/2-240,H-71,480,54,'#07131de0');
  g.drawImage(mark,W/2-240,H-71,480,54);
  if(stills.length){
   const preview=createCanvas(phone?405:960,phone?720:540);
   preview.getContext('2d').drawImage(canvas,0,0,preview.width,preview.height);
   fs.writeFileSync(path.join(out,'ex-'+scale+'-'+i+'.png'),preview.toBuffer('image/png'));
  }else{
   const buffer=canvas.data();
   for(let k=0;k<buffer.length;)k+=fs.writeSync(1,buffer,k,buffer.length-k);
  }
 }
}
main().catch(err=>{console.error(err);process.exitCode=1});
