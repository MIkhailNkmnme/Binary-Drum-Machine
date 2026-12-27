'use strict';
// Извлекаем функции трёх движков из исходников репозитория при сборке.
const fs=require('fs'),vm=require('vm'),root=require('node:path').resolve(__dirname,'../..'),read=name=>fs.readFileSync(root+'/issledovanie/kvadrotron/'+name,'utf8');
const kv=read('kvadrotron.js'),segment=(s,e)=>kv.slice(kv.indexOf(s),kv.indexOf(e,kv.indexOf(s)+s.length));
const core=require(root+'/mayatnik/mayatnik-core.js');
const srcFile=fs.readFileSync(root+'/mayatnik/mayatnik-rhomb-pendulum.js','utf8');
const extract=name=>{
 const i=srcFile.indexOf('  function '+name+'(');
 const j=srcFile.indexOf('\n  }',i);
 if(i<0||j<0)throw Error(name);
 return srcFile.slice(i,j+4);
};
const scope={MAYATNIK:core,console,window:{},MayatnikEdgeFlow:require(root+'/mayatnik/mayatnik-edge-flow.js')};
vm.runInNewContext(fs.readFileSync(root+'/mayatnik/mayatnik-rhomb-area-fill.js','utf8'),scope);

vm.runInNewContext(read('dock.js').replace("return mount;","return {match,pendulum,triangles};")+ `
const classic=true,rowLimit=64,mid=64,units=128,halfHeight=32.5,sizes=[1,2,4,8,16,32,64,128,256],layerMask=1,stepMode="half",stepX=2,stepY=2,walk='together',walkButtons=[],frameRange=4,comparisonEdition=null,frameMasks=sizes.map(()=>3),tableHidden=sizes.map(()=>0),changes={},level=0,rule={value:'any'},rowFilter=null,visibleBandRow=()=>true,rowSelected=()=>true,bitColor=()=>'',kvPalette={original:()=>({})},centerPrefix=x=>x+'-',anchoredUnits=()=>true;
let shape='single',allFrames=true,solidBits=true,frameStep=0,countCache;
`+segment("const legacy103=","const comparison=")+segment("function phasesFor(","const topFrame=")+segment("const quarters=[","const readFrame=")+segment("const movingLevel=","// У примеров с фазами")+segment("function* squares(","// Единица занимает")+segment("const firstCenter=x=>Math.ceil(x-.5);","// Сравнение использует")+segment("function frameLayout(){","function makeLayers(")+segment("function writeTableBits(","function periodKey(")+segment("function dockingSource(){","if(dockDialog)")+`
const src=dockingSource(),models=[0,1,2,3].map(src.cubes);
const options={passSource:"normal",singleMiddleRow:true,lowerPairXor:true,middleRowMode:"single"};
const previousAlignments=new WeakMap(),fieldUnfold={mirrored:false,turned:false,xor:false};
${['alignedField','alignedIndex','copyBit','addBit','neighboringXor','drawLowerPass','finishMiddleAndLower','drawPass','motionStep','moveBranch'].map(extract).join('\n')}
let frame=0;
function romb(N,side){
 const depth=N/2,anchor=N-1,field=MAYATNIK.field(2*N-1,N-1);
 const branches=[side,-side].map(direction=>({column:anchor,direction}));
 return n=>{
  frame=n-1;
  const upper=branches[frame%2];
  moveBranch(upper,N+1,depth-1,false);
  drawPass(field,depth,upper.column,upper.column,'xor',0,0,options,0,null);
  return {...field,anchor};
 };
}
const edges=['original','up','down','left','right','triangleUp'];
function project(f,edge){
 const {W,H,anchor}=f;
 if(edge==='original')return f;
 fieldUnfold.edge=edge;
 const layout=alignedField({source:f,firstRow:0,endRow:H});
 const val=new Int8Array(W*H);
 for(let i=0;i<val.length;i++){
  const pos=alignedIndex(layout,Math.floor(i/W),i%W);
  val[i]=pos<0?-1:f.val[pos];
 }
 return {W,H,anchor,val};
}
this.calculate=(source,dir,save)=>{
 const stream=source?romb(source,dir):kvDock.pendulum(64,64,dir>0?'pend':'pendR');
 const results=[];
 for(let n=1;n<=64;n++){
  const f=stream(n);
  results.push(edges.map(edge=>{
   const p=project(f,edge);
   p.holes=kvDock.triangles(p,p.anchor);
   const r=kvDock.match(p,models[(n-1)%4],4,false,false);
   return save(p,r);
  }));
 }
 return results;
};
this.positions=models.map(layers=>layers.map(l=>[l.size,Array.from(l.positions)]));
`,scope);
const zlib=require('node:zlib');
const data={positions:scope.positions,sets:[]};
for(const N of [0,128])for(const direction of [1,-1]){
 const fields=[];
 const frames=scope.calculate(N,direction,(p,r)=>{
  const packed=Buffer.alloc(Math.ceil(p.val.length/4));
  for(let i=0;i<p.val.length;i++)packed[i>>2]|=(p.val[i]+1)<<(2*(i%4));
  fields.push(packed);
  return r.holes.map(h=>[h.x,h.top,h.h,h.vertices.reduce((v,c,i)=>v|Number(!!c.cubes.length)<<i,0)]);
 });
 const sum=frames[0].map((_,k)=>{
  const all=frames.flatMap(f=>f[k]);
  const complete=all.filter(a=>a[3]===15).length;
  return [all.length,complete,frames.filter(f=>f[k].some(a=>a[3]===15)).length];
 });
 console.log(N,direction,sum);
 if(direction===1)console.log(frames.slice(1,5).map(f=>f.map(a=>[a.length,a.filter(b=>b[3]===15).length].join('/'))));
 data.sets.push({N,direction,frames,field:zlib.gzipSync(Buffer.concat(fields)).toString('base64')});
}
fs.writeFileSync(__dirname+'/data.js','const study='+JSON.stringify(data)+';\n');
// Окна 3×3 в исходном Маятнике. Окна с незаписанными клетками пропускаем.
const {W,anchor}=core.geometry('pend',64,64),f=core.field(W,64),binary=new Set(),color=new Set();
for(let k=1;k<=64;k++){
 core.cone(f,anchor+core.offset('pend',k-1),64);
 const [lo,hi]=core.span('pend',k);
 const tint=f.val.map((v,i)=>v<0?-1:core.tint(Math.floor(i/W),i%W-anchor,v,lo,hi,false));
 for(let y=0;y<=61;y++)next:for(let x=0;x<=W-3;x++){
  let a=0,b=0;
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){
   const p=(y+i)*W+x+j;
   if(f.val[p]<0)continue next;
   a=2*a+f.val[p];b=3*b+tint[p];
  }
  binary.add(a);color.add(b);
 }
}
console.log('3×3',binary.size,color.size);
