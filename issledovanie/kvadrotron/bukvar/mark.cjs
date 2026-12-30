// Вариант 1 берёт пиксели 16 фаз. Вариант 2 набран встречными спиралями.
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const fs=require('node:fs');
const alphabet={
 '1':['00100','01100','10100','00100','00100','00100','11111'],
 '0':['01110','10001','10001','10001','10001','10001','01110'],
 '.':['0','0','0','0','0','0','1'],
 'o':['00000','00000','01110','10001','10001','10001','01110'],
 'n':['00000','00000','11110','10001','10001','10001','10001'],
 'l':['110','010','010','010','010','010','011'],
 'i':['1','0','1','1','1','1','1'],
 'e':['00000','00000','01110','10001','11111','10000','01111']
};
const word='1001100.online',units=[...word].reduce((w,ch)=>w+alphabet[ch][0].length+1,-1);
function drawMark(ctx,field,kind){
 const mobile=field.width===1080,unit=mobile?6:12;
 const cx=field.width/2,cy=field.height/2,pitch=mobile?96:192;
 const x=cx-units*unit/2,y=field.height-(mobile?60:102);
 ctx.save();ctx.imageSmoothingEnabled=false;
 if(mobile){
  ctx.fillStyle='#0b1721ed';ctx.fillRect(x-12,y-7,units*unit+24,unit*7+14);
 }
 const sample=(i,r)=>[cx+(i<7?-1:1)*pitch*1.5-r/2,cy-pitch*1.5-r/2];
 if(kind===1){
  const stamp=createCanvas(units*unit,7*unit),g=stamp.getContext('2d');
  g.imageSmoothingEnabled=false;
  g.font='bold '+(unit*9)+'px "DejaVu Sans Mono"';g.textBaseline='middle';
  g.fillText(word,0,unit*3.6,stamp.width);
  g.globalCompositeOperation='source-in';
  const source=createCanvas(stamp.width,stamp.height),t=source.getContext('2d');
  for(let i=0;i<14;i++){
   const r=unit*7,d=stamp.width/14;
   t.drawImage(field,...sample(i,r),r,r,Math.floor(i*d),0,Math.ceil(d),r);
  }
  g.drawImage(source,0,0);ctx.drawImage(stamp,x,y);
 }else{
  const side=unit-1,stroke=[];
  let a=0,b=0,dx=1,dy=0;
  const ok=(x,y)=>x>=0&&x<side&&y>=0&&y<side&&!stroke.some(([u,v],k)=>k<stroke.length-1&&Math.abs(u-x)+Math.abs(v-y)<=1);
  while(true){
   stroke.push([a,b]);
   if(!ok(a+dx,b+dy))[dx,dy]=[-dy,dx];
   if(!ok(a+dx,b+dy))break;
   a+=dx;b+=dy;
  }
  let left=x;
  for(const [i,ch] of [...word].entries()){
   const letter=alphabet[ch];
   letter.forEach((row,j)=>[...row].forEach((bit,k)=>{
    if(bit==='0')return;
    const px=left+k*unit,py=y+j*unit;
    ctx.fillStyle=i<7?'#62d4ff':'#ff8fb6';
    for(const [a,b] of stroke)ctx.fillRect(px+(i<7?a:b),py+(i<7?b:a),1,1);
   }));
   left+=(letter[0].length+1)*unit;
  }
 }
 ctx.restore();
}
module.exports=drawMark;
if(require.main===module)(async()=>{
 const sheet=createCanvas(1000,440),g=sheet.getContext('2d');
 for(const kind of [1,2]){
  const field=await loadImage(__dirname+'/frame-3666-2x.png');
  const canvas=createCanvas(field.width,field.height),c=canvas.getContext('2d');
  drawMark(c,field,kind);
  if(kind===1){
   const mark=createCanvas(960,108);
   mark.getContext('2d').drawImage(canvas,1440,2046,960,108,0,0,960,108);
   fs.writeFileSync(__dirname+'/mark.png',mark.toBuffer('image/png'));
  }
  c.globalCompositeOperation='destination-over';c.drawImage(field,0,0);
  g.drawImage(canvas,1420,1940,1000,220,0,(kind-1)*220,1000,220);
 }
 fs.writeFileSync(__dirname+'/marks.png',sheet.toBuffer('image/png'));
})();
