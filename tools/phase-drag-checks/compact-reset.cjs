const assert=require("node:assert/strict");
const scene={version:2,frame:9,lap:0,routes:[[[0,false]],[[0,false]],[[0,false]]],
  settings:{rows:64,factor:2,halfPhaseLayout:"grid",phaseTree:false}};
require("./browser.cjs")(async({page,errors,settle,tap})=>{
  const tab=page.locator("#romb-reduced-zoom");
  const toggle=async()=>{await tab.click();await settle()};
  const points=()=>page.evaluate(()=>testEditor.capture());
  const editing=()=>page.locator("#romb-free-phases").evaluate(e=>!e.hasAttribute("data-phase-view"));
  const edit=async()=>{await tap("phases-move");await settle()};
  await toggle();
  const initial=await points();
  assert.equal(initial.length,85);assert.equal(await editing(),false);
  await edit();
  const handle=page.locator('#romb-free-phases .romb-free-phase-handle[data-phase-level="2"]').first();
  const b=await handle.boundingBox();
  await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();
  await page.mouse.move(b.x+b.width/2+32,b.y+b.height/2+8,{steps:7});await page.mouse.up();await settle();
  const moved=await points();
  assert.notDeepEqual(moved,initial);
  await edit();assert.equal(await editing(),false);assert.deepEqual(await points(),moved);
  await toggle();await toggle();assert.deepEqual(await points(),initial);
  await edit();assert.deepEqual(await points(),moved);
  await edit();await toggle();await toggle();
  await page.evaluate(()=>{
    localStorage.setItem("romb-phase-tab-position","0.99");
    localStorage.setItem("romb-draft-two-groups-phases","1");
    localStorage.setItem("zerk_romb_builder_presets_v1",'[{"id":"keep"}]');
    localStorage.setItem("unrelated","keep");
  });
  await Promise.all([page.waitForEvent("load"),tap("settings-reset")]);await settle();
  assert.equal(new URL(page.url()).hash,"");
  const state=await page.evaluate(()=>[localStorage.getItem("romb-phase-tab-position"),localStorage.getItem("romb-draft-two-groups-phases"),
    JSON.parse(localStorage.getItem("zerk_mayatnik_rhomb_draft_two"))?.freePhasePositions??null,sessionStorage.getItem("zerk_settings_reset_request"),
    localStorage.getItem("zerk_romb_builder_presets_v1"),localStorage.getItem("unrelated")]);
  assert.deepEqual(state,[null,null,null,null,'[{"id":"keep"}]',"keep"]);
  assert.equal(await tab.getAttribute("aria-pressed"),"false");
  await toggle();await edit();assert.equal((await points()).length,85);
  assert.deepEqual(errors,[]);
  console.log("OK: compact opening, constructor positions, reset from hash, presets retained");
},{scene,viewport:{width:1280,height:800}});
