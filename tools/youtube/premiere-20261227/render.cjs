// Первое представление Фильмоскопа. Node.js, @napi-rs/canvas, FFmpeg.
'use strict';
const {createCanvas,Path2D}=require('@napi-rs/canvas');
const fs=require('node:fs'),path=require('node:path'),{once}=require('node:events');
// Зафиксирована опубликованная постановка до расширения интерактивного плеера.
const read=file=>require('node:child_process').execFileSync('git',
 ['show','deffefab0b24459de27f60541170216b2e3c54af:issledovanie/'+file],{cwd:__dirname,encoding:'utf8'});
const film=read('filmoskop/film-01.js'),source=read('kvadrotron/premiere.js');
const part=(a,b)=>{const i=source.indexOf(a),j=source.indexOf(b,i+1);if(i<0||j<0)throw Error(a);return source.slice(i,j)};
const w=1920,h=1080,fps=30,length=36,rate=48000;
const canvas=createCanvas(w,h),c=canvas.getContext('2d'),tile=createCanvas(1,1),brush=tile.getContext('2d');
const audio=new Float32Array(2*rate*length);
function tone(time,freq,gain,pan,duration){
 const left=Math.cos((pan+1)*Math.PI/4),right=Math.sin((pan+1)*Math.PI/4);
 for(let j=0;j<duration*rate;j++){
  const t=j/rate,i=2*(Math.round(time*rate)+j);
  if(i>=audio.length)break;
  const v=Math.sin(2*Math.PI*freq*t)*gain*(t<.018?t/.018:Math.pow(.0001/gain,(t-.018)/(duration-.018)));
  audio[i]+=v*left;audio[i+1]+=v*right;
 }
}
const prepare=new Function('options','canvas','c','tile','brush','Path2D','sound',`
 const {layers,sizes,rows,quarters,corner,color}=options;
 const w=canvas.width,h=canvas.height,ratio=1,duration=36;
 const poses=new Float32Array(4*sizes.length),poster=false,yaw=0,pitch=0,zoom=1;
 let time=0,beat=-1;
 const playing=true,sounding=true,document={hidden:false};
 ${part('const clamp=x','let time=poster')}
 const frequencies=${part('frequencies=[','let audio=').slice('frequencies='.length)}
 function tone(degree,octave,volume,pan,duration){
  sound(time,frequencies[degree%7]*2**(octave+Math.floor(degree/7)),volume,pan,duration);
 }
 ${part('function score(q)','function syncMusic')}
 ${part('function dots(image','const tile=document')}
 ${part('function software(axes','function tick(now)')}
 return t=>{
  time=t;
  c.resetTransform();c.clearRect(0,0,w,h);
  ${part('const step=Math.floor(time','if(!render?.')}
  c.setTransform(1,0,0,1,cx,cy);
  software(axes,scale);
  c.resetTransform();c.globalCompositeOperation='destination-over';c.fillStyle='#03070c';c.fillRect(0,0,w,h);
  c.globalCompositeOperation='source-over';
  c.font='bold 23px DejaVu Sans';c.fillStyle='#c5d6e8';c.fillText('ЗЕРКАЛИУС',58,76);
  c.font='19px DejaVu Sans';c.fillStyle='#8398ad';c.fillText('Фильмоскоп   /   01',58,110);
  c.fillText('1001100.online',w-216,h-58);
  for(let i=0;i<9;i++){
   c.fillStyle=level>i?color(sizes[i]):'#223242';
   c.fillRect(58+i*31,h-68,24,8);
  }
 };
`);
let draw;
new Function('kvPremiere',film)(args=>{draw=prepare(args,canvas,c,tile,brush,Path2D,tone)});
(async()=>{
 for(let i=0;i<fps*length;i++){
  draw(i/fps);
  if(!process.stdout.write(Buffer.from(canvas.data())))await once(process.stdout,'drain');
  if(i%90===0)console.error(i/fps+' с');
 }
 let peak=0;for(const v of audio)peak=Math.max(peak,Math.abs(v));
 for(let i=0;i<audio.length;i++)audio[i]*=.8/peak*Math.min(1,(audio.length-i)/(rate*.06));
 fs.writeFileSync(process.argv[2],Buffer.from(audio.buffer));
})();
