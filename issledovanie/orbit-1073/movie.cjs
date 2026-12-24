'use strict';
const {spawn}=require('node:child_process');
const {create,mask}=require('./xor.cjs');
const second=process.argv[2]==='2',rate=Number(process.argv[3]),output=process.argv[4],movie=output.endsWith('.mp4');
const portrait=process.argv.includes('--portrait');
const count=movie?rate*120:1,firstIndex=Number(process.argv[5])||0;
const encoder=spawn('ffmpeg',['-v','error','-y','-f','rawvideo','-pix_fmt','rgba','-s',portrait?'2160x3840':'3840x2160','-r',String(rate),'-i','pipe:0','-an',
 ...(movie?['-vf','scale=out_color_matrix=bt709,fps=30','-c:v','h264_nvenc','-preset','p4','-rc','vbr','-cq','15','-b:v','115M','-maxrate','165M','-bufsize','300M','-pix_fmt','yuv420p','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-movflags','+faststart']:['-frames:v','1','-pix_fmt','rgb24']),output],{stdio:['pipe','inherit','inherit']});
encoder.on('close',code=>{process.exitCode=code;});
const rgba=(r,g,b)=>(0xff000000|b<<16|g<<8|r)>>>0;
const bg=rgba(3,7,14),night=rgba(5,14,23),black=rgba(0,0,0),white=rgba(255,255,255);
const ramp=(colors,t,k=1)=>{
 const x=Math.min(colors.length-1,Math.max(0,t*(colors.length-1))),lo=Math.floor(x),hi=Math.ceil(x);
 return rgba(...[16,8,0].map(s=>Math.round(k*(((colors[lo]>>s)&255)*(1-(x-lo))+((colors[hi]>>s)&255)*(x-lo)))));
};
const ice=[0x163c7b,0x107586,0x54fbdb,0xf4ffff], amber=[0x5c315f,0xe04346,0xff9348,0xffef9e];
const main=[0x123782,0x0677ab,0x34dfd6,0x83fff0,0xffedaf,0xff963c,0xfd4938,0xffc578,0xfffae2];

const first=[3076,1073,1,2051,513],stride=[32,8,16,12,24];
const streams=Array.from({length:second?5:1},create);
const order=[1,3,2,4,0];
const violet=[0x230b5e,0x6827ad,0xdb4ff3,0xffcceb],lime=[0x064245,0x0ba37c,0xbafb66,0xfffaa6];
const rose=[0xa51241,0xf34267,0xff9a77,0xfff0ab];
const lookup=Array.from({length:5},()=>new Uint32Array(131072).fill(bg));
for(let n=0;n<131072;n++){
 const bit=n&1,level=Math.log2(n+1),d6=n&32;
 if(second){
  const d7=n&64,d8=n&128,k=bit?1:.63;
  const intensity=.17+.83*(n%64)/63;
  lookup[0][n]=n?ramp(d7?lime:violet,intensity,k):night;
  lookup[1][n]=n?ramp(d8?rose:violet,.15+.85*(n%128)/127,k):night;
  lookup[2][n]=bit?white:black;
  lookup[3][n]=d7?ramp(lime,intensity,k):night;
  lookup[4][n]=!d7?ramp(violet,intensity,k):night;
  continue;
 }
 lookup[0][n]=n?ramp(d6?amber:ice,0.1+0.9*(n%32)/31,bit?1:.6):night;
 lookup[1][n]=n?ramp(main,level/11,bit?1:.49):night;
 lookup[2][n]=bit?white:black;
 lookup[3][n]=d6?ramp(amber,(n%32)/31,bit?1:.68):night;
 lookup[4][n]=!d6?ramp(ice,(n%32)/31,bit?1:.68):night;
}
const W=portrait?2160:3840,H=portrait?3840:2160,S=1023;

function compose(time){
 const pix=new Uint32Array(W*H).fill(bg);
 const primary=order[Math.floor(time/(24*rate))];
 const origins=portrait?[[57,897],[40,62],[1097,62],[40,2755],[1097,2755]]:[[897,57],[62,40],[2755,40],[62,1097],[2755,1097]];
 const shared=second?null:streams[0].advanceTo(1+16*time);
 for(let m=0;m<5;m++){
  const track=m===0?primary:m===primary?0:m;
  const values=shared||streams[track].advanceTo(first[track]+stride[track]*time);
  const [left,top]=origins[m],ink=lookup[track];
  for(let y=0;y<S;y++){
   const span=511-Math.abs(y-511);
   for(let x=511-span;x<=511+span;x++){
    const v=values[y*1025+x+1];
    if(!v)continue;
    const color=ink[v&mask];
    if(m)pix[(top+y)*W+left+x]=color;
    else{
     const j=(top+2*y)*W+left+2*x;
     pix[j]=pix[j+1]=pix[j+W]=pix[j+W+1]=color;
    }
   }
  }
 }
 return Buffer.from(pix.buffer);
}
(async()=>{
 for(let i=0;i<count;i++){
  if(movie && i%(rate*12)===0)console.log(output,i/rate,'s');
  if(!encoder.stdin.write(compose(i+firstIndex)))await new Promise(done=>encoder.stdin.once('drain',done));
 }
 encoder.stdin.end();
})();