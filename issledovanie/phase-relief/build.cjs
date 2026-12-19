'use strict';
// node build.cjs  •  N=128. Строит data.js по модели маршрутов и проверяет сборку.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const folder=path.resolve(__dirname,'..');
const {pendulum128,levelColor}=vm.runInNewContext(fs.readFileSync(path.join(folder,'square-xor-period/levels.js'),'utf8')+'\n;({pendulum128,levelColor})');
const codec=require(path.join(folder,'romb-down-256/five-phases/big.js'));
const scenes=[
 {number:970,mode:'square',name:'Квадрат',description:'Проход по строкам'},
 {number:134,mode:'whole',name:'Целый ромб',description:'Движение по квадрату'},
 {number:3557,mode:'pendulum',name:'Обычный маятник',description:'Горизонтальный ход'}
];
function build(scene){
 const {number,mode}=scene, source=pendulum128(mode);
 const {W,H,bits,ink}=source, cx=(W-1)/2,cy=(H-1)/2;
 // All source positions are in [0,W) × [0,H). The outer diamond is centred
 // on exactly (cx,cy). Both radii include the full visited path of the model.
 const r=mode==='pendulum'?127:67, n=2*r+1,w=r+1,s=w/2;
 const cell=(x,y)=>x<0||x>=W||y<0||y>=H?-1:y*W+x;
 const index=new Int32Array(w*w*5);
 for(let j=0;j<w;j++)for(let i=0;i<w;i++){
   const x=cx+i-j,y=cy+i+j-r,k=5*(j*w+i);
   index.set([cell(x,y),cell(x,y-1),cell(x+1,y),cell(x,y+1),cell(x-1,y)],k);
 }
 // Old and new output differ exactly when an odd number of contributions arrived.
 const before=new Uint8Array(w*w),levels=new Uint32Array(w*w);
 for(let t=1;t<=number;t++){
   source.advance();
   for(let i=0,k=0;i<w*w;i++,k+=5){
     const b=(bits[index[k+1]]===1)^(bits[index[k+2]]===1)^(bits[index[k+3]]===1)^(bits[index[k+4]]===1);
     levels[i]+=before[i]^b;
     before[i]=b;
   }
 }
 const input=new Uint8Array(n*n).fill(2);
 // The template is larger than the occupied field. A separate mask records
 // unsupported cells, since the published decoder assumes a full diamond.
 const covered=new Uint8Array(n*n);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   const a=y*W+x,b=(y-cy+r)*n+(x-cx+r);
   if(bits[a]===-1)continue;
   assert(Math.abs(x-cx)+Math.abs(y-cy)<=r);
   input[b]=bits[a];covered[b]=1;assert.equal(ink[a]&1,bits[a]);
 }
 const {cases:[,bare]}=codec.run(input,n);
 assert.equal(bare.w,w);assert.equal(bare.side,w);
 const raw=bare.layers.map(a=>Array.from(a)),ctr=bare.eight.map(a=>Array.from(a));
 // Preserve the distinction between a zero and a location outside the support.
 const out=Array.from({length:8},(_,k)=>({kind:k<4?'xor':'centres',part:k%4,size:s,counts:Array(s*s).fill(-1)}));
 for(let v=0;v<w;v++)for(let u=0;u<w;u++){
   const i=v*w+u,k=i*5,at=(v>>1)*s+(u>>1),part=((u-s+1)&1)+2*((v-s+1)&1);
   const orig=index[k],center=orig<0||bits[orig]<0?2:bits[orig];
   assert.equal(ctr[part][at],center);
   assert.equal(raw[part][at],before[i]);assert.equal(levels[i]&1,before[i]);
   if(center!==2)out[4+part].counts[at]=ink[orig];
   if(center!==2||bits[index[k+1]]>=0||bits[index[k+2]]>=0||bits[index[k+3]]>=0||bits[index[k+4]]>=0)
     out[part].counts[at]=levels[i];
 }
 const sourceLayer={kind:'original',width:W,height:H,counts:Array.from(ink,(v,k)=>bits[k]<0?-1:v)};
 for(const l of [...out,sourceLayer]){
   l.ones=l.counts.filter(c=>c>0&&c%2===1).length;
   l.zeros=l.counts.filter(c=>c>=0&&c%2===0).length;
   l.empty=l.counts.length-l.ones-l.zeros;
 }
 // Reconstruct from exported layers alone plus the original occupancy footprint.
 const a=out.slice(0,4).map(l=>l.counts.map(k=>k<0?0:k&1));
 const b=out.slice(4).map(l=>l.counts.map(k=>k<0?2:k&1));
 const restored=codec.decode(n,0,codec.merge(a,w),codec.merge(b,w));
 let mismatch=0,absent=0;
 for(let i=0;i<n*n;i++){
   if(covered[i])mismatch+=Number(restored[i]!==input[i]);
   else if(restored[i]===1)absent++;
 }
 assert.equal(mismatch+absent,0);
 const mask=[];
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   const i=(y-cy+r)*n+x-cx+r;
   mask.push(covered[i]);
   assert.equal(covered[i]?restored[i]:-1,bits[y*W+x]);
 }
 const palette={};
 for(const l of [sourceLayer,...out])for(const t of l.counts)if(t>0&&t%2===1)palette[t]=levelColor(t);
 return {...scene,cx,cy,r,w,s,mask,source:sourceLayer,parts:out,palette,errors:mismatch+absent};
}
if(require.main===module){
 const data={};
 for(const scene of scenes){
   const {source,s,parts,palette,errors}=build(scene);
   data[scene.number]={source,s,parts,palette};
   console.log(scene.number,'расхождений',errors,'суммы XOR',parts.slice(0,4).map(p=>p.counts.reduce((n,t)=>n+Math.max(t,0),0)));
 }
 fs.writeFileSync(path.join(__dirname,'data.js'),'const phaseReliefFrames='+JSON.stringify(data)+';\n');
}
module.exports={build,scenes};
