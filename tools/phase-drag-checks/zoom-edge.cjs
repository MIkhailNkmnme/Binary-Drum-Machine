const assert = require("node:assert/strict");
require("./browser.cjs")(async ({page,errors,tap,settle})=>{
  const control = id=>page.locator("#romb-"+id);
  const label = control("zoom-readout");
  async function checkLabel(reduced) {
    const tip=await control(reduced?"zoom-out":"zoom-in").boundingBox();
    const box=await label.boundingBox();
    assert.equal(box.x+box.width/2,tip.x+tip.width/2);
    assert.equal(reduced ? box.y-tip.y-tip.height : tip.y-box.y-box.height,8);
    assert.equal(await label.getAttribute("data-reduced"),String(reduced));
  }
  async function hit(x,y,id) {
    const button=await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.closest("button")?.id,[x,y]);
    assert.equal(button,"romb-"+id);
  }
  for (const id of ["zoom-in","zoom-out"]) {
    const button=control(id);
    const center=await button.locator(".romb-zoom-bars").evaluate(path=>{
      const {x,y,width,height}=path.getBBox();
      return [x+width/2,y+height/2,width,height];
    });
    assert.deepEqual(center,[22,22,14,id==="zoom-in"?14:0]);
    assert.equal(await button.locator("use[href='#romb-view-frame']").count(),1);
    assert.ok(await button.locator(".romb-zoom-wings").isVisible());
  }
  const right=page.viewportSize().width-2;
  const zen=await control("zen").boundingBox();
  for(const y of [zen.y+1,zen.y+zen.height/2,zen.y+zen.height-1]) await hit(right,y,"zen");
  for(const [id,expected] of [["zoom-in",2],["zoom-in",3],["zoom-out",2],["zoom-out",1]]) {
    const b=await control(id).boundingBox();
    const y=expected===2 ? b.y-(id==="zoom-in"?6:1) : b.y+b.height+(id==="zoom-out"?6:1);
    await hit(right,y,id);
    const left=await page.evaluate(([x,y])=>document.elementFromPoint(x,y)?.closest("button")?.id,[b.x+4,y]);
    assert.notEqual(left,"romb-"+id);
    await page.mouse.click(right,y);await settle();
    assert.equal(await label.textContent(),String(expected));
    await checkLabel(false);
  }
  for(const [width,height] of [[1280,800],[390,844],[568,320]]) {
    await page.setViewportSize({width,height});await page.waitForTimeout(300);
    await tap("phases-fit");await settle();
    assert.match(await label.textContent(),/^\d+%$/);
    await checkLabel(true);
    const up=await control("zoom-in").boundingBox();
    const middle=await control("zen").boundingBox();
    const down=await control("zoom-out").boundingBox();
    assert.equal(middle.y-up.y-up.height,2);
    assert.equal(down.y-middle.y-middle.height,2);
    await page.mouse.click(up.x+up.width/2,up.y+up.height/2);await settle();
    await checkLabel(false);
  }
  assert.deepEqual(errors,[]);
  console.log("OK: edge triangles, unchanged Zen target, scale at upper and lower tips");
},{viewport:{width:1280,height:800}});
