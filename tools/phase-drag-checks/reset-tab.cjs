const assert=require("node:assert/strict");
require("./browser.cjs")(async({page,errors,settle})=>{
  const reset=page.locator("#romb-reset"),slider=page.locator("#romb-frame-slider");
  for(const width of [1280,390,320]){
    await page.setViewportSize({width,height:800});await page.waitForTimeout(250);
    await page.evaluate(()=>document.getElementById("romb-board").scrollIntoView({block:"start",behavior:"instant"}));
    await settle();
    const r=await reset.boundingBox(),bolt=await page.locator(".romb-strobe-shortcuts").boundingBox();
    assert.ok(r.x>=0 && r.x+r.width<=bolt.x);
    assert.equal(await reset.locator("svg").count(),0);
    const line=()=>reset.evaluate(e=>getComputedStyle(e,"::after").getPropertyValue("--tab-line"));
    assert.equal(await line(),"1px");
    assert.match(await reset.evaluate(e=>getComputedStyle(e).backgroundColor),/^rgba/);
    assert.match(await reset.evaluate(e=>getComputedStyle(e).clipPath),/50% 0px/);
    await page.mouse.move(r.x+r.width/2,r.y+2*r.height/3);
    await page.mouse.down();
    assert.equal(await line(),"2px");
    await page.mouse.up();await settle();
    assert.equal(await slider.inputValue(),"1");
    console.log("OK: reset",width);
  }
  assert.deepEqual(errors,[]);
},{scene:{version:2,frame:9,lap:0,routes:[[[0,false]],[[0,false]],[[0,false]]],settings:{rows:64}}});
