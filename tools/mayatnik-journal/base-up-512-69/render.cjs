// Static export of the shared N=512 base-up triangle. Node 22+, no browser.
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

// Use the same field, colour counters and column alignment as Romb-2.
const source = fs.readFileSync(path.join(app,'mayatnik-rhomb-pendulum.js'),'utf8').replace(/\r/g,'');
function routine(name) {
  const start = source.indexOf('  function ' + name + '(');
  if (start < 0) throw Error(name);
  return source.slice(start, source.indexOf('\n  }',start) + 4);
}
const methods = ['fieldLength','moveBranch','copyBit','addBit','neighboringXor',
  'drawBaseUpTriangle','clearStartZeros','alignedField','alignedIndex'].map(routine).join('\n');
const build = new Function('MAYATNIK','options','inkLab','last',methods + `
  const d = options.rows / 2;
  const W = fieldLength(options.rows,options.factor,options.widthSubtractOne);
  // Unlimited Y starts at 2N-1. All 69 passes fit the initial field.
  const H = fieldLength(options.rows,2);
  const field = MAYATNIK.field(W,H,'empty'), x = (W-1)/2;
  const initial = Math.floor((H-d)/2); // verticalCenter() anchor in the engine
  const upper = {column:initial, direction:-1};
  inkLab.reset(field);
  for (var frame=0; frame<last; frame++) {
    inkLab.begin(field,frame);
    moveBranch(upper,null,0,false);
    drawBaseUpTriangle(field,d,x,x,options.buildMode,upper.column,upper.column,
      options,0,null,field.ink);
    if (!frame && options.emptyStart) clearStartZeros();
    inkLab.finishLevels(field);
  }
  const fieldUnfold = options.fieldUnfold;
  const layout = alignedField({source:field,firstRow:upper.column,endRow:initial+d});
  return {field,layout,alignedIndex};
`);
const {field,layout,alignedIndex} = build(require(path.join(app,'mayatnik-core.js')),scene.settings,ink,scene.frame);
ink.updateTable([field],'Кадр',scene.frame,scene.lap);

// x=256..766 contains the complete base. x=511 is on this phase.
// y=0 starts at the aligned upper edge. No colour interpolation or scaling.
const phase = {factor:5,dx:1,dy:0,width:103,height:65,pixelScale:1,
  padding:{left:12,top:31,right:13,bottom:32}};
const tile = new Uint32Array(128*128);
const index = (x,y) => (phase.padding.top+y)*128+phase.padding.left+x;
for (let y=0;y<phase.height;y++) for (let x=0;x<phase.width;x++) {
  const i = alignedIndex(layout,phase.factor*y,256+phase.factor*x);
  if (i>=0) tile[index(x,y)] = ink.ink(field,i);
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
  frame:scene.frame,openingFrame:scene.frame,source:{id,width:field.W,height:layout.sourceHeight,
    fieldWidth:field.W,fieldHeight:field.H,frame:scene.frame,openingFrame:scene.frame,
    firstRow:layout.block.firstRow,endRow:layout.block.endRow,firstSampleX:256,edge:scene.settings.fieldUnfold.edge,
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
