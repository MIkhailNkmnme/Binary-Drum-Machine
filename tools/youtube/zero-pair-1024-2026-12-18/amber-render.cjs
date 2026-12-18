'use strict';
// Use the same native XNOR renderer as the five-window film. Read original
// colours at full resolution, and run the same rules on each sampled grid.
const fs=require('node:fs'),path=require('node:path');
const work=process.argv[2],N=Number(process.argv[3]||2048);
const scene=JSON.parse(fs.readFileSync(path.join(__dirname,'scene-xnor.json')));
const paper=require('../../../issledovanie/zero-pair-one/xnor-2048/colors.js').paper.map(c=>'#'+c);
Object.assign(scene.settings,{
  rows:N,bitPalette:paper.slice(1,3),patternPalette:paper.slice(3,5),
  adjacentFillColor:paper[5],patternAxisColor:paper[6],patternFourthColor:paper[7],
  patternArea:'diagonal',patternOnly:true,patternTransitions:true,transitionLevels:2,
  patternSkipRows:1,apexPaint:false,apexPaintPrevious:false,patternSideColumns:true,
  phaseRecolor:true
});
scene.phase={factor:0,page:1};
scene.frame=N===1024?165:329;
scene.cameras[0]={x:N-.5,y:N/2-.5,scale:1};
const code=fs.readFileSync(path.join(__dirname,'xnor.cjs'),'utf8').replace(/\r/g,'');
const setup=code.slice(0,code.indexOf('    if(lane===4){'))
  .replace('scene=JSON.parse(fs.readFileSync(path.join(__dirname,"scene-xnor.json")))','scene=sampleScene')+
  `    return target=>{
      while(frame<target)advanceFrame();
      const {W,H,val}=field;
      const pixels=new Uint32Array(W*H),priority=new Uint8Array(W*H);
      phaseFactor=0;
      const marks=updatePatternMarks(createPatternPainter());
      const paint=prepareAssemblyPaint(marks);
      for(let y=0;y<H;y++)for(let x=0;x<W;x++){
        const i=y*W+x;
        if(val[i]>=0)paintAssemblyCell(pixels,priority,i,y,x,val[i],paint);
      }
      const layers=[pixels];
      if(W>2047){
        phaseFactor=2;
        const width=Math.ceil(W/2),height=Math.ceil(H/2);
        for(let i=0;i<4;i++){
          const tile={words:new Uint32Array(width*height),dx:i%2,dy:i>>1};
          paintSampledTiles([tile],{factor:2,width,height,left:0,top:0,sides:null},true);
          layers.push(tile.words);
        }
      }
      return layers;
    };
  }\`;
  scope.matchMedia=()=>({matches:false,addEventListener:noop});
  scope.cancelStroke=noop;
  scope.lane=4;
  const model=new Function(...Object.keys(scope),"return (\\n"+engine.slice(0,boundary)+adapter+"\\n})());")(...Object.values(scope));
  return {render:model,close:()=>window.close()};
}`;
const runtime=process.env.VIDEO_RUNTIME||path.join(process.env.LOCALAPPDATA,'Zerkalius/video-runtime-20261207');
fs.mkdirSync(work,{recursive:true});
const movie=process.argv[4]==='movie';
const program=movie ? setup.replace('const {W,H,val}=field;', 'return field.val;') : setup;
const model=new Function('require','__dirname','process','sampleScene',program+'\nreturn createModel;')(require,__dirname,process,scene)(runtime);
if(movie){
  const z=require('node:zlib');
  const folder=path.join(work,'fields');
  fs.mkdirSync(folder,{recursive:true});
  for(let t=70;t<2630;t++){
    const file=path.join(folder,t+'.z');
    if(fs.existsSync(file))continue;
    const bits=model.render(t);
    fs.writeFileSync(file+'.tmp',z.deflateSync(bits,{level:1}));
    fs.renameSync(file+'.tmp',file);
    if(t===70||t%100===0||t===2629)console.log(t,new Date().toISOString());
  }
  model.close();
  process.exit(0);
}
for(const t of N===1024?[165]:process.argv[4]?[Number(process.argv[4])]:[165,329,342,512]){
  const layers=model.render(t);
  for(const [i,pixels] of layers.entries())fs.writeFileSync(path.join(work,N+'-'+t+'-'+i+'.rgba'),pixels);
  console.log(N,t,layers.map(a=>a.length));
}
model.close();
fs.writeFileSync(path.join(work,'scene-'+N+'.json'),JSON.stringify(scene)+'\n');
