// N = 512 · Сцена владельца. Запуск из каталога исследования, Node 22+.
// Источник расчёта — соответствующие функции РомбоМаятника 2 v0.602.
'use strict';
const fs=require('node:fs'), path=require('node:path'), z=require('node:zlib');
const {createHash}=require('node:crypto');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8').replace(/\r/g,'');
const write=(name,data)=>fs.writeFileSync(path.join(__dirname,name),data);
const src=read('../../mayatnik/mayatnik-rhomb-pendulum.js');
const core=read('../../mayatnik/mayatnik-core.js');
const flow=require('../../mayatnik/mayatnik-edge-flow.js');
const scene=JSON.parse(read('scene.json')), s=scene.settings;
const d=s.rows/2, W=s.rows*s.factor-Number(s.widthSubtractOne), H=2*d-1, area=W*H;
const keyFrames=[0,1,2,3,4,5,6,7,8,16,32,64,128,256,357,358,359,512,513,514,768,1025,1537,2049];
const measures=[],shots=[],firstHits=[];
let hits=0,firstFrame=null;
const program=core.replace('if (zeroPairOne && old === 0 && contribution === 0) return 1;',
  'if (zeroPairOne && old === 0 && contribution === 0) { onPair(i); return 1; }');
const M=new Function('onPair',program+'\nreturn MAYATNIK;')(i=>{
  hits++;
  if(firstFrame===null && firstHits.length<10) firstHits.push({x:i%W,y:Math.floor(i/W)});
});
function source(name){
  const a=src.indexOf('  function '+name+'(');
  if(a<0)throw Error('Нет функции '+name);
  return src.slice(a,src.indexOf('\n  }',a)+4);
}
const move=new Function('MayatnikEdgeFlow', 'let frame;'+source('moveBranch')+
  '\nreturn (b,t)=>{frame=t;moveBranch(b,'+(W-2*(d-1))+','+(d-1)+',false)};')(flow);
function run(options){
  const f=M.field(W,H,'empty');
  const draw=new Function('MAYATNIK','options',
    ['addBit','neighboringXor','drawLowerPass','drawPass','finishMiddleAndLower'].map(source).join('\n')+
    '\nreturn drawPass;')(M,options);
  return {bits:f.val,advance(x,t){
    draw(f,d,x,x,options.buildMode,0,0,options,0);
    if(t===1 && options.zeroPairOne) {
      for(let i=0;i<area;i++) if(f.val[i]===0) f.val[i]=-1;
    }
  }};
}
const main=run(s), control=run({...s,zeroPairOne:false});
const branches=[1,-1].map(direction=>({column:(W-1)/2,direction}));
const bytes=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b};
function chunk(name,data){
  const body=Buffer.concat([Buffer.from(name),data]);
  return Buffer.concat([bytes(data.length),body,bytes(z.crc32(body))]);
}
// Один пиксель исходного PNG соответствует одной клетке, без интерполяции.
function png(name,width,height,palette,at){
  const pixels=Buffer.alloc((width+1)*height);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)pixels[y*(width+1)+1+x]=at(x,y);
  write(name,Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([bytes(width),bytes(height),Buffer.from([8,3,0,0,0])])),
    chunk('PLTE',Buffer.from(palette.join(''),'hex')),chunk('IDAT',z.deflateSync(pixels,{level:9})),
    chunk('IEND',Buffer.alloc(0))]));
}
const colors=['06161e','236689','e1f2ec'], delta=['06161e','ffb764','5ee4cd','db86d7'];
const sha=bits=>createHash('sha256').update(bits).digest('hex');
fs.mkdirSync(path.join(__dirname,'frames'),{recursive:true});
if(require.main===module){
for(let t=0;t<=2049;t++){
  const branch=branches[(t-1)&1];
  hits=0;
  if(t){
    move(branch,t-1);
    main.advance(branch.column,t);control.advance(branch.column,t);
  }
  if(hits && firstFrame===null) {firstFrame=t;if(!keyFrames.includes(t))keyFrames.push(t);}
  const a=main.bits,b=control.bits;
  const pairs=new Uint32Array(9);
  for(let i=0;i<area;i++) pairs[3*(a[i]+1)+b[i]+1]++;
  const [ee,ez,eo,ze,zz,zo,oe,oz,oo]=pairs;
  const diff=area-ee-zz-oo;
  const row={t,x:branch.column,hits,diff,ones:oe+oz+oo,zeros:ze+zz+zo,empty:ee+ez+eo,
    refOnes:eo+zo+oo,refZeros:ez+zz+oz,refEmpty:ee+ze+oe,oneZero:oz+zo,oneEmpty:oe+eo,zeroEmpty:ez+ze};
  measures.push(row);
  if(!keyFrames.includes(t))continue;
  shots.push({...row,pairs:[...pairs],sha:sha(a),refSha:sha(b)});
  console.log(t,branch.column,hits,diff,row.ones,row.zeros,row.refOnes,row.refZeros,row.oneZero,row.oneEmpty,row.zeroEmpty);
  for(const [key,bits] of [['a',a],['b',b]])png('frames/'+key+t+'.png',W,H,colors,(x,y)=>bits[y*W+x]+1);
  png('frames/d'+t+'.png',W,H,delta,(x,y)=>{
    const i=y*W+x,v=a[i],u=b[i];
    return v===u?0:v+u===1?1:v+u===0?2:3;
  });
  if(t===scene.frame) png('preview.png',H,H,colors,(x,y)=>a[y*W+x+(W-H)/2]+1);
}
write('frames.csv',[Object.keys(measures[0]).join(','),...measures.map(r=>Object.values(r).join(','))].join('\n')+'\n');
const summary={W,H,frame:scene.frame,firstFrame,firstHits,shots,series:measures.map(r=>r.diff)};
write('data.json',JSON.stringify(summary)+'\n');
console.log(firstFrame,firstHits);
}
module.exports={W,H,area,move,run,read,write,png,scene,sha};
