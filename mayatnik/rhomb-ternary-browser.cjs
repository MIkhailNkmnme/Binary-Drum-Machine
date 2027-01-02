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
    await p.goto(base+"/mayatnik/romb-2.html?v=1298&ternary=1&romb-frame=32");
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
    await p.setViewportSize({width:1040,height:680});await wait();
    await click("binary");await click("play");await click("off");
    assert.deepEqual(errors,[]);
    console.log("OK · "+(live?"live":"local")+" · both animations, 7 rules, pause, steps, mask, original pixels, F5");
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
