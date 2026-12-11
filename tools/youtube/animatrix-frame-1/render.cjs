"use strict";

const fs = require("node:fs"), path = require("node:path");
const {spawn,execFileSync,spawnSync} = require("node:child_process");
const {createHash} = require("node:crypto");
const {createModel,readScene,revision} = require("../animatrix-333-cycle/model.cjs");
const sha = bytes => createHash("sha256").update(bytes).digest("hex");

function parse(args) {
  const options = {ffmpeg:process.env.FFMPEG || "ffmpeg",runtime:process.env.ROMB_RUNTIME,
    scene:path.join(__dirname,"scene-frame-1-url.txt"),cycle:path.join(__dirname,"results/cycle.json"),
    layout:"single",output:null,report:null};
  for (let index=0;index<args.length;index+=2) {
    const key = args[index].slice(2);
    if (!Object.hasOwn(options,key) || !args[index].startsWith("--") || !args[index+1]) throw Error("Invalid option "+args[index]);
    options[key] = args[index+1];
  }
  if (!["single","square-stack"].includes(options.layout)) throw Error("Unknown layout "+options.layout);
  const square=options.layout==="square-stack";
  options.output??=path.resolve(square ? "animatrix-frame-1-passes-1-640-square-2048.mp4" : "animatrix-frame-1-passes-1-640-4k.mp4");
  options.report??=path.join(square ? path.join(__dirname,"../animatrix-frame-1-square") : __dirname,"results/render.json");
  return options;
}
function opaqueBlack(bytes) {
  const words = new Uint32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4);
  for (let i=0;i<words.length;i++) {
    const word=words[i],alpha=word>>>24;
    if (alpha===255) continue;
    if (!alpha) { words[i]=0xff000000; continue; }
    for (let n=4*i;n<4*i+3;n++) bytes[n]=Math.round(bytes[n]*alpha/255);
    bytes[4*i+3]=255;
  }
  return Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength);
}
function inspect(bin,file,width,height,count,fps) {
  const proc = spawnSync(bin,["-hide_banner","-nostdin","-nostats","-progress","pipe:1","-i",file,
    "-map","0","-c","copy","-f","null","-"],{encoding:"utf8",windowsHide:true,maxBuffer:4*1024*1024});
  if (proc.error || proc.status) throw proc.error || Error(proc.stderr);
  const header=proc.stderr.split("Stream mapping:")[0];
  const streams=header.split(/\r?\n/).filter(line=>/^\s*Stream #0:\d+/.test(line));
  const frames=Number([...proc.stdout.matchAll(/^frame=(\d+)\s*$/gm)].at(-1)?.[1]);
  if (streams.length!==1 || !streams[0].includes("Video: h264") || !streams[0].includes(width+"x"+height) ||
      !streams[0].includes(fps+" fps") || frames!==count) throw Error("Media stream mismatch: "+streams+" frames="+frames);
  const displayDuration=header.match(/Duration:\s*([\d:.]+)/)?.[1];
  if (!displayDuration) throw Error("Missing MP4 duration");
  const seconds=displayDuration.split(":").reduce((sum,t)=>60*sum+Number(t),0);
  if (Math.abs(seconds-count/fps)>.011) throw Error("MP4 duration mismatch: "+displayDuration);
  return {method:"FFmpeg all-stream copy to null, final progress frame count and MP4 input metadata",
    videoStreams:1,audioStreams:0,frames,containerDuration:displayDuration,videoStream:streams[0].trim()};
}
async function main() {
  const {runtime,ffmpeg,output,report,layout,scene:scenePath,cycle:cyclePath}=parse(process.argv.slice(2));
  const scene=readScene(scenePath),expected=JSON.parse(fs.readFileSync(cyclePath,"utf8"));
  if (scene.frame!==1 || scene.animatrix.sources[0].frame!==1 || scene.settings.strobeBits || scene.settings.strobePaint ||
      scene.settings.strobeAuto || scene.settings.strobeFrameMode!=="off") throw Error("Wrong release scene");
  const ffmpegVersion=execFileSync(ffmpeg,["-version"],{encoding:"utf8",windowsHide:true}).split(/\r?\n/)[0];
  const model=createModel(scene,runtime),{width:nativeWidth,height:nativeHeight}=model.geometry;
  const square=layout==="square-stack",copies=square ? 2 : 1;
  const width=square ? 2048 : 4096,height=square ? 2048 : 2160;
  const scale=Math.min(Math.floor(width/nativeWidth),Math.floor(height/(nativeHeight*copies)));
  const horizontalSpace=width-nativeWidth*scale,verticalSpace=height-nativeHeight*scale*copies;
  const left=Math.floor(horizontalSpace/2),top=Math.floor(verticalSpace/2);
  const {first:firstPass,last:lastPass,rate:fps}=expected.video,frames=lastPass-firstPass+1;
  if (model.W!==expected.nativeField.width || model.H!==expected.nativeField.height ||
      sha(model.seed)!==expected.nativeField.sha256 || scale<1 || firstPass!==1 ||
      expected.revision!==revision || expected.source.frame!==model.sourceFrame)
    throw Error("Native geometry/source mismatch");
  fs.mkdirSync(path.dirname(path.resolve(output)),{recursive:true});
  const partial=path.join(path.dirname(output),path.basename(output,".mp4")+".partial.mp4");
  // Both branches read the very same scaled RGB frame. Apply padding once, after stacking.
  const stack=square ? "split=2[upper][lower];[upper][lower]vstack=inputs=2," : "";
  const filter="scale="+nativeWidth*scale+":"+nativeHeight*scale+":flags=neighbor,format=rgb24,"+stack+"pad="+width+":"+height+":"+
    left+":"+top+":black,scale=iw:ih:out_color_matrix=bt709,format=yuv420p,setsar=1";
  const child=spawn(ffmpeg,["-hide_banner","-loglevel","error","-nostdin","-y","-f","rawvideo","-pixel_format","rgba",
    "-video_size",nativeWidth+"x"+nativeHeight,"-framerate",String(fps),"-i","pipe:0","-map","0:v:0","-an",
    "-filter_threads","2","-vf",filter,"-c:v","libx264","-threads","4","-preset","veryfast","-crf","16","-colorspace","bt709",
    "-color_primaries","bt709","-color_trc","bt709","-color_range","tv","-movflags","+faststart",partial],
    {stdio:["pipe","ignore","pipe"],windowsHide:true});
  let diagnostics="";
  child.stderr.on("data",data=>{diagnostics=(diagnostics+data).slice(-16000);});
  child.stdin.on("error",()=>{});
  const closed=new Promise(resolve=>{
    child.once("error",error=>resolve(error));
    child.once("close",code=>resolve(code===0 ? null : Error("FFmpeg "+code+": "+diagnostics)));
  });
  const sceneHash=sha(fs.readFileSync(scenePath)),witnesses=[],values=model.seed.slice();
  try {
    for (let pass=firstPass;pass<=lastPass;pass++) {
      model.step(values);
      const rgba=opaqueBlack(model.render(values,pass));
      if (pass===firstPass || pass===expected.cycle.mu || pass===lastPass)
        witnesses.push({pass,fieldSha256:sha(values),nativeRgbaSha256:sha(rgba)});
      await new Promise((resolve,reject)=>child.stdin.write(rgba,error=>error?reject(error):resolve()));
      if (pass%32===0 || pass===1) console.log(JSON.stringify({stage:"encode",pass,lastPass}));
    }
    model.step(values);
    if (sha(values)!==expected.proof.entryAndRepeatSha256) throw Error("Final periodic boundary changed");
    child.stdin.end();
    const error=await closed;
    if (error) throw error;
    const verification=inspect(ffmpeg,partial,width,height,frames,fps);
    const hash=createHash("sha256");
    for await (const chunk of fs.createReadStream(partial)) hash.update(chunk);
    const receipt={file:path.basename(output),sha256:hash.digest("hex"),bytes:fs.statSync(partial).size,
      width,height,layout,copies,frames,fps,durationSeconds:frames/fps,durationFraction:frames+"/"+fps,videoStreams:1,audioStreams:0,
      firstPass,lastPass,cycle:expected.cycle,sourceFrame:model.sourceFrame,sourceLap:0,sourceSHA256:expected.nativeField.sha256,
      scene:path.basename(scenePath),sceneFileSha256:sceneHash,revision,algorithm:scene.animatrix.algorithm,mode:scene.animatrix.mode,
      strobeBits:false,strobePaint:false,strobeAuto:false,strobeFrameMode:"off",nativeWidth,nativeHeight,integerScale:scale,
      padding:{left,right:horizontalSpace-left,top,bottom:verticalSpace-top},background:"#000000",videoCodec:"H.264",format:"yuv420p",
      colourMatrix:"bt709",encoder:"libx264",preset:"veryfast",crf:16,threads:4,ffmpegVersion,verification,witnesses};
    fs.mkdirSync(path.dirname(path.resolve(report)),{recursive:true});
    fs.renameSync(partial,output);
    fs.writeFileSync(report,JSON.stringify(receipt,null,2)+"\n");
    console.log(JSON.stringify({stage:"complete",file:output,sha256:receipt.sha256,bytes:receipt.bytes,frames}));
  } catch (error) {
    child.stdin.destroy();child.kill();
    throw Error(error.message+" "+diagnostics.trim(),{cause:error});
  } finally {model.close();}
}
if (require.main===module) main().catch(error=>{console.error(error.stack);process.exitCode=1;});
