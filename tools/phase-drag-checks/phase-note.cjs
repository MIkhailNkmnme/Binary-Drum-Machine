const assert=require("node:assert/strict");
const scene={version:2,frame:25,lap:0,routes:[[[0,false]],[[0,false]],[[0,false]]],settings:{rows:64}};
require("./browser.cjs")(async({page,tap,settle,errors})=>{
  await tap("reduced-zoom"); await settle(); await tap("phases-move"); await settle();
  const handles=page.locator("#romb-free-phases .romb-free-phase-handle");
  const note=page.locator("#romb-free-phases .romb-phase-note");
  assert.equal(await handles.count(),85);
  assert.equal(await handles.locator("span").count(),0);
  assert.equal(await page.locator("#romb-free-phases .romb-free-phase-handle[title]").count(),0);
  const hover=async i=>{
    const b=await handles.nth(i).boundingBox();
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
    await settle();
  };
  await hover(0);
  assert.ok(await note.isHidden());
  await hover(84);
  assert.ok(await note.isVisible());
  assert.match(await note.textContent(),/64 из 64/);
  assert.ok(await note.evaluate(el=>{
    const canvas=el.parentElement.querySelector("canvas"), zone=canvas.getBoundingClientRect();
    let {left,top,right,bottom}=el.getBoundingClientRect();
    const side=el.dataset.side;
    if(side==='right') left-=10;
    if(side==='left') right+=10;
    if(side==='bottom') top-=10;
    if(side==='top') bottom+=10;
    const sx=canvas.width/zone.width, sy=canvas.height/zone.height;
    const x=Math.floor((left-zone.left)*sx),y=Math.floor((top-zone.top)*sy);
    const data=canvas.getContext('2d').getImageData(x,y,Math.ceil((right-zone.left)*sx)-x,Math.ceil((bottom-zone.top)*sy)-y).data;
    return !data.some((value,i)=>i%4===3 && value);
  }));
  await tap("phases-move");await settle();
  assert.ok(await note.isHidden());
  assert.deepEqual(errors,[]);
  console.log("OK: dense centre hidden, edge label and leader on free pixels, no native tooltip");
},{scene,viewport:{width:1320,height:840}});
