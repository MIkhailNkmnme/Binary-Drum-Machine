const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const {chromium}=require("playwright-core");
const engine=require("../../mayatnik/mayatnik-rhomb-wave-match.js")();
const file=require("node:url").pathToFileURL(path.resolve(__dirname,"../../mayatnik/romb-2.html")).href;
const scenes=require("./scene.json");
async function main(){
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    const page=await browser.newPage({viewport:{width:1420,height:1060}});
    page.on("pageerror",e=>{throw e;});
    await page.addInitScript(()=>{
      let api;
      Object.defineProperty(window,"MayatnikWaveCopies",{configurable:true,get(){return api;},set(v){
        api=v;
        const mount=v.mount;
        v.mount=opts=>{window.getCells=opts.capture;return mount(opts);};
      }});
    });
    const grids=[];
    for(const scene of scenes){
      const hash="#romb="+Buffer.from(JSON.stringify(scene)).toString("base64url");
      await page.goto(file+"?source="+scene.frame+hash);
      await page.waitForFunction(n=>window.getCells && document.querySelector("#romb-wave-status")?.innerText.trim()==="Проход "+n &&
        !document.querySelector("#romb-wave-copy").hidden,scene.animatrix.pass,{timeout:90000});
      await page.waitForFunction(h=>{
        try{return window.getCells(0).image.height===h;}catch{return false;}
      },scene.frame===719?1278:1023,{timeout:60000,polling:300});
      const [width,height,left,top,pass,bytes]=await page.evaluate(()=>{
        const {image,cells,left,top,pass}=window.getCells(0);
        let s="";
        for(let i=0;i<cells.length;i+=32768)s+=String.fromCharCode(...cells.subarray(i,i+32768));
        return [image.width,image.height,left,top,pass,btoa(s)];
      });
      assert.equal(width,1023);
      assert.equal(pass,scene.animatrix.pass);
      const cells=Buffer.from(bytes,"base64");
      grids.push({left,top,width,height,cells});
      console.log(scene.frame,pass,width,height,left,top,cells.filter(v=>!v).length);
    }
    const [original,source]=grids;
    const parts=[original];
    for(const [left,top,matrix,expected] of [
      [0,-255,[1,0,0,1],403898],[0,0,[1,0,0,-1],227720],
      [-255,0,[0,-1,1,0],114189],[0,0,[0,1,-1,0],0]
    ]){
      parts.push({...engine.orient({...source,matrix}),left,top});
      const {total,count}=engine.gaps(parts,false);
      console.log({total,count});
      assert.equal(total,1023*1023);
      assert.equal(count,expected);
    }
    const cells=Buffer.concat([original.cells,source.cells]);
    const packed=Buffer.alloc(Math.ceil(cells.length/4));
    for(let i=0;i<cells.length;i++)packed[i>>2]|=cells[i]<<((i&3)*2);
    fs.writeFileSync(path.join(__dirname,"fields.bin"),packed);
  } finally {await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
