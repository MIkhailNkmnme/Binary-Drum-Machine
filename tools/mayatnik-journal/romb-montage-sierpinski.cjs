'use strict';
// Ромбомонтаж киноленты Серпинского · numerical investigation v0.001.
// node tools/mayatnik-journal/romb-montage-sierpinski.cjs [maximum-frame=8192]
// node tools/mayatnik-journal/romb-montage-sierpinski.cjs --preview
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const {gzipSync,deflateSync} = require('node:zlib');
const root = path.resolve(__dirname, '../..');
const output = path.join(root, 'issledovanie/romb-montage-sierpinski');
const commit = 'cf5e05ae376fb513ad77703b751caf906b076fd3';
const scene = JSON.parse(fs.readFileSync(path.join(output, 'scene.json'), 'utf8'));
const source = file => execFileSync('git', ['show', `${commit}:mayatnik/${file}`], {cwd:root, encoding:'utf8', maxBuffer:16*1024*1024});
const engine = source('mayatnik-rhomb-pendulum.js');
const coreSource = source('mayatnik-core.js'), edgeSource = source('mayatnik-edge-flow.js');
function exportsOf(code) { const module={exports:{}}; new Function('module','exports',code)(module,module.exports); return module.exports; }
const MAYATNIK = exportsOf(coreSource), MayatnikEdgeFlow = exportsOf(edgeSource);
const hash = data => createHash('sha256').update(data).digest('hex');
function extract(name) {
  const start=engine.indexOf(`  function ${name}(`);
  if(start<0) throw Error(`Missing pinned function ${name}`);
  const end=engine.indexOf('\n  function ',start+10);
  return engine.slice(start,end<0?undefined:end);
}
// These original engine functions own all state writes, simultaneous merging,
// lower XOR construction and route/contact decisions. Inactive scene branches
// are represented by explicit constants below; no live working-tree JS is read.
const names=['advanceBits','advanceAxis','moveBranch','currentWrap','currentWrapY','currentReverse','currentBounce',
  'simultaneousPasses','passAt','drawRhomb','buildPass','drawPass','drawLowerPass','neighboringXor',
  'axisPoint','lowerPoint','vertexStepPoint','initializeMotion','initializeRun','captureMotionState'];
