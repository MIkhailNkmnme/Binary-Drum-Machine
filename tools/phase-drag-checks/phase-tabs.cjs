const assert=require("node:assert/strict");
require("./browser.cjs")(async({page,errors,settle,tap})=>{
  const tab=page.locator("#romb-reduced-zoom"),grid=page.locator("#romb-phase-tabs");
  const align=async()=>{
    const t=await tab.boundingBox(),b=await grid.locator("button").first().boundingBox();
    assert.equal(t.x+t.width/2,b.x+b.width/2);
    assert.equal(t.y+t.height+2,b.y);
  };
  await align();
  assert.equal(await page.locator("#romb-phase-quick").count(),0);
  assert.deepEqual(await page.locator("#romb-phase-tree-tools button").allTextContents(),["Все","✥","↶","↷"]);
  assert.deepEqual(await grid.locator("button").allTextContents(),["4","16","64","1"]);
  async function toggle(i){
    const b=grid.locator("button").nth(i),origin=page.locator("#romb-phases-"+[4,16,64,"original"][i]);
    const old=await b.getAttribute("aria-pressed");
    await b.click();await settle();
    assert.notEqual(await b.getAttribute("aria-pressed"),old);
    assert.equal(await origin.count(),1);
    assert.equal(await b.getAttribute("id"),await origin.getAttribute("id"));
  }
  for (const i of [0,1,2])await toggle(i);
  assert.ok(await grid.locator("button").last().isDisabled());
  for(const i of [0,1,2,3,3])await toggle(i);
  const t=await tab.boundingBox();
  await page.mouse.move(t.x+t.width/2,t.y+8);await page.mouse.down();
  await page.mouse.move(t.x+t.width/2+175,t.y+6,{steps:8});await page.mouse.up();await settle();
  await align();
  await page.locator("#romb-zen").click();await page.waitForFunction(()=>!!document.fullscreenElement);await settle();
  await align();await toggle(0);
  await page.evaluate(()=>document.exitFullscreen());await settle();
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(350);
  await align();await toggle(0);
  await tab.click();await settle();assert.ok(await grid.isHidden());
  assert.deepEqual(errors,[]);
  console.log("OK: four levels, states, movement, fullscreen, mobile and exit");
},{viewport:{width:1280,height:800}});
