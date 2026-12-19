'use strict';
// Запуск из каталога опыта. Берём функции приложения по имени из исходника этой версии.
const fs=require('node:fs'),path=require('node:path');
const app=path.resolve(__dirname,'../../mayatnik');
const read=f=>fs.readFileSync(path.join(app,f),'utf8');
const source=read('mayatnik-rhomb-pendulum.js');
const core=require(app+'/mayatnik-core.js'),edge=require(app+'/mayatnik-edge-flow.js');
function extract(name){
 const from=source.indexOf('  function '+name+'(');
 const end=source.indexOf('\n  }',from);
 if(from<0||end<0)throw Error(name);
 return source.slice(from,end+4);
}
const lab=read('rhomb-ink-lab.js');
const color=new Function(lab.slice(lab.indexOf('  const levelPalette='),lab.indexOf('  function create()'))+'\nreturn autoColor;')();
const original=JSON.parse(fs.readFileSync(__dirname+'/scene.json','utf8'));
const sceneText=source.split('if (soundDemo) {').at(-1).split('sharedScene=validateSharedScene(')[1].split(');')[0];
const soundScene=new Function('return '+sceneText)();
function engine(scene){
 const s=scene.settings,N=s.rows,depth=N/2,W=N*s.factor-Number(s.widthSubtractOne),height=N-1;
 const span=W-2*(depth-1),H=height+(s.bottomTriangle?span-1:0);
 if(s.horizontalMotion!=='pendulum'||s.verticalMotion!=='off'||s.buildMode!=='xor'||!s.singleMiddleRow||!s.lowerPairXor||
   scene.routes.some(p=>JSON.stringify(p)!=='[[0,false]]'))throw Error('Поддерживается совместный горизонтальный ход XOR без стыка');
 const field=core.field(W,H);field.ink=new Uint32Array(W*H);
 const body=['copyBit','addBit','neighboringXor','drawLowerPass','finishMiddleAndLower','drawPass','moveBranch','buildBottomTriangle'].map(extract).join('\n');
 const advance=new Function('field','options','MAYATNIK','MayatnikEdgeFlow','depth','span','height',
   `"use strict";let frame=0,endPaintedRow=0;
    const inkLab={levels:true},branches=[1,-1].map(direction=>({column:(field.W-1)/2,direction}));
    ${body}
    return ()=>{
     const branch=branches[frame%2];
     moveBranch(branch,span,depth-1,false);
     const oldEnd=endPaintedRow;
     drawPass(field,depth,branch.column,branch.column,'xor',0,0,options,0,null,field.ink);
     frame++;
     if(options.bottomTriangle)buildBottomTriangle(height,Math.max(height,oldEnd));
     return frame;
    };`)(field,s,core,edge,depth,span,height);
 return {field,advance};
}
module.exports={engine,color,original,soundScene};
const recorder=require('./sound.cjs');
const out=path.resolve(process.env.OUT||__dirname+'/../../../outputs/pendulum-812');
const {once}=require('node:events');
const list=[
 {key:'down-812',scene:original,first:1,last:812,still:812,fps:8,
  points:[63,137,193,257,321,385].flatMap(y=>Array.from({length:25},(_,i)=>[63+16*i,y]))},
 {key:'sound-3550',scene:soundScene,first:3548,last:4059,still:3558,fps:8,points:[[127,63]]}
];
async function movie(spec){
 const {key,scene,first,last,still,fps,points}=spec;
 fs.mkdirSync(out,{recursive:true});
 const {field,advance}=engine(scene),{W,H,val,ink}=field;
 const tones=recorder({field,first,last,fps,points});
 const palette=Array.from({length:last+1},(_,v)=>Number.parseInt(color(v).slice(1),16));
 const stats=['frame,ones,zeros,free,height,down_rows'];
 for(let t=1;t<=last;t++){
  advance();
  if(t<first)continue;
  tones.sample(t);
  const rgb=Buffer.alloc(val.length*3);
  let ones=0,zeros=0,top=H,bottom=-1;
  for(let j=0;j<val.length;j++){
   if(val[j]<0)continue;
   const y=Math.floor(j/W);
   if(y<top)top=y;
   if(y>bottom)bottom=y;
   if(!val[j]){zeros++;continue}
   ones++;
   const value=palette[ink[j]];
   rgb[3*j]=value>>16;rgb[3*j+1]=value>>8;rgb[3*j+2]=value;
  }
  stats.push([t,ones,zeros,val.length-ones-zeros,bottom-top+1,Math.max(0,bottom-126)].join(','));
  if(t===still)await require('sharp')(rgb,{raw:{width:W,height:H,channels:3}}).resize(W*(W===511?2:4),H*(W===511?2:4),{kernel:'nearest'}).png().toFile(__dirname+'/'+key+'.png');
  if(!process.stdout.write(rgb))await once(process.stdout,'drain');
 }
 fs.writeFileSync(__dirname+'/'+key+'-frames.csv',stats.join('\n')+'\n');
 const meta={key,W,H,first,last,still,fps,seconds:(last-first+1)/fps,sound:tones.save(key,out)};
 fs.writeFileSync(__dirname+'/'+key+'.json',JSON.stringify(meta,null,2)+'\n');
 console.error(key,meta.seconds,meta.sound.tones,meta.sound.distinct);
}
if(require.main===module)movie(list.find(m=>m.key===process.argv[2])).catch(e=>{console.error(e);process.exitCode=1});
