const assert=require("node:assert/strict");
require("./browser.cjs")(async({page,errors,tap,settle})=>{
  const panel=page.locator("#romb-free-phases");
  const canvas=panel.locator("canvas").first();
  const scale=()=>page.evaluate(()=>testEditor.phaseScale);
  const points=()=>page.evaluate(()=>testEditor.capture());
  const image=()=>canvas.evaluate(c=>c.toDataURL());
  const click=async id=>{await tap(id);await settle();};
  const wheel=async (dy,n)=>{
    await page.mouse.wheel(0,dy);
    await page.waitForFunction(n=>testEditor.phaseScale===n,n);
    await settle();
    assert.equal(await page.locator("#romb-zoom-readout").textContent(),String(n));
  };
  const start=await points();
  assert.equal(start.length,85);
  assert.equal(await scale(),1);
  assert.ok(await panel.evaluate(e=>e.hasAttribute("data-phase-view")));
  const box=await canvas.boundingBox(),cx=box.x+box.width/2,cy=box.y+box.height/2;
  await page.mouse.move(cx+32,cy);
  await wheel(110,1);
  // The default palette does not contain either glyph ink.
  const digits=target=>target.evaluate(c=>{
    const p=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
    for(let i=0;i<p.length;i+=4)
      if (p[i+3]===255 && ((p[i]===7 && p[i+1]===19 && p[i+2]===30) ||
          (p[i]===255 && p[i+1]===255 && p[i+2]===255))) return true;
    return false;
  });
  for(let n=2;n<=10;n++){
    await wheel(-110,n);
    assert.equal(await digits(canvas),n>=8,"phase digits at "+n);
  }
  await wheel(-110,10);
  await click("zoom-in");assert.equal(await scale(),10);
  for(let n=9;n>=3;n--)await wheel(110,n);
  assert.equal(await digits(canvas),false);
  await click("phases-move");
  assert.ok(await panel.evaluate(e=>!e.hasAttribute("data-phase-view")));
  await page.mouse.move(cx,cy);
  await page.mouse.down();await page.mouse.move(cx+30,cy+15,{steps:4});await page.mouse.up();await settle();
  const moved=await points(),picture=await image();
  assert.notDeepEqual(moved,start);
  await click("phases-move");
  assert.equal(await scale(),3);
  assert.deepEqual(await points(),moved);
  assert.ok(picture===await image(),"constructor exit keeps rendered pixels");
  await page.mouse.move(cx,cy);
  await page.mouse.down();await page.mouse.move(cx-47,cy,{steps:4});await page.mouse.up();await settle();
  assert.deepEqual(await points(),moved);
  assert.ok(picture!==await image(),"view pans the whole field");
  await wheel(120,2);await wheel(120,1);await wheel(120,1);
  await click("zoom-in");assert.equal(await scale(),2);
  await click("phases-fit");assert.ok(await scale()<1);
  await wheel(-120,1);
  await page.reload({timeout:30000});
  await page.waitForSelector("#romb-free-phases[data-phase-view]");
  await settle();assert.equal(await scale(),1);
  assert.deepEqual(await points(),start,"reopen starts compact");
  await click("phases-move");
  assert.deepEqual(await points(),moved,"constructor restores previous positions");
  await click("phases-move");
  assert.deepEqual(errors,[]);
  await page.locator("#romb-reduced-zoom").click();await settle();
  const field=page.locator("#romb-field");
  const readout=()=>page.locator("#romb-zoom-readout").textContent();
  for(let n=2;n<=11;n++){
    await page.locator("#romb-zoom-in").click();await settle();
    assert.equal(await readout(),String(Math.min(10,n)));
    assert.equal(await digits(field),n>=8,"field digits at "+n);
  }
  await page.mouse.move(cx,cy);
  await page.mouse.wheel(0,-120);await page.waitForTimeout(160);
  assert.equal(await readout(),"10");
  await click("bit-centers");
  const marks=await field.evaluate(c=>c.toDataURL());
  await click("bit-grid");
  assert.ok(marks!==await field.evaluate(c=>c.toDataURL()),"grid at maximum scale");
  assert.deepEqual(errors,[]);
  console.log("OK: 8/1 digits, 10/1 limit, grid, edit, exit, pan, fit, reload");
});
