const assert=require("node:assert/strict");
require("./browser.cjs")(async({page,errors,settle})=>{
  const reset=page.locator("#romb-reset"),slider=page.locator("#romb-frame-slider");
  for(const width of [1280,840,660,390,320]){
    await page.setViewportSize({width,height:800});await page.waitForTimeout(250);
    await page.evaluate(()=>document.getElementById("romb-board").scrollIntoView({block:"start",behavior:"instant"}));
    await settle();
    const r=await reset.boundingBox(),bolt=await page.locator(".romb-strobe-shortcuts").boundingBox();
    assert.ok(r.x>=0 && r.x+r.width<=bolt.x);
    assert.equal(await reset.locator("svg").count(),0);
    const triangles=page.locator("#romb-reset,.romb-strobe-frequency label,#romb-brand-target-frame,#romb-play,#romb-step-minus,#romb-step-plus,#romb-speed-value");
    const gaps=await triangles.evaluateAll(nodes=>nodes.map(e=>[e.id,innerHeight-e.getBoundingClientRect().bottom]));
    assert.ok(gaps.length>=8 && gaps.every(([,gap])=>Math.abs(gap)<.1),JSON.stringify(gaps));
    const outlines=page.locator("#romb-reset,.romb-strobe-frequency label,#romb-brand-target-frame,#romb-speed-value");
    assert.ok(await outlines.evaluateAll(nodes=>nodes.every(e=>getComputedStyle(e,"::after").content==="none")));
    assert.match(await reset.evaluate(e=>getComputedStyle(e).backgroundColor),/^rgba/);
    assert.match(await reset.evaluate(e=>getComputedStyle(e).clipPath),/50% 0px/);
    await page.mouse.move(r.x+r.width/2,r.y+2*r.height/3);
    await page.mouse.down();
    assert.equal(await reset.evaluate(e=>getComputedStyle(e).filter),"brightness(1.6)");
    await page.mouse.up();await settle();
    assert.equal(await slider.inputValue(),"1");
    console.log("OK: reset",width);
  }
  assert.deepEqual(errors,[]);
},{scene:{version:2,frame:9,lap:0,routes:[[[0,false]],[[0,false]],[[0,false]]],settings:{rows:64}}});
