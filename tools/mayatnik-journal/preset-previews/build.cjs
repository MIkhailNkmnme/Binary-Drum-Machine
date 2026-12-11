'use strict';

// Exact lattice phases, never image resizing. Run one native renderer at a time.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const {spawnSync} = require('node:child_process');
const {createRequire} = require('node:module');
const root = path.resolve(__dirname, '../../..');
const runtime = process.argv[2];
const cache = process.argv[3];
if (!runtime || !cache) throw Error('node build.cjs RUNTIME CACHE [preset-id ...]');
const {createCanvas, ImageData, loadImage} = createRequire(path.resolve(runtime, 'package.json'))('@napi-rs/canvas');
const sandbox = {window:{}};
vm.runInNewContext(fs.readFileSync(path.join(root,'mayatnik/mayatnik-rhomb-video-presets.js'),'utf8'),sandbox);
const presets = sandbox.window.MayatnikRhombVideoPresets;
const ids = process.argv.slice(4);
const output = path.join(root,'mayatnik/preset-previews');
const SIZE = 128;
const frameOverrides = JSON.parse(fs.readFileSync(path.join(__dirname,'frames.json'),'utf8'));
fs.mkdirSync(output,{recursive:true});
fs.mkdirSync(cache,{recursive:true});
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

function metrics(values,w,h,empty) {
  let occupied=0,changes=0,vertical=0,horizontal=0,verticalActive=0,horizontalActive=0;
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    const a=values[y*w+x];
    if(a!==empty)occupied++;
    if(x && a!==values[y*w+x-1])changes++;
    if(y && a!==values[(y-1)*w+x])changes++;
    if(x<Math.floor(w/2)) {
      const b=values[y*w+w-1-x];
      if(a!==empty || b!==empty)verticalActive++;
      if(a!==b)vertical++;
    }
    if(y<Math.floor(h/2)) {
      const b=values[(h-1-y)*w+x];
      if(a!==empty || b!==empty)horizontalActive++;
      if(a!==b)horizontal++;
    }
  }
  return {occupied,changes,vertical:{mismatchedPairs:vertical,activePairs:verticalActive},
    horizontal:{mismatchedPairs:horizontal,activePairs:horizontalActive}};
}

function phase(source,meta,q,dx,dy,bits) {
  const w=Math.ceil((meta.width-dx)/q),h=Math.ceil((meta.height-dy)/q);
  const rgba=new Uint32Array(w*h),mask=new Uint8Array(w*h);
  const bitValues=bits?new Int8Array(w*h):null;
  let left=w,top=h,right=-1,bottom=-1;
  for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
    const from=(dy+y*q)*meta.width+dx+x*q,to=y*w+x;
    rgba[to]=source[from];
    mask[to]=source[from]>>>24 ? 1:0;
    if(mask[to]) {left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
    if(bits)bitValues[to]=bits[from];
  }
  if(right<left) {left=top=0;right=w-1;bottom=h-1;}
  const croppedW=right-left+1,croppedH=bottom-top+1;
  const crop=values=>{
    const out=new values.constructor(croppedW*croppedH);
    for(let y=0;y<croppedH;y++)out.set(values.subarray((top+y)*w+left,(top+y)*w+left+croppedW),y*croppedW);
    return out;
  };
  const pixels=crop(rgba),occupied=crop(mask),croppedBits=bits?crop(bitValues):null;
  const sourceLeft=dx+left*q,sourceTop=dy+top*q;
  return {q,dx,dy,w:croppedW,h:croppedH,rgba:pixels,mask:occupied,bitValues:croppedBits,
    sampleWidth:w,sampleHeight:h,crop:{left,top,right:w-1-right,bottom:h-1-bottom},sourceLeft,sourceTop,
    rgbaProof:metrics(pixels,croppedW,croppedH,0),occupiedProof:metrics(occupied,croppedW,croppedH,0),
    bitProof:bits?metrics(croppedBits,croppedW,croppedH,-1):null,
    congruent:{vertical:2*sourceLeft+(croppedW-1)*q===meta.occupiedBounds.left+meta.occupiedBounds.right,
      horizontal:2*sourceTop+(croppedH-1)*q===meta.occupiedBounds.top+meta.occupiedBounds.bottom}};
}

