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
    p.setDefaultTimeout(live?30000:12000);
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
    await p.goto(base+"/mayatnik/romb-2.html?v=1303&ternary=1&romb-frame=32");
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
    const slider=p.locator("#romb-frame-slider");
    const native=async id=>{await p.locator("#romb-"+id).evaluate(el=>el.click());await wait()};
    await click("pendulum");
    assert.equal(await p.isVisible("#t3-pendulum"),false);
    assert.ok(original!==await image());
    assert.equal(await slider.getAttribute("aria-label"),"Ход троичного маятника");
    await slider.evaluate(e=>{e.value=16;e.dispatchEvent(new Event("input",{bubbles:true}))});
    await wait();assert.match(await info(),/Ход 16\//);
    await native("step");assert.match(await info(),/Ход 17\//);
    await native("step-back");assert.match(await info(),/Ход 16\//);
    const moving=await image();
    await native("zoom-in");assert.ok(moving!==await image());
    await open();await click("fit");assert.ok(moving===await image());
    await preset("ice");assert.ok(moving!==await image());
    await preset("fire");assert.ok(moving===await image());
    const mainImages=new Set();
    for(const rule of [1635,993,600,1599,2040,588,1749]){
      await click(rule);mainImages.add(await image());
    }
    assert.equal(mainImages.size,7);assert.ok(moving===await image());
    await native("play");await p.waitForFunction(()=>+document.querySelector("#romb-frame-slider").value>16);
    await native("play");
    const at=await slider.inputValue();await p.waitForTimeout(300);assert.equal(await slider.inputValue(),at);
    await open();await click("compare");await wait();
    assert.equal(await p.inputValue("#t3-step"),at);
    await p.click("#t3-field");await wait();
    assert.equal(await slider.inputValue(),at);
    await open();await click("off");assert.ok(original===await image(),"Main canvas pixels must return");
    console.log("OK · main canvas, 7 rules, native transport, zoom, colors, transfer, original pixels");
    await click("compare");await wait();
    assert.equal(await p.textContent("#t3-name"),"Правило 1749");
    const selected=()=>p.locator("#t3-stage .selected canvas").evaluate(c=>c.toDataURL());
    const inherited=await selected();
    await p.selectOption("#t3-paint","fire");
    assert.ok(inherited===await selected(),"Draft fire settings");
    await p.selectOption("#t3-paint","ice");
    assert.ok(inherited!==await selected());
    await p.click("#t3-close");await wait();
    assert.ok(original===await image(),"The main frame must survive the separate construction");
    await p.goto(base+"/mayatnik/romb-2.html?v=1303&ternary=pendulum&all=1&height=64&turns=16&step=16&rule=588&paint=raw");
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
    await p.setViewportSize({width:1440,height:900});
    await p.goto(base+"/mayatnik/romb-2.html?v=1303&ternary=field&height=128&turns=64&step=32&rule=588&paint=raw");
    await p.waitForSelector("#romb-field-stage[data-t3-field]");
    await wait();
    assert.equal(await p.isVisible("#romb-fit-measures"),false);
    assert.equal(await p.isVisible("#t3-pendulum"),false);
    const trits=await p.locator("#romb-field").evaluate(c=>{
      const W=318,H=128,scale=4,x=Math.round((c.width-W*scale)/2),y=Math.round((c.height-H*scale)/2);
      const pixels=c.getContext("2d").getImageData(x,y,W*scale,H*scale).data;
      const text=[];
      for(let r=0;r<H;r++)for(let col=0;col<W;col++){
        const k=(r*W*scale+col)*scale*4;
        text.push(!pixels[k+3]?".":({49:"0",88:"1",255:"2"})[pixels[k]]??"!");
      }
      return text.join("");
    });
    assert.ok(trits===own.create(588,128,64).seek(32).val.join("").replaceAll("-1","."),"Exact trits in main canvas");
    await open();await click("993");await click("next");
    await p.reload();await p.waitForSelector("#romb-field-stage[data-t3-field]");await wait();
    assert.equal(await info(),"Правило 993 · Ход 33/64");
    await open();
    for(const [i,v] of ["72","28"].entries()){
      const input=p.locator("#romb-t3-size input").nth(i);
      await input.fill(v);await input.press("Enter");await wait();
    }
    assert.equal(await info(),"Правило 993 · Ход 28/28");
    const parent=await image();
    await click("rows");assert.match(await info(),/Источник 993 · ход 28 · правило 993 · Стр. 1\/72 · 1{28}$/);
    assert.equal(await slider.getAttribute("max"),"72");
    await click("play");await p.waitForFunction(()=>document.querySelector("#romb-frame-slider").valueAsNumber>=3);
    await click("play");await click("first");
    await native("step");await open();
    assert.match(await info(),/Стр. 2\/72/);
    await slider.evaluate(e=>{e.value=17;e.dispatchEvent(new Event("input",{bubbles:true}))});
    await wait();await open();await click("588");
    const source=own.create(993,72,28).seek(28);
    const expected=own.fromRows(source,588).seek(17);
    assert.ok((await info()).endsWith(expected.seed.join("")));
    const growth=await image();
    await click("mix");const sum=await image();assert.ok(growth!==sum);
    await p.reload();await p.waitForSelector("#romb-ternary-group[data-t3-rows]");await wait();
    assert.ok(sum===await image());await open();await click("mix");assert.ok(growth===await image());
    await click("compare");
    assert.equal(await p.inputValue("#t3-step"),"17");
    assert.equal(await p.getAttribute("#t3-step","max"),"72");
    for(const [i,n] of rules.entries()){
      const actual=await p.locator("#t3-stage canvas").nth(i).evaluate(c=>{
        const pixels=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
        const text=[];
        for(let j=0;j<pixels.length;j+=4)text.push(!pixels[j+3]?".":({49:"0",88:"1",255:"2"})[pixels[j]]??"!");
        return text.join("");
      });
      assert.ok(actual===own.fromRows(source,n).seek(17).val.join("").replaceAll("-1","."),"Same seed "+n);
    }
    await p.click("#t3-next");await p.click("#t3-rule-600");await p.click("#t3-field");await wait();
    assert.match(await info(),/Источник 993 · ход 28 · правило 600 · Стр. 18\/72/);
    await open();await click("rows");
    assert.equal(await info(),"Правило 993 · Ход 28/28");
    assert.ok(parent===await image());
    await click("paint");
    await p.waitForSelector("#romb-trit-palette:visible");
    const values=["#2a0c91","#9cba2f","#fc09a1"];
    for(const [i,tone] of values.entries()){
      await p.locator("#romb-trit-palette summary").nth(i).click();
      const hex=p.locator('input[name="hex"]:visible').last();
      await hex.fill(tone);await hex.press("Enter");await wait();
      assert.equal(await p.inputValue("#romb-trit-"+i),tone);
      await p.keyboard.press("Escape");await wait();
    }
    async function hasTones(selector){
      assert.ok(await p.locator(selector).evaluate((c,colors)=>{
        const px=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
        const missing=new Set(colors.map(t=>parseInt(t.slice(1),16)));
        for(let j=0;j<px.length&&missing.size;j+=4)if(px[j+3])missing.delete(px[j]*65536+px[j+1]*256+px[j+2]);
        return !missing.size;
      },values),"All three custom colors in "+selector);
    }
    await hasTones("#romb-field");await open();await click("rows");
    await click("next");await hasTones("#romb-field");
    await click("mix");await hasTones("#romb-field");await click("mix");
    await click("compare");await hasTones("#t3-stage .selected canvas");await p.click("#t3-close");
    await p.reload();await p.waitForSelector("#romb-ternary-group[data-t3-rows]");await wait();
    await hasTones("#romb-field");
    await open();await click("paint");await p.click("#romb-color-presets summary");
    await p.locator("#romb-color-presets button").filter({hasText:"Огонь"}).click();await wait();
    assert.equal(await p.inputValue("#romb-trit-2"),"#ffa44d");
    assert.equal(new URL(p.url()).searchParams.get("paint"),"draft");
    await open();await click("off");assert.equal(await p.isVisible("#romb-trit-palette"),false);
    await click("rows");assert.match(await info(),/^Y /);
    console.log("OK · native color editors 0 1 2, pendulum, seed growth, comparison, F5 and preset reset");
    console.log("OK · same ternary seed x7, step, playback, sum, F5, field transfer, parent restored");
    console.log("OK · exact trits on main canvas, direct URL, F5, H/N, switch to rows");
    assert.deepEqual(errors,[]);
    console.log("OK · "+(live?"live":"local")+" · both animations, 7 rules, pause, steps, mask, original pixels, F5");
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
