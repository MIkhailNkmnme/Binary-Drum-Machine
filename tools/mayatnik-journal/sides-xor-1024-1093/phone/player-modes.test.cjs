// Local browser regression: real controls, actual engine and local assets only.
const {chromium}=require("playwright");
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const root=path.resolve(__dirname,"../../../..");
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    for(const mobile of [false,true]){
      const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1460,height:880},
        hasTouch:mobile,isMobile:mobile,deviceScaleFactor:mobile?2:1});
      page.setDefaultTimeout(12000);
      const errors=[];
      page.on("pageerror",e=>{errors.push(e.message);console.error(e.stack)});
      await page.route("**/*",route=>{
        const url=new URL(route.request().url()),file=path.resolve(root,"."+decodeURIComponent(url.pathname));
        if(url.origin!=="http://localhost"||!file.startsWith(root+path.sep)||!fs.statSync(file,{throwIfNoEntry:false})?.isFile())return route.abort();
        if(file===path.join(__dirname,"player.js")){
          const body=fs.readFileSync(file,"utf8").replace("document.body.append(host);",
            "window.probe=()=>({rawField,current,model,busy,chain,board,engine,showCellGrid,scheme,step,field,mode,playing,captureCheckpoint,restorePlayerCheckpoint});document.body.append(host);");
          return route.fulfill({contentType:"text/javascript",body});
        }
        return route.fulfill({path:file});
      });
      const press=selector=>page.locator(selector).first()[mobile?"tap":"click"]();
      const click=selector=>page.locator(selector).first().evaluate(b=>b.click());
      const shot=async label=>{if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,label+".png")})};
      const ready=(id,at)=>page.waitForFunction(([id,at])=>window.probe?.().rawField&&!probe().busy&&probe().model===id&&probe().current===at,[id,at]);
      const bits=()=>page.evaluate(()=>{
        const raw=probe().rawField;
        let hash=1,occupied=0;
        for(const bit of raw.bits){hash=(Math.imul(hash,31)+bit)|0;if(bit>=0)occupied++}
        return [raw.width,raw.height,occupied,hash];
      });
      const modes={pendulum:[127,63],square:[127,63],center:[64,96],four:[65,65],sides:[63,88]};
      const grid=()=>page.evaluate(()=>{
        const {board}=probe(),colors=[0xffe0d540,0xff58adff,0xfff28ab4,0xff80da68];
        let rims=0,ink=0;
        for(const {button,empty} of [board.main,...board.tiles]){
          if(empty)continue;
          const c=button.firstElementChild;
          const data=new Uint32Array(c.getContext("2d").getImageData(0,0,c.width,c.height).data.buffer);
          for(const pixel of data){
            if(colors.includes(pixel))rims++;
            if(pixel===probe().engine.lightDigit||pixel===probe().engine.darkDigit)ink++;
          }
        }
        return {rims,ink};
      });
      await page.goto("http://localhost/player.html?n=64&at=97&phases=4&bits=1");
      await ready("sides",97);
      const initial=await bits();
      const sizes=mobile?[[390,844],[844,390]]:[[1460,880]];
      for(const [width,height] of sizes){
        await page.setViewportSize({width,height});
        const unique=new Set();
        for(const [id,dims] of Object.entries(modes)){
          await press("#playerMode summary");
          await page.waitForFunction(()=>{
            const b=document.getElementById("playerMode").getBoundingClientRect();
            return b.top>=-1&&b.bottom<=innerHeight+1;
          });
          await shot(width+"-menu");
          await press('[data-model="'+id+'"]');
          await ready(id,97);
          const before=await bits();
          console.log(width,id,before);
          assert.deepEqual(before.slice(0,2),dims);
          assert(before[2]>0);
          unique.add(before[3]);
          const step=await page.evaluate(()=>probe().step);
          await click("#next");await ready(id,97+step);
          assert.notDeepEqual(await bits(),before);
          await click("#back");await ready(id,97);
          assert.deepEqual(await bits(),before);
          if(width!==844){
            await page.evaluate(async()=>{
              const {encodeCheckpoint,decodeCheckpoint}=await import("/_js/player-checkpoint-codec.mjs");
              const {snapshot,view}=await probe().captureCheckpoint(false);
              window.savedFrame=await decodeCheckpoint(await encodeCheckpoint(snapshot,view));
            });
            await click("#play");
            await page.waitForFunction(()=>probe().current>97);
            await click("#play");
            await page.waitForFunction(()=>!probe().playing);
            await click("#zero");await ready(id,0);
            await click("#schemeToggle");
            await page.evaluate(()=>probe().restorePlayerCheckpoint(window.savedFrame));
            await ready(id,97);
            assert.deepEqual(await bits(),before);
          }else await click("#schemeToggle");
          await click("#bitChanges");await page.waitForFunction(()=>document.querySelector("#changeFrames").textContent.includes("→"));
          await click("#ordinaryBits");
          await click("#bitsOnly");
          await click("#more");await click("#more");
          assert((await grid()).rims>0);
          await press("#cellGridToggle");assert.equal((await grid()).rims,0);
          await click("#more");
          const cleared=await grid();
          assert.equal(cleared.rims,0);assert(cleared.ink>0);
          await page.evaluate(()=>window.scrollTo(0,0));await shot(width+"-"+id);
          await press("#cellGridToggle");assert((await grid()).rims>0);
          assert.deepEqual(await bits(),before);
          assert.deepEqual(errors,[]);
        }
        assert.equal(unique.size,5);assert.deepEqual(await bits(),initial);
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      }
      await press("#cellGridToggle");
      await page.reload();await ready("sides",97);
      assert.equal(await page.evaluate(()=>probe().showCellGrid),false);
      assert.deepEqual(errors,[]);
      await page.close();
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
