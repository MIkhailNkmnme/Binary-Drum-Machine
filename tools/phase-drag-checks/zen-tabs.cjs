const assert=require("node:assert/strict");
require("./browser.cjs")(async({page,errors,settle})=>{
  const control=id=>page.locator("#romb-"+id);
  const tabs=page.locator(".romb-top-tab");
  const phase=control("reduced-zoom");
  const press=async el=>{await el.click();await settle();};
  async function checkTabs(visible){
    const hits=await tabs.evaluateAll(buttons=>buttons.map(b=>{
      const r=b.getBoundingClientRect();
      return b.contains(document.elementFromPoint(r.left+r.width/2,r.top+7));
    }));
    assert.deepEqual(hits,[visible,visible,visible]);
  }
  await checkTabs(true);
  const normal=await phase.evaluate(b=>getComputedStyle(b).backgroundColor);
  await press(control("zen"));
  await page.waitForFunction(()=>document.fullscreenElement?.id==="romb-board");
  await settle();
  await checkTabs(true);
  await press(control("side-presets"));
  await press(page.locator(".romb-presets-close"));
  await press(phase);
  assert.equal(await phase.getAttribute("aria-pressed"),"true");
  assert.notEqual(await phase.evaluate(b=>getComputedStyle(b).backgroundColor),normal);
  await checkTabs(true);
  await press(control("side-search").locator("summary"));
  await press(page.locator('[data-sequence-option="mask01"]'));
  await press(page.locator('button[title="Закрыть окно поиска"]'));
  assert.equal(await page.evaluate(()=>document.fullscreenElement?.id),"romb-board");
  await checkTabs(true);
  await press(control("zen"));
  await checkTabs(false);
  await press(page.locator(".romb-zen-return"));
  await page.waitForFunction(()=>!document.fullscreenElement);
  await settle();
  await checkTabs(true);
  assert.equal(await page.locator("#romb-board .romb-top-tab").count(),0);
  assert.deepEqual(errors,[]);
  console.log("OK: three interactive tabs in fullscreen, presets, phases, search, field only and exit");
},{scene:{version:2,frame:1,lap:0,routes:[[[0,false]],[[0,false]],[[0,false]]],settings:{rows:64}}});
