const assert=require("node:assert/strict");
const run=require("./browser.cjs");
const scene={
  version:2,frame:9,lap:0,routes:[[[0,false]],[[0,false]],[[0,false]]],
  settings:{rows:64,factor:2,allowReducedZoom:true,halfPhaseLayout:"free",phaseTree:true,
    treeLevels:15,verticalMotion:"pendulum",horizontalMotion:"pendulum",heightFactor:2}
};
async function check({page,errors,settle}){
  const play=page.locator("#romb-play");
  const frame=()=>page.locator("#romb-frame-slider").inputValue();
  const touch=await page.evaluate(()=>navigator.maxTouchPoints>0);
  const click=(x,y)=>touch?page.touchscreen.tap(x,y):page.mouse.click(x,y);
  const playing=on=>page.waitForFunction(on=>document.getElementById("romb-play").getAttribute("aria-pressed")===String(on),on);
  const dock=await play.boundingBox(),cx=dock.x+dock.width/2,cy=dock.y+dock.height/2;
  const fieldPlay=page.locator('[data-romb-field-action="play"]');
  await fieldPlay.waitFor({state:"visible"});
  const box=await fieldPlay.boundingBox();
  const capY=box.y+3;
  for(const x of [cx-12,cx+12]){
    assert.ok(await fieldPlay.evaluate((e,[x,y])=>document.elementFromPoint(x,y)===e,[x,capY]),"centre belongs to Play");
  }
  if (!touch){
    // Hover enlarges the two triangles adjacent to the lower edge of Play.
    for (const side of [-1,1]) {
      await page.mouse.move(cx+side*dock.width/2,dock.y+dock.height-4);
      assert.ok(await play.evaluate((p,[x,y])=>p.contains(document.elementFromPoint(x,y)),[cx+side*5,dock.y+dock.height-7]));
    }
    await page.mouse.move(cx,cy);
    const start=Number(await frame());
    await page.mouse.down();await page.mouse.move(cx+22,cy,{steps:5});await page.mouse.up();await settle();
    assert.notEqual(Number(await frame()),start);
    await playing(false);
  }
  const current=await fieldPlay.boundingBox();
  await click(cx-10,current.y+3);await playing(true);
  await click(cx,cy);await playing(false);
  await click(cx,cy);await playing(true);
  await click(cx,cy);await playing(false);
  for (const side of [-1,1]){
    const prev=Number(await frame());
    await click(cx+side*dock.width/2,dock.y+dock.height-4);
    await page.waitForFunction(([prev,side])=>(document.getElementById("romb-frame-slider").valueAsNumber-prev)*side>0,[prev,side]);
    await playing(false);
  }
  if (!touch) {
    const url=new URL(page.url());
    const large={...scene,frame:147,settings:{...scene.settings,rows:512}};
    url.hash="romb="+Buffer.from(JSON.stringify(large)).toString("base64url");
    await page.goto(url.href);await page.reload({timeout:30000});
    await page.waitForSelector("#romb-free-phases[data-phase-view]");await playing(false);await settle();
    await click(cx,cy);await playing(true);
    await click(cx,cy);await playing(false);await page.waitForTimeout(350);
    await page.locator("#romb-phases-fit").evaluate(e=>e.click());await settle();
    const narrow=await fieldPlay.boundingBox();
    assert.ok(narrow && narrow.y<dock.y);
    await click(cx+12,narrow.y+2);await playing(true);
    await click(cx,cy);await playing(false);
  }
  assert.deepEqual(errors,[]);
  console.log("OK",page.viewportSize(),"phase play, pause, step both ways");
}
(async()=>{
  await run(check,{scene,viewport:{width:1280,height:800}});
  await run(check,{scene,viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:3});
})();
