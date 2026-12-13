"use strict";
// Render the four native samples from the fixed scene. No screen capture, camera or guides.
const fs = require("node:fs"), path = require("node:path");
const {execFileSync} = require("node:child_process");
const {chromium} = require("playwright-core");
const root = path.resolve(__dirname,"../../.."), out = path.resolve(process.argv[2]);
const first=Number(process.argv[3]||0), end=Number(process.argv[4]||512);
const rev = "7fa1c8efee4700c9893ac172c540c2f6bce12f5a";
const read = name => execFileSync("git",["show",rev+":"+name],{cwd:root,maxBuffer:20*1024*1024});
const scene = read("mayatnik/romb-magnets-512.html").toString().match(/#romb=([\w-]+)/)[1];
const data=JSON.parse(Buffer.from(scene,"base64url"));
const large=Number(process.argv[5])===1024;
if(large){
  data.settings.rows=1024;
  data.settings.freeSidePositions=[[0,0,2],[0,788],[0,279],[279,279]];
  data.settings.freePhasePositions=[[630,0,2],[315,196,2],[946,196],[0,0]];
}
const url = "http://127.0.0.1/mayatnik/romb-2.html#romb="+Buffer.from(JSON.stringify(data)).toString("base64url");
function nativeFrame(target,layout) {
  if (frame>target || playing) throw Error("Unexpected clock "+frame);
  while (frame<target) advancePass();
  renderRhombs=sourceRhombs();
  const sample=phaseSampleWindow(2), {width:w,height:h}=sample;
  const factor=w/256;
  if ((factor!==1 && factor!==2) || h!==453*factor || phaseTiles.length!==4 || frame!==target) throw Error("Geometry changed");
  paintSampledTiles(phaseTiles,sample,true,true);
  const W=768*factor,H=592*factor, canvas=document.createElement("canvas");
  canvas.width=W; canvas.height=H;
  const ctx=canvas.getContext("2d"), image=ctx.createImageData(W,H);
  const rgb=new Uint32Array(image.data.buffer).fill(0xff000000), used=new Uint8Array(W*H);
  const bits=new Uint8Array(w*h*4/8);
  for(let i=0;i<4;i++){
    const [left,top,flip=0]=layout[i], {freeCells,words}=phaseTiles[i];
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const j=(flip&2?h-1-y:y)*w+(flip&1?w-1-x:x);
      const at=(top+(factor===1?1224:41)+y)*W+left+(factor===1?-474:39)+x;
      const cell=freeCells[j]&3;
      if(!cell){if(words[j]&&!used[at])rgb[at]=words[j]|0xff000000; continue}
      if(used[at])throw Error("Phase overlap at "+target);
      used[at]=1;rgb[at]=words[j]|0xff000000;
      const b=(i*h+y)*w+x;
      if(cell===2)bits[b>>3]|=1<<(b&7);
    }
  }
  ctx.putImageData(image,0,0);
  let packed="";
  for(let i=0;i<bits.length;i+=4096)packed+=String.fromCharCode(...bits.subarray(i,i+4096));
  return [canvas.toDataURL().split(",")[1],btoa(packed)];
}
(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||"C:/Program Files/Google/Chrome/Application/chrome.exe"});
  try {
    const page=await browser.newPage({viewport:{width:1600,height:1000}});
    page.on("pageerror",e=>console.error(e.message));
    await page.route("**/*",r=>{
      const u=new URL(r.request().url()), file=decodeURIComponent(u.pathname.slice(1));
      if (u.origin!=="http://127.0.0.1" || !/^[\w./-]+\.(html|js|css|svg|woff2?)$/.test(file) || file.includes("..") || !fs.existsSync(path.join(root,file)))return r.abort();
      let body=read(file);
      if(large && file.endsWith("rhomb-pattern-colors.js") && !process.env.STOCK) body=require("../side-constructor-1024-19-2026-12-13/fast-sides.cjs")(body.toString());
      if(file.endsWith("rhomb-pendulum.js")){
        const src=body.toString(), end=src.lastIndexOf("})();");
        body=src.slice(0,end)+"window.clockReady=()=>frame===5 && pending===0 && seekTarget===null && !playing;window.movieFrame="+nativeFrame.toString()+";\n})();";
      }
      const mime={html:"text/html",js:"text/javascript",css:"text/css",svg:"image/svg+xml"};
      return r.fulfill({body,contentType:mime[file.split(".").pop()]||"application/octet-stream"});
    });
    await page.goto(url);
    await page.waitForFunction(()=>window.clockReady?.() && document.querySelector("#romb-free-phases .phase-links [data-state=fixed]"),null,{timeout:90000});

    page.setDefaultTimeout(180000);
    for(let i=first;i<end;i++){
      const [png,mask]=await page.evaluate(([n,layout])=>window.movieFrame(n,layout),[data.frame+i*2,data.settings.freePhasePositions]);
      const base=path.join(out,String(i).padStart(3,"0"));
      fs.writeFileSync(base+".png",Buffer.from(png,"base64"));
      fs.writeFileSync(base+".bits",Buffer.from(mask,"base64"));
      if(i%16===0 || i===end-1)console.log(new Date().toISOString(),i);
    }
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
