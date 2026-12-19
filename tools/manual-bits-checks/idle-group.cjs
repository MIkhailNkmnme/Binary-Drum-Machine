const assert=require("node:assert/strict");
const scene={version:2,frame:7,lap:0,routes:[[[0,false]],[[0,false]],[[0,false]]],
  settings:{rows:64,horizontalMotion:"off",verticalMotion:"pendulum",triangleOnly:true},
  manual:{turns:[],enabled:false,whole:false,guides:false,tip:"both",
    group:{index:0,items:[{x:15,y:-1,h:63,path:[]}],shared:false,common:[]}}};
require("../phase-drag-checks/browser.cjs")(async({page,tap,settle,errors})=>{
  const el=id=>page.locator("#romb-"+id);
  const pixels=()=>el("field").evaluate(c=>c.toDataURL());
  const base=page.url().split("#")[0];
  async function load(s) {
    await page.goto("about:blank");
    await page.goto(base+"#romb="+Buffer.from(JSON.stringify(s)).toString("base64url"),{timeout:30000});
    await el("frame-slider").waitFor({state:"attached"});await settle();await page.waitForTimeout(200);
  }
  for(const triangleOnly of [true,false]) {
    scene.settings.triangleOnly=triangleOnly;
    if(!triangleOnly)await load(scene);
    assert.equal(await el("play").isEnabled(),true);
    assert.equal(await el("frame-slider").inputValue(),"7");
    const a=await pixels();
    await tap("step");await settle();
    assert.equal(await el("frame-slider").inputValue(),"8");
    const b=await pixels();assert.ok(a!==b,"ordinary step did not update pixels");
    if(!triangleOnly) {
      await tap("manual-tab");await settle();
      assert.equal(await el("play").isEnabled(),false);
      await tap("manual-tab");await settle();
      assert.equal(await el("play").isEnabled(),true);
      assert.ok(await pixels()===b,"closing empty manual layout should restore ordinary frame");
    }
    await tap("play");await page.waitForFunction(()=>+document.querySelector("#romb-frame-slider").value>9);
    await tap("play");
    const {manual,...plain}=scene;
    await load(plain);assert.ok(a===await pixels(),"initial field differs");
    await tap("step");await settle();assert.ok(b===await pixels(),"next field differs");
  }
  assert.deepEqual(errors,[]);
  console.log("OK: empty closed layout matches ordinary pendulum, 7 → 8, play, triangle and rhombus");
},{scene});
