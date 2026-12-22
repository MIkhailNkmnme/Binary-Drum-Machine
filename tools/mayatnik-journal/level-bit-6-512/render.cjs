// Export the original frame 703 for the gallery. The preset opens on frame 1.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {crc32, deflateSync} = require('node:zlib');
const app = path.resolve(__dirname, '../../../mayatnik');
const scene = require('./scene.json');
const id = path.basename(__dirname);
const target = path.join(app, 'preset-previews', id);
const lab = {};
require('node:vm').runInNewContext(fs.readFileSync(path.join(app, 'rhomb-ink-lab.js'), 'utf8'), {window:lab});
const ink = lab.RhombInkLab.create({storage:null});
ink.load(scene.ink, {persist:false});

const source = fs.readFileSync(path.join(app,'mayatnik-rhomb-pendulum.js'),'utf8').replace(/\r/g,'');
function routine(name) {
  const start = source.indexOf('  function ' + name + '(');
  if (start < 0) throw Error(name);
  return source.slice(start, source.indexOf('\n  }',start) + 4);
}
const methods = ['fieldLength','addBit','neighboringXor','drawPass','drawLowerPass',
  'finishMiddleAndLower'].map(routine).join('\n');
const build = new Function('MAYATNIK','options','inkLab','turns','last',methods + `
  const depth = options.rows / 2;
  const W = fieldLength(options.rows,options.factor,options.widthSubtractOne);
  const H = fieldLength(options.rows,options.heightFactor);
  const field = MAYATNIK.field(W,H,'empty');
  // Both axes run from 0 to 1022. Centre (511,511), top of a 511-row rhomb at 256.
  const cx=(W-1)/2, top=(H-(2*depth-1))/2;
  // The four arms of the clockwise path stay inside the field up to frame 703.
  const directions=[[0,-1],[1,0],[0,1],[-1,0]];
  inkLab.reset(field);
  for (let frame=0;frame<last;frame++) {
    const turn=turns.find(row=>row[0]===frame+1);
    const radius=Math.ceil(frame/4);
    const [dx,dy]=directions[(frame+3)%4];
    const x=cx+(turn ? turn[1] : dx*radius), y=top+(turn ? turn[2] : dy*radius);
    inkLab.begin(field,frame);
    drawPass(field,depth,x,x,options.buildMode,y,y,options,0,null,field.ink);
    inkLab.finishLevels(field);
  }
  return field;
`);
const field=build(require(path.join(app,'mayatnik-core.js')),scene.settings,ink,scene.manual.turns,scene.frame);
ink.updateTable([field],'Кадр',scene.frame,scene.lap);

// 7 + 9i, i=0..112 on both axes. Sample 56 is exactly the original centre.
const phase={factor:9,dx:7,dy:7,width:113,height:113,pixelScale:1,
  padding:{left:7,top:7,right:8,bottom:8}};
const tile=new Uint32Array(128*128);
const index=(x,y)=>(phase.padding.top+y)*128+phase.padding.left+x;
for (let y=0;y<phase.height;y++) for (let x=0;x<phase.width;x++) {
  const i=(phase.dy+phase.factor*y)*field.W+phase.dx+phase.factor*x;
  tile[index(x,y)]=ink.ink(field,i);
}
function mismatch(axis,mask) {
  let mismatchedPairs=0;
  for (let y=0;y<phase.height;y++) for (let x=0;x<phase.width;x++) {
    const i=index(x,y), j=axis==='vertical'?index(phase.width-1-x,y):index(x,phase.height-1-y);
    if (i<j && ((tile[i]^tile[j]) & mask)) mismatchedPairs++;
  }
  return {mismatchedPairs};
}
const axes=['vertical','horizontal'];
const stats=mask=>Object.fromEntries(axes.map(axis=>[axis,mismatch(axis,mask)]));
const symmetryProof={basis:'rendered occupied mask',occupied:stats(0xff000000),rgba:stats(0xffffffff)};
const entry={id,file:id+'.png',size:{width:128,height:128},phase,
  frame:scene.frame,openingFrame:1,source:{id,width:field.W,height:field.H,
    fieldWidth:field.W,fieldHeight:field.H,frame:scene.frame,openingFrame:1,
    renderer:'tools/mayatnik-journal/'+id+'/render.cjs'},
  axis:axes.filter(axis=>!symmetryProof.occupied[axis].mismatchedPairs),symmetryProof};
fs.writeFileSync(target+'.json',JSON.stringify(entry,null,2)+'\n');

// The ink engine packs R,G,B,A from the low byte to the high byte.
function chunk(tag,bytes) {
  const out=Buffer.alloc(12+bytes.length);
  out.writeUInt32BE(bytes.length);
  out.write(tag,4);
  bytes.copy(out,8);
  out.writeUInt32BE(crc32(out.subarray(4,-4)),out.length-4);
  return out;
}
const header=Buffer.alloc(13), rows=Buffer.alloc(128*513);
header.writeUInt32BE(128); header.writeUInt32BE(128,4);
header[8]=8; header[9]=6;
for (let y=0;y<128;y++) for (let x=0;x<128;x++)
  rows.writeUInt32LE(tile[y*128+x],y*513+1+x*4);
fs.writeFileSync(target+'.png',Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
  chunk('IHDR',header),chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]));
