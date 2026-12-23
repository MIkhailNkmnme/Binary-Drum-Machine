// Run with node measure.cjs. Original grid 0..1022, centre (511,511).
const fs=require("node:fs");
global.window={};
require('../../../mayatnik/rhomb-ink-lab.js');
require('../../../mayatnik/rhomb-blue-layout.js');
const {mapColumn}=require('../../../mayatnik/mayatnik-edge-flow.js');
const lab=window.RhombInkLab.create({storage:null,levelsOnly:true});
const scene=require('./scene.json');
lab.load(scene.ink,{persist:false});
const W=1023,F=scene.frame;
const val=new Int8Array(W*W).fill(-1),ink=new Uint32Array(W*W),field={val,ink};
const turns=new Map(scene.manual.turns.map(t=>[t[0],t]));
function advance(k){
 const r=Math.ceil(k/4),a=(k-1)&3,t=turns.get(k+1);
 const dx=t?t[1]:a===1?r:a===3?-r:0,dy=t?t[2]:a===0?-r:a===2?r:0;
 const x=255+mapColumn(256-dx,513,true),y=mapColumn(256-dy,513,true),at=y*W+x;
 if(val[at]===-1){val[at]=1;ink[at]++}
 const save=val[at];val[at]=1;
 for(let j=1;j<=510;j++){
   const h=Math.min(j,510-j),mid=at+W*j;
   for(let u=-h;u<=h;u+=2){
    const n=mid+u;
    const z=(x+u>0&&val[n-W-1]===1)^(x+u<W-1&&val[n-W+1]===1);
    val[n]=(val[n]===1)^z;ink[n]+=z;
   }
 }
 val[at]=save;
}
require('../../../mayatnik/rhomb-tip-layout.js');
const map=window.RhombTipLayout.make(scene.settings.phaseTips),N=W*W;
const src=map.apply(Uint32Array.from({length:N},(_,i)=>i+1)).words.slice();
const raw=window.RhombInkLab.create({storage:null,levelsOnly:true});
raw.load({...scene.ink,parityOnly:null},{persist:false});
const buf=new Uint32Array(N),plain=new Uint32Array(N);
const C=511,white=0xffffffff, step=scene.settings.step;
const samples=[],cellStatus=new Int32Array(N);
let firstFull=null,lastFull=null;
function traceAxis(frame){
 let n=0;
 for(let y=0;y<=256;y++)if(lab.ink(field,y*W+C)===white)n++;
 if(n===257){
   firstFull??=frame;
   lastFull??=frame;
 }else lastFull=null;
}
function scan(colors,assembled){
 const segments=[],hist=[{},{}],pixels=[];
 for(let k=0;k<N;k++)if(colors[k]===white)pixels.push([k,assembled?src[k]-1:k]);
 for(const dir of [0,1]){
  const inc=dir?W:1;
  for(let line=0;line<W;line++){
   const base=dir?line:line*W;
   for(let a=0;a<W;a++){
    if(colors[base+a*inc]!==white)continue;
    let end=a;
    while(end+1<W && colors[base+(end+1)*inc]===white)end++;
    const len=end-a+1;
    hist[dir][len]=(hist[dir][len]||0)+1;
    if(len>=2){
     const parts=[];
     for(let t=a;t<=end;t++){
      const pos=base+t*inc,id=assembled?map.owner[pos]-1:-1;
      const k=assembled?src[pos]-1:pos, x=k%W,y=Math.floor(k/W);
      const prev=parts.at(-1);
      if(prev && prev.id===id){prev.x1=x;prev.y1=y;prev.n++}
      else parts.push({id,x,y,x1:x,y1:y,n:1,f:id<0?1:window.RhombTipLayout.pieces[id][0]});
     }
     segments.push({dir,line,a,end,len,parts});
    }
    a=end;
   }
  }
 }
 segments.sort((a,b)=>b.len-a.len||a.line-b.line||a.a-b.a);
 return {pixels,segments,hist};
}
const sharp=require('sharp');
function png(path,words){
 const rgba=new Uint32Array(words);
 for(let i=0;i<N;i++)if(!rgba[i])rgba[i]=0xff211309;
 return sharp(Buffer.from(rgba.buffer),{raw:{width:W,height:W,channels:4}}).png().toFile(__dirname+'/'+path+'.png');
}
async function main(){
 let original,assembled,withoutFilter,whiteOne=0,origins;
 for(let k=1;k<=F+step;k++){
  advance(k-1);
  traceAxis(k);
  if(k<F-step)continue;
  for(let i=0;i<N;i++)if(val[i]>=0)buf[i]=lab.ink(field,i);
  const grid=map.apply(buf).words;
  const indices=[];
  for(let i=0;i<N;i++)if(grid[i]===white)indices.push(i);
  samples.push({frame:k,indices});
  if(k!==F)continue;
  original=scan(buf,false);
  assembled=scan(grid,true);
  whiteOne=assembled.pixels.filter(([,i])=>ink[i]===1&&val[i]===1).length;
  origins=new Set(assembled.pixels.map(p=>p[1])).size;
  await png('field',grid); await png('original',buf);
  for(let i=0;i<N;i++)if(val[i]>=0)plain[i]=raw.ink(field,i);
  const off=map.apply(plain).words;
  withoutFilter=0;
  for(let i=0;i<N;i++)if((off[i]===white)!==(buf[src[i]-1]===white))withoutFilter++;
 }
 for(const [k] of assembled.pixels)cellStatus[k]=1;
 const history=samples.map(({frame,indices})=>{
   let diff=assembled.pixels.length+indices.length;
   for(const i of indices)diff-=cellStatus[i]*2;
   return [frame,diff];
 });
 const result={frame:F,original,assembled,whiteOne,origins,withoutFilter,firstFull,lastFull,history};
 await diagram(result);
 console.log({firstFull,lastFull,whiteOne,origins,withoutFilter,history});
 fs.writeFileSync(__dirname+'/lines.json',JSON.stringify(result)+'\n');
}
main().catch(e=>{console.error(e);process.exitCode=1});

