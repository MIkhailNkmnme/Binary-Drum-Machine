// node mayatnik/rhomb-ternary-browser.cjs [--live]
"use strict";
const {chromium}=require("playwright"),assert=require("node:assert/strict");
const path=require("node:path"),fs=require("node:fs");
(async()=>{
  const browser=await chromium.launch({channel:"chrome",headless:true});
  const live=process.argv.includes("--live");
  const base="https://1001100.online";
  try{
    const p=await browser.newPage({viewport:{width:1440,height:900}});
    p.setDefaultTimeout(8000);
    const errors=[];
    p.on("pageerror",e=>{errors.push(e.message);console.log(e.message)});
    if(!live)await p.route(base+"/**",async route=>{
      const f=path.join(__dirname,"..",new URL(route.request().url()).pathname);
      if(!fs.existsSync(f)||!fs.statSync(f).isFile())return route.fulfill({status:404,body:""});
      if(f.endsWith("mayatnik-rhomb-pendulum.js")){
        const body=fs.readFileSync(f,"utf8").replace("function paint() {",
          "function paint() {window.frameTest=()=>({frame,field,playing,options,redraw});");
        return route.fulfill({contentType:"text/javascript",body});
      }
      return route.fulfill({path:f});
    });
    const wait=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
    const click=async id=>{await p.click("#romb-t3-"+id);await wait()};
    const info=()=>p.getAttribute("#romb-t3-info","title");
    const image=()=>p.evaluate(()=>document.getElementById("romb-field").toDataURL());
    await p.goto(base+"/mayatnik/romb-2.html?v=1300&ternary=1&romb-frame=32");
    await p.waitForSelector("#romb-t3-play:visible");await p.waitForTimeout(800);
    const baseline=await image();
    if(!live)await p.evaluate(()=>window.snapshotTest=frameTest().field.val.slice());
    await click("binary");await click("588");
    assert.match(await info(),/ · 1$/);
    assert.ok(baseline!==await image(),"First seed must recolour the canvas");
    for(const s of ["10","11","100","101"]){
      await click("next");assert.ok((await info()).endsWith(" · "+s));
    }
    await click("prev");assert.match(await info(),/ · 100$/);
    await click("first");await click("play");
    await p.waitForFunction(()=>document.querySelector("#romb-t3-info").title.endsWith(" · 10"));
    await click("play");
    const paused=await info();await p.waitForTimeout(610);assert.equal(await info(),paused);
    await click("rows");assert.match(await info(),/^Y 0 · 1\/511 · 1{32}$/);
    await click("prev");assert.match(await info(),/^Y 510 /);
    await click("next");await click("play");
    await p.waitForFunction(()=>document.querySelector("#romb-t3-info").title.startsWith("Y 2 "));
    await click("play");assert.match(await info(),/111110011111/);
    const images=new Set();
    for(const code of [1635,993,600,1599,2040,1749,588]){
      await click(code);images.add(await image());
    }
    assert.equal(images.size,7);
    await click("bits");
    const changed=()=>p.locator("#romb-t3-info").evaluate(el=>Number(el.dataset.changed));
    const a=await changed();assert.ok(a>0);await click("bits");const b=await changed();
    await click("bits");assert.equal(a,b+await changed());
    await click("color");assert.equal(await changed(),0);
    await click("off");assert.ok(baseline===await image(),"Original pixels must return");
    if(!live){
      assert.ok(await p.evaluate(()=>{const {field,frame,playing}=frameTest();return !playing&&frame===32&&field.val.every((v,i)=>v===snapshotTest[i])}));
      await click("play");
      await p.evaluate(()=>document.getElementById("romb-step").click());
      await p.waitForFunction(()=>frameTest().frame!==32);
      await wait();
      assert.equal(await p.getAttribute("#romb-t3-play","aria-pressed"),"false");
      assert.equal(await p.getAttribute("#romb-t3-off","aria-pressed"),"true");
    }
    const open=async()=>{
      if(!await p.isVisible("#romb-t3-play"))await p.click("#romb-ternary-group .zgh-head");
      await wait();
    };
    await open();await click("1749");await click("speed");await p.reload();
    await wait();await open();
    await p.waitForSelector("#romb-t3-play:visible");
    for(const id of ["1749","rows","off"])assert.equal(await p.getAttribute("#romb-t3-"+id,"aria-pressed"),"true");
    const preset=async id=>{
      await p.locator("#romb-color-preset").evaluate((el,value)=>{
        el.value=value;el.dispatchEvent(new Event("change",{bubbles:true}));
      },id);
      await wait();
    };
    await click("rows");await click("bits");
    const inverted=await changed();assert.ok(inverted>0);
    const before=await image();
    await preset("fire");const fire=await image();
    assert.ok(fire!==before);
    await preset("ice");assert.ok(fire!==await image());
    assert.equal(await changed(),inverted);
    await preset("fire");assert.ok(fire===await image());
    await click("off");
    const original=await image();assert.ok(fire!==original);
    await open();
    await click("pendulum");await wait();
    assert.equal(await p.textContent("#t3-name"),"Правило 1749");
    const selected=()=>p.locator("#t3-stage .selected canvas").evaluate(c=>c.toDataURL());
    const inherited=await selected();
    await p.selectOption("#t3-paint","fire");
    assert.ok(inherited===await selected(),"Draft fire settings");
    await p.selectOption("#t3-paint","ice");
    assert.ok(inherited!==await selected());
    await p.click("#t3-close");await wait();
    assert.ok(original===await image(),"The main frame must survive the separate construction");
    await p.goto(base+"/mayatnik/romb-2.html?v=1300&ternary=pendulum&all=1&height=64&turns=16&step=16&rule=588&paint=raw");
    await p.waitForSelector("#t3-pendulum[open]");
    assert.equal(await p.locator("#t3-stage canvas:visible").count(),7);
    const own=require("./rhomb-ternary-pendulum.js");
    const {rules}=require("./rhomb-ternary.js");
    for(const [i,n] of rules.entries()){
      const actual=await p.locator("#t3-stage canvas").nth(i).evaluate(c=>{
        const pixels=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
        const text=[];
        for(let j=0;j<pixels.length;j+=4)text.push(!pixels[j+3]?".":({49:"0",88:"1",255:"2"})[pixels[j]]??"!");
        return text.join("");
      });
      const expected=own.create(n,64,16).seek(16).val.join("").replace(/-1/g,".");
      assert.ok(actual===expected,"Canvas "+n);
    }
    const raw=await selected(),palettes=new Set();
    for(const choice of ["graphite","fire","ice","neon","copper","glass","outlines","islands"]){
      await p.selectOption("#t3-paint",choice);
      palettes.add(await selected());
      assert.ok(await p.locator("#t3-stage canvas").evaluateAll(cs=>cs.every(c=>{
        const a=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
        let occupied=0;
        for(let k=3;k<a.length;k+=4)occupied+=a[k]===255;
        return occupied===5056;
      })));
    }
    assert.equal(palettes.size,8);
    await p.selectOption("#t3-paint","raw");assert.ok(raw===await selected());
    await p.selectOption("#t3-paint","fire");
    console.log("OK · colors after XOR, inherited settings, 8 presets x 7 fields, raw restored");
    await p.click("#t3-first");await p.click("#t3-next");
    assert.equal(await p.inputValue("#t3-step"),"2");
    await p.keyboard.press("ArrowLeft");assert.equal(await p.inputValue("#t3-step"),"1");
    await p.click("#t3-play");
    await p.waitForFunction(()=>Number(document.querySelector("#t3-track").value)>2);
    await p.click("#t3-play");
    const stopped=await p.inputValue("#t3-step");
    await p.waitForTimeout(340);assert.equal(await p.inputValue("#t3-step"),stopped);
    await p.click("#t3-last");
    await p.locator("#t3-stage canvas").nth(2).click();
    assert.equal(await p.locator("#t3-stage canvas:visible").count(),1);
    assert.equal(await p.textContent("#t3-name"),"Правило 600");
    for(const [k,v] of [["height","33"],["turns","11"],["step","7"]]){
      await p.fill("#t3-"+k,v);await p.press("#t3-"+k,"Enter");await wait();
    }
    for(const type of ["txt","png"]){
      const done=p.waitForEvent("download");await p.click("#t3-"+type);
      const file=fs.readFileSync(await (await done).path());
      if(type==="png")assert.deepEqual([file.readUInt32BE(16),file.readUInt32BE(20)],[75,33]);
      else assert.equal(file.toString().replaceAll("\n",""),own.create(600,33,11).seek(7).val.join("").replaceAll("-1","."));
    }
    await p.reload();await p.waitForSelector("#t3-pendulum[open]");
    assert.equal(await p.inputValue("#t3-step"),"7");
    await p.setViewportSize({width:390,height:844});await p.click("#t3-all");await wait();
    assert.ok(await p.locator("#t3-pendulum").evaluate(d=>d.scrollWidth<=d.clientWidth));
    await p.keyboard.press("Escape");await wait();
    assert.equal(await p.isVisible("#t3-pendulum"),false);
    console.log("OK · 7 exact ternary fields, player, selected rule, TXT, PNG, F5, mobile, return");
    await p.setViewportSize({width:1040,height:680});await wait();await open();
    await click("binary");await click("play");await click("off");
    assert.deepEqual(errors,[]);
    console.log("OK · "+(live?"live":"local")+" · both animations, 7 rules, pause, steps, mask, original pixels, F5");
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