function choosePhase(source,meta,bits,sourceSymmetry) {
  let q=1;
  while(Math.ceil(meta.width/q)>SIZE || Math.ceil(meta.height/q)>SIZE)q*=2;
  // An even lattice step cannot preserve an axis between two source pixels.
  // The next odd step has a congruent residue for both integer and half-integer axes.
  if(q>1 && ((meta.occupiedBounds.right-meta.occupiedBounds.left+1)%2===0 ||
    (meta.occupiedBounds.bottom-meta.occupiedBounds.top+1)%2===0))q++;
  let maxOccupied=0,maxChanges=0;
  const candidates=[];
  for(let dy=0;dy<q && dy<meta.height;dy++) for(let dx=0;dx<q && dx<meta.width;dx++) {
    const item=phase(source,meta,q,dx,dy,bits);
    maxOccupied=Math.max(maxOccupied,item.occupiedProof.occupied);
    maxChanges=Math.max(maxChanges,item.rgbaProof.changes);
    // Keep measurements, reconstruct selected pixel arrays only after selection.
    delete item.rgba;delete item.mask;delete item.bitValues;
    candidates.push(item);
  }
  const eligible=candidates.filter(p=>p.occupiedProof.occupied>=Math.max(1,maxOccupied*.75) &&
    p.rgbaProof.changes>=maxChanges*.2);
  if(!eligible.length)throw Error('No nonempty informative phase '+meta.id);
  const originalGeometry=sourceSymmetry.bits||sourceSymmetry.occupied;
  const preservedAxes=['vertical','horizontal'].filter(axis=>originalGeometry[axis].mismatchedPairs===0);
  const rank=p=>{
    const axisError=(proof,axis)=>proof[axis].mismatchedPairs/Math.max(1,proof[axis].activePairs);
    const axes=preservedAxes.filter(axis=>p.congruent[axis]);
    const assess=preservedAxes.length && axes.length?axes:['vertical','horizontal'];
    const best=Math.min(...assess.map(axis=>axisError(p.bitProof || p.occupiedProof,axis)));
    const maskBest=Math.min(...assess.map(axis=>axisError(p.occupiedProof,axis)));
    const rgbBest=Math.min(...assess.map(axis=>axisError(p.rgbaProof,axis)));
    return [preservedAxes.length && !axes.length?1:0,best===0?0:maskBest===0?1:2,best,maskBest,rgbBest,-p.rgbaProof.changes,-p.occupiedProof.occupied,p.dy,p.dx];
  };
  eligible.sort((a,b)=>{const x=rank(a),y=rank(b);for(let i=0;i<x.length;i++)if(x[i]!==y[i])return x[i]-y[i];return 0;});
  const picked=eligible[0];
  return {...phase(source,meta,q,picked.dx,picked.dy,bits),selection:{candidates:candidates.length,
    eligible:eligible.length,maxOccupied,maxChanges,minimumOccupiedFraction:.75,minimumChangeFraction:.2,preservedSourceAxes:preservedAxes,
    ranking:'preserve congruence of exact source axes if present; exact bits first, otherwise exact occupied mask; minimum bit mismatch when available else occupied-mask mismatch; occupied mismatch; RGBA mismatch; maximum changes; maximum occupied'}};
}

function sourceAxes(source,meta,bits) {
  const b=meta.occupiedBounds,result={rgba:{},occupied:{},bits:bits?{}:null};
  for(const axis of ['vertical','horizontal']) {
    let rgba=0,occupied=0,bit=0,pairs=0;
    for(let y=b.top;y<=b.bottom;y++) for(let x=b.left;x<=b.right;x++) {
      const mx=axis==='vertical'?b.left+b.right-x:x;
      const my=axis==='horizontal'?b.top+b.bottom-y:y;
      if(axis==='vertical'?x>=mx:y>=my)continue;
      const i=y*meta.width+x,j=my*meta.width+mx;
      pairs++;if(source[i]!==source[j])rgba++;
      if(Boolean(source[i]>>>24)!==Boolean(source[j]>>>24))occupied++;
      if(bits && bits[i]!==bits[j])bit++;
    }
    result.rgba[axis]={mismatchedPairs:rgba,pairs};
    result.occupied[axis]={mismatchedPairs:occupied,pairs};
    if(bits)result.bits[axis]={mismatchedPairs:bit,pairs};
  }
  return result;
}

