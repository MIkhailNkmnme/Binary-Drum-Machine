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
    assert.deepEqual(hits,[visible,visible,visible,visible]);
  }
  await checkTabs(true);
  const tabStyle=b=>[getComputedStyle(b).backgroundColor,getComputedStyle(b,"::after").backgroundColor];
  const ink=b=>getComputedStyle(b).color;
  const [normal,idle]=await phase.evaluate(tabStyle);
  assert.equal(await phase.evaluate(ink),"rgb(126, 144, 154)");
  const styles=await tabs.evaluateAll(bs=>bs.map(b=>{
    const edge=getComputedStyle(b,"::after");
    return [getComputedStyle(b).backgroundColor,edge.backgroundColor,edge.getPropertyValue("--tab-line")];
  }));
  assert.equal(new Set(styles.map(row=>row[0])).size,4);
  assert.equal(new Set(styles.map(row=>row[1])).size,4);
  for(const [fill,line,width] of styles){
    assert.match(fill,/^rgba/);assert.match(line,/^rgb\(/);assert.equal(width,"1px");
  }
  assert.match(normal,/rgba/);
  assert.equal(await control("side-presets").textContent(),"Згтвки");
  assert.equal(await control("side-presets").getAttribute("aria-label"),"Заготовки");
  const sizes=await tabs.evaluateAll(bs=>bs.map(b=>[b.offsetWidth,b.offsetHeight].join("x")));
  assert.equal(new Set(sizes).size,1);
  await press(control("zen"));
  await page.waitForFunction(()=>document.fullscreenElement?.id==="romb-board");
  await settle();
  await checkTabs(true);
  await press(control("side-presets"));
  await press(page.locator(".romb-presets-close"));
  await press(phase);
  assert.equal(await phase.getAttribute("aria-pressed"),"true");
  await page.mouse.move(2,150);
  const [active,outline]=await phase.evaluate(tabStyle);
  assert.equal(active,normal);
  assert.equal(await phase.evaluate(ink),"rgb(245, 238, 238)");
  assert.notEqual(outline,idle);
  assert.equal(await phase.evaluate(b=>getComputedStyle(b,"::after").getPropertyValue("--tab-line")),"2px");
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
  console.log("OK: four interactive tabs in fullscreen, presets, phases, search, field only and exit");
},{scene:{version:2,frame:1,lap:0,routes:[[[0,false]],[[0,false]],[[0,false]]],settings:{rows:64}}});
