"use strict";
const fs=require("node:fs"), path=require("node:path"), {execFileSync}=require("node:child_process");
const {chromium}=require("playwright-core");
const root=path.resolve(__dirname,"../../.."), out=path.resolve(process.argv[2]);
const rev="24fc61d4a76542a708a1782817c00b1f60d275ad";
const url=fs.readFileSync(path.join(__dirname,"scene.html"),"utf8").match(/href="([^"]+)"/)[1];
const source=JSON.parse(Buffer.from(url.split("#romb=")[1],"base64url"));
const first=Number(process.argv[3]||0),end=Number(process.argv[4]||320);
const start={...source,frame:0};
function record(target){
  if(playing || pending || frame>target || strobeAuto || !strobeBits || strobePaint)throw Error("Clock or strobe");
  while(frame<target)advanceFrame();
  if(frame!==target||field.W!==4095||field.H!==1024)throw Error("Field");
  const c=document.getElementById("romb-field"), copy=document.createElement("canvas");
  copy.width=3000;copy.height=1024;
  if(c.width!==4200||c.height!==1327)throw Error([c.width,c.height].join("x"));
  const take=inv=>{
    strobe.manual=inv;updateStrobe(performance.now());paint();
    const ctx=copy.getContext("2d");
    ctx.clearRect(0,0,3000,1024);
    ctx.drawImage(c,600,152,3000,1024,0,0,3000,1024);
    return copy.toDataURL().split(",")[1];
  };
  const bits=new Int32Array(32);
  for(let i=0;i<field.val.length;i++)if(field.val[i]===1)bits[Math.floor(i/(4095*32))]++;
  return [take(false),take(true),Array.from(bits),document.querySelector("#romb-frame").textContent];
}
(async()=>{
 fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({channel:"chrome",headless:true});
 try{
  const p=await browser.newPage({viewport:{width:4200,height:1370}});
  p.on("pageerror",e=>console.error(e.message));
  await p.route("**/*",async r=>{
    const file=decodeURIComponent(new URL(r.request().url()).pathname.slice(1));
    if(!/^[\w./-]+\.(js|html|css|svg|woff2?)$/.test(file)||file.includes("..")||!fs.existsSync(path.join(root,file)))return r.abort();
    let body=execFileSync("git",["show",rev+":"+file],{cwd:root,maxBuffer:24*1024*1024});
    if(file.endsWith("mayatnik-rhomb-pendulum.js")){
      const js=body.toString(),at=js.lastIndexOf("})();");
      body=js.slice(0,at)+"window.record="+record.toString()+";window.ready=()=>!pending&&!playing&&frame===0;\n"+js.slice(at);
    }
    const mime={html:"text/html",js:"text/javascript",css:"text/css",svg:"image/svg+xml"};
    return r.fulfill({body,contentType:mime[file.split(".").pop()]||"application/octet-stream"});
  });
  await p.goto("http://127.0.0.1/mayatnik/romb-2.html#romb="+Buffer.from(JSON.stringify(start)).toString("base64url"));
  await p.waitForFunction(()=>window.ready?.(),null,{timeout:90000});
  await p.waitForTimeout(450);
  for(let i=first;i<end;i++){
    const n=source.frame+i*source.settings.step;
    const [a,b,rows,label]=await p.evaluate(n=>window.record(n),n);
    for(const [k,data] of [a,b].entries())fs.writeFileSync(path.join(out,(2*i+k)+".png"),Buffer.from(data,"base64"));
    fs.writeFileSync(path.join(out,i+".json"),JSON.stringify({n,rows,label}));
    if(i%5===0||i===first||i===end-1)console.log(new Date().toISOString(),i,label);
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
