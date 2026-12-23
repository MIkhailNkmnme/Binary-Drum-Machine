'use strict';
// Render the Hub's own two canvas layers on an offline origin. No page changes on disk.
const fs=require('node:fs'), path=require('node:path'), http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'../../..'), out=path.resolve(process.argv[2]);
const {scene}=require('./scene.json');
const saved=scene.frame, guide=scene.hubView.guide, fps=24, period=fps/8;
scene.frame=0;
scene.hubView.direction=1;
// Anchor the 125 ms guide clock to the offset in the supplied frame.
if (!guide.auto || guide.motion.direction!==9 || guide.motion.linked || guide.motion.axis!==0) throw Error('Expected automatic XY guide');
guide.auto=false;
for(const i of [0,1])guide.motion.cuts[i]+=Math.floor(saved/period);
const hash=Buffer.from(JSON.stringify(scene)).toString('base64url');
const entry='/mayatnik/romb.html?hub=scene&snapshot=1&phaseGrid=1#romb='+hash+'&preset=level-bit-6-512';
const ext={'.js':'text/javascript','.css':'text/css','.html':'text/html','.ttf':'font/ttf','.svg':'image/svg+xml','.png':'image/png','.json':'application/json'};
const frames=path.join(out,'frames');
fs.mkdirSync(frames,{recursive:true});
let received=0;
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if (req.method==='POST' && url.pathname==='/frame/'+received) {
    const parts=[]; for await(const part of req)parts.push(part);
    const data=Buffer.concat(parts);
    if(data.readUInt32BE(16)!==1920 || data.readUInt32BE(20)!==1080)throw Error('Raster size');
    fs.writeFileSync(path.join(frames,String(received).padStart(4,'0')+'.png'),data);
    if (received%64===0||received===saved)console.log(new Date().toISOString(),received,data.length);
    received++; res.end('ok'); return;
  }
  if (url.pathname==='/') {
    res.setHeader('Content-Type','text/html');
    return res.end('<!doctype html><style>*{border:0;margin:0}iframe{width:100vw;height:100vh;display:block}</style><iframe id="hubRhombSceneFrame" src="'+entry+'"></iframe>');
  }
  const file=path.resolve(root,'.'+url.pathname);
  const type=ext[path.extname(file)];
  if(!file.startsWith(root+path.sep)|| !type || !fs.existsSync(file)){res.writeHead(404);return res.end();}
  res.setHeader('Content-Type',type);
  if(file.endsWith('/mayatnik-rhomb-pendulum.js')) {
    const hook=`
      window.exportStep=(n,move)=>{
        if(n)advanceFrame();
        if (frame!==n || pending || !hubSnapshot || field.W!==511 || field.H!==768)
          throw Error(JSON.stringify({frame,n,pending,hubSnapshot,W:field.W,H:field.H,fieldError}));
        if (move) screenGuide.nextForMovie();
        paint();
        const layer=byId("romb-screen-serpinski-layer");
        if(!layer || canvas.width!==1920 || canvas.height!==1080) throw Error('Missing canvas or grid '+canvas.width+'x'+canvas.height);
        return [layer,canvas];
      };
    `;
    return res.end(fs.readFileSync(file,'utf8').replace('screenGuide={\n      toggleDigits,','screenGuide={\n      nextForMovie:moveGrid, toggleDigits,')
      .replace('    window.captureHubDraftHash=',hook+'    window.captureHubDraftHash='));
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
  await child.evaluate(async period=>{
    const dest=document.createElement('canvas');
    dest.width=1920;dest.height=1080;
    const ctx=dest.getContext('2d',{alpha:false});
    for(let i=0;i<=1024;i++) {
      const [guide,field]=window.exportStep(i,i>0 && i%period===0);
      ctx.drawImage(guide,0,0);
      ctx.drawImage(field,0,0);
      const body=await new Promise(done=>dest.toBlob(done,'image/png'));
      if(!(await fetch('/frame/'+i,{method:'POST',body})).ok)throw Error('Frame '+i);
    }
  },period);
  if(received!==1025)throw Error('Incomplete recording');
 }catch(e){console.error(e);process.exitCode=1}
 finally{await browser?.close();server.close()}
});
