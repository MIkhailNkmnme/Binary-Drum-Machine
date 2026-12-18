const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const {chromium}=require("playwright-core");
const hash=fs.readFileSync(path.resolve(__dirname,"../../issledovanie/animatrix-192/scene.txt"),"utf8").trim().split("#")[1];
const base=process.env.ROMB_URL||require("node:url").pathToFileURL(path.resolve(__dirname,"../../mayatnik/romb-2.html")).href;
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    for(const mobile of [false,true]){
      const page=await browser.newPage(mobile?{viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true}:{viewport:{width:1280,height:800}});
      const errors=[];
      page.on("pageerror",e=>errors.push(e.message));
      const el=id=>page.locator("#romb-"+id), panel=el("wave-copies"),control=a=>panel.locator('[data-copy-action="'+a+'"]');
      const press=async button=>{if(mobile)await button.tap();else await button.click();await page.waitForTimeout(110)};
      const read=()=>panel.locator("output").textContent();
      await page.goto(base+"#"+hash,{timeout:45000});
      await page.waitForFunction(()=>document.querySelector("#romb-wave-status").innerText.includes("Проход 192")&&document.querySelector("#romb-field").width>310,null,{timeout:90000});
      await page.waitForTimeout(500);
      page.setDefaultTimeout(5500);
      await press(el("wave-copy"));
      await page.waitForTimeout(400);
      assert.match(await read(),/№1\/1 · 192 · 1023×1022\nX 0   Y 0/);
      if(mobile){
        const client=await page.context().newCDPSession(page);
        const touch=(type,x,y)=>client.send("Input.dispatchTouchEvent",{type,touchPoints:x==null?[]:[{x,y,id:7}]});
        await touch("touchStart",210,475);await touch("touchMove",235,514);await touch("touchEnd");
        await page.waitForTimeout(250);
        assert.match(await read(),/X 75   Y 117/);
        await press(control("cw"));assert.match(await read(),/1022×1023/);
        await press(control("flipX"));await press(control("delete"));
        assert.equal(await panel.isVisible(),false);
      }else{
        const image=()=>el("field").evaluate(c=>c.toDataURL());
        const start=await image();
        await press(control("cw"));assert.match(await read(),/1022×1023/);
        assert.ok(await image()!==start);
        await press(control("ccw"));assert.ok(await image()===start);
        for(const id of ["flipX","flipY"]){
          await press(control(id));assert.ok(await image()!==start);
          await press(control(id));assert.ok(await image()===start);
        }
        await page.mouse.move(540,305);await page.mouse.down();
        await page.mouse.move(565,345,{steps:5});await page.mouse.up();
        assert.match(await read(),/X 25   Y 40/);
        await press(control("left"));assert.match(await read(),/X 24   Y 40/);
        await press(control("alpha"));assert.equal(await control("alpha").getAttribute("aria-pressed"),"false");
        await press(control("hide"));assert.equal(await control("hide").getAttribute("aria-pressed"),"true");
        await press(control("hide"));
        await el("step").evaluate(e=>e.click());
        await page.waitForFunction(()=>document.querySelector("#romb-wave-status").innerText.includes("Проход 193"));
        await press(control("add"));assert.match(await read(),/№2\/2 · 193/);
        await press(control("prev"));assert.match(await read(),/№1\/2 · 192 .*\nX 24   Y 40/);
        await press(control("reset"));assert.match(await read(),/X 0   Y 0/);
        await press(control("delete"));assert.match(await read(),/№1\/1 · 193/);
        await press(control("delete"));assert.equal(await panel.isVisible(),false);
      }
      assert.deepEqual(errors,[]);
      console.log(mobile?"OK: touch, mobile field jump, rotate, delete":"OK: pass 192 + 193, drag, both rotations, mirrors, selection, reset, visibility and delete");
      await page.close();
    }
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
