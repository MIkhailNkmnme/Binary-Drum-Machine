const assert=require("node:assert/strict");
const mobile=process.argv.includes("--mobile");
const scene={version:2,frame:1,lap:0,routes:[[[0,false]],[[0,false]],[[0,false]]],settings:{rows:64}};
require("../phase-drag-checks/browser.cjs")(async({page,settle,errors,tap})=>{
  const el=id=>page.locator("#romb-"+id);
  const menu=el("manual-menu"),grip=el("manual-grip"),paint=el("paint-group");
  const click=async id=>{await (mobile?el(id).tap():el(id).click());await settle();};
  const coords=async()=>{const {x,y}=await menu.boundingBox();return [x,y];};
  const hash=()=>el("field").evaluate(c=>c.toDataURL());
  const drag=async(dx,dy)=>{
    const b=await grip.boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
    if(mobile) {
      const cdp=await page.context().newCDPSession(page);
      const send=(type,touchPoints)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints});
      await send("touchStart",[{x,y}]);
      for(let i=1;i<=8;i++) {
        await send("touchMove",[{x:x+dx*i/8,y:y+dy*i/8}]);
        await settle();
      }
      await page.waitForTimeout(100);
      await send("touchEnd",[]);await cdp.detach();
    } else {
      await page.mouse.move(x,y);await page.mouse.down();
      await page.mouse.move(x+dx,y+dy,{steps:6});await page.mouse.up();
    }
    await settle();
  };
  await click("manual-tab");
  assert.ok(await grip.evaluate(g=>g.classList.contains("zgh-head") && g.previousElementSibling.contains(document.querySelector("#romb-manual-pad"))));
  await click("manual-record");await click("manual-5");
  const start=await coords(),bits=await hash(),last=await el("manual-play").boundingBox();
  await drag(start[0]>130?-120:130,101);
  const moved=await coords(),end=await el("manual-play").boundingBox();
  assert.ok(Math.abs(moved[0]-start[0])>=65&&moved[1]-start[1]>=55,JSON.stringify({start,moved}));
  assert.equal(end.x-last.x,moved[0]-start[0]);assert.equal(end.y-last.y,moved[1]-start[1]);
  assert.ok(bits===await hash(),"field moved with panel");
  assert.equal(await el("manual-record").getAttribute("aria-pressed"),"true");
  assert.equal(await menu.locator(".rm-marks span").count(),1);
  await click("manual-5");assert.equal(await menu.locator(".rm-marks span").count(),2);
  await click("manual-tab");await click("manual-tab");assert.deepEqual(await coords(),moved);
  await page.reload({timeout:30000});await el("manual-tab").waitFor();await settle();
  if(!await menu.isVisible())await click("manual-tab");
  assert.deepEqual(await coords(),moved);
  if(!mobile) {
    await grip.dblclick();await settle();assert.deepEqual(await coords(),start);
  }
  await click("manual-tab");
  const locked=()=>paint.evaluate(g=>g.inert);
  const palette=()=>paint.evaluate(g=>Array.from(g.querySelectorAll('button,select,input'),e=>[e.id,e.getAttribute("aria-pressed"),e.value,e.disabled]));
  assert.equal(await locked(),false);
  const initial=await palette();
  await click("one-levels");assert.equal(await locked(),true);
  assert.ok(await paint.evaluate(g=>Number(getComputedStyle(g).opacity)<.6 && [...g.querySelectorAll("button,input,summary")].every(b=>{b.focus();return document.activeElement!==b})));
  await click("one-levels");assert.equal(await locked(),false);
  assert.deepEqual(await palette(),initial);
  assert.deepEqual(errors,[]);
  console.log("OK",mobile?"touch":"mouse",start,moved,"whole panel, recording, F5, ordinary paint locked and restored");
},{scene,...(mobile?{viewport:{width:390,height:844},hasTouch:true,isMobile:true}:{})});
