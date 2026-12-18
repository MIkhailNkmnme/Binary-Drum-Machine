'use strict';
// Run node build.cjs with the VIDEO_RUNTIME described by ../square-26/build.cjs.
// Render the original assembly and its sublattices with the actual Pendulum engine.
const fs=require('node:fs'),path=require('node:path');
const createModel=require('../square-26/build.cjs'),scene=require('./scene.json');
const editor=fs.readFileSync(path.resolve(__dirname,'../../../mayatnik/mayatnik-rhomb-free-phases.js'),'utf8');
const start=editor.indexOf('  function sideMotionRuns('),end=editor.indexOf('  function sideMotionControls(');
if(start<0||end<=start)throw Error('Missing motion routine');
const offset=new Function(editor.slice(start,end)+'\nreturn sideMotionOffset;')();

// createModel installs this function inside the engine, alongside its original render routines.
function initialize(){
  const base=scene.settings.freeSidePositions,motions=scene.settings.freeSideMotions;
  let positions=base;
  sideEditor={capture:()=>base,captureFrame:()=>positions,captureMotions:()=>motions};
  halfPhaseMode=()=>true;
  const place=freeSidePlacement;
  let selected;
  // paintSidePhaseTiles obtains its input via this accessor, with unchanged
  // blending, row sampling and phase recolouring for either kind of selection.
  freeSidePlacement=()=>selected;
  return function renderStep(t,points,put){
    while(frame<t)advancePass();
    positions=points;
    const bounds=sidePhaseBounds(), all=place(sideAssemblySources(),positions,false);
    const marks=updatePatternMarks(createPatternPainter()), paint=prepareAssemblyPaint(marks);
    const steps={};
    for(const f of [2,4]){
      const order=nestedPhaseOrder(f);
      steps[f]=Array.from({length:f*f},(_,k)=>order.at(k));
    }
    const items=[];
    const pad=n=>Math.ceil(n/4)*4;
    function pack(layout,box,meta,left,top){
      selected=layout;
      const {x,y,W,H}=box;
      const pixels=new Uint32Array(W*H);
      const bits=composeSideRaster({width:W,height:H,pixels},-x,-y,1,paint,marks,layout,null,false,true);
      let zero=0,one=0;
      for(const v of bits){zero+=v===0;one+=v===1;}
      items.push({...meta,x:x-bounds.x,y:y-bounds.y,w:W,h:H,left,top,zero,one});
      put(pixels,W,H,left,top);
      for(const factor of [2,4]){
        const width=Math.ceil(W/factor),height=Math.ceil(H/factor);
        const tiles=steps[factor].map(id=>({dx:id%factor,dy:Math.floor(id/factor),words:new Uint32Array(width*height)}));
        paintSampledTiles(tiles,{factor,width,height,left:0,top:0,sides:box},false,true);
        const y0=top+(factor===2?1:2)*pad(H);
        tiles.forEach(({words},i)=>put(words,width,height,left+i%factor*width,y0+Math.floor(i/factor)*height));
      }
    }
    pack(all,bounds,{slot:0,frame:t},0,0);
    const size=rhombRows(), single={W:size,H:size,blend:all.blend,recolor:bounds.recolor};
    const tiles=all.tiles.concat(all.previousTiles);
    for(let i=0;i<tiles.length;i++){
      const tile=tiles[i], [cx,y]=tile;
      const age=i<4?0:Math.floor((tiles.length-1-i)/4)+1;
      const at=t-age,slot=4*sideSlot(at||1)+i%4+1;
      const layout={tiles:i<4?[tile]:[],previousTiles:i<4?[]:[tile],blend:all.blend};
      const box={...single,x:cx-Math.floor(size/2),y};
      pack(layout,box,{slot,frame:at},i%8*pad(size),3*pad(bounds.H)+Math.floor(i/8)*3*pad(size));
    }
    return {items,steps};
  };
}
const {render,close,createCanvas,ImageData}=createModel(scene,initialize);
const index={frames:[],steps:null};
const strip=createCanvas(132*11,66*3),preview=createCanvas(1048,505);
try{
  for(let t=0;t<=32;t++){
    const points=scene.settings.freeSidePositions.map(([x,y,...rest],i)=>{
      const [dx,dy]=offset(scene.settings.freeSideMotions[i],t);
      return [x+dx,y+dy,...rest];
    });
    const blocks=[];
    const {items,steps}=render(t,points,(words,w,h,x,y)=>blocks.push({words,w,h,x,y}));
    const canvas=createCanvas(Math.max(...blocks.map(a=>a.x+a.w)),Math.max(...blocks.map(a=>a.y+a.h)));
    const ctx=canvas.getContext('2d');
    for(const {words,w,h,x,y} of blocks)
      ctx.putImageData(new ImageData(new Uint8ClampedArray(words.buffer),w,h),x,y);
    fs.writeFileSync(path.join(__dirname,'frames',t+'.png'),canvas.toBuffer('image/png'));
    strip.getContext('2d').drawImage(canvas,0,0,1048,505,(t%11)*132,Math.floor(t/11)*66,132,64);
    if(t===scene.frame)preview.getContext('2d').drawImage(canvas,0,0);
    index.frames.push(items);index.steps=steps;
    console.log(t,items.length-1,items[0].w,items[0].h,items[0].one);
  }
  fs.writeFileSync(path.join(__dirname,'thumbs.png'),strip.toBuffer('image/png'));
  fs.writeFileSync(path.join(__dirname,'preview.png'),preview.toBuffer('image/png'));
  fs.writeFileSync(path.join(__dirname,'index.json'),JSON.stringify(index)+'\n');
}finally{close();}

