// Playwright, local files only. Set CHROME_PATH and optionally SHOTS.
const {chromium}=require("playwright");
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const root=path.resolve(__dirname,"../../../..");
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
          "window.probe=()=>({rawField,current,chain,board,sideWindows,sidePaths,palette,inverted,bitsOnly,busy});document.body.append(host);");
        return route.fulfill({contentType:"text/javascript",body});
      }
      return route.fulfill({path:file});
    });
    const click=selector=>page.locator(selector).first().evaluate(b=>b.click());
    const shot=async name=>{
      if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,name+".png")});
    };
    const ready=at=>page.waitForFunction(at=>window.probe?.().rawField&&!probe().busy&&probe().current===at,at,{timeout:90000});
    async function load(n,at,depth=4){
      await page.goto("http://localhost/player.html?n="+n+"&at="+at+"&phases="+depth);
      await ready(at);
    }
    async function check(){
      console.log(await page.evaluate(()=>{
        const {board,rawField:raw,chain,palette,inverted,bitsOnly,current}=probe();
        if(!bitsOnly||!board)throw Error("Expected transparent board");
        let empty=0,zeros=0,ones=0,rims=0;
        const colors=[0xffe0d540,0xff58adff,0xfff28ab4,0xff80da68];
        for(const {path,button,r,region,empty:outside} of [board.main,...board.tiles]){
          if(outside)continue;
          let dx=0,dy=0,stride=1;
          for(const id of [...chain,...path]){
            if(id===2||id===4)dx+=stride;
            if(id>=3)dy+=stride;
            stride*=2;
          }
          const c=button.firstElementChild,w=c.width,h=c.height,z=board.zoom;
          const pixels=new Uint32Array(c.getContext("2d").getImageData(0,0,w,h).data.buffer);
          const W=Math.ceil((raw.width-dx)/stride),H=Math.ceil((raw.height-dy)/stride);
          const left=r-region.left-Math.floor(W*z/2),top=r-region.top-Math.floor(H*z/2);
          if(!button.querySelector(".phaseSigns").hidden)throw Error("Lettering still visible");
          for(let j=0;j<h;j++)for(let i=0;i<w;i++){
            const x=Math.floor((i-left)/z),y=Math.floor((j-top)/z);
            const k=(dy+y*stride)*raw.width+dx+x*stride;
            const bit=x<0||y<0||x>=W||y>=H?-1:raw.bits?.[k]??-1;
            const pixel=pixels[j*w+i];
            if(bit<0){
              if(pixel>>>24)throw Error("Opaque empty cell "+[path,x,y]);
              empty++;
            }else{
              if(bit)ones++;else zeros++;
              const src=raw.pixels[k],color=((palette.get(src)??src)^(inverted?0xffffff:0))>>>0;
              const u=(i-left)%z,v=(j-top)%z;
              const border=z>=4&&Math.min(u,v,z-u-1,z-v-1)===0;
              const digit=z===8&&u>=3&&u<=5&&v>=2&&v<=6;
              const phase=path.length?path[0]-1:x%2+y%2*2;
              if(border)rims++;
              if(pixel>>>24!==255||!digit&&pixel!==(border?colors[phase]:color))throw Error("Cell colour mismatch "+[path,x,y,bit,u,v]);
            }
          }
        }
        if(board.zoom>=4&&current&&!rims)throw Error("Missing phase outlines");
        return {current,zoom:board.zoom,empty,zeros,ones,rims};
      }));
    }
    await load(512,503);
    await page.locator("#bitsOnly").click();
    await check();
    await shot("bits-field");
    await click("#invert");await check();await click("#invert");
    for(let i=0;i<3;i++){await click("#more");await check()}
    await click('#views [data-view="1"]');
    await click(".phaseGo");await check();
    await click("#root");
    await click("#schemeToggle");
    assert.equal(await page.locator("#bitsOnly").getAttribute("aria-pressed"),"false");
    await click("#bitsOnly");
    assert.equal(await page.locator("#schemeToggle").getAttribute("aria-pressed"),"false");
    await click('[data-shape="rectangle"]');
    await shot("bits-rectangle");
    for(const c of await page.locator("#pictures [data-pic]>canvas:first-child").all()){
      assert.ok(await c.evaluate(c=>c.getContext("2d").getImageData(0,0,1,1).data[3]===0));
    }
    await click('[data-shape="diamond"]');
    await page.reload();await ready(503);await check();
    await load(64,65);
    for(let z=2;z<=8;z*=2){
      await click("#more");await check();
      if(z>=4)await shot("bits-rims-"+z);
    }
    await load(512,503);
    await click("#filmToggle");
    await page.waitForSelector(".pastFrame .filmViewport canvas");
    assert.equal(await page.locator('#stage>[data-pic="0"], .pastFrame .filmViewport').evaluateAll(
      fields=>fields.every(el=>getComputedStyle(el).backgroundColor==="rgba(0, 0, 0, 0)")),true);
    await shot("bits-film");
    await click("#filmSpirals");
    await page.waitForSelector(".spirals .pastFrame .filmPhase");
    await shot("bits-spirals");
    await load(256,0);await check();
    await page.locator("#quality button").filter({hasText:/^270$/}).click();
    await page.locator("#end").fill("4");await page.locator("#end").press("Enter");
    await ready(4);
    for(const format of ["png","gif"]){
      const [download]=await Promise.all([page.waitForEvent("download",{timeout:15000}),page.locator("#"+format).click()]);
      const data=fs.readFileSync(await download.path());
      const counts=await page.evaluate(async({format,data})=>{
        const decoder=new ImageDecoder({type:"image/"+format,data:Uint8Array.from(atob(data),c=>c.charCodeAt(0))});
        await decoder.tracks.ready;
        const counts=[];
        for(let i=0;i<decoder.tracks.selectedTrack.frameCount;i++){
          const {image}=await decoder.decode({frameIndex:i});
          const c=document.createElement("canvas");
          c.width=image.displayWidth;c.height=image.displayHeight;
          const ctx=c.getContext("2d");
          ctx.drawImage(image,0,0);image.close();
          const pixels=new Uint32Array(ctx.getImageData(0,0,c.width,c.height).data.buffer);
          if(pixels[0]>>>24)throw Error("Opaque margin");
          counts.push(pixels.reduce((n,p)=>n+Number(!!(p>>>24)),0));
        }
        decoder.close();
        return counts;
      },{format,data:data.toString("base64")});
      console.log(download.suggestedFilename(),counts);
      assert.equal(counts.length,format==="png"?1:3);
      if(format==="gif")assert.equal(counts[0],0);
      assert.ok(counts.at(-1)>0);
    }
    await page.setViewportSize({width:390,height:850});
    await load(256,65,64);await check();
    await page.locator("#bitsOnly").scrollIntoViewIfNeeded();await shot("bits-mobile");
    await page.locator("#bitsOnly").click();
    assert.ok(await page.locator("#stage .phaseSigns").isVisible());
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
