const assert=require("node:assert/strict");
const mobile=process.argv.includes("--mobile");
const scene={version:2,frame:7,lap:0,routes:[[[0,false]],[[0,false]],[[0,false]]],settings:{rows:32,horizontalMotion:"off",verticalMotion:"pendulum"}};
require("../phase-drag-checks/browser.cjs")(async({page,tap,settle,errors})=>{
  const el=id=>page.locator("#romb-"+id);
  const lower=el("play"),inner=el("manual-play"),slider=el("frame-slider");
  const frame=async()=>Number(await slider.inputValue());
  const waitFrame=async n=>page.waitForFunction(n=>+document.querySelector("#romb-frame-slider").value===n,n);
  const press=async b=>{await (mobile?b.tap():b.click());await settle();};
  const pressLower=async()=>{
    const r=await lower.boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
    if(mobile)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
    await settle();
  };
  assert.ok(await lower.isEnabled());
  await press(el("manual-tab"));
  assert.ok(await lower.isDisabled());
  assert.ok(await inner.isEnabled());
  await pressLower();
  assert.equal(await frame(),7);
  assert.equal(await inner.getAttribute("aria-pressed"),"false");
  assert.equal(await slider.isEnabled(),true);
  await el("step-size").evaluate(b=>{b.value="3";b.dispatchEvent(new Event("change",{bubbles:true}));});
  const side=d=>page.locator('.romb-wave-row-steps [data-direction="'+d+'"]');
  await press(side("forward"));await waitFrame(10);
  await press(side("back"));await waitFrame(7);
  await slider.evaluate(s=>{s.value=12;s.dispatchEvent(new Event("input",{bubbles:true}));s.dispatchEvent(new Event("change",{bubbles:true}));});
  await waitFrame(12);await settle();
  const r=await lower.boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
  if(mobile) {
    const cdp=await page.context().newCDPSession(page);
    const send=(type,touchPoints)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints});
    await send("touchStart",[{x,y}]);
    for(let i=1;i<=6;i++) {await send("touchMove",[{x:x+i*5,y}]);await settle();}
    await page.waitForTimeout(100);
    await send("touchEnd",[]);await cdp.detach();
  } else {
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+28,y,{steps:6});await page.mouse.up();
  }
  await settle();
  assert.ok(await frame()>12,"scrub over locked play");
  const strobe=page.locator(".romb-strobe-manual");
  await press(strobe);
  assert.equal(await strobe.getAttribute("aria-expanded"),"true");
  assert.equal(await el("strobe-bits").getAttribute("aria-pressed"),"true");
  await press(el("strobe-bits"));
  assert.equal(await el("strobe-bits").getAttribute("aria-pressed"),"false");
  await press(el("manual-record"));await press(el("manual-5"));
  await pressLower();
  assert.equal(await el("manual-record").getAttribute("aria-pressed"),"true");
  await press(inner);
  assert.equal(await inner.getAttribute("aria-pressed"),"true");
  await pressLower();
  assert.equal(await inner.getAttribute("aria-pressed"),"true");
  const t=await frame();
  await page.waitForFunction(n=>+document.querySelector("#romb-frame-slider").value>n,t);
  await press(inner);
  assert.equal(await inner.getAttribute("aria-pressed"),"false");
  assert.equal(await lower.isDisabled(),true);
  await press(el("manual-tab"));
  assert.equal(await lower.isEnabled(),true);
  await pressLower();
  assert.equal(await lower.getAttribute("aria-pressed"),"true");
  await tap("play");
  assert.deepEqual(errors,[]);
  console.log("OK",mobile?"mobile":"desktop","lower play locked only while R open, ±3, slider, strobe, record and inner play/pause");
},{scene,...(mobile?{viewport:{width:390,height:844},hasTouch:true,isMobile:true}:{})});
