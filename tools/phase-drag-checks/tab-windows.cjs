const assert=require("node:assert/strict");
const mobile=process.argv.includes("--mobile"), inline=mobile || process.argv.includes("--inline");
const scene={version:2,frame:1,lap:0,routes:[[[0,false]],[[0,false]],[[0,false]]],settings:{rows:64}};
require("./browser.cjs")(async({page,errors,settle})=>{
  const lens=page.locator('[data-romb-tab="search"]'), colors=page.locator("#romb-one-levels");
  const diamond=page.locator("#romb-level-table-toggle");
  assert.equal(await page.locator("#romb-zero-front,#romb-zero-push").count(),0);
  assert.equal(await page.locator("#romb-zero-void,#romb-empty-start").count(),2);
  if (inline) await page.evaluate(()=>window.open=()=>null);
  async function twice(button) {
    if (mobile) { await button.tap(); await button.tap(); }
    else await button.dblclick();
  }
  async function cycle(button,selector) {
    const target=inline ? (await twice(button),page) :
      (await Promise.all([page.waitForEvent("popup"),twice(button)]))[0];
    const panel=target.locator(selector);
    await panel.waitFor();
    if (button===colors) {
      await diamond.waitFor();
      assert.equal(await diamond.getAttribute("aria-expanded"),"true");
    }
    await page.bringToFront();
    if (inline) {
      await twice(button);
      await panel.waitFor({state:"hidden"});
    } else await Promise.all([target.waitForEvent("close"),twice(button)]);
    await page.waitForTimeout(430);
    assert.equal(page.context().pages().length,1);
    if (button===colors) {
      assert.equal(await diamond.getAttribute("aria-expanded"),"false");
      assert.equal(await colors.getAttribute("aria-pressed"),"true");
    }
  }
  await cycle(lens,"#romb-search-window");
  await cycle(colors,"#romb-level-table");
  await cycle(colors,"#romb-level-table");
  await colors.press("Enter");
  await settle();
  assert.equal(await colors.getAttribute("aria-pressed"),"false");
  assert.deepEqual(errors,[]);
  console.log("OK",mobile?"double tap":"double click",inline?"inline":"popup","search, levels off/on, close, keyboard");
},{scene,...(mobile?{viewport:{width:390,height:844},hasTouch:true,isMobile:true}:{})});
