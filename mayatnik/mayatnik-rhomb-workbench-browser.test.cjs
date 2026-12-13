"use strict";
// Run from the repository root with playwright-core and Chrome (CHROME_PATH).
// Serve only local files in a fresh browser context, including scripts for GIF workers.
const {chromium}=require("playwright-core"), fs=require("node:fs"), path=require("node:path"), assert=require("node:assert/strict");
(async()=>{
  const base="http://127.0.0.1:8764";
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||"C:/Program Files/Google/Chrome/Application/chrome.exe"});
  try {
    const context=await browser.newContext({viewport:{width:1600,height:1000}});
    const errors=[];
    context.on("page",p=>p.on("pageerror",e=>{errors.push(e.stack); console.error(e.stack)}));
    await context.route("**/*", route=>{
      const u=new URL(route.request().url());
      if(u.protocol==="blob:" || u.protocol==="data:") return route.continue();
      if (u.origin!==base) return route.abort();
      const file=decodeURIComponent(u.pathname.slice(1)).replace(/\/$/,"/index.html");
      if(file.includes("..")||file.includes("\\")||!/^([\w-]+\/)*[\w.-]+\.(js|html|css|svg|otf|ttf|woff2?|png|json|webp)$/.test(file)||!fs.existsSync(file))return route.fulfill({status:404,body:""});
      return route.fulfill({path:path.resolve(file)});
    });
    let p=await context.newPage();
    p.setDefaultTimeout(8000);
    const log=console.log, pause=(ms=120)=>p.waitForTimeout(ms);
    const click=async sel=>{await p.locator(sel).first().evaluate(el=>el.click());await pause()};
    await p.goto(base+"/mayatnik/romb-2.html",{waitUntil:"load"});await pause(300);
    const drag=async(x,y,dx,dy,during)=>{await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+dx,y+dy,{steps:6});await pause();if(during)await during();await p.mouse.up();await pause()};
    const geo=sel=>p.locator(sel).evaluateAll(ns=>ns.map(e=>{let {x,y,width,height}=e.getBoundingClientRect();return [x,y,width,height]}));
    const coords=root=>geo(root+" .romb-free-phase-handle");
    const paths=root=>p.locator(root+" .romb-side-motion-route path").evaluateAll(ns=>ns.map(el=>[el.getAttribute('class'),el.getAttribute("d")?.length]).filter(x=>x[1]));

    const attr=(selector,key="aria-pressed")=>p.locator(selector).first().getAttribute(key);
    const reset=async()=>{
      await p.close();
      p=await context.newPage();
      p.setDefaultTimeout(8000);
      await p.addInitScript(()=>localStorage.clear());
      await p.goto(base+"/mayatnik/romb-2.html");
      await pause(350);
    };
    const zoom=()=>p.locator("#romb-zoom-readout").textContent();
    await click("#romb-zoom-in");
    assert.equal(await zoom(),"2/1");
    await click("#romb-zoom-out");
    assert.equal(await zoom(),"1/1");
    await click("#romb-reduced-zoom");
    const phase="#romb-phase-list canvas", one="[data-phase-original-size]", play="[data-phase-preview-play]";
    const widths=()=>p.locator(phase+",#romb-phase-previews canvas").evaluateAll(ns=>ns.map(n=>n.offsetWidth));

    await click(play);
    assert.match(await p.locator(play).textContent(),/▶/);
    assert.deepEqual(await widths(),[512,512,512,512,256,256]);
    await click(one);
    assert.deepEqual(await widths(),Array(6).fill(1024));
    await click(one);
    assert.equal(await zoom(),"1/2");
    await click("#romb-zoom-in");
    assert.equal(await zoom(),"1/1");
    assert.deepEqual(await widths(),Array(6).fill(1024));
    await click("#romb-zoom-out");
    assert.equal(await zoom(),"1/2");
    assert.deepEqual(await widths(),[512,512,512,512,256,256]);
    await p.mouse.move(800,630);
    await p.mouse.wheel(0,440);
    await p.waitForFunction(()=>scrollY>0);
    await p.mouse.wheel(0,-1600);
    await p.waitForFunction(()=>scrollY===0);
    await click("#romb-phase-double");
    assert.equal(await zoom(),"1/4");
    assert.deepEqual((await widths()).slice(0,16),Array(16).fill(256));
    await click("#romb-phase-shallower");
    assert.equal(await p.locator(phase).count(),4);
    log("OK zoom, phase scale, scrolling, depth");
    await p.fill("#romb-phase-table-limit input","3");
    const [pop]=await Promise.all([p.waitForEvent("popup"),p.locator('[data-romb-phase-menu="depth"] .phase-diamond').last().click()]);
    pop.setDefaultTimeout(15000);
    await pop.waitForSelector("tbody tr:nth-child(4) button");
    const cells=pop.locator(".strip button"), count=()=>pop.locator(".strip button[aria-pressed=true]").count();

    assert.equal(await cells.count(),16);
    const cellWidth=()=>cells.first().evaluate(e=>e.offsetWidth);
    const original=await cellWidth();
    await pop.click("#more");
    assert.equal(await cellWidth(),2*original);
    for(const i of [5,6,5]) await cells.nth(i).click();
    assert.equal(await count(),1);
    await pop.click("#all");
    assert.equal(await count(),16);
    await pop.waitForSelector("aside a:visible");
    const gif=await pop.evaluate(async()=>{
      const i=document.querySelector("aside img");
      await i.decode();
      const blob=await (await fetch(i.src)).blob();
      const decoder=new ImageDecoder({data:await blob.arrayBuffer(),type:blob.type});
      await decoder.tracks.ready;
      const frames=decoder.tracks.selectedTrack.frameCount;
      decoder.close();
      return [blob.type,frames,i.naturalWidth,i.naturalHeight,i.offsetWidth,i.offsetHeight];
    });
    assert.deepEqual(gif,["image/gif",16,512,256,144,72]);
    await pop.click("#clear");
    assert.equal(await count(),0);
    await pop.click("#less");
    assert.equal(await cellWidth(),original);
    await pop.close();
    log("OK popup selection, zoom, GIF",gif);

    await click("#romb-exact");
    await click("#romb-statistics-toggle");
    const values=await p.locator("[data-statistic^=orbit]").evaluateAll(ns=>ns.map(n=>Number(n.textContent.replace(/\D/g,""))));
    assert.deepEqual(values,[513,524800,524288,524801]);
    const link=await p.locator("#romb-readout-window a[href*='romb-motion-cycles']").first().evaluate(e=>e.href);
    const study=await context.newPage();
    await study.goto(link);
    assert.deepEqual(await study.locator("tr.focus td").allTextContents().then(a=>a.slice(0,4).map(Number)),values);
    const totals=await study.evaluate(()=>{
      const rows=Object.values(window.RhombMotionCycles.rows).flat();
      return [rows.length,rows.filter(r=>r?.start!=null).length,rows.filter(r=>r?.period).length];
    });
    assert.deepEqual(totals,[1180,735,366]);
    for (const route of await study.locator("#route option").evaluateAll(list=>list.map(o=>o.value))) {
      await study.selectOption("#route",route);
      assert.equal(await study.locator("tbody tr").count(),10);
      assert.notEqual(await study.locator("tbody tr:first-child td:nth-of-type(3)").textContent(),"—");
    }
    await study.close();
    log("OK cycle readout and study",totals);
    await reset();
    const hash=sel=>p.locator(sel).evaluateAll(cs=>cs.map(c=>{const b=new Uint32Array(c.getContext("2d").getImageData(0,0,c.width,c.height).data.buffer);let n=0;for(const x of b)n=(Math.imul(31,n)+x)|0;return n}));
    const boards="#romb-phase-list canvas,#romb-phase-previews canvas";
    await p.locator("#romb-frame-slider").evaluate(s=>{s.value=12;s.dispatchEvent(new Event("input",{bubbles:true}));s.dispatchEvent(new Event("change",{bubbles:true}))});await pause(400);
    await click("#romb-reduced-zoom");
    await p.locator("#romb-phase-previews").scrollIntoViewIfNeeded();await pause(250);await click("[data-phase-preview-play]");

    const before=await hash(boards);
    assert.equal(before.length,6);
    for (const mode of ["bits","paint"]) {
      if (mode==="paint") {await click("#romb-strobe-paint");await click("#romb-strobe-bits")}
      await click(".romb-strobe-manual");
      assert.ok((await hash(boards)).every((v,i)=>v!==before[i]),mode);
      await click(".romb-strobe-manual");
      assert.deepEqual(await hash(boards),before);
    }
    await click(".romb-strobe-auto");
    const states=new Set();
    for(let i=0;i<14 && states.size<2;i++){states.add((await hash(boards)).join());await pause(80)}
    await click(".romb-strobe-auto");
    assert.equal(states.size,2);
    await click(".romb-phase-preview-speed summary");
    assert.equal(await p.locator(".romb-phase-preview-speed button:visible").count(),8);
    await click('.romb-phase-preview-speed button[value="10"]');
    await click("#romb-gif-phase-order summary");
    assert.ok(await p.locator("#romb-gif-phase-order form").isVisible());
    await click("#romb-gif-phase-order summary");
    await click('[data-romb-phase-menu="gif"] button[aria-expanded]');
    assert.equal(await p.locator("[data-phase-gif-range] input:visible").count(),2);
    await click('[data-phase-option="manual"]');
    assert.equal(await p.locator("#romb-phase-list button").count(),4);
    const choices=p.locator("#romb-phase-list .romb-phase-choice");
    for (const i of [3,0,2,0]) {
      await choices.nth(i).evaluate(el=>el.click());
      await pause();
    }
    assert.deepEqual(await choices.evaluateAll(ns=>ns.map(n=>n.dataset.position)),["0","0","2","1"]);
    const recolor="#romb-phase-recolor", initial=await attr(recolor);
    await click(recolor);
    assert.notEqual(await attr(recolor),initial);
    log("OK bit, color, automatic strobes, speed, order, range, manual, recoloring");

    await reset();
    await click("#romb-reduced-zoom");
    await click('[data-phase-option="free"]');
    const free="#romb-free-phases",side="#romb-free-sides";
    const group=n=>'[data-romb-phase-menu="'+n+'"]', box=async n=>(await geo(group(n)))[0];
    const colors=await p.locator("[data-romb-phase-menu]").evaluateAll(ns=>ns.map(n=>[n.dataset.rombPhaseMenu,getComputedStyle(n).getPropertyValue("--c").trim()]));
    assert.equal(colors.length,10);
    for(const [name,color] of colors)
      assert.equal(color,["layout","depth","preview","gif"].includes(name)?"#70d6dc":"#c89bff",name);
    const hasPath=async(root,name)=>(await paths(root)).some(([cls])=>cls==="romb-side-"+name);
    const snap=async root=>assert.ok(await hasPath(root,"snap-lines"),"snap "+root);
    const seam=async root=>{
      assert.ok(await hasPath(root,"seam"),"seam "+root);
      assert.ok(await hasPath(root,"seam-points"),"markers "+root);
    };
    const playback=async root=>{
      await click("#romb-play");
      await p.waitForSelector(root+"[data-phase-running]");
      assert.ok((await coords(root)).every(r=>r[2]===0));
      if (root===side) assert.equal(await attr(".romb-side-scheme"),"false");
      await click("#romb-play");
      await p.waitForSelector(root+":not([data-phase-running])");
      assert.ok((await coords(root)).every(r=>r[2]>0));
    };
    // Use actual mouse motion at the baseline 1600 × 1000 viewport.
    await drag(530,600,534,-20,()=>snap(free));
    assert.deepEqual((await coords(free))[2].slice(0,2),[812,454]);
    await seam(free);
    await drag(1067,576,-130,-125);
    await seam(free);
    await drag(936,450,-134,36,()=>snap(free));
    assert.equal((await coords(free))[2][0],544);
    assert.equal(await hasPath(free,"seam"),false);
    await playback(free);
    log("OK phase constructor, group colors, snapping, point and edge contact, playback");

    const a=await box("shape"),b=await box("blend");
    const checkDock=async()=>{
      const up=await box("shape"),down=await box("blend");
      assert.equal(up[0],down[0]);
      assert.equal(up[1]+up[3],down[1]);
      return up;
    };
    await drag(b[0]+54,b[1]+13,a[0]-b[0]+3,a[1]+a[3]-b[1]+3);
    const c=await checkDock();
    await drag(c[0]+54,c[1]+13,124,78);
    assert.ok((await checkDock())[0]>c[0]);
    log("OK panel docking and dragging the column");
    await click("#romb-zoom-in");
    assert.equal((await coords(free))[0][2],1024);
    await click("#romb-zoom-out");
    assert.equal((await coords(free))[0][2],512);

    await reset();
    await click("#romb-assembly-sides");
    await p.waitForSelector(side+" .romb-free-phase-handle");
    await click(".romb-side-scheme");
    assert.equal(await attr(".romb-side-scheme"),"true");
    await playback(side);
    if(await attr(".romb-side-scheme")==="true")await click(".romb-side-scheme");
    const axes=()=>geo(".romb-side-center-axes"), center=await axes();
    const desk=()=>geo(side+" .phase-desk"), bounds=await desk();
    await drag(535,741,22,-4,()=>snap(side));
    await seam(side);
    const pos=(await coords(side))[2];
    assert.deepEqual(pos.slice(0,2),[301,520]);
    await drag(535,741,0,85);
    assert.ok((await coords(side))[2][1]>pos[1]);
    assert.deepEqual(await axes(),center);
    assert.deepEqual(await desk(),bounds);
    await click("#romb-zoom-in");
    assert.equal((await coords(side))[0][2],1022);
    await click("#romb-zoom-out");
    assert.equal((await coords(side))[0][2],511);
    log("OK sides, scheme, downward drag, fixed axes and readout");

    // Count actual canvas paints for the motion constructor, including the
    // one-pixel seam, without adding a debug interface to the application.
    await context.addInitScript(()=>{
      window.paintCounts={labels:0,contacts:0};
      const proto=CanvasRenderingContext2D.prototype;
      const text=proto.fillText,stroke=proto.stroke;
      proto.fillText=function(s,...args) {
        if(this.canvas.id==="romb-field" && String(s).startsWith("\u2116")) window.paintCounts.labels++;
        return text.call(this,s,...args);
      };
      proto.stroke=function(...args) {
        if(this.canvas.id==="romb-field" && this.strokeStyle==="#ffce42" && this.lineWidth===1) window.paintCounts.contacts++;
        return stroke.apply(this,args);
      };
    });

    await reset();
    await click("#romb-builder");
    await click("[data-rb=add]");
    const height=p.locator("#romb-builder-tools input").first();
    await height.fill("201");
    await height.press("Enter");
    await pause();
    assert.equal(await height.inputValue(),"255");
    assert.equal(await attr("[data-rb=magnet]"),"true");
    const paints=()=>p.evaluate(()=>window.paintCounts);
    const ready=await paints();
    assert.ok(ready.labels>0 && ready.contacts>0);
    await click("#romb-play");
    const running=await paints();
    await pause(360);
    assert.deepEqual(await paints(),running);
    await click("#romb-play");
    const stopped=await paints();
    assert.ok(stopped.labels>running.labels && stopped.contacts>running.contacts);
    await drag(911,506,-83,3,async()=>assert.match(await p.locator(".rb-tip").textContent(),/Середина полуоси/));
    await click("#romb-zoom-in");
    assert.equal(await zoom(),"2/1");
    await click("#romb-zoom-out");
    assert.equal(await zoom(),"1/1");
    log("OK motion, size, snapping, seam, playback, zoom");

    assert.deepEqual(errors,[]);
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
