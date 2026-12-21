// Static phase export for the vertical row-inward preset at N=512.
// NODE_PATH must include @napi-rs/canvas. No browser needed.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createCanvas, ImageData} = require('@napi-rs/canvas');
const root = path.resolve(__dirname, '../../..');
const app = path.join(root, 'mayatnik');
const core = require(path.join(app, 'mayatnik-core.js'));
const edges = require(path.join(app, 'mayatnik-edge-flow.js'));
const lab = {};
require('node:vm').runInNewContext(fs.readFileSync(path.join(app, 'rhomb-ink-lab.js'), 'utf8'), {window:lab});
const source = fs.readFileSync(path.join(app, 'mayatnik-rhomb-pendulum.js'), 'utf8').replace(/\r/g, '');
function routine(name) {
  const start = source.indexOf('  function ' + name + '(');
  if (start < 0) throw Error(name);
  return source.slice(start, source.indexOf('\n  }', start) + 4);
}
const functions = ['fieldLength', 'fractionAdjustment', 'fractionLength', 'moveBranch',
  'drawRowVertices', 'vertexRowBand', 'addBit', 'neighboringXor'].map(routine).join('\n');
const build = new Function('MAYATNIK','MayatnikEdgeFlow','options','lab','last',functions + `
  const d = options.rows / 2;
  const W = fieldLength(options.rows,options.factor,options.widthSubtractOne);
  const H = fractionLength(options.rows,options.heightFraction);
  const field = MAYATNIK.field(W,H,'empty'), x = (W-1)/2;
  const positions = H-(2*d-1)+1;
  const branches = [1,-1].map(direction=>({column:Math.floor((positions-1)/2),direction}));
  lab.reset(field);
  for (var frame=0;frame<last;frame++) {
    const branch = branches[frame%2];
    moveBranch(branch,positions,0,options.wrapY);
    lab.begin(field,frame);
    drawRowVertices(field,d,x,x,options.buildMode,branch.column,branch.column,options,0,null,field.ink);
    lab.finishLevels(field);
  }
  return field;
`);
const scene = require('./scene.json');
const ink = lab.RhombInkLab.create({storage:null});
ink.load(scene.ink,{persist:false});
const f = build(core,edges,scene.settings,ink,scene.frame);
// Full-frame counts determine the gradient and automatic depth before sampling.
ink.updateTable([f], 'Кадр', scene.frame, scene.lap);
const tile = new Uint32Array(128*128);
const phase = {factor:9,dx:7,dy:1,width:113,height:86,pixelScale:1,
  padding:{left:7,top:21,right:8,bottom:21}};
for (let y=phase.dy,ty=phase.padding.top;y<f.H;y+=phase.factor,ty++)
  for (let x=phase.dx,tx=phase.padding.left;x<f.W;x+=phase.factor,tx++)
    tile[ty*128+tx]=ink.ink(f,y*f.W+x);
const id = 'row-inward-512-392';
const target = path.join(app,'preset-previews',id);
const canvas = createCanvas(128,128);
canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(tile.buffer),128,128),0,0);
fs.writeFileSync(target+'.png',canvas.toBuffer('image/png'));
function mismatch(axis) {
  let mismatchedPairs=0;
  for (let y=0;y<phase.height;y++) for (let x=0;x<phase.width;x++) {
    const index=(x,y)=>(phase.padding.top+y)*128+phase.padding.left+x;
    const i=index(x,y);
    const j=axis==='vertical'?index(phase.width-1-x,y):index(x,phase.height-1-y);
    if (i<j && tile[i]!==tile[j]) mismatchedPairs++;
  }
  return {mismatchedPairs};
}
const symmetryProof={basis:'rendered occupied mask',rgba:{
  vertical:mismatch('vertical'),horizontal:mismatch('horizontal')}};
const entry={id,file:id+'.png',size:{width:128,height:128},phase,
  frame:scene.frame,openingFrame:scene.frame,source:{id,width:f.W,height:f.H,
    fieldWidth:f.W,fieldHeight:f.H,frame:scene.frame,openingFrame:scene.frame,
    renderer:'tools/mayatnik-journal/row-inward-512-392/render.cjs'},
  axis:['vertical'],symmetryProof};
fs.writeFileSync(target+'.json',JSON.stringify(entry,null,2)+'\n');
