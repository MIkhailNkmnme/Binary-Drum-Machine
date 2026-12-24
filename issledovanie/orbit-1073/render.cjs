'use strict';
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const work=process.argv[2],start=Number(process.argv[3]||1073),count=Number(process.argv[4]||1),stride=Number(process.argv[5]||2);
const output=process.argv[6]||'1073.png',movie=output.endsWith('.mp4'),small=process.argv.includes('--hd');
const second=process.argv.includes('--second');
const codec=process.argv.includes('--nvenc')?['-c:v','h264_nvenc','-preset','p5','-rc','vbr','-cq','15','-b:v','125M','-maxrate','190M','-bufsize','320M']:['-c:v','libx264','-threads','8','-preset','veryfast','-crf','15'];
const encoder=spawn('ffmpeg',['-v','error','-y','-f','rawvideo','-pix_fmt','rgba','-s','3840x2160','-r','30','-i','pipe:0','-an',
 ...(small?['-vf','scale=1920:1080:flags=area:out_color_matrix=bt709']:movie?['-vf','scale=out_color_matrix=bt709']:[]),
 ...(movie?[...codec,'-pix_fmt','yuv420p','-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-movflags','+faststart']:['-frames:v','1','-pix_fmt','rgb24']),output],{stdio:['pipe','inherit','inherit']});
encoder.on('close',code=>{process.exitCode=code;});
const rgba=(r,g,b)=>(0xff000000|b<<16|g<<8|r)>>>0;
const bg=rgba(3,7,14),night=rgba(5,14,23),black=rgba(0,0,0),white=rgba(255,255,255);
const ramp=(colors,t,k=1)=>{
 const x=Math.min(colors.length-1,Math.max(0,t*(colors.length-1))),lo=Math.floor(x),hi=Math.ceil(x);
 return rgba(...[16,8,0].map(s=>Math.round(k*(((colors[lo]>>s)&255)*(1-(x-lo))+((colors[hi]>>s)&255)*(x-lo)))));
};
const ice=[0x163c7b,0x107586,0x54fbdb,0xf4ffff], amber=[0x5c315f,0xe04346,0xff9348,0xffef9e];
const main=[0x123782,0x0677ab,0x34dfd6,0x83fff0,0xffedaf,0xff963c,0xfd4938,0xffc578,0xfffae2];
const rotating=process.argv.includes('--rotate'),contrast=rotating||process.argv.includes('--bands');
const independent=process.argv.includes('--independent');
const first=[3076,1073,1,2051,513];
const simulation=rotating?require('./calculate.cjs').create():null;
const streams=independent?first.map(()=>require('./calculate.cjs').create()):[];
const order=[1,3,2,4,0];
const violet=[0x230b5e,0x6827ad,0xdb4ff3,0xffcceb],lime=[0x064245,0x0ba37c,0xbafb66,0xfffaa6];
const rose=[0xa51241,0xf34267,0xff9a77,0xfff0ab];
const lookup=Array.from({length:5},()=>new Uint32Array(65536).fill(bg));
for(let n=0;n<65535;n++){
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
 lookup[0][n]=contrast ? (n?ramp(d6?amber:ice,0.1+0.9*(n%32)/31,bit?1:.6):night) : n?ramp(main,level/9,bit?1:.49):night;
 lookup[1][n]=contrast ? (n?ramp(main,level/(rotating?11:9),bit?1:.49):night) : n?ramp(ice,(n%32)/31,bit?1:.28):night;
 lookup[2][n]=bit?white:black;
 lookup[3][n]=d6?ramp(amber,(n%32)/31,bit?1:.68):night;
 lookup[4][n]=!d6?ramp(ice,(n%32)/31,bit?1:.68):night;
}
const W=3840,H=2160,S=1023;
function composeIndependent(time){
 const pix=new Uint32Array(W*H).fill(bg);
 const primary=order[Math.floor(time/720)];
 const origins=[[897,57],[62,40],[2755,40],[62,1097],[2755,1097]];
 for(let m=0;m<5;m++){
  const track=m===0?primary:m===primary?0:m;
  const state=streams[track].advanceTo(first[track]+time);
  const [left,top]=origins[m],ink=lookup[track],bits=state.field.val;
  for(let y=0;y<S;y++){
   const span=511-Math.abs(y-511);
   for(let x=511-span;x<=511+span;x++){
    const k=y*state.W+x;
    if(bits[k]<0)continue;
    const color=ink[state.levels[k]];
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
function compose(t){
 if(independent)return composeIndependent(t-1);
 const pix=new Uint32Array(W*H).fill(bg);
 let levels,pitch=S,values,primary=0;
 if(rotating){
  const state=simulation.advanceTo(t);
  pitch=state.W;levels=state.levels;values=state.field.val;
  primary=order[Math.floor((t-1)/1440)];
 }else{
  const buf=fs.readFileSync(path.join(work,t+'.u16'));levels=new Uint16Array(buf.buffer,buf.byteOffset,S*S);
 }
 const maps=lookup.slice();
 maps[0]=lookup[primary];maps[primary]=lookup[0];
 const [center,l,r,a,b]=maps;
 for(let y=0;y<S;y++){
  const span=511-Math.abs(y-511);
  for(let x=511-span;x<=511+span;x++){
   const k=y*pitch+x;
   if(values&&values[k]<0)continue;
   const n=levels[k],i=(57+y*2)*W+897+x*2,j=(40+y)*W+62+x;
   if(n===65535)continue;
   pix[i]=pix[i+1]=pix[i+W]=pix[i+W+1]=center[n];
   pix[j]=l[n];pix[j+2693]=r[n];
   pix[j+1057*W]=a[n];pix[j+1057*W+2693]=b[n];
  }
 }
 return Buffer.from(pix.buffer);
}
(async()=>{
 for(let i=0;i<count;i++){
  const t=start+i*stride;
  if(movie && i%360===0)console.log(t,i/30,"s");
  if(!encoder.stdin.write(compose(t)))await new Promise(done=>encoder.stdin.once('drain',done));
 }
 encoder.stdin.end();
})();
