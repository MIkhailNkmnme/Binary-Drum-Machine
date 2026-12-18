const assert=require("node:assert/strict");
require("./browser.cjs")(async({page,tap,settle,errors})=>{
  const panel=page.locator("#romb-free-phases"), canvas=panel.locator("canvas").first();
  const image=()=>canvas.evaluate(c=>c.toDataURL());
  const positions=()=>page.evaluate(()=>testEditor.capture());
  const handles=panel.locator(".romb-free-phase-handle");
  const gesture=async(x,y,dx,dy,hold=0)=>{
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+dx,y+dy);
    if (hold) await page.waitForTimeout(hold);
    await page.mouse.up();await settle();
  };
  const start=await positions(),original=await image();
  assert.equal(start.length,85);
  await gesture(640,387,1,1);
  assert.ok(original===await image(),"a click must not pan the view");
  await tap("phases-move");await settle();
  // Pick a painted cell close enough to the edge for auto-scroll to engage on drag.
  const edge=await canvas.evaluate(c=>{
    const rect=c.getBoundingClientRect(),ctx=c.getContext("2d");
    const nodes=Array.from(document.querySelectorAll("#romb-free-phases .romb-free-phase-handle"));
    for (let row=7;row<18;row++) {
      const data=ctx.getImageData(0,row,c.width,1).data;
      for(let col=0;col<c.width;col++) {
        if (!data[4*col+3]) continue;
        const x=col+rect.x,y=row+rect.y;
        const node=document.elementFromPoint(x,y)?.closest(".romb-free-phase-handle");
        if (node?.dataset.phaseLevel==="4") return {x,y,index:nodes.indexOf(node)};
      }
    }
  });
  assert.ok(edge,"visible phase of level 16 at the top edge");
  await gesture(edge.x,edge.y,1,0,180);
  assert.deepEqual(await positions(),start);
  assert.ok(original===await image(),"selection must leave the field unchanged");
  await gesture(edge.x,edge.y,5,0,450);
  const moved=await positions();
  assert.notDeepEqual(moved[edge.index],start[edge.index]);
  assert.ok(moved.every(p=>p.every(Number.isSafeInteger)),"finite cell coordinates after snapping");
  assert.equal(await handles.count(),85);
  await tap("phases-move");await settle();
  assert.deepEqual(await positions(),moved);
  await page.reload({timeout:30000});
  await page.waitForSelector("#romb-free-phases[data-phase-view]");await settle();
  assert.deepEqual(await positions(),moved);
  assert.deepEqual(errors,[]);
  console.log("OK: phase selection, edge jitter, snapping across levels, exit and reload");
},{viewport:{width:1280,height:800},deviceScaleFactor:1});
