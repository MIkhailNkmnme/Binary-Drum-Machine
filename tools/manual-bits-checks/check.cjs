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
    const tab=page.locator("#romb-manual-tab"), menu=page.locator("#romb-manual-menu");
    await tab.waitFor();
    assert.equal(await page.locator("#romb-manual-toggle").count(),0);
    await page.locator('#romb-size').evaluate(e=>{e.value="16";e.dispatchEvent(new Event("change",{bubbles:true}))});
    await tab.click();
    await menu.waitFor();
    assert.equal(await tab.getAttribute("aria-pressed"),"true");
    await settle();
    // Compare only the bits, without the film strip of adjacent frames.
    if (await page.locator("#romb-manual-guides").getAttribute("aria-pressed")==="true") await tap("manual-guides");
    await settle();
    const pos=()=>page.locator("#romb-manual-pad > output").first().textContent();
    const status=()=>page.evaluate(()=>[document.querySelector("#romb-frame-slider").value,document.querySelector("#romb-manual-bits").dataset.column,document.querySelector("#romb-manual-pad output").textContent]);
    const inputs=page.locator("#romb-manual-bits input");
    const setRows=async rows=>{for(let i=0;i<4;i++)await inputs.nth(i).fill(rows[i]);await inputs.last().blur();await settle()};
    const bitmap=()=>page.locator("#romb-field").evaluate(c=>c.toDataURL());
    const step=async(id="bits-step")=>{await tap(id);await settle();};
    const rows=["10011100","10100110","00011100","00100001"];
    await setRows(rows);
    const active=()=>page.locator("#romb-bits-cycle").getAttribute("aria-pressed");
    const column=()=>page.locator("#romb-manual-bits").getAttribute("data-column");
    assert.equal(await inputs.count(),4);
    assert.equal(await active(),"true");
    // A simultaneous diagonal, a rest, opposite horizontal and vertical arrows,
    // then two right steps and a left step. Check a second cycle too.
    const positions=[[1,-1],[1,-1],[1,-1],[1,-1],[1,-1],[2,-1],[3,-1],[2,-1]];
    for(let n=0;n<16;n++) {
      const before=await bitmap();
      await step(n%2 ? "step" : "bits-step");
      const [x,y]=positions[n%8],lap=Math.floor(n/8);
      assert.deepEqual(await status(),[String(n+2),String((n+1)%8+1),"X "+(x+lap*2)+" · Y "+(y-lap)]);
      assert.equal(before===await bitmap(),[1,2,3,4].includes(n%8),"pixel equality on rest, step "+(n+1));
    }
    const saved=await bitmap();
    await step("step-back");
    assert.equal(await column(),"8");
    await step();
    assert.ok(saved===await bitmap(),"rewind and replay");
    await page.evaluate(()=>Object.defineProperty(navigator,"clipboard",{
      configurable:true,value:{writeText:async value=>{window.copied=value;}},
    }));
    await tap("share");
    await page.waitForFunction(()=>window.copied);
    const url=new URL(await page.evaluate(()=>window.copied));
    await page.goto("about:blank");
    await page.goto(dest+url.hash,{timeout:30000});
    await page.waitForFunction(()=>document.querySelector("#romb-frame-slider")?.value==="17");
    await settle();
    await menu.waitFor();
    assert.deepEqual(await inputs.evaluateAll(es=>es.map(e=>e.value)),rows);
    assert.equal(await active(),"true");
    assert.deepEqual(await status(),["17","1","X 4 · Y -2"]);
    await step();
    assert.deepEqual(await status(),["18","2","X 5 · Y -3"]);
    await page.reload({timeout:30000});
    await page.waitForFunction(()=>document.querySelector("#romb-frame-slider")?.value==="18");
    await settle();
    assert.deepEqual(await status(),["18","2","X 5 · Y -3"]);
    await step("manual-5");
    assert.equal(await active(),"false");
    assert.equal(await pos(),"X 6 · Y -3");
    await setRows(["00000000","00000000","00000000","00000000"]);
    const still=await bitmap();
    await tap("manual-play");
    await page.waitForFunction(()=>Number(document.querySelector("#romb-frame-slider").value)>=29);
    await tap("manual-play");
    await settle();
    assert.equal(await pos(),"X 6 · Y -3");
    assert.ok(still===await bitmap(),"playing all-zero rows must not modify field");
    await step("bits-cycle");
    assert.equal(await active(),"false");
    await step("manual-record");
    await step("manual-3");
    assert.equal(await pos(),"X 5 · Y -3");
    assert.equal(await page.locator("#romb-manual-record").getAttribute("aria-pressed"),"true");
    assert.deepEqual(errors,[]);
    console.log("OK: 4x8, two loops, simultaneous moves, rests, rewind, share, reload, zero playback, manual recording");
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
