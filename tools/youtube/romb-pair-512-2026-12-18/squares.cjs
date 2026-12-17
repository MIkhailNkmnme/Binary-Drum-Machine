"use strict";
const fs=require("node:fs"),path=require("node:path"),{execFileSync}=require("node:child_process");
const {chromium}=require("playwright-core");
const root=path.resolve(__dirname,"../../.."),dest=path.resolve(process.argv[2]);
const rev="683ceeec6e65ad913890cda45f1eb29e6da98bcb";
const rel="issledovanie/romb-down-256/";
const read=f=>execFileSync("git",["show",rev+":"+rel+f],{cwd:root,maxBuffer:16e6}).toString();
const shots=JSON.parse(read("cycle512.json")).shots;
const dir=path.join(root,rel,"n512");
function render(source){
  const canvas=n=>Object.assign(document.createElement("canvas"),{width:n,height:n});
  const pixels=c=>new Uint32Array(c.getContext("2d").getImageData(0,0,c.width,c.height).data.buffer);
  const image=canvas(511);
  image.getContext("2d").drawImage(source,0,0);
  const original=pixels(image);
  const tiles=window.diamondLayouts[4].tiles.slice(-16);
  const pieces=tiles.map(t=>{
    const c=canvas(t.w);c.height=t.h;
    const ctx=c.getContext("2d"),im=ctx.createImageData(t.w,t.h);
    const out=new Uint32Array(im.data.buffer);
    let n=0;
    for(let j=t.dy;j<511;j+=t.step)for(let i=t.dx;i<511;i+=t.step)out[n++]=original[j*511+i];
    if(n!==t.w*t.h)throw Error("phase size");
    ctx.putImageData(im,0,0);return c;
  });
  const puzzle=TriangleAssembly.create(256,tiles,pixels);
  puzzle.load(pieces,{single:"left",double:"both"});
  const state=Array.from({length:32},(_,i)=>({pose:i*2,rot:((i>>1)+(i>>3))&1}));
  const poses=puzzle.solve(state);
  if(new Set(poses.map(p=>p>>1)).size!==32||poses.some(p=>p<0||p>63))throw Error("triangle permutation");
  state.forEach((item,i)=>item.pose=poses[i]);
  const c=canvas(1024);
  puzzle.draw(c.getContext('2d'),state);
  return {poses,stats:puzzle.inspect(state),png:c.toDataURL().split(",")[1]};
}
(async()=>{
 fs.mkdirSync(dest,{recursive:true});
 const browser=await chromium.launch({channel:"chrome",headless:true});
 try{
   const page=await browser.newPage();
   await page.addScriptTag({content:read("n512/layout.js")+"\n"+read("triangles.js")+"\nwindow.makePair="+render.toString()+";"});
   const records=[];
   for(const id of [66,1,256,...Array.from({length:256},(_,i)=>i+1).filter(i=>![66,1,256].includes(i))]){
     const f="romb-"+String(id).padStart(5,"0")+"-f"+shots[id-1]+".png";
     const input=fs.readFileSync(path.join(dir,"shots",f));
     const {poses,stats,png}=await page.evaluate(async u=>{
       const im=new Image();im.src=u;await im.decode();return window.makePair(im);
     },"data:image/png;base64,"+input.toString("base64"));
     fs.writeFileSync(path.join(dest,String(id).padStart(3,"0")+".png"),Buffer.from(png,"base64"));
     records[id-1]={id,frame:shots[id-1],poses,...stats};
     if(id%32===0||[66,1].includes(id))console.log("Shot",id,stats);
   }
   fs.writeFileSync(path.join(__dirname,"poses.json"),"[\n"+records.map(r=>JSON.stringify(r)).join(",\n")+"\n]\n");
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
