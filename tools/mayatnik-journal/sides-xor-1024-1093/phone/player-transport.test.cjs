// Playwright, local files only. Set CHROME_PATH and optionally SHOTS.
const {chromium}=require("playwright");
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const root=path.resolve(__dirname,"../../../..");
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    const page=await browser.newPage({viewport:{width:1792,height:900},hasTouch:true});
    const errors=[];
    page.on("pageerror",e=>{console.error(e);errors.push(e.message)});
    await page.route("**/*",route=>{
      const url=new URL(route.request().url()),file=path.resolve(root,"."+decodeURIComponent(url.pathname));
      if(url.origin!=="http://localhost"||!file.startsWith(root+path.sep)||!fs.statSync(file,{throwIfNoEntry:false})?.isFile())return route.abort();
      return route.fulfill({path:file});
    });
    const ready=()=>page.waitForSelector('#pictures #stage #play:enabled');
    const box=s=>page.locator(s).boundingBox();
    const center=async()=>{
      const r=await box("#play");
      return {x:r.x+r.width/2,y:r.y+r.height/2};
    };
    const check=async expected=>{
      const s=await box("#stage"),t=await box("#transport"),cap=await box("#more");
      const ratio=((await center()).y-s.y)/s.height;
      console.log("height",s.height,"relative centre",ratio);
      assert.ok(cap.y>=s.y-1&&t.y+t.height<=s.y+s.height+1,"all buttons inside stage");
      if(expected!=null)assert.ok(Math.abs(ratio-expected)<.005,"position");
      assert.equal(await page.locator("#play").getAttribute("aria-pressed"),"false");
      assert.equal(await page.locator("#at").inputValue(),"503");
      return ratio;
    };
    async function drag(dy){
      const {x,y}=await center();
      await page.mouse.move(x,y);await page.mouse.down();
      await page.mouse.move(x,y+dy,{steps:6});await page.mouse.up();
    }
    await page.goto("http://localhost/player.html?n=512&at=503&phases=4&shape=diamond");
    await ready();
    const start=await check(),height=(await box("#stage")).height;
    await drag(-140);
    const saved=await check(start-140/height);
    if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,"transport.png")});
    await page.reload();await ready();await check(saved);
    await page.setViewportSize({width:1420,height:735});await check(saved);
    const pt=await center();
    await page.mouse.move(pt.x,pt.y);
    await page.locator("#more").click();
    await page.waitForSelector("#transport .scaleAdjust[data-level]");
    await check(saved);
    await drag(-600);
    assert.ok(await check()<.25);
    await drag(700);
    assert.ok(await check()>.8);
    await page.locator("#play").focus();
    await page.keyboard.press("Alt+Home");await check(start);
    await page.keyboard.press("Alt+ArrowUp");await check(start-.05);
    await page.keyboard.press("Alt+ArrowDown");await check(start);
    await page.locator('[data-shape="rectangle"]').click();
    await drag(70);await check(start+70/(await box("#stage")).height);
    await page.locator("#filmToggle").click();
    await page.waitForSelector("#pictures.filmMode");
    const before=await check();
    await drag(-50);await check(before-50/(await box("#stage")).height);
    if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,"transport-film.png")});
    await page.locator("#filmExit").click();
    await page.setViewportSize({width:390,height:850});
    await page.goto("http://localhost/player.html?n=512&at=503&phases=4&shape=diamond");
    await ready();
    const input=await page.context().newCDPSession(page);
    const touch=(type,x,y)=>input.send("Input.dispatchTouchEvent",{type,touchPoints:x?[{x,y}]:[]});
    async function slide(dy,end){
      const {x,y}=await center();
      await touch("touchStart",x,y);
      for(let i=1;i<=5;i++)await touch("touchMove",x,y+i*dy/5);
      await touch(end);
    }
    const top=await check(),h=(await box("#stage")).height;
    await slide(80,"touchEnd");await check(top+80/h);
    await slide(-60,"touchCancel");await check(top+80/h);
    const {x,y}=await center();
    await page.touchscreen.tap(x,y);
    await page.waitForSelector('#play[aria-pressed="true"]',{timeout:3000});
    await page.touchscreen.tap(x,y);
    await page.waitForSelector('#play[aria-pressed="false"]',{timeout:3000});
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