function makeModel() {
  const s=scene.settings;
  if(s.rows!==1024||s.factor!=='fraction'||JSON.stringify(s.widthFraction)!=='{"numerator":2,"denominator":1,"adjustment":1}'||s.horizontalMotion!=='inward'||s.verticalMotion!=='off'||
    s.halves.x!=='together'||s.halves.y!=='together'||s.buildMode!=='xor'||!s.singleMiddleRow||!s.lowerPairXor||
    s.wrap||s.wrapY||s.bounceAtContact||s.triangleOnly||s.vertexRoute!=='ordinary'||s.fractalUpper||s.fractalLower||s.apexPaint||
    JSON.stringify(scene.routes)!=='[[[0,false]],[[0,false]],[[0,true]],[[0,false]]]') throw Error('This calculation is specialized to the saved scene.');
  return new Function('MAYATNIK','MayatnikEdgeFlow','scene', `
    const options={...scene.settings}, depth=options.rows/2;
    const fraction=options.widthFraction;
    const columns=Number(BigInt(options.rows)*BigInt(fraction.numerator)/BigInt(fraction.denominator)+BigInt(fraction.adjustment));
    const field=MAYATNIK.field(columns,2*depth-1,'empty');
    const anchor=(field.W-1)/2, selectedAssembly='', hubTriangleFeed=false;
    const openFieldWidth=false, openFieldHeight=false, verticalMotion={value:'off'};
    const routeChanges=new Map(scene.routes[0]),verticalRouteChanges=new Map(scene.routes[1]),reversalChanges=new Map(scene.routes[2]),bounceChanges=new Map(scene.routes[3]);
    let frame,column,branches,routeWrap,routeWrapY,routeReverse,routeBounce,jointPoints,spiral,firstPaintedRow,endPaintedRow,apexWave,statisticsState;
    const holeCountPainter=null,emptyFills=[],sequenceSearch=null,initialApexSeeds=null;
    const isVertical=()=>false,isHorizontal=()=>true,isJoint=()=>false,splitAxis=()=>false;
    const horizontalMode=()=> 'inward',pairedMotion=()=>true,fractalActive=()=>false,bounceActive=()=>false;
    const horizontalMargin=()=>depth-1,horizontalCenter=()=>anchor,verticalCenter=()=>0;
    const rhombRows=()=>2*depth-1,usesVertexRoute=()=>false,usesVertexSides=()=>false;
    const foldsPassHorizontally=()=>false,narrowVertical=()=>false,alternatesDirection=()=>false;
    const triangleSide=()=> 'both',vertexCorner=()=>0,invalidateContourRegions=()=>{};
    ${names.map(extract).join('\n')}
    initializeRun();
    return {advance:advanceBits, get frame(){return frame;}, get bits(){return field.val;},
      motion:()=>({...captureMotionState(), phase:frame%2, pendingRoutes:scene.routes.map(entries=>entries.filter(([at])=>at>=frame).map(([at,v])=>[at-frame,v]))}),
      dimensions:{width:field.W,height:field.H}};
  `)(MAYATNIK,MayatnikEdgeFlow,scene);
}
const bytes = model => Buffer.from(model.bits.buffer,model.bits.byteOffset,model.bits.byteLength);
const motionKey = model => JSON.stringify(model.motion());
function routeCycleFrom(records) {
  const seen=new Map();
  for(const record of records) {
    const key=JSON.stringify(record.motion);
    if(seen.has(key)) {
      const start=seen.get(key),period=record.frame-start;
      return {start,returned:record.frame,period,exactMotionEqual:true,
        previousMotionDifferent:JSON.stringify(records[start-1].motion)!==JSON.stringify(records[start-1+period].motion)};
    }
    seen.set(key,record.frame);
  }
  throw Error('No repeated motion state in scan.');
}
function writeFieldPng(model,file) {
  const {width,height}=model.dimensions,raw=Buffer.alloc(height*(1+4*width));
  const tones=scene.settings.bitPalette.map(hex=>[1,3,5].map(start=>parseInt(hex.slice(start,start+2),16)));
  for(let y=0;y<height;y++)for(let x=0;x<width;x++) {
    const bit=model.bits[y*width+x],offset=y*(1+4*width)+1+4*x;
    if(bit<0)continue;
    for(let c=0;c<3;c++)raw[offset+c]=tones[bit][c];raw[offset+3]=255;
  }
  function crc32(data) {let crc=-1;for(const byte of data){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^-1)>>>0;}
  function chunk(type,data) {const payload=Buffer.concat([Buffer.from(type),data]),head=Buffer.alloc(4),tail=Buffer.alloc(4);head.writeUInt32BE(data.length);tail.writeUInt32BE(crc32(payload));return Buffer.concat([head,payload,tail]);}
  const header=Buffer.alloc(13);header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;header[9]=6;
  fs.writeFileSync(file,Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]));
}
function preview() {
  const results=JSON.parse(fs.readFileSync(path.join(output,'results.json'),'utf8'));
  const {start,period}=results.fullStateCycle;
  const target=start+(scene.frame-start)%period,model=makeModel();
  while(model.frame<target)model.advance();
  const file=`frame-${target}.png`;writeFieldPng(model,path.join(output,file));
  console.log(JSON.stringify({file,frame:target,equivalentToSceneFrame:scene.frame,strobe:false,dimensions:model.dimensions}));
}
function main() {
  const limit=Number(process.argv[2]||8192), model=makeModel(), seen=new Map(), fullSeen=new Map(), records=[];
  const started=Date.now(); let candidate=null, fullCandidate=null, firstReturnBytes=null;
  for(let frame=0;frame<=limit;frame++) {
    const digest=hash(bytes(model)), motion=motionKey(model);
    records.push({frame,sha256:digest,motion:JSON.parse(motion)});
    if(!candidate&&seen.has(digest)) {
      candidate={start:seen.get(digest),returned:frame,period:frame-seen.get(digest),sameMotion:motion===JSON.stringify(records[seen.get(digest)].motion)};
      firstReturnBytes=Buffer.from(bytes(model));
      console.log(JSON.stringify({candidate,elapsedSeconds:(Date.now()-started)/1000}));
    }
    const fullKey=digest+'|'+motion;
    if(fullSeen.has(fullKey)) {
      fullCandidate={start:fullSeen.get(fullKey),returned:frame,period:frame-fullSeen.get(fullKey)};
      break;
    }
    if(!seen.has(digest)) seen.set(digest,frame);
    fullSeen.set(fullKey,frame);
    if(frame%128===0) console.log(JSON.stringify({frame,seconds:(Date.now()-started)/1000,branches:model.motion().branches}));
    model.advance();
  }
  fs.writeFileSync(path.join(output,'scan.json.gz'),gzipSync(JSON.stringify({commit,dimensions:model.dimensions,candidate,fullCandidate,records})+'\n'));
  if(!candidate||!fullCandidate) throw Error('No full-state return found within requested bound; scan saved.');
  const first=makeModel(); let exactField=false, fieldStartMotion, previousField;
  while(first.frame<=fullCandidate.start) {
    if(first.frame===candidate.start-1) previousField=Buffer.from(bytes(first));
    if(first.frame===candidate.start) {
      exactField=bytes(first).equals(firstReturnBytes);fieldStartMotion=first.motion();
    }
    if(first.frame===fullCandidate.start)break;
    first.advance();
  }
  const exactFull=bytes(first).equals(bytes(model))&&motionKey(first)===motionKey(model);
  if(!exactField||!exactFull) throw Error('Candidate failed exact full-field or full-state comparison.');
  const previousReturnFrame=candidate.returned-1;
  const prior=makeModel();while(prior.frame<previousReturnFrame)prior.advance();
  const mismatch=bytes(prior).findIndex((value,i)=>value!==previousField[i]);
  if(mismatch<0) throw Error('Earlier field onset exists.');
  const properDivisors=[];
  for(let d=1;d<candidate.period;d++)if(candidate.period%d===0)properDivisors.push({period:d,equal:records[candidate.start].sha256===records[candidate.start+d].sha256});
  if(properDivisors.some(item=>item.equal))throw Error('Period is not minimal.');
  const results={version:'0.001',engineCommit:commit,sourceHashes:{engine:hash(engine),core:hash(coreSource),edge:hash(edgeSource)},
    scope:{fullStateDefinition:'bit field plus motion; excludes sequence-search history and all UI/paint state',visualSearchCycleProven:false},
    sceneSha256:hash(fs.readFileSync(path.join(output,'scene.json'))),dimensions:model.dimensions,
    fieldCycle:{...candidate,exactBytesEqual:exactField,comparedBytes:bytes(model).length,minimalStart:true,minimalPeriod:true},
    fullStateCycle:{...fullCandidate,exactBytesEqual:exactFull,comparedBytes:bytes(model).length,minimalStart:true,minimalPeriod:true},
    fieldStartMotion,fieldReturnMotion:records[candidate.returned].motion,fullStartMotion:first.motion(),fullReturnMotion:model.motion(),
    earliestStartWitness:{frames:[candidate.start-1,previousReturnFrame],row:Math.floor(mismatch/model.dimensions.width),column:mismatch%model.dimensions.width,values:[previousField.readInt8(mismatch),prior.bits[mismatch]]},
    minimalPeriodWitnesses:properDivisors,
    displayedStep:scene.settings.step,
    routeCycle:routeCycleFrom(records),
    proof:{uniqueFieldsBeforeFirstReturn:candidate.returned,scanThrough:fullCandidate.returned,
      distinctFieldFrames:[0,candidate.returned-1],futureRuleConstantFrom:0,absoluteFrameExcluded:true,frameParityIncluded:true,
      renderingExcluded:['sequence-search highlights','wall-clock strobe','camera','UI state','recording']},
    elapsedSeconds:(Date.now()-started)/1000};
  fs.writeFileSync(path.join(output,'results.json'),JSON.stringify(results,null,2)+'\n');
  console.log(JSON.stringify(results,null,2));
}
if(require.main===module)process.argv[2]==='--preview'?preview():main();
module.exports={makeModel,bytes,motionKey,routeCycleFrom,hash,commit,scene};
