'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {draw,buf,offset,side,w,h,x0,y0,right,mode,total}=require('./render.cjs');
const file=path.join(process.argv[2],'Zerkalius-729-'+mode+'.mp4');
const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',file])).streams;
assert.deepEqual(probe.map(p=>[p.codec_name,p.duration]),[['h264','600.000000'],['aac','600.000000']]);
assert.deepEqual([probe[0].width,probe[0].height,probe[0].avg_frame_rate,Number(probe[0].nb_frames),probe[1].sample_rate,probe[1].channels],[1920,1080,'60/1',36000,'48000',2]);
for(const i of [0,1,1262,5400,18000,35349,total-1]){
  const raw=execFileSync('ffmpeg',['-v','error','-ss',String(i/60),'-i',file,'-frames:v','1','-vf','extractplanes=y','-pix_fmt','gray','-f','rawvideo','pipe:1'],{maxBuffer:w*h*2});
  assert.equal(raw.length,w*h);
  draw(offset[i]);
  const result=[];
  for(const start of [x0,x0+right]){
    let sum=0,max=0,wrong=0;
    for(let y=y0;y<y0+side;y++)for(let p=w*y+start;p<w*y+start+side;p++){
      let d=Math.abs(raw[p]-buf[p]);sum+=d;max=Math.max(max,d);
      if((raw[p]>133)!==(buf[p]>133))wrong++;
    }
    result.push([+(sum/(side*side)).toFixed(3),max,wrong]);
    assert(sum/(side*side)<4);
  }
  console.log(i,offset[i],result);
}
