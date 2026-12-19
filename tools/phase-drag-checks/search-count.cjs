const assert=require("node:assert/strict");
const mobile=process.argv.includes("--mobile"), phases=process.argv.includes("--phases");
const scene={version:2,frame:1,lap:0,routes:[[[0,false]],[[0,false]],[[0,false]]],settings:{rows:64}};
if (process.argv.includes("--wave")) {
  const url=require("node:fs").readFileSync(require("node:path").join(__dirname,"../../issledovanie/animatrix-192/scene.txt"),"utf8");
  Object.assign(scene,JSON.parse(Buffer.from(url.trim().split("#romb=")[1],"base64url")));
  Object.assign(scene.settings,{rows:64,showWaveOriginal:true,showWaveUnfold:false,samplePhaseFactor:0});
  scene.animatrix.pass=4;
  scene.animatrix.sources[0].frame=25;
}
require("./browser.cjs")(async({page,errors,tap,settle})=>{
  const lens=page.locator('[data-romb-tab="search"]'), count=page.locator("#romb-search-count");
  await lens.waitFor();
  if (mobile) await page.evaluate(()=>window.open=()=>null);
  if (phases) {await tap("reduced-zoom");await settle();}
  const open=async()=>mobile ? (await lens.tap(),page) : (await Promise.all([page.waitForEvent("popup"),lens.click()]))[0];
  const hidden=async()=>{await count.waitFor({state:"hidden"});};
  await hidden();
  let journal=await open();
  const control=id=>journal.locator("#romb-sequence-"+id);
  const fill=async rows=>{
    await control("journal-edit").click();
    await control("text").fill(rows);
    await control("apply").click();
    // The previous query may still show 100% until the worker starts the next list.
    await journal.waitForFunction(n=>
      document.querySelector("#romb-sequence-status-count").textContent.endsWith("/"+n) &&
      document.querySelector("#romb-sequence-status-percent").textContent==="100%",rows.split("\n").length);
    await count.waitFor();
    await settle();
    const [hits]= (await control("journal-summary").textContent()).split("/");
    assert.equal(await count.textContent(),hits);
    return hits;
  };
  await hidden();
  assert.equal(await fill("1".repeat(512)),"0");
  const last=await fill("11\n10\n01\n00\n111\n110\n101\n100\n011\n010\n001\n000\n"+"0".repeat(512));
  assert.equal(last,"12");
  await journal.locator('button[title="Закрыть окно поиска"]').click();
  await settle();
  await count.waitFor();
  const align=async()=>{
    const a=await lens.boundingBox(),b=await count.boundingBox();
    assert.ok(Math.abs(a.x+a.width/2-b.x-b.width/2)<1 && Math.abs(b.y-a.y-a.height-2)<1,JSON.stringify({a,b}));
  };
  await align();
  assert.equal(await count.textContent(),last);
  if (process.env.COUNT_SCREEN) {
    const box=await lens.boundingBox();
    await page.mouse.move(30,200);
    await page.screenshot({path:process.env.COUNT_SCREEN,clip:{x:Math.max(0,box.x-40),y:0,width:140,height:88}});
  }
  if (!mobile) {
    await lens.press("Alt+ArrowDown");
    await settle();
    const a=await lens.boundingBox(), b=await count.boundingBox();
    assert.ok(Math.abs(b.y+b.height+2-a.y)<1);
    await lens.press("Alt+ArrowUp");
    await settle();
    await align();
  }
  await tap("step"); await settle();
  await count.waitFor();
  assert.ok(+await count.textContent()>=+last);
  journal=await open();
  await control("toggle").click();
  await hidden();
  assert.deepEqual(errors,[]);
  console.log("OK",process.argv.slice(2), "off, 0,", last,"journal closed, next frame, off");
},{scene,...(mobile?{viewport:{width:390,height:844},hasTouch:true,isMobile:true}:{})});