// Rebuild the overview with NODE_PATH pointing at an installation of sharp.
async function diagram({assembled}){
 const colors=['#fff3d9','#5ce4ce','#f8bd62','#c599ff'];
 const x=u=>390+(u-511)*.64,y=v=>411+(v-511)*.64;
 let s='<svg xmlns="http://www.w3.org/2000/svg" width="1240" height="800"><rect width="100%" height="100%" fill="#07141e"/><g font-family="DejaVu Sans,sans-serif" fill="#d9e9f4">';
 function label(a,b,msg,size=19,c='#d9e9f4',anchor='start'){s+='<text x="'+a+'" y="'+b+'" font-size="'+size+'" fill="'+c+'" text-anchor="'+anchor+'">'+msg+'</text>'}
 label(43,40,'РОМБ-2    /    −19 780    /    КАРТА 85',16,'#88b8ce');
 s+='<path d="M390 84L717 411 390 738 63 411Z" stroke="#4b6b81" stroke-width="2" fill="#0c2231"/><path d="M64 411H716 M390 85V738" stroke="#4e6a7e" stroke-dasharray="4 6"/>';
 for(const [i] of assembled.pixels)s+='<circle cx="'+x(i%W)+'" cy="'+y(Math.floor(i/W))+'" r="1.4" fill="#819cab"/>';
 for(const line of assembled.segments){
  if(line.len<3)continue;
  let a=line.a;
  for(const part of line.parts){
   const color=part.x===511 && part.x1===511 ? colors[Math.log2(part.f)] : '#a1bdd0';
   const b=a+part.n-1,r=line.dir;
   s+='<path d="M'+x(r?line.line:a)+' '+y(r?a:line.line)+'L'+x(r?line.line:b)+' '+y(r?b:line.line)+'" stroke="'+color+'" stroke-width="'+(line.len>=32?5:2.6)+'"/>';
   a=b+1;
  }
 }
 label(407,181,'257',23,colors[0]);label(62,463,'128',21,colors[1],'middle');label(718,463,'128',21,colors[1],'middle');
 label(217,337,'64',18,colors[2],'middle');label(563,337,'64',18,colors[2],'middle');
 label(390,443,'(511, 511)',15,'#94acbc','middle');
 label(60,367,'32 + 32',16,colors[3],'middle');label(666,344,'4 + 32',16,colors[3]);
 label(780,103,'Одна вертикаль',34);label(780,144,'и три уровня',34);
 const rows=[['Оригинал','257 клеток · Y от 0 до 256'],['4 фазы','2 × 128 · каждая 2-я строка'],['16 фаз','4 × 64 · каждая 4-я строка'],['64 фазы','8 × 32 · каждая 8-я строка']];
 rows.forEach(([title,body],i)=>{
  const yy=220+105*i;
  s+='<rect x="780" y="'+(yy-18)+'" width="25" height="5" fill="'+colors[i]+'"/>';
  label(820,yy-9,title,22,colors[i]);label(820,yy+23,body,18);
 });
 label(780,650,'Каждый уровень использует',19);label(780,679,'те же 256 исходных клеток.',19);
 label(780,720,'Клетка (511, 256) остаётся в квадрате.',17,'#a1bdd0');
 label(43,775,'Цвет показывает уровень выборки. Для наглядности линии утолщены.',15,'#a1bdd0');
 await sharp(Buffer.from(s+'</g></svg>')).png().toFile(__dirname+'/axes.png');
}
