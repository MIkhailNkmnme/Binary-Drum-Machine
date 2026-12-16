// Run with Playwright from the repository root. No requests to external services.
const {chromium}=require("playwright");
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const root=path.resolve(__dirname,"../../../..");
const sizes=process.argv.slice(2).map(Number);
if(!sizes.length)sizes.push(8,16,32,64,128,256,512,1024,2048,4096);
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const page=await browser.newPage({viewport:{width:1792,height:900}});
    const errors=[];
    page.on("pageerror",e=>{console.error(e);errors.push(e.message)});
    await page.route("**/*",route=>{
      const url=new URL(route.request().url()),file=path.resolve(root,"."+decodeURIComponent(url.pathname));
      if(url.origin!=="http://localhost"||!file.startsWith(root+path.sep)||!fs.statSync(file,{throwIfNoEntry:false})?.isFile())return route.abort();
      if(file===path.join(__dirname,"player.js")){
        const body=fs.readFileSync(file,"utf8").replace("document.body.append(host);",
          "window.probe=()=>({rawField,current,chain,visibleDepth,schemeRows,schemeMeasures,scheme,board,busy});document.body.append(host);");
        return route.fulfill({contentType:"text/javascript",body});
      }
      return route.fulfill({path:file});
    });
    const click=selector=>page.locator(selector).first().evaluate(b=>b.click());
    const shot=async name=>{
      if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,name+".png")});
    };
    async function load(n,at=65,depth=64){
      await page.goto("http://localhost/player.html?scheme=1&n="+n+"&at="+at+"&phases="+depth);
      await page.waitForFunction(at=>window.probe?.().rawField&&!probe().busy&&probe().current===at&&probe().schemeRows.length,at,{timeout:90000});
    }
    async function check(){
      const result=await page.evaluate(()=>{
        const {rawField:{bits,width:w,height:h},chain,schemeRows,schemeMeasures,visibleDepth}=probe();
        if(schemeRows.length!==(4**(visibleDepth+1)-1)/3)throw Error("Missing phases");
        for(const {path,output} of schemeRows){
          const full=[...chain,...path];
          let cols=Array.from({length:w},(_,i)=>i),rows=Array.from({length:h},(_,i)=>i);
          for(const n of full){
            cols=cols.filter((_,i)=>i%2===(n-1)%2);
            rows=rows.filter((_,i)=>i%2===Number(n>2));
          }
          const {width,height,upper,lower,offset,overlap}=schemeMeasures(full);
          const a=rows.filter(y=>y<w).length,b=rows.filter(y=>y>=h-w).length;
          if(width!==cols.length||height!==rows.length||upper!==a||lower!==b||offset!==height-b||overlap!==a+b-height)
            throw Error("Incorrect bounds "+full);
          let zeros=0,ones=0;
          if(bits)for(const y of rows)for(const x of cols){
            const bit=bits[y*w+x];
            if(bit===0)zeros++;
            if(bit===1)ones++;
          }
          if(output.textContent!=="0 × "+zeros+" · 1 × "+ones)throw Error("Incorrect bit counts "+full);
        }
        return [w,h,schemeRows.length,schemeRows[0].output.textContent];
      });
      console.log(result);
    }
    for(const n of sizes){
      await load(n,Math.min(2*n+1,65));
      await check();
    }
    await load(512,65,4);
    await shot("scheme");
    const layout=await page.evaluate(()=>["filmToggle","filmLeft","filmTrack","timeline","readyTrack"].map(id=>document.getElementById(id).getBoundingClientRect().left));
    assert.ok(layout[1]-layout[0]>150);
    assert.equal(layout[2],layout[3]);
    assert.equal(layout[2],layout[4]);
    const grid=()=>page.evaluate(()=>[...document.querySelectorAll("#pictures .phaseDiamond>canvas:first-child")].filter(c=>c.width>1).map(c=>c.toDataURL()));
    const frames=await grid();
    await click("#next");
    await page.waitForFunction(()=>probe().current===67);
    await check();
    assert.deepEqual(await grid(),frames);
    await click("#schemeToggle");
    assert.notDeepEqual(await grid(),frames);
    await shot("lettering");
    await page.evaluate(()=>{
      for(const w of [177,354])for(let font=0;font<4;font++)for(let weight=0;weight<3;weight++){
        function rows(shade){
          const canvas=document.createElement("canvas");
          canvas.width=w;canvas.height=w;
          const ctx=canvas.getContext("2d");
          XorMark.draw(ctx,true,{font,weight,shade,color:"auto",diamond:true,outlined:true,position:"split"});
          const pixels=ctx.getImageData(0,0,w,w).data;
          return Array.from({length:w},(_,y)=>{
            let sum=0;
            for(let x=0;x<w;x++)sum+=pixels[(y*w+x)*4+3];
            return sum;
          });
        }
        const ink=rows(false),shaded=rows(true);
        if(ink.some((v,i)=>!v&&shaded[i]))throw Error("Shadow beyond lettering");
        if(!ink.some((v,i)=>shaded[i]>v))throw Error("Missing gradient");
      }
    });
    await click("#schemeToggle");
    await click("#phaseView");
    for(let i=0;i<3;i++)await click("#more");
    assert.equal(await page.evaluate(()=>probe().board.zoom),8);
    await click('#views [data-view="1"]');
    await click(".phaseGo");
    await check();
    assert.deepEqual(await page.evaluate(()=>probe().chain),[1]);
    await page.locator(".phaseGo").nth(3).evaluate(b=>b.click());
    await check();
    assert.deepEqual(await page.evaluate(()=>probe().chain),[1,4]);
    await click("#root");
    await click('[data-shape="rectangle"]');
    await shot("scheme-rectangle");
    await click('[data-shape="diamond"]');
    await click("#filmToggle");
    await page.waitForSelector(".filmMode .filmPhase");
    await page.waitForSelector(".pastFrame .filmViewport canvas");
    await shot("scheme-film");
    await click("#filmSpirals");
    await page.waitForSelector(".spirals .filmPhase");
    await page.waitForSelector(".pastFrame .filmPhase");
    await page.waitForFunction(()=>!document.querySelector("#filmTrack [aria-busy]"));
    await shot("scheme-spirals");
    await click("#filmExit");
    await page.waitForSelector("#pictures.board");
    await check();
    await load(256,65,4);
    await page.locator("#quality button").filter({hasText:/^270$/}).click();
    await page.locator("#end").fill("69");
    await page.locator("#end").press("Enter");
    await page.waitForFunction(()=>probe().current===69);
    for(const [format,diagram] of [["png",true],["gif",true],["gif",false]]){
      if(!diagram)await click("#schemeToggle");
      if(format==="gif")await click('[data-pic="1"]');
      const [download]=await Promise.all([page.waitForEvent("download",{timeout:12000}),page.locator("#"+format).click()])
        .catch(async error=>{console.error(await page.locator("#error").textContent());throw error});
      assert.equal(download.suggestedFilename().startsWith("XOR-scheme-"),diagram);
      const data=fs.readFileSync(await download.path());
      const decoded=await page.evaluate(async({format,content})=>{
        const bytes=Uint8Array.from(atob(content),c=>c.charCodeAt(0));
        const decoder=new ImageDecoder({type:"image/"+format,data:bytes});
        await decoder.tracks.ready;
        const frames=decoder.tracks.selectedTrack.frameCount;
        let preview;
        for(let frameIndex=0;frameIndex<frames;frameIndex++){
          const {image}=await decoder.decode({frameIndex});
          const width=format==="gif"?135:270,height=width*20/9;
          if(image.displayWidth!==width||image.displayHeight!==height)throw Error("Export dimensions "+image.displayWidth+" × "+image.displayHeight);
          const canvas=document.createElement("canvas");
          canvas.width=width;canvas.height=height;
          canvas.getContext("2d").drawImage(image,0,0);
          if(!frameIndex)preview=canvas.toDataURL();
          image.close();
        }
        decoder.close();
        return {frames,preview};
      },{format,content:data.toString("base64")});
      assert.equal(decoded.frames,format==="gif"?3:1);
      console.log(download.suggestedFilename(),decoded.frames);
      if(process.env.SHOTS)fs.writeFileSync(path.join(process.env.SHOTS,"proof-"+(diagram?"":"regular-")+format+".png"),
        Buffer.from(decoded.preview.split(",")[1],"base64"));
    }
    await page.setViewportSize({width:390,height:860});
    await load(256,65,4);
    await check();
    await page.waitForFunction(()=>!document.querySelector("#filmTrack [aria-busy]"));
    await shot("scheme-mobile");
    await page.locator("#schemeToggle").scrollIntoViewIfNeeded();
    await page.locator("#schemePhases summary").first().click();
    await shot("scheme-mobile-stats");
    await load(512,0,4);
    await check();
    await click("#schemeToggle");
    await page.setViewportSize({width:1792,height:900});
    await page.waitForFunction(()=>probe().board?.w>1000);
    await shot("lettering-zero");
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