async function build(preset) {
  const base=path.join(cache,preset.id);
  if(!fs.existsSync(base+'.json') || JSON.parse(fs.readFileSync(base+'.json','utf8')).frame !== (frameOverrides[preset.id] ?? (preset.scene.frame || 1))) {
    const run=spawnSync(process.execPath,[path.join(__dirname,'render-native.cjs'),runtime,cache,preset.id],
      {cwd:root,encoding:'utf8',maxBuffer:8*1024*1024});
    if(run.status!==0)throw Error(preset.id+' native export failed\n'+run.stderr+'\n'+run.stdout);
    process.stdout.write(run.stdout);
  }
  const meta=JSON.parse(fs.readFileSync(base+'.json','utf8'));
  if(meta.sceneSha256!==hash(Buffer.from(JSON.stringify(preset.scene))))throw Error('Stale scene cache '+preset.id);
  const bytes=fs.readFileSync(base+'.rgba');
  if(hash(bytes)!==meta.rgbaSha256)throw Error('Native RGBA hash mismatch '+preset.id);
  const source=new Uint32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4);
  let occupiedLeft=meta.width,occupiedTop=meta.height,occupiedRight=-1,occupiedBottom=-1;
  for(let y=0;y<meta.height;y++) for(let x=0;x<meta.width;x++) if(source[y*meta.width+x]>>>24) {
    occupiedLeft=Math.min(occupiedLeft,x);occupiedRight=Math.max(occupiedRight,x);
    occupiedTop=Math.min(occupiedTop,y);occupiedBottom=Math.max(occupiedBottom,y);
  }
  meta.occupiedBounds={left:occupiedLeft,top:occupiedTop,right:occupiedRight,bottom:occupiedBottom};
  // The original bit plane is comparable only when export projection is identity.
  const sameGrid=meta.width===meta.fieldWidth && meta.height===meta.fieldHeight &&
    meta.bounds.left===0 && meta.bounds.top===0 && !preset.scene.settings.square &&
    !preset.scene.settings.fractalRhombs && !preset.scene.settings.fractalUpper &&
    !preset.scene.settings.fractalLower && !preset.scene.settings.cornerPhases &&
    !preset.scene.settings.selectedAssembly && !preset.scene.settings.patternOnly;
  const bitBytes=sameGrid?fs.readFileSync(base+'.bits'):null;
  if(bitBytes && hash(bitBytes)!==meta.bitsSha256)throw Error('Native bit hash mismatch '+preset.id);
  const bits=bitBytes?new Int8Array(bitBytes.buffer,bitBytes.byteOffset,bitBytes.byteLength):null;
  const sourceSymmetry=sourceAxes(source,meta,bits);
  const p=choosePhase(source,meta,bits,sourceSymmetry);
  const x=Math.floor((SIZE-p.w)/2),y=Math.floor((SIZE-p.h)/2);
  const canvas=createCanvas(SIZE,SIZE),context=canvas.getContext('2d');
  const result=new Uint32Array(SIZE*SIZE);
  for(let row=0;row<p.h;row++)result.set(p.rgba.subarray(row*p.w,(row+1)*p.w),(y+row)*SIZE+x);
  const rgba=new Uint8ClampedArray(result.buffer);
  context.putImageData(new ImageData(rgba,SIZE,SIZE),0,0);
  const png=canvas.toBuffer('image/png');
  const filename=preset.id+'.png';
  fs.writeFileSync(path.join(output,filename),png);
  // Decode delivered PNG and compare every pixel to the selected native phase.
  const decoded=await loadImage(png),verify=createCanvas(SIZE,SIZE).getContext('2d');
  verify.drawImage(decoded,0,0);
  const decodedBytes=verify.getImageData(0,0,SIZE,SIZE).data;
  if(hash(decodedBytes)!==hash(rgba))throw Error('PNG changed phase pixels '+preset.id);
  const exactAxes=proof=>proof?['vertical','horizontal'].filter(axis=>proof[axis].mismatchedPairs===0):[];
  const bitAxes=exactAxes(p.bitProof),occupiedAxes=exactAxes(p.occupiedProof);
  const axes=bitAxes.length?bitAxes:occupiedAxes;
  const basis=bitAxes.length?'source bits':occupiedAxes.length?'rendered occupied mask':p.bitProof?'source bits':'rendered occupied mask';
  const entry={id:preset.id,file:filename,size:{width:SIZE,height:SIZE},
    phase:{factor:p.q,dx:p.dx,dy:p.dy,width:p.w,height:p.h,pixelScale:1,
      originalSampleSize:{width:p.sampleWidth,height:p.sampleHeight},emptyBorderCrop:p.crop,
      firstSourcePixel:{x:p.sourceLeft,y:p.sourceTop},padding:{left:x,top:y,right:SIZE-p.w-x,bottom:SIZE-p.h-y}},
    axis:axes,frame:meta.frame,openingFrame:meta.openingFrame,source:{...meta,rgbaFile:undefined},
    symmetryProof:{basis,congruent:p.congruent,bitAxes,occupiedAxes,
      rgba:p.rgbaProof,occupied:p.occupiedProof,bits:p.bitProof,
      original:sourceSymmetry,
      warning:axes.length?null:'No exact informative congruent axial phase; minimum mismatch retained without mirroring.'},
    selection:p.selection,verification:{exactSourceSamples:p.w*p.h,pngRoundTripPixels:SIZE*SIZE,
      rgbaSha256:hash(rgba),pngSha256:hash(png),bytes:png.length}};
  fs.writeFileSync(path.join(output,preset.id+'.json'),JSON.stringify(entry,null,2)+'\n');
  console.log(JSON.stringify({id:preset.id,phase:p.q,dx:p.dx,dy:p.dy,axes,basis:entry.symmetryProof.basis,
    rgbaVertical:p.rgbaProof.vertical.mismatchedPairs,rgbaHorizontal:p.rgbaProof.horizontal.mismatchedPairs,bytes:png.length}));
}

