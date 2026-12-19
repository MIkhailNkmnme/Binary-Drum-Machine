const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const {chromium}=require("playwright-core");
const url=new URL(process.env.ROMB_URL||require("node:url").pathToFileURL(path.resolve(__dirname,"../../mayatnik/romb-2.html")));
const scene=require("../../issledovanie/animatrix-719/scene.json")[0];
const packed=fs.readFileSync(path.resolve(__dirname,"../../issledovanie/animatrix-719/fields.bin"));
const expected=Buffer.alloc(1023*1023);
for(let i=0;i<expected.length;i++)expected[i]=(packed[i>>2]>>((i&3)*2))&3;
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try{
    for(const mobile of [false,true]){
      const page=await browser.newPage(mobile?{viewport:{width:390,height:844},deviceScaleFactor:3,isMobile:true,hasTouch:true}:{viewport:{width:1440,height:900}});
      const errors=[];
      page.on("pageerror",e=>errors.push(e.message));
      await page.addInitScript(()=>{
        let api;
        Object.defineProperty(window,"MayatnikWaveCopies",{configurable:true,get(){return api;},set(v){
          api=v;
          const mount=v.mount;
          v.mount=opts=>{
            const capture=opts.capture;
            opts.capture=(used,observe)=>{
              const result=capture(used,observe);
              if(!observe)window.snapshot=result;
              return result;
            };
            return mount(opts);
          };
        }});
      });
      const dest=new URL(url);
      if(mobile)dest.hash="romb="+Buffer.from(JSON.stringify(scene)).toString("base64url");
      else dest.searchParams.set("copies","256-64");
      await page.goto(dest.href,{timeout:60000});
      const panel=page.locator("#romb-wave-copies");
      const read=()=>panel.locator("output").textContent();
      const press=async el=>{if(mobile)await el.tap();else await el.click();};
      const hit=id=>press(panel.locator('[data-copy-action="'+id+'"]'));
      await page.waitForFunction(()=>document.querySelector("#romb-wave-status").innerText.includes("Проход 64"),null,{timeout:90000});
      page.setDefaultTimeout(15000);
      if(mobile){
        await press(page.locator("#romb-wave-copy"));
        assert.match(await read(),/№1\/1 · 64/);
        await hit("four");
        await hit("gaps");
      }
      const gaps=n=>panel.locator(".wave-gaps").filter({hasText:n+" из 1046529"}).waitFor();
      await gaps(229731);
      const cells=await page.evaluate(()=>{
        const {cells}=window.snapshot;
        let s="";
        for(let i=0;i<cells.length;i+=32768)s+=String.fromCharCode(...cells.subarray(i,i+32768));
        return btoa(s);
      });
      assert.ok(Buffer.from(cells,"base64").equals(expected));
      assert.match(await read(),/№1\/4 · 64 · 1023×1023\nX 0   Y -31\nКадр 256 · проход 64/);
      await hit("right");
      for(const pos of ["X 0   Y 31","X -31   Y 0","X 31   Y 0","X 1   Y -31"]){
        await hit("next");assert.ok((await read()).includes(pos));
      }
      await hit("xor");await hit("and");
      await hit("four");await gaps(701477);
      assert.match(await read(),/№1\/1 · 64 .*\nX 0   Y 0/);
      await hit("four");await gaps(229731);
      await hit("duplicate");assert.match(await read(),/№5\/5/);
      await hit("prev");await hit("four");assert.match(await read(),/№1\/2/);
      await hit("next");await hit("delete");
      await page.locator("#romb-step").evaluate(e=>e.click());
      await page.waitForFunction(()=>document.querySelector("#romb-wave-status").innerText.includes("Проход 65"));
      await hit("four");assert.match(await read(),/Кадр 256 · проход 64/);
      assert.deepEqual(errors,[]);
      console.log(mobile?"touch: manual":"desktop: preset","OK · all bits, 4 transforms, 229731 holes, independent moves, undo, duplicate, frozen pass");
      await page.close();
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
