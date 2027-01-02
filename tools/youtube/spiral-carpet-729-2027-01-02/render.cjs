'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {spawn} = require('node:child_process');
const assert = require('node:assert/strict');
const source = require('../../../issledovanie/kvadrotron/spiral-sources.js');
const side = 729, n = side*side, w = 1920, h = 1080, area = w*h;
const fps = 60, total = 600*fps;
const starts = Array.from({length:29}, (_,k)=>Math.round((29*total-n)*k/406));
starts.push(total);
const offset = [0];
for (let s=1; s<=29; ++s) {
  while (offset.length<=starts[s]) offset.push(offset.at(-1)+s);
}
assert.equal(offset[total],n);
const bits = Uint8Array.from(source.sierpinski('serp-carpet',6).join('').repeat(2), Number);
assert.equal(bits.length,2*n);
assert.equal(bits.reduce((a,b)=>a+b),2*8**6);
const axis = require('../../../issledovanie/kvadrotron/spiral-axis.js').map(side,'diag');
const slots = new Uint32Array(n), mirror = new Uint32Array(n);
source.squarePath(side).forEach((p,i)=>{ slots[p]=i;mirror[axis(p)]=i+n; });
const out = path.resolve(process.argv[2]);
fs.mkdirSync(out,{recursive:true});
const mode=process.argv[3];
assert(['A-B','XOR-AB'].includes(mode));
const test = process.argv[4]==='test';
const file = path.join(out,(test?'sample-':'')+'Zerkalius-729-'+mode+'.mp4');
function yuv(r,g,b){
  const y=.2126*r+.7152*g+.0722*b;
  return [16+y*219/255,128+(b-y)*112/(255*.9278),128+(r-y)*112/(255*.7874)];
}
// Index 2*A+B. 4 is the background outside both squares.
const colors=['526977','ff8fb6','62d4ff','ffdb75','0b1721','cbb1ff'];
const panes=mode==='A-B'?[[0,0,2,2,4],[0,1,0,1,4]]:[[0,5,5,0,4],[0,1,2,3,4]];
const rgb=colors.map(hex=>[...Buffer.from(hex,'hex')]);
const tones=rgb.map(c=>yuv(...c));
const buf=Buffer.alloc(area*1.5);
for (const [i,from,to] of [[0,0,area],[1,area,area*1.25],[2,area*1.25,area*1.5]]) {
  buf.fill(Math.round(tones[4][i]),from,to);
}
const right=960, x0=116, y0=176;
const pitch=side+1;
const pair=Buffer.alloc(pitch*pitch,4);
const Y=panes.map(ids=>ids.map(id=>Math.round(tones[id][0])));
const UV=panes.map(ids=>{
  const lut=new Uint16Array(4096);
  for(let i=0;i<4096;i++){
    const cells=[i&7,(i>>3)&7,(i>>6)&7,i>>9];
    if(cells.some(k=>k>4))continue;
    const avg=c=>Math.round(cells.reduce((sum,k)=>sum+tones[ids[k]][c],0)/4);
    lut[i]=avg(1)+256*avg(2);
  }
  return lut;
});
function draw(shift){
  for(let y=0,p=0;y<side;y++){
    for(let j=y*pitch;j<y*pitch+side;j++,p++){
      pair[j]=2*bits[slots[p]+shift]+bits[mirror[p]-shift];
    }
  }
  const [leftY,rightY]=Y, [leftUV,rightUV]=UV;
  for(let y=0;y<pitch;y+=2){
    let l=(y+y0)*w+x0, c=area+(y+y0)*w/4+x0/2;
    for(let j=y*pitch;j<(y+1)*pitch;j+=2,l+=2,c++){
      const a=pair[j],b=pair[j+1],d=pair[j+pitch],e=pair[j+pitch+1];
      const key=a+(b<<3)+(d<<6)+(e<<9);
      const r=l+right;
      buf[l]=leftY[a];buf[l+1]=leftY[b];buf[l+w]=leftY[d];buf[l+w+1]=leftY[e];
      buf[r]=rightY[a];buf[r+1]=rightY[b];buf[r+w]=rightY[d];buf[r+w+1]=rightY[e];
      const u=leftUV[key],v=rightUV[key];
      buf[c]=u&255;buf[c+area/4]=u>>8;
      buf[c+right/2]=v&255;buf[c+right/2+area/4]=v>>8;
    }
  }
}
function clock(frame){
  const t=Math.round(frame*1000/fps);
  return Math.floor(t/60000)+':'+String(Math.floor(t/1000)%60).padStart(2,'0')+'.'+String(t%1000).padStart(3,'0');
}
async function render(){
  const rows=['Шаг;Начало;Конец (исключая);Видеокадр от 0;Кадров;Позиция спирали;Позиций в секунду'];
  for(let i=0;i<29;++i)rows.push([i+1,clock(starts[i]),clock(starts[i+1]),starts[i],starts[i+1]-starts[i],offset[starts[i]],fps*(i+1)].join(';'));
  fs.writeFileSync(path.join(out,'steps.csv'),'\ufeff'+rows.join('\r\n')+'\r\n');
  const proc=spawn('ffmpeg',['-nostdin','-loglevel','error',test?'-y':'-n','-f','rawvideo','-pix_fmt','yuv420p','-video_size',w+'x'+h,'-framerate',String(fps),'-color_range','tv','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-i','pipe:0','-f','s16le','-ar','48000','-ac','2','-i',path.join(out,mode+'.pcm'),'-t',test?'6':'600','-af','volume=-3dB','-c:a','aac','-b:a','256k','-c:v','h264_nvenc','-preset','p5','-tune','hq','-rc','constqp','-qp','12','-g','120','-bf','2','-profile:v','high','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv','-moov_size','2000000',file],{stdio:['pipe','inherit','inherit']});
  const done=new Promise(resolve=>proc.once('close',resolve));
  proc.stdin.on('error',console.error);
  const start=Date.now(), count=test?360:total;
  for(let i=0;i<count;++i){
    draw(offset[i]);
    await new Promise((resolve,reject)=>proc.stdin.write(buf,e=>e?reject(e):resolve()));
    if ((i+1)%1200===0)console.log(i+1,clock(i+1),'seconds elapsed',(Date.now()-start)/1000);
  }
  proc.stdin.end();
  assert.equal(await done,0);
  console.log('Finished',count,fs.statSync(file).size,'bytes',(Date.now()-start)/1000,'seconds');
}
if(require.main===module)render().catch(e=>{console.error(e);process.exitCode=1});
module.exports={draw,buf,offset,colors,panes,slots,mirror,side,w,h,x0,y0,right,pair,pitch,rgb,tones,file,mode,total,bits,clock};