function publishManifest() {
  const entries={};
  for(const p of presets) {
    const file=path.join(output,p.id+'.json');
    if(fs.existsSync(file))entries[p.id]=JSON.parse(fs.readFileSync(file,'utf8'));
  }
  fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify({version:1,size:{width:SIZE,height:SIZE},
    method:'one congruent lattice phase; original RGBA pixels at scale 1; integer centered transparent padding',
    generator:Object.fromEntries(['build.cjs','render-native.cjs','frames.json','frontend-template.js'].map(file=>
      [file,hash(fs.readFileSync(path.join(__dirname,file)))])),
    count:Object.keys(entries).length,presets:entries},null,2)+'\n');
  const compact=Object.fromEntries(Object.entries(entries).map(([id,p])=>[id,{frame:p.frame,...(p.source.animatrix ? {matrixPass:p.source.animatrix.pass} : {}),factor:p.phase.factor,
    dx:p.phase.dx,dy:p.phase.dy,axis:p.axis,basis:p.symmetryProof.basis,
    rgbaAxes:['vertical','horizontal'].filter(axis=>p.symmetryProof.rgba[axis].mismatchedPairs===0)}]));
  const template=fs.readFileSync(path.join(__dirname,'frontend-template.js'),'utf8');
  fs.writeFileSync(path.join(root,'mayatnik/mayatnik-rhomb-preset-previews.js'),template.replace('/*__ENTRIES__*/',JSON.stringify(compact,null,2)));
}

(async()=>{
  const selected=presets.filter(p=>!ids.length || ids.includes(p.id));
  selected.sort((a,b)=>a.scene.settings.rows-b.scene.settings.rows);
  for(const p of selected) {await build(p);publishManifest();}
})().catch(error=>{console.error(error);process.exitCode=1;});
