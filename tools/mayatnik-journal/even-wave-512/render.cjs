// Offline export of these two vertical "Подряд" scenes only.
// Run with Node and @napi-rs/canvas available via NODE_PATH.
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
const functions = ['fieldLength', 'moveBranch', 'drawPass', 'finishMiddleAndLower',
  'drawLowerPass', 'addBit', 'neighboringXor'].map(routine).join('\n');
const build = new Function('MAYATNIK', 'MayatnikEdgeFlow', 'options', 'lab', 'last', functions + `
  const d = options.rows / 2, W = 2*d-1, H = fieldLength(options.rows, options.heightFactor);
  const f = MAYATNIK.field(W,H,'empty'), center = d-1;
  const positions = H-W+1;
  const branch = {column:Math.floor((positions-1)/2), direction:-1};
  lab.reset(f);
  for (var frame=0; frame<last; frame++) {
    lab.begin(f,frame);
    moveBranch(branch,positions,0,false);
    drawPass(f,d,center,center,options.buildMode,branch.column,branch.column,options,0,null,f.ink);
    lab.finishLevels(f);
  }
  return {f, top:branch.column};
`);
function png(file, w, h, words) {
  const canvas = createCanvas(w,h);
  canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(words.buffer),w,h),0,0);
  fs.writeFileSync(file, canvas.toBuffer('image/png'));
}
for (const n of [235,317]) {
  const scene = require('./' + n + '.json');
  const ink = lab.RhombInkLab.create({storage:null});
  ink.load(scene.ink, {persist:false});
  const options = {...scene.settings, triangleOnly:scene.manual?.tip === 'top'};
  const {f,top} = build(core,edges,options,ink,n);
  const {W,H,val} = f;
  const rgba = new Uint32Array(val.length);
  let occupied=0, visible=0;
  const bins = new Map();
  for (let i=0;i<val.length;i++) {
    if (val[i]<0) continue;
    occupied++;
    if (!(rgba[i]=ink.ink(f,i))) continue;
    visible++;
    bins.set(f.ink[i],(bins.get(f.ink[i])||0)+1);
  }
  // One 7 x 7 residue class through x=255 with equal margins in the source.
  const tile = new Uint32Array(128*128);
  for (let y=2,ty=9;y<H;y+=7,ty++)
    for (let x=3,tx=27;x<W;x+=7,tx++) tile[ty*128+tx]=rgba[y*W+x];
  const id = 'even-wave-512-' + n;
  const target = path.join(app,'preset-previews',id);
  png(target+'.png',128,128,tile);
  const mismatch = (axis) => {
    let mismatchedPairs = 0;
    for (let y=0;y<110;y++) for (let x=0;x<73;x++) {
      const i = (9+y)*128+27+x;
      const j = axis==='vertical' ? (9+y)*128+27+72-x : (9+109-y)*128+27+x;
      if (i<j && tile[i]!==tile[j]) mismatchedPairs++;
    }
    return {mismatchedPairs};
  };
  const symmetryProof = {basis:'rendered occupied mask',rgba:{
    vertical:mismatch('vertical'), horizontal:mismatch('horizontal')}};
  const entry = {id,file:id+'.png',size:{width:128,height:128},
    phase:{factor:7,dx:3,dy:2,width:73,height:110,pixelScale:1,
      padding:{left:27,top:9,right:28,bottom:9}},
    frame:n,openingFrame:n,source:{id,width:W,height:H,fieldWidth:W,fieldHeight:H,frame:n,
      openingFrame:n,renderer:'tools/mayatnik-journal/even-wave-512/render.cjs',occupied,visible},
    axis:['vertical'],symmetryProof};
  fs.writeFileSync(target+'.json',JSON.stringify(entry,null,2)+'\n');
  if (n===235) {
    const dir = path.join(root, 'issledovanie/even-wave-235');
    fs.mkdirSync(dir,{recursive:true});
    png(path.join(dir,'frame.png'),W,H,rgba);
    const table = [...bins].sort(([a],[b])=>a-b);
    fs.writeFileSync(path.join(dir,'levels.tsv'),'уровень\tклеток\n'+table.map(row=>row.join('\t')).join('\n')+'\n');
    console.log({W,H,top,occupied,visible,levels:bins.size,first:table.slice(0,8),last:table.at(-1)});
  }
}
