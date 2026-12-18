'use strict';
// Render actual full field and four coloured phase rasters from the same scene.
const fs=require('node:fs'),path=require('node:path');
const code=fs.readFileSync(path.join(__dirname,'xnor.cjs'),'utf8').replace(/\r/g,'');
const setup=code.slice(0,code.indexOf('const dir=path.join(process.argv[2]'))
  .replace('const dom=new JSDOM','scene.settings.rows=2048;const dom=new JSDOM')
  .replace('const sample=phaseSampleWindow(2)', 'const sample={...phaseSampleWindow(2),top:0,left:0,height:1024}');
const work=process.argv[2],runtime=process.env.VIDEO_RUNTIME||path.join(process.env.LOCALAPPDATA,'Zerkalius/video-runtime-20261207');
fs.mkdirSync(work,{recursive:true});
const model=new Function('require','__dirname','process',setup+'\nreturn createModel;')(require,__dirname,process)(runtime);
console.log(model.W,model.H,model.width,model.height);
for(const t of [70,256,342]){
  const data=model.render(t);
  fs.writeFileSync(path.join(work,'frame-'+t+'-'+process.argv[3]+'.bin'),data);
  console.log(t,process.argv[3],data.length);
}
model.close();
