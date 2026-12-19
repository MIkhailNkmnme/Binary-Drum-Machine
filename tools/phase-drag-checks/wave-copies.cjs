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
        await press(control("gaps"));
        await panel.locator(".wave-gaps").filter({hasText:/732050/}).waitFor({timeout:15000});
        await press(control("gaps"));
        const client=await page.context().newCDPSession(page);
        const touch=(type,x,y)=>client.send("Input.dispatchTouchEvent",{type,touchPoints:x==null?[]:[{x,y,id:7}]});
        await touch("touchStart",210,475);await touch("touchMove",235,514);await touch("touchEnd");
        await page.waitForTimeout(250);
        assert.match(await read(),/X 75   Y 117/);
        await press(control("cw"));assert.match(await read(),/1022×1023/);
        await press(control("flipX"));
        await press(control("duplicate"));
        await press(control("xor"));
        assert.equal(await control("xor").getAttribute("aria-pressed"),"true");
        await press(control("and"));
        assert.equal(await control("and").getAttribute("aria-pressed"),"true");
        await press(control("right"));
        await press(control("match"));
        await panel.locator(".wave-match option").nth(1).waitFor({state:"attached",timeout:60000});
        await panel.locator("select").selectOption({index:1});
        await press(panel.locator(".wave-match button").first());
        assert.match(await read(),/X 75   Y 117/);
        await press(control("back"));assert.match(await read(),/X 76   Y 117/);
        await press(control("delete"));
        await press(control("delete"));
        assert.equal(await panel.isVisible(),false);
      }else{
        const image=()=>el("field").evaluate(c=>c.toDataURL());
        const start=await image();
        const gapStatus=panel.locator(".wave-gaps");
        await press(control("fill"));
        await gapStatus.filter({hasText:/732050/}).waitFor({timeout:30000});
        assert.match(await gapStatus.textContent(),/467622/);
        assert.match(await read(),/X 0   Y 64/);
        await press(control("back"));
        await gapStatus.filter({hasText:/732050 из 1045506/}).waitFor({timeout:15000});
        assert.match(await read(),/X 0   Y 0/);
        assert.notEqual(await image(),start);
        await press(control("hide"));
        await gapStatus.filter({hasText:"Нет пересечения"}).waitFor({timeout:15000});
        await press(control("hide"));
        await press(control("gaps"));
        assert.equal(await image(),start);
        // At the same offset XOR cancels every one, AND keeps the original ones.
        const ones=()=>el("field").evaluate(c=>{
          const data=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
          return new Uint32Array(data.buffer).reduce((n,v)=>n+Number((v&255)>160 && (v>>>8&255)>160 && (v>>>16&255)>160),0);
        });
        const before=await ones();
        assert.ok(before>1000);
        await press(control("xor"));
        assert.equal(await ones(),0);
        assert.equal(await control("alpha").isDisabled(),true);
        await press(control("and"));
        assert.equal(await control("xor").getAttribute("aria-pressed"),"false");
        assert.equal(await ones(),before);
        await press(control("and"));
        assert.equal(await image(),start);
        await press(control("cw"));
        await press(control("right"));
        await press(control("duplicate"));
        assert.match(await read(),/№2\/2 · 192 · 1022×1023\nX 1   Y 0/);
        await press(control("down"));
        await press(control("duplicate"));
        await press(control("hide"));
        await press(control("prev"));
        await press(control("match"));
        const matches=panel.locator(".wave-match");
        await matches.locator("option").nth(1).waitFor({state:"attached",timeout:60000});
        assert.deepEqual(await matches.locator("option").allTextContents(),["Оригинал · 192","№1 · 192"]);
        await matches.locator("select").selectOption({index:1});
        const first=matches.locator("button").first();
        assert.equal(await first.locator("span").innerText(),"X 1  Y 0  100%");
        await press(first);
        assert.match(await read(),/X 1   Y 0/);
        await press(control("back"));
        assert.match(await read(),/X 1   Y 1/);
        await press(control("next"));
        assert.ok(await matches.isHidden());
        await press(control("delete"));
        await press(control("prev"));
        assert.match(await read(),/X 1   Y 0/);
        await press(control("delete"));
        assert.match(await read(),/X 1   Y 1/);
        await press(control("reset"));
        assert.equal(await image(),start);
        // A 3×2 bit plane covers zeros, ones and holes independently of colours.
        const cases=await page.evaluate(()=>{
          const board=document.createElement("div"),canvas=document.createElement("canvas");
          const create=document.createElement("button"),image=document.createElement("canvas");
          board.append(canvas);
          image.width=3;image.height=2;
          const cells=Uint8Array.of(1,2,0,1,2,2);
          const copies=window.MayatnikWaveCopies.mount({board,canvas,create,redraw(){},
            capture:()=>({cells,image,pass:0,left:0,top:0})});
          create.click();
          const toggle=id=>board.querySelector('[data-copy-action="'+id+'"]').click();
          function apply(width,height,base){
            const out=Uint8Array.from(base);
            copies.compose(new Uint32Array(out.length),out,{x:0,y:0,width,height,scale:1},[0,1]);
            return [...out];
          }
          const base=[1,1,2,2,2,0];
          toggle("xor");
          const xor=apply(3,2,base);
          toggle("and");
          const and=apply(3,2,base);
          toggle("cw");
          const turn=apply(2,3,[0,0,0,0,0,0]);
          toggle("flipY");
          const mirror=apply(2,3,[0,0,0,0,0,0]);
          copies.clear();
          return {xor,and,turn,mirror};
        });
        assert.deepEqual(cases,{xor:[1,2,2,2,1,2],and:[1,1,2,1,2,2],turn:[1,1,2,2,2,0],mirror:[2,0,2,2,1,1]});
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
        await press(control("match"));
        await el("step").evaluate(e=>e.click());
        await page.waitForFunction(()=>document.querySelector("#romb-wave-status").innerText.includes("Проход 193"));
        await matches.waitFor({state:"hidden"});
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
