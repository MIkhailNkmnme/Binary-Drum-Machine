// Одна синусоида на клетку. Повторный переход к 1, огибающая и панорама
// повторяют rhomb-cell-sound.js. Вычисление по номеру отсчёта, без аудиовхода.
'use strict';
const fs=require('node:fs');
function recorder({field,first,last,fps,points}){
 const rate=48000,step=rate/fps,pcm=new Float32Array((last-first+1)*step*2);
 const channels=points.map(([x,y])=>({x,y,index:y*field.W+x,prev:undefined}));
 const tones=[];
 function sample(frame){
  for(const p of channels){
   const bit=field.val[p.index];
   if(frame>first && p.bit!==bit){
    if(bit!==1){
     if(p.voice)p.voice.until=frame;
     p.voice=null;
    }else{
     if(p.prev!=null){
      const interval=frame-p.prev,hz=128*fps/interval;
      if(hz>=20 && hz<20000){
       p.voice={frame,x:p.x,y:p.y,prev:p.prev,interval,hz,until:last+1};
       tones.push(p.voice);
      }
     }
     p.prev=frame;
    }
   }
   p.bit=bit;
  }
 }
 function save(base,dir) {
  if(!tones.length)throw Error('Нет звучащих событий');
  const csv=['frame,x,y,previous_rise,interval_frames,frequency_hz,until_exclusive'];
  for(const ev of tones){
   const {frame,x,prev,hz,until}=ev;
   csv.push(Object.values(ev).join(','));
   const a=x/(field.W-1)*Math.PI/2,L=Math.cos(a),R=Math.sin(a);
   const start=(frame-first)*step,end=(until-first)*step;
   for(let k=start;k<Math.min(end+672,pcm.length/2);k++){
    const gain=k<end?Math.min((k-start)/192,1):Math.exp((end-k)/96);
    // Длительность неизменной единицы на широком поле достигает 515 кадров.
    // После первого интервала оставляем тихий след до следующего нуля.
    const sustain=(base==='down-812'||base==='fold-812')?.125+.875*Math.exp(-Math.max(0,(k-start)/(step*ev.interval)-1)):1;
    const wave=Math.sin(2*Math.PI*hz*(k-start)/rate)*gain*sustain;
    pcm[2*k]+=L*wave;pcm[2*k+1]+=R*wave;
   }
  }
  let peak=0;for(const x of pcm)peak=Math.max(peak,Math.abs(x));
  const gain=.76/peak;
  for(let k=0;k<pcm.length;k++)pcm[k]*=gain*Math.min(1,(pcm.length-1-k)/384);
  fs.writeFileSync(dir+'/'+base+'.f32le',Buffer.from(pcm.buffer));
  fs.writeFileSync(__dirname+'/'+base+'.csv',csv.join('\n')+'\n');
  return {rate,shift:7,gain,points,tones:tones.length,distinct:new Set(tones.map(p=>p.hz)).size};
 }
 return {sample,save};
}
module.exports=recorder;
