// Local Playwright check for the rectangular player windows.
const {chromium}=require("playwright");
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const root=path.resolve(__dirname,"../../../..");
const sizes=process.argv.slice(2).map(Number);
if(!sizes.length)sizes.push(8,16,32,64,128,256,512,1024,2048,4096);
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const page=await browser.newPage({viewport:{width:1806,height:914},deviceScaleFactor:+process.env.DPR||1});
    const errors=[];
    page.on("pageerror",e=>{console.error(e);errors.push(e.message)});
    await page.route("**/*",route=>{
      const url=new URL(route.request().url()),file=path.resolve(root,"."+decodeURIComponent(url.pathname));
      if(url.origin!=="http://localhost"||!file.startsWith(root+path.sep)||!fs.statSync(file,{throwIfNoEntry:false})?.isFile())return route.abort();
      if(file===path.join(__dirname,"player.js")){
        const body=fs.readFileSync(file,"utf8").replace("document.body.append(host);",
          "window.probe=()=>({field,current,visibleDepth,sideWindows,sidePaths,board,palette,busy});document.body.append(host);");
        return route.fulfill({contentType:"text/javascript",body});
      }
      return route.fulfill({path:file});
    });
    const click=selector=>page.locator(selector).first().evaluate(b=>b.click());
    const shot=async name=>{
      if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,name+".png")});
    };
    async function check(n){
      const report=await page.evaluate(()=>{
        const {field,sideWindows,sidePaths,visibleDepth,board,palette}=probe();
        if(board)throw Error("Not rectangular");
        const main=document.querySelector('[data-pic="0"]').getBoundingClientRect();
        const rects=[main],sizes=[];
        let samples=0;
        for(const [tile,path] of sidePaths){
          if(path.length>visibleDepth)continue;
          const box=tile.getBoundingClientRect(),canvas=tile.firstElementChild;
          const {left,top,w,h,W,H}=sideWindows.get(tile);
          if(!box.width||!box.height||Math.abs(box.width*devicePixelRatio-w)>1||Math.abs(box.height*devicePixelRatio-h)>1)
            throw Error("Stretched canvas "+[path,box.width,box.height,w,h]);
          let dx=0,dy=0,stride=1;
          for(const id of path){if(id===2||id===4)dx+=stride;if(id>=3)dy+=stride;stride*=2}
          if(W!==Math.ceil((field.width-dx)/stride)||H!==Math.ceil((field.height-dy)/stride))
            throw Error("Wrong phase dimensions "+path);
          const rgba=canvas.getContext("2d").getImageData(0,0,w,h);
          const pixels=new Uint32Array(rgba.data.buffer);
          for(let y=Math.max(0,-top);y<Math.min(H,h-top);y++){
            for(let x=Math.max(0,-left);x<Math.min(W,w-left);x++){
              const v=field.pixels[(dy+y*stride)*field.width+dx+x*stride];
              if(!(v>>>24))continue;
              if(pixels[(top+y)*w+left+x]!== (palette.get(v)??v))throw Error("Cell mismatch "+[path,x,y]);
              samples++;
            }
          }
          if(path.length===1)sizes.push({w,h,W,H});
          rects.push(box);
        }
        let min=Infinity,max=0;
        for(const a of rects){
          let nearest=Infinity;
          for(const b of rects)if(a!==b){
            const gap=Math.max(a.left-b.right,b.left-a.right,a.top-b.bottom,b.top-a.bottom);
            nearest=Math.min(nearest,gap);
          }
          min=Math.min(min,nearest);max=Math.max(max,nearest);
        }
        return {width:innerWidth,depth:visibleDepth,min,max,samples,sizes};
      });
      console.log(n,report.width,report.depth,report.min,report.max,report.samples,JSON.stringify(report.sizes[0]));
      assert.ok(report.samples>0);
      assert.ok(report.min>=1.96&&report.max<=2.04,"gaps "+JSON.stringify(report));
      if(n===512&&report.depth===1&&report.width===1806)
        for(const s of report.sizes)assert.ok(s.w>=s.W&&s.h>=s.H);
    }
    for(const n of sizes){
      const at=n===512?503:Math.min(65,n*2+1);
      await page.goto("http://localhost/player.html?shape=rectangle&n="+n+"&at="+at+"&phases=4");
      await page.waitForFunction(at=>window.probe?.().field&&!probe().busy&&probe().current===at,at,{timeout:90000});
      await check(n);
      if(n===512){
        await shot("rect-503");
        await click('[data-shape="diamond"]');
        await page.waitForSelector("#pictures.board");
        await click('[data-shape="rectangle"]');
        await check(n);
        for(const width of [1806,1280,820,390]){
          await page.setViewportSize({width,height:914});
          for(const depth of [1,2,3]){
            await click('#phaseCount [data-depth="'+depth+'"]');
            await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
            await check(n);
            if(width===1806||width===390)await shot("rect-"+width+"-"+depth);
          }
        }
        await page.setViewportSize({width:1806,height:914});
      }
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
