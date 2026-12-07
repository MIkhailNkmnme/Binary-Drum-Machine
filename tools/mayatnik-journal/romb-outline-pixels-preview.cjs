const fs=require('node:fs'),path=require('node:path');
const {createRequire}=require('node:module');
// v0.001: exact source-rendered sample; optional first argument is a canvas runtime.
const runtime=process.argv[2] || path.join(process.env.LOCALAPPDATA,'Zerkalius','video-runtime-20261207');
const req=createRequire(path.join(path.resolve(runtime),'package.json'));
const {createCanvas}=req('@napi-rs/canvas');
const source=fs.readFileSync(path.resolve(__dirname,'../../mayatnik/mayatnik-rhomb-pendulum.js'),'utf8');
const start=source.indexOf('  function strokeVertexOutline('),end=source.indexOf('  function paintVertexFlash(',start);
if(start<0||end<0)throw Error('Outline source not found');
const stroke=new Function('strobeActive','strobePaint','strobe',source.slice(start,end)+'; return strokeVertexOutline;')(()=>false,false,{inverted:false});
const canvas=createCanvas(940,550),g=canvas.getContext('2d');
g.fillStyle='#0b151c';g.fillRect(0,0,940,550);
g.fillStyle='#e1f2ec';g.font='bold 24px sans-serif';g.fillText('Рамка: 2 px RGB / 1 px ЧБ',28,38);
g.font='16px sans-serif';g.fillStyle='#a4b9c5';g.fillText('Точная отрисовка из движка · увеличение ×10 без сглаживания',28,67);
function sample(points,closed,w,h,x,y){
 const c=createCanvas(w,h),ctx=c.getContext('2d');ctx.fillStyle='#e1f2ec';ctx.fillRect(0,0,w,h);
 stroke(ctx,points,1,closed);
 g.imageSmoothingEnabled=false;g.drawImage(c,x,y,w*10,h*10);
 return c;
}
const line=sample([[3,3],[33,33]],false,37,37,28,90);
const rhomb=sample([[21,3],[39,21],[21,39],[3,21]],true,43,43,470,90);
g.fillStyle='#e1f2ec';g.font='16px sans-serif';g.fillText('Фрагмент диагонали ×10',28,486);
g.fillText('1:1 →',28,521);g.drawImage(line,100,499);
g.fillStyle='#a4b9c5';g.font='14px sans-serif';g.fillText('Цветные — 2 px; ЧБ — 1 px.',170,521);
const out=path.resolve(__dirname,'results');fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(path.join(out,'romb-outline-pixels.png'),canvas.toBuffer('image/png'));
fs.writeFileSync(path.join(out,'romb-outline-pixels-native.png'),line.toBuffer('image/png'));
console.log(path.join(out,'romb-outline-pixels.png'));
