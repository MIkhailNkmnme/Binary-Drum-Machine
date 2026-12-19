const assert=require("node:assert/strict");require("./browser.cjs")(async({page,errors,tap,settle})=>{
  const m=page.locator("#romb-exact"),label=page.locator("#romb-zoom-readout");
  const press=async id=>{await page.locator("#romb-"+id).click();await settle()};
  const check=async(visible,active,reduced)=>{
    assert.equal(await m.isVisible(),visible);
    assert.equal(await m.getAttribute("aria-pressed"),String(active));
    assert.equal(await label.getAttribute("data-reduced"),String(reduced));
  };
  assert.equal(await m.textContent(),"М");
  assert.equal(await page.locator("#romb-field-view-group #romb-exact").count(),0);
  await check(false,false,false);
  await press("zoom-out");await check(true,false,false);
  await press("exact");await check(true,true,false);
  await page.mouse.move(570,350);
  for(const delta of [110,-110]){
    await page.mouse.wheel(0,delta);await page.waitForTimeout(280);await settle();
    await check(true,true,delta>0);
  }
  await press("zoom-out");await check(true,true,true);
  await press("zoom-in");await check(false,false,false);
  assert.equal(await label.textContent(),"1");
  await press("zoom-in");assert.equal(await label.textContent(),"2");
  await press("zoom-out");await press("exact");await press("zoom-in");
  await check(false,false,false);
  assert.equal(await label.textContent(),"2");
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(360);
  await press("zoom-out");await press("exact");await press("zoom-out");await check(true,true,true);
  await press("exact");await check(false,false,false);
  await tap("reduced-zoom");await settle();await press("zoom-out");
  assert.equal(await m.isVisible(),false);
  assert.deepEqual(errors,[]);
  console.log("OK: M beside minus, wheel keeps mode, plus resets, mobile and phases");
},{scene:{version:2,frame:1,lap:0,routes:[[[0,false]],[[0,false]],[[0,false]]],settings:{rows:512}},viewport:{width:1280,height:800}});
