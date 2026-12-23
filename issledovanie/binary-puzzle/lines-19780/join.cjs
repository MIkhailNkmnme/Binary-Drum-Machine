// From this directory: node join.cjs (requires sharp). field.png is the 1:1
// numerical colour raster produced by measure.cjs. Every entry is moved once.
const fs=require('node:fs'),sharp=require('sharp');
global.window={};
require('../../../mayatnik/rhomb-blue-layout.js');
require('../../../mayatnik/rhomb-tip-layout.js');
const W=1023,C=511,N=W*W,L=window.RhombTipLayout;
const map=L.make(require('./scene.json').settings.phaseTips);
const source=map.apply(Uint32Array.from({length:N},(_,k)=>k+1)).words;
const bg=0xff211309;
const rgb=async file=>{const b=await sharp(file).ensureAlpha().raw().toBuffer();return new Uint32Array(b.buffer,b.byteOffset,N)};
const store=(path,a)=>sharp(Buffer.from(a.buffer),{raw:{width:W,height:W,channels:4}}).png().toFile(path);
const at=(x,y)=>y*W+x;
const xy=i=>[i%W,Math.floor(i/W)];
const layers=[1,2,4,8];
async function build(){
 const field=await rgb('field.png'),original=await rgb('original.png');
 const anchors=new Set(),rays=layers.map(()=>[]),stats=layers.map(f=>({level:f*f,cells:0,marked:0,white:0,misplaced:0,wrongColor:0,axis:0}));
 const result=new Uint32Array(N).fill(bg),guide=result.slice(),seen=new Uint8Array(N);
 let moved=0,core=0,centerMoved=0,coreDiff=0,whites=0;
 // Read markers from the shuffled grid and keep the address with its tier.
 for(let j=0;j<N;j++){
   if(!source[j]||field[j]!==0xffffffff)continue;
   whites++;
   if(!map.owner[j])continue;
   const id=map.owner[j]-1,f=L.pieces[id][0],t=Math.log2(f);
   const [x,y]=xy(source[j]-1);
   anchors.add(id);stats[t].white++;
   if(x===C)rays[t].push({id,y});
 }
 const pieces=[...anchors].sort((a,b)=>a-b);
 for(const id of pieces)stats[Math.log2(L.pieces[id][0])].marked++;
 // Identify each regular subsequence by its first white cell. Reconstruct
 // the original row order. The remaining phases use their own (x,y).
 const rows=new Map();
 rays.forEach((ray,t)=>{
   const starts=new Map();
   for(const {id,y} of ray)starts.set(id,Math.min(y,starts.get(id)??256));
   for(const [id,start] of starts)rows.set(id,start);
   stats[t].axis=ray.length;
   stats[t].order=[...starts].sort((a,b)=>a[1]-b[1]).map(([id])=>id-[0,0,4,20][t]);
 });
 for(let j=0;j<N;j++){
   if(!source[j])continue;
   const k=source[j]-1,[x,y]=xy(k),id=map.owner[j]-1;
   let dest=k,pixel=field[j];
   if(id>=0){
     const [f,,y0]=L.pieces[id],t=Math.log2(f);
     const u=x-C,v=rows.has(id)?rows.get(id)+f*((y-y0)/f):y;
     if(v!==y||v<0||v>255||Math.abs(u)>v)throw Error('Invalid coordinate');
     dest=[at(C+u,v),at(2*C-v,C+u),at(C-u,2*C-v),at(v,C-u)][t];
     stats[t].cells++;stats[t].misplaced+=+(j!==dest);
     stats[t].wrongColor+=+(pixel!==original[k]);
   }else{
     core++;centerMoved+=+(j!==k);coreDiff+=+(pixel!==original[k]);
   }
   if(seen[dest]++)throw Error('Cell overlap');
   moved+=+(j!==dest);result[dest]=pixel;
   if(id<0||anchors.has(id))guide[dest]=pixel;
 }
 let gaps=0,outside=0,diffOriginal=0,diffBefore=0;
 for(let j=0;j<N;j++){
   const [x,y]=xy(j),inside=Math.abs(x-C)+Math.abs(y-C)<=C;
   if(inside){
     diffOriginal+=+(result[j]!==original[j]);diffBefore+=+(field[j]!==original[j]);
     if(!seen[j])gaps++;
   }
   if(!inside&&seen[j])outside++;
 }
 const totals={diffBefore,diffOriginal,stats,pieces,core,centerMoved,coreDiff,whites,moved,gaps,outside,filled:seen.reduce((a,b)=>a+b,0)};
 console.log(totals);
 fs.writeFileSync('join.json',JSON.stringify(totals,null,2)+'\n');
 await store('joined.png',result);await store('guide.png',guide);
 await compare();
}
async function compare(){
 const names=['Карта 85','По белым меткам','Все координаты'];
 const titles=['Исходное расположение','15 деталей и центр','85 деталей и центр'];
 const input=['field.png','guide.png','joined.png'],layers=[];
 const size=510,span=538;
 let svg='<svg xmlns="http://www.w3.org/2000/svg" width="1614" height="634"><g font-family="DejaVu Sans, sans-serif" text-anchor="middle">';
 for(let i=0;i<3;i++){
   const x=i*span+span/2;
   svg+='<text x="'+x+'" y="42" font-size="29" fill="'+['#c4d9ea','#ffd796','#7af0d2'][i]+'">'+names[i]+'</text><text x="'+x+'" y="73" font-size="20" fill="#adc4d3">'+titles[i]+'</text>';
   layers.push({input:await sharp(input[i]).resize(size,size).png().toBuffer(),left:x-size/2,top:98});
 }
 layers.push({input:Buffer.from(svg+'</g></svg>'),left:0,top:0});
 await sharp({create:{width:1614,height:634,channels:4,background:'#091321'}}).composite(layers).png().toFile('compare.png');
}
build().catch(e=>{console.error(e);process.exitCode=1});
