const assert=require("node:assert/strict");
const scene={
  version:2,frame:147,lap:0,routes:[[[0,false]],[[0,false]],[[0,false]]],
  settings:{rows:512,factor:2,allowReducedZoom:true,halfPhaseLayout:"free",phaseTree:true,
    treeLevels:15,verticalMotion:"pendulum",horizontalMotion:"pendulum",heightFactor:2}
};
require("./browser.cjs")(async({page,errors,settle})=>{
  const control=id=>page.locator("#romb-"+id);
  const menu=id=>page.locator('[data-romb-phase-menu="'+id+'"] .zgh-title');
  const touch=async el=>{await el.tap();await page.waitForTimeout(100);await settle();};
  const scale=()=>page.evaluate(()=>testEditor.phaseScale);
  const points=()=>page.evaluate(()=>testEditor.capture());
  const view=()=>control("free-phases").evaluate(e=>e.hasAttribute("data-phase-view"));
  const image=()=>control("free-phases").locator("canvas").first().evaluate(c=>c.toDataURL());
  const cdp=await page.context().newCDPSession(page);
  const drag=async(x,y)=>{
    const send=(type,dx)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:dx==null?[]:[{x:x+dx,y}]});
    await send("touchStart",0);
    for(const dx of [10,20,30,40]) {await send("touchMove",dx);await page.waitForTimeout(60);}
    await send("touchEnd");await page.waitForTimeout(150);await settle();
  };
  for(const [width,height] of [[390,844],[844,390],[360,640],[640,360],[568,320]]) {
    await page.setViewportSize({width,height});
    await page.waitForTimeout(350);
    assert.equal(await scale(),1);
    assert.ok(await view());
    const start=await points();
    assert.equal(start.length,85);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
    for(const id of ["zoom-in","zoom-out","bit-digits","main-groups","side-presets","side-search"]){
      assert.ok(await control(id).evaluate(e=>{
        const b=e.getBoundingClientRect();
        return e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
      }),width+"x"+height+" "+id+" obstructed");
    }
    await touch(control("zoom-in"));assert.equal(await scale(),2);
    await touch(control("zoom-in"));assert.equal(await scale(),3);
    assert.equal(await control("zoom-readout").textContent(),"3/1");
    const before=await image();
    await touch(control("bit-digits"));assert.ok(before!==await image(),"show digits");
    await touch(control("bit-digits"));assert.ok(before===await image(),"hide digits");
    if (width===390) {
      await page.setViewportSize({width:height,height:width});await page.waitForTimeout(350);
      assert.equal(await scale(),3);
      await page.setViewportSize({width,height});await page.waitForTimeout(350);
      assert.equal(await scale(),3);
    }
    const priorPan=await image();
    await drag(width/2,height/2);
    assert.ok(priorPan!==await image(),"pan by touch");
    assert.deepEqual(start,await points());
    await touch(control("zoom-out"));assert.equal(await scale(),2);await touch(control("zoom-out"));
    assert.equal(await scale(),1);
    await touch(menu("depth"));
    await touch(control("phases-move"));assert.ok(!await view());
    await touch(control("phases-move"));assert.ok(await view());
    await touch(menu("depth"));
    assert.deepEqual(start,await points());
    await touch(menu("layout"));
    await touch(control("phases-fit"));assert.ok(await scale()<1);
    await touch(menu("layout"));
    await touch(control("zoom-in"));assert.equal(await scale(),1);
    console.log("OK",width,height);
  }
  for (const [width,height] of [[390,844],[844,390]]) {
    await page.setViewportSize({width,height});
    await page.reload({timeout:30000});
    await page.waitForSelector("#romb-free-phases[data-phase-view]");
    await touch(menu("depth"));await touch(control("phases-move"));await touch(menu("depth"));
    await page.waitForTimeout(250);
    const before=await points();
    const b=await control("free-phases").locator("canvas").first().boundingBox();
    await drag(b.x+b.width/2,b.y+b.height/2);
    const moved=await points();
    assert.notDeepEqual(moved,before,"drag after collapsing the toolbar");
    await touch(menu("depth"));await touch(control("phases-move"));await touch(menu("depth"));
    assert.ok(await view());
    assert.deepEqual(await points(),moved);
    console.log("OK drag and exit",width,height);
  }
  assert.deepEqual(errors,[]);
},{scene,viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:3});
