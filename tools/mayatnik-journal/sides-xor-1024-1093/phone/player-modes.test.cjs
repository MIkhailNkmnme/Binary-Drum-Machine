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
      const modes={pendulum:[127,63],center:[64,64],four:[65,65],sidesAll:[126,94],sidesPair:[126,112],sides:[63,88]};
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
      // Calculate the same frame in an isolated engine without the player's film cache.
      await page.evaluate(async()=>{
        const host=document.createElement("iframe");
        host.hidden=true;
        const loaded=new Promise(resolve=>host.onload=resolve);
        host.src=document.querySelector("iframe").src;
        document.body.append(host);
        await loaded;
        window.reference=await host.contentWindow.xorWallpaper;
      });
      const verify=async(id,at)=>{
        await ready(id,at);
        await page.evaluate(([id,at])=>{
          const {rawField,board}=probe();
          reference.configure(64,id);
          while(reference.advance(at,0)!==at){}
          const expected=reference.render();
          if(expected.bits.length!==rawField.bits.length||
            expected.bits.some((v,i)=>v!==rawField.bits[i]))throw Error("Wrong frame "+id+" "+at);
          if(id==="sidesAll"){
            // Independently reconstruct the saved layout at N=64, including blank cells.
            const {bits,width,height,motion}=reference.captureState(at);
            if(width!==95||height!==63)throw Error("Wrong sidesAll source dimensions");
            const first=motion.branches[(at-1)%2].column,second=motion.branches[at%2].column;
            const tiles=[[0,0,first,-1],[63,31,first,1],[62,1,second,-1],[0,31,second,1]];
            for(let y=0;y<94;y++)for(let x=0;x<126;x++){
              let count=0,xor=0;
              for(const [left,top,axis,side] of tiles){
                const row=y-top,dist=Math.abs(x-left-31);
                if(dist>Math.min(row,62-row))continue;
                const bit=bits[(side>0?62-row:row)*width+axis+side*dist];
                if(bit>=0){count++;xor^=bit}
              }
              const bit=count?xor^Number(count>1):-1;
              if(rawField.bits[y*126+x]!==bit)throw Error("Wrong sidesAll cell "+[at,x,y]);
            }
          }
          if(id==="sidesPair"){
            while(reference.advance(at-1,0)!==at-1){}
            const previous=reference.render();
            for(let y=0;y<112;y++)for(let x=0;x<63;x++){
              const cell=y*126+x;
              if(rawField.bits[cell]!==previous.bits[cell+63])throw Error("Wrong previous frame "+[at,x,y]);
            }
          }
          if(id==="center"){
            if(reference.captureState(at).width!==95)throw Error("Wrong center source width");
            if(document.querySelector("#motionRange").max!=="129"||
               document.querySelectorAll("#oddCopies circle:not([hidden])").length!==4)
              throw Error("Wrong center motion");
          }
          const tiles=[board.main,...board.tiles];
          for(const a of tiles){
            const square=getComputedStyle(a.button).clipPath.startsWith("inset");
            if(square!==(id==="center"||id==="sidesAll"||id==="sidesPair"))throw Error("Unexpected frame shape "+id);
            for(const b of tiles){
              if(a===b)continue;
              const dx=Math.abs(a.x-b.x),dy=Math.abs(a.y-b.y);
              if((square?Math.max(dx,dy):dx+dy)<a.r+b.r)throw Error("Overlapping windows "+id);
            }
          }
        },[id,at]);
      };
      assert.equal(await page.locator("#playerMode [data-model=square]").count(),0);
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
          await verify(id,97);
          if(!mobile){
            for(const key of ["ArrowRight","ArrowUp","ArrowRight","ArrowLeft"])await page.keyboard.press(key);
            await verify(id,["sidesAll","sidesPair"].includes(id)?99:101);
            for(const key of ["ArrowDown","ArrowLeft"])await page.keyboard.press(key);
            await verify(id,97);
          }
          const before=await bits();
          console.log(width,id,before);
          assert.deepEqual(before.slice(0,2),dims);
          assert(before[2]>0);
          unique.add(before[3]);
          const step=await page.evaluate(()=>probe().step);
          assert.equal(step,["sidesAll","sidesPair"].includes(id)?1:2);
          await click("#next");await verify(id,97+step);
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
        assert.equal(unique.size,Object.keys(modes).length);assert.deepEqual(await bits(),initial);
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
