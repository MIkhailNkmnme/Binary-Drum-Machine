/* v0.001 — exact native-size GIFs of the four factor-two residue classes.
   node tools/mayatnik-journal/scale-atlas-1024-q2.cjs [output-directory]
   Requires ffmpeg and @napi-rs/canvas in Zerkalius/video-runtime-20261207.
   No browser, quantization, interpolation, frame merging or atlas mutation. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {createHash} = require('node:crypto');
const {execFileSync, spawn} = require('node:child_process');
const {createRequire} = require('node:module');
const root = path.resolve(__dirname, '../..');
const commit = '4e31212190f4b13452992009c103c1de0b0260da';
const output = path.resolve(process.argv[2] || path.join(root, '../archive/renders/scale-atlas-1024-q2-2026-12-07'));
const sha = data => createHash('sha256').update(data).digest('hex');
const sourceFiles = [], loaded = new Map();
function pinned(name) {
  if (loaded.has(name)) return loaded.get(name).exports;
  const bytes = execFileSync('git', ['show', `${commit}:${name}`], {cwd:root, maxBuffer:32*1024*1024, windowsHide:true});
  sourceFiles.push({path:name, sha256:sha(bytes)});
  const module = {exports:{}};
  loaded.set(name, module);
  const requirePinned = relative => {
    if (!relative.startsWith('.')) throw Error(`Unexpected dependency ${relative}`);
    return pinned(path.posix.normalize(path.posix.join(path.posix.dirname(name), relative)));
  };
  vm.runInThisContext(`(function(module,exports,require){${bytes.toString('utf8')}\n})`, {filename:name})(module,module.exports,requirePinned);
  return module.exports;
}
function rgba(indices) {
  const pixels = Buffer.alloc(indices.length*4);
  for (let i=0;i<indices.length;i++) {
    const p=i*4, v=indices[i];
    if(v===1) {pixels[p+2]=139;pixels[p+3]=255;}
    else if(v===2) {pixels[p]=255;pixels[p+1]=233;pixels[p+2]=105;pixels[p+3]=255;}
    else if(v!==0) throw Error('Unexpected palette index');
  }
  return pixels;
}
const word=n=>[n&255,n>>>8&255];
// Exact three-colour GIF LZW: start at three bits, grow to twelve bits,
// clear only when the dictionary is full. No palette conversion is involved.
function lzw(indices) {
  const packed=Buffer.allocUnsafe(indices.length*2+32);
  const dictionary=new Int16Array(4096*4).fill(-1);
  let next=6, codeBits=3, accumulator=0, bits=0, length=0;
  function code(value) {
    accumulator|=value<<bits;bits+=codeBits;
    while(bits>=8){packed[length++]=accumulator&255;accumulator>>>=8;bits-=8;}
  }
  code(4);let prefix=indices[0];
  for(let i=1;i<indices.length;i++) {
    const value=indices[i],key=prefix*4+value,found=dictionary[key];
    if(found!==-1){prefix=found;continue;}
    code(prefix);
    // The decoder adds the preceding dictionary entry after reading this
    // code, so its width increase is one insertion behind the encoder.
    if(next===(1<<codeBits)&&codeBits<12)codeBits++;
    if(next<4096)dictionary[key]=next++;
    else {code(4);dictionary.fill(-1);next=6;codeBits=3;}
    prefix=value;
  }
  code(prefix);if(next===(1<<codeBits)&&codeBits<12)codeBits++;
  code(5);if(bits)packed[length++]=accumulator&255;
  const blocks=Buffer.allocUnsafe(length+Math.ceil(length/255)+2);
  let at=0;blocks[at++]=2;
  for(let i=0;i<length;i+=255){const n=Math.min(255,length-i);blocks[at++]=n;packed.copy(blocks,at,i,i+n);at+=n;}
  blocks[at++]=0;return blocks.subarray(0,at);
}
function writer(name,width,height) {
  const filename=path.join(output,name), fd=fs.openSync(filename,'wx');
  fs.writeSync(fd,Buffer.from([...Buffer.from('GIF89a'),...word(width),...word(height),0xf1,0,0,
    0,0,0, 0,0,139, 255,233,105, 0,0,0,
    33,255,11,...Buffer.from('NETSCAPE2.0'),3,1,0,0,0]));
  return {filename,name,width,height,frames:[],
    add(indices,number,delay){
      fs.writeSync(fd,Buffer.from([33,249,4,9,...word(delay),0,0,44,0,0,0,0,...word(width),...word(height),0]));
      fs.writeSync(fd,lzw(indices));
      this.frames.push({number,delayCentiseconds:delay,indicesSha256:sha(indices),rgbaSha256:sha(rgba(indices))});
    },
    finish(){fs.writeSync(fd,Buffer.from([59]));fs.closeSync(fd);}
  };
}
function inspectGif(filename) {
  const b=fs.readFileSync(filename), read16=p=>b.readUInt16LE(p);
  if(b.subarray(0,6).toString()!=='GIF89a')throw Error('GIF signature');
  const width=read16(6),height=read16(8),frames=[];
  let p=13+((b[10]&128)?3*(1<<((b[10]&7)+1)):0), control=null;
  const blocks=()=>{while(b[p])p+=1+b[p];p++;};
  while(p<b.length){
    const type=b[p++];if(type===59)break;
    if(type===33){const label=b[p++];if(label===249){if(b[p++]!==4)throw Error('GCE size');control={disposal:(b[p]>>>2)&7,transparent:!!(b[p]&1),delay:read16(p+1),transparentIndex:b[p+3]};p+=5;}else blocks();}
    else if(type===44){const x=read16(p),y=read16(p+2),w=read16(p+4),h=read16(p+6),flags=b[p+8];p+=9;if(flags&128)p+=3*(1<<((flags&7)+1));p++;blocks();frames.push({...control,x,y,width:w,height:h});}
    else throw Error(`Unexpected GIF block ${type}`);
  }
  return {width,height,frames};
}
async function verifyDecoded(file) {
  const metadata=inspectGif(file.filename);
  if(metadata.width!==file.width||metadata.height!==file.height||metadata.frames.length!==256)throw Error(`GIF dimensions/count: ${file.name}`);
  metadata.frames.forEach((frame,i)=>{
    if(frame.delay!==file.frames[i].delayCentiseconds||frame.disposal!==2||!frame.transparent||frame.transparentIndex!==0||frame.x||frame.y||frame.width!==file.width||frame.height!==file.height)throw Error(`GIF metadata ${file.name}/${i}`);
  });
  const size=file.width*file.height*4, frame=Buffer.allocUnsafe(size);
  let at=0,count=0,errorText='';
  const child=spawn('ffmpeg',['-v','error','-ignore_loop','1','-i',file.filename,'-map','0:v:0','-fps_mode','passthrough','-pix_fmt','rgba','-f','rawvideo','pipe:1'],{windowsHide:true,stdio:['ignore','pipe','pipe']});
  child.stderr.on('data',b=>errorText+=b.toString());
  const done=new Promise((resolve,reject)=>{child.on('error',reject);child.on('close',code=>code===0?resolve():reject(Error(errorText||`ffmpeg exit ${code}`)));});
  for await (const chunk of child.stdout) {
    for(let p=0;p<chunk.length;){const n=Math.min(size-at,chunk.length-p);chunk.copy(frame,at,p,p+n);at+=n;p+=n;
      if(at===size){
        // GIF stores no meaningful RGB beneath transparent pixels. Canonicalize
        // only alpha-zero pixels; visible RGB and every alpha remain exact.
        for(let j=0;j<size;j+=4)if(frame[j+3]===0)frame[j]=frame[j+1]=frame[j+2]=0;
        if(count>=file.frames.length||sha(frame)!==file.frames[count].rgbaSha256)throw Error(`Decoded pixel mismatch ${file.name}/${count}`);
        count++;at=0;
      }
    }
  }
  await done;if(at||count!==256)throw Error(`Decoded count ${file.name}: ${count}`);
  return {decoder:'ffmpeg',framesCompared:count,exactVisibleRgbAndAlpha:true,transparentRgbCanonicalizedToZero:true,delaysCentiseconds:metadata.frames.map(f=>f.delay),disposal:2};
}
async function main() {
  fs.mkdirSync(output,{recursive:true});
  const core=pinned('mayatnik/mayatnik-core.js'), construction=pinned('mayatnik/mayatnik-construction.js');
  const {phasePlan,phaseSourceIndex}=pinned('mayatnik/mayatnik-scale-stack-view.js');
  const {create,sample}=pinned('mayatnik/scale-atlases/source.js');
  const indexBytes=execFileSync('git',['show',`${commit}:mayatnik/scale-atlases/index-1024.json`],{cwd:root,maxBuffer:4*1024*1024,windowsHide:true});
  const index=JSON.parse(indexBytes);sourceFiles.push({path:'mayatnik/scale-atlases/index-1024.json',sha256:sha(indexBytes)});
  if(index.rows!==1024||index.width!==3070||index.height!==1024||index.frames.length!==256||index.frames.some((f,i)=>f.number!==(i+1)*4))throw Error('Unexpected atlas index');
  const source=create(core,construction,()=>{throw Error('Recording is not used for rows1024');});
  const phases=phasePlan(index.width,index.height,2).items;
  const files=[writer('atlas-1024-q2-all.gif',3070,1024),...phases.map(p=>writer(`atlas-1024-q2-phase-${p.dx}-${p.dy}.gif`,p.width,p.height))];
  const sourceFrames=[];let lastCombined;
  for(let i=0;i<index.frames.length;i++) {
    const number=index.frames[i].number,field=source.read(1024,number),tiles=phases.map(p=>sample(field,p,phaseSourceIndex,true));
    if(field.palette.join()!=='0,4287299584,4285131263')throw Error(`Palette changed: ${field.palette}`);
    const reconstructed=new Int8Array(field.pixels.length).fill(-2),combined=new Uint8Array(3070*1024);
    for(const tile of tiles){
      for(let y=0;y<tile.height;y++){
        combined.set(tile.raster.subarray(y*tile.width,(y+1)*tile.width),(tile.dy*512+y)*3070+tile.dx*1535);
        for(let x=0;x<tile.validWidth;x++)reconstructed[phaseSourceIndex(tile,x,y)]=tile.raster[y*tile.width+x]-1;
      }
    }
    const fieldBytes=Buffer.from(field.pixels.buffer,field.pixels.byteOffset,field.pixels.byteLength);
    if(!fieldBytes.equals(Buffer.from(reconstructed.buffer)))throw Error(`Reconstruction mismatch ${number}`);
    sourceFrames.push({number,fieldSha256:sha(fieldBytes),reconstructionExact:true,occupiedByPhase:tiles.map(t=>t.occupied)});
    const delay=Math.floor((i+1)*100/12)-Math.floor(i*100/12);
    files[0].add(combined,number,delay);tiles.forEach((t,j)=>files[j+1].add(t.raster,number,delay));
    lastCombined=combined;
    if(i%16===15)console.log(`rendered ${i+1}/256 (source frame ${number})`);
  }
  files.forEach(f=>f.finish());
  const runtime=path.join(process.env.LOCALAPPDATA,'Zerkalius/video-runtime-20261207/package.json');
  const {createCanvas,ImageData}=createRequire(runtime)('@napi-rs/canvas');
  const canvas=createCanvas(3070,1024),pixels=rgba(lastCombined);
  canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer,pixels.byteOffset,pixels.byteLength),3070,1024),0,0);
  const previewName='atlas-1024-q2-frame-1024.png';fs.writeFileSync(path.join(output,previewName),canvas.toBuffer('image/png'));
  const manifest={version:1,createdAt:new Date().toISOString(),engineCommit:commit,sourceFiles,sourceVersions:{atlasSource:'0.002'},rows:1024,sourceWidth:3070,sourceHeight:1024,factor:2,phaseWidth:1535,phaseHeight:512,phaseOrder:phases.map(({index,dx,dy})=>({index,dx,dy})),layout:'dx selects column, dy selects row; no gutters',paletteRgba:[[0,0,0,0],[0,0,139,255],[255,233,105,255]],firstFrame:4,lastFrame:1024,frameStep:4,frameCount:256,nominalFps:12,durationCentiseconds:2133,delayPatternCentiseconds:[8,8,9],loop:'infinite',quantization:false,interpolation:false,mergedFrames:false,sourceFrames,files:[],preview:{name:previewName,width:3070,height:1024,sourceFrame:1024,sha256:sha(fs.readFileSync(path.join(output,previewName)))},encoder:'exact indexed LZW, 3 to12bit codes, clear on full4096-entry dictionary; full frames, transparent index0, disposal2',ffmpegVersion:execFileSync('ffmpeg',['-version'],{encoding:'utf8',windowsHide:true}).split(/\r?\n/)[0]};
  for(const file of files){console.log(`verifying ${file.name}`);const verification=await verifyDecoded(file);manifest.files.push({name:file.name,width:file.width,height:file.height,bytes:fs.statSync(file.filename).size,sha256:sha(fs.readFileSync(file.filename)),frames:file.frames,verification});console.log(`verified ${file.name}: 256 exact frames`);}
  manifest.generator={path:'tools/mayatnik-journal/scale-atlas-1024-q2.cjs',sha256:sha(fs.readFileSync(__filename))};
  fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  fs.copyFileSync(__filename,path.join(output,'scale-atlas-1024-q2.cjs'));
  console.log(JSON.stringify({output,files:manifest.files.map(({name,bytes,sha256})=>({name,bytes,sha256})),durationSeconds:21.33}));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
