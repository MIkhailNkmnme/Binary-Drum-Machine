const {chromium}=require("playwright-core"),assert=require("node:assert/strict");
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  try {
    const page=await browser.newPage({viewport:{width:1560,height:940},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>{console.log(e.stack);errors.push(e.message)});
    const dest=process.env.ROMB_URL || require("node:url").pathToFileURL(path.resolve("mayatnik/romb-2.html")).href;
    page.setDefaultTimeout(5500);
    const tap=id=>page.locator("#romb-"+id).evaluate(e=>e.click());
    const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await page.goto(dest,{timeout:30000});
    await page.waitForSelector("#romb-reduced-zoom",{state:"attached"});
    await tap("reduced-zoom");await settle();await page.waitForTimeout(200);
    const target=id=>page.locator('[data-romb-phase-menu="'+id+'"]');
    const layout=name=>page.locator('[data-phase-option="'+name+'"]').first().evaluate(e=>e.click());
    const panel=page.locator("#romb-free-phases");
    const handles=panel.locator(".romb-free-phase-handle:visible");
    const count=async n=>{
      await page.waitForFunction(n=>document.querySelectorAll("#romb-free-phases .romb-free-phase-handle:not([hidden])").length===n,n);
      await settle();
      assert.equal(await handles.count(),n);
      assert.equal(await page.locator("#romb-phases-"+n).getAttribute("aria-pressed"),"true");
    };
    const choose=async n=>{
      await tap("phases-"+n);
      await count(n);
    };
    const boxes=()=>handles.evaluateAll(els=>els.map(e=>[e.offsetLeft,e.offsetTop,e.offsetWidth,e.offsetHeight]));
    const drag=async (index,dx,dy)=>{
      const box=await handles.nth(index).boundingBox(), x=box.x+box.width/2, y=box.y+box.height/2;
      await page.keyboard.down("Alt");
      await page.mouse.move(x,y);await page.mouse.down();
      await page.mouse.move(x+dx,y+dy,{steps:6});await page.mouse.up();
      await page.keyboard.up("Alt");await settle();
    };
    assert.equal(await target("gif").isVisible(),false);
    assert.equal(await target("preview").isVisible(),false);
    assert.equal(await page.locator("#romb-phase-previews").isVisible(),false);
    await tap("phases-move");await settle();
    await tap("phases-tree");
    await count(4);
    assert.ok((await handles.first().locator("span").boundingBox()).y>=24,"First label is below the toolbar");
    const saved=new Map();
    const layoutAt=async()=>{const list=await boxes();return list.map(([x,y,w,h])=>[x-list[0][0],y-list[0][1],w,h]);};
    for(const n of [4,16,64]){
      await choose(n);
      const before=await boxes(), index=n-2;
      assert.equal(new Set(before.map(b=>b[0])).size,Math.sqrt(n));
      assert.equal(new Set(before.map(b=>b[1])).size,Math.sqrt(n));
      await drag(index,-24,12);
      const after=await boxes();
      assert.equal(after[index][0]-before[index][0],-24);
      assert.equal(after[index][1]-before[index][1],12);
      for(let i=0;i<n;i++)if (i!==index) assert.deepEqual(after[i],before[i]);
      saved.set(n,await layoutAt());
    }
    for (const n of [4,16,64]) {
      await choose(n);
      assert.deepEqual(await layoutAt(),saved.get(n));
    }
    await page.reload({timeout:30000});
    await count(64);
    for (const n of [64,4,16]) {
      await choose(n);
      assert.deepEqual(await layoutAt(),saved.get(n));
    }
    await tap("phase-double");await count(64);
    await tap("phase-shallower");await count(16);
    await tap("phases-move");await settle();
    assert.equal(await panel.isVisible(),true);
    assert.deepEqual(await layoutAt(),saved.get(16));
    await layout("grid");await settle();
    assert.equal(await panel.isVisible(),false);
    assert.equal(await page.locator("#romb-phase-list figure").count(),16);
    await tap("phases-move");await count(16);
    assert.deepEqual(await layoutAt(),saved.get(16));
    assert.deepEqual(errors,[]);
    console.log("OK: 4/16/64 drag, distinct positions, F5, +/- and grid");
    await layout("grid");await settle();
    const read=()=>page.locator("#romb-phase-list figure canvas").evaluateAll(tiles=>{
      const factor=Math.sqrt(tiles.length), w=tiles[0].width,h=tiles[0].height, W=w*factor,H=h*factor;
      const frame=new Uint32Array(W*H);
      tiles.forEach((tile,k)=>{
        const pixels=new Uint32Array(tile.getContext("2d").getImageData(0,0,w,h).data.buffer);
        for(let i=0;i<pixels.length;i++){
          const y=Math.floor(i/w)*factor+Math.floor(k/factor);
          const x=(i%w)*factor+(k%factor);
          frame[y*W+x]=pixels[i];
        }
      });
      if(!window.reference) window.reference=frame;
      let diff=0;
      for(let i=0;i<frame.length;i++)if(window.reference[i]!==frame[i])diff++;
      return [W,H,diff,new Set(frame).size];
    });
    for(const n of [4,16,64]){await tap("phases-"+n);await settle();assert.deepEqual(await read(),[1024,512,0,3])}
    await tap("export-phase-order");
    await page.waitForFunction(()=>document.querySelector("#romb-gif-phase-order")?.open);
    assert.equal(await target("gif").isVisible(),true);
    await tap("reduced-zoom");await settle();
    assert.equal(await target("gif").isVisible(),false);
    assert.deepEqual(errors,[]);
    console.log("OK: matching phase rasters and separate GIF export");
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
