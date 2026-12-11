"use strict";
const fs=require('node:fs'),path=require('node:path');
const adapter=require('../lower-rectangle-512-20261211/render.cjs');
const runtime=path.join(process.env.LOCALAPPDATA,'Zerkalius/video-runtime-20261207');
const out=path.resolve(__dirname,'../../../../archive/renders/wallpapers-frame1024-20261211');
const scene=JSON.parse(fs.readFileSync(path.join(__dirname,'../lower-rectangle-512-20261211/scene.json'),'utf8'));
fs.mkdirSync(out,{recursive:true});
const model=adapter.createModel(runtime,scene);
try {
 const result=model.render(1024,{left:512,top:511,right:1535,bottom:1023});
 const proof=adapter.writePng(model,path.join(out,'native-frame-1024.png'),result);
 fs.writeFileSync(path.join(out,'native-frame-1024.rgba'),adapter.opaque(result.rgba));
 const data={version:1,source:'ordinary-pendulum',revision:adapter.revision,area:result.area,...proof};
 fs.mkdirSync(path.join(__dirname,'results'),{recursive:true});
 fs.writeFileSync(path.join(__dirname,'results/preview.json'),JSON.stringify(data,null,2)+'\n');
 console.log(JSON.stringify({...data,path:path.join(out,proof.file)}));
} finally {model.close();}
