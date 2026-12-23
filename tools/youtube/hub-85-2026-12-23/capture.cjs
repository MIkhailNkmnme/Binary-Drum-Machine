'use strict';
// Run the actual Hub preset in an isolated local page. One raw sample per
// field cell, before phase placement. No installed application is modified.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {deflateRawSync}=require('node:zlib');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../../..'),out=path.resolve(process.argv[2]);
const dir=path.join(out,'source');
fs.mkdirSync(dir,{recursive:true});
const scene=require('../../mayatnik-journal/level-bit-6-512/scene.json');
const side=Number(process.env.SIDE||-1),count=Number(process.env.COUNT||3000);
scene.frame=0;scene.fitWindow=true;
scene.hubView={grid:true,phaseCount:85,side,direction:side};
const hash=Buffer.from(JSON.stringify(scene)).toString('base64url');
const entry='/mayatnik/romb.html?hub=scene&snapshot=1&phaseGrid=1#romb='+hash+'&preset=level-bit-6-512';
const ext={'.js':'text/javascript','.css':'text/css','.html':'text/html','.ttf':'font/ttf','.svg':'image/svg+xml','.png':'image/png','.json':'application/json'};
const hook=`
  let movieBuffer;
  window.nextSample=(at,side)=>{
    while(frame<at)advanceFrame();
    const {W,H}=field;
    if(frame!==at || pending || hubSide!==side || !hubTreeActive() || W!==1023 || H!==W)
      throw Error(JSON.stringify({frame,at,hubSide,pending,W,H,fieldError,fitWindow}));
    if(!movieBuffer)movieBuffer={data:new Uint32Array(W*H),samples:createFlatSamples(W,true)};
    const raster=fieldRaster(0,0,1,fullFieldBounds()),marks=livePatternMarks();
    const {data,samples}=movieBuffer;
    paintFieldColors(raster,1,W,H,marks,data,samples);
    paintScopedStrobe(raster,0,0,1,W,H,marks,data);
    return data;
  };
`;
let received=0;
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(req.method==='POST'&&url.pathname==='/frame/'+received){
    const parts=[];for await(const part of req)parts.push(part);
    const data=Buffer.concat(parts);
    if(data.length!==1023*1023*4)throw Error('Missing pixels');
    const name=path.join(dir,String(received).padStart(4,'0')+'.rgba.deflate');
    fs.writeFileSync(name+'.part',deflateRawSync(data,{level:1}));
    fs.renameSync(name+'.part',name);
    if(received%20===0||received===count-1)console.log(new Date().toISOString(),received,side*received*16);
    received++;res.end('ok');return;
  }
  if(url.pathname==='/'){
    res.setHeader('Content-Type','text/html');
    return res.end('<!doctype html><style>*{margin:0;border:0}iframe{display:block;width:100vw;height:100vh}</style><iframe id="hubRhombSceneFrame" src="'+entry+'"></iframe>');
  }
  const file=path.resolve(root,'.'+url.pathname),type=ext[path.extname(file)];
  if(!file.startsWith(root+path.sep)||!type||!fs.existsSync(file)){res.writeHead(404);return res.end();}
  res.setHeader('Content-Type',type);
  if(file.endsWith('/mayatnik-rhomb-pendulum.js')){
    const marker='    window.captureHubDraftHash=';
    return res.end(fs.readFileSync(file,'utf8').replace(marker,hook+marker));
  }
  fs.createReadStream(file).pipe(res);
});
server.listen(0,'127.0.0.1',async()=>{
 let browser;
 try {
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--disable-dev-shm-usage','--disable-gpu']});
  const p=await browser.newPage({viewport:{width:1920,height:1080}});
  p.on('pageerror',e=>console.error(e.stack?.slice(0,400)));
  await p.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await p.goto(origin);
  const child=p.frames().find(f=>f.url().includes('/mayatnik/romb.html'));
  await child.waitForFunction(()=>{try{return window.captureHubSnapshot().frame===0}catch{return false}},null,{timeout:15000});
  await child.evaluate(async({count,side})=>{
    for(let i=0;i<count;i++){
      const body=window.nextSample(i*16,side);
      if(!(await fetch('/frame/'+i,{method:'POST',body})).ok)throw Error('Capture '+i);
    }
  },{count,side});
  if(received!==count)throw Error('Incomplete recording');
 }catch(e){console.error(e);process.exitCode=1}
 finally{await browser?.close();server.close()}
});
