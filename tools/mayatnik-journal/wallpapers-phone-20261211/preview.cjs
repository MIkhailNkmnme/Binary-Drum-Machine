"use strict";
const fs=require('node:fs'),path=require('node:path');
const adapter=require('../lower-rectangle-512-20261211/render.cjs');
const runtime=path.join(process.env.LOCALAPPDATA,'Zerkalius/video-runtime-20261207');
const out=path.resolve(__dirname,'../../../../archive/renders/wallpapers-phone-20261211');
const scene=JSON.parse(fs.readFileSync(path.join(__dirname,'scene.json'),'utf8'));
fs.mkdirSync(out,{recursive:true});fs.mkdirSync(path.join(__dirname,'results'),{recursive:true});
const model=adapter.createModel(runtime,scene);
try {
 const crop={left:256,top:0,right:767,bottom:511};
 if(model.W!==1023||model.H!==511)throw Error('Unexpected field geometry');
 const files=[];
 for(const frame of [260,270]){
  const result=model.render(frame,crop),filename=path.join(out,`phone-source-${frame}.png`);
  files.push({...adapter.writePng(model,filename,result),area:crop});
  fs.copyFileSync(filename,path.join(__dirname,'results',path.basename(filename)));
 }
 fs.writeFileSync(path.join(__dirname,'results/preview.json'),JSON.stringify({version:1,sourceLinkFrame:260,screenshotFrame:270,revision:adapter.revision,files},null,2)+'\n');
 console.log(JSON.stringify({out,files}));
} finally {model.close();}
