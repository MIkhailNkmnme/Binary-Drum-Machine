const assert=require("node:assert/strict");
require("./browser.cjs")(async({page,errors,settle})=>{
  const control=page.locator("#romb-frame-control"),play=page.locator("#romb-play");
  const grip=await page.locator("#romb-brand-frame-grip").boundingBox();
  for (const y of [grip.y+11,grip.y-8]){
    const x=grip.x+grip.width/2;
    await page.mouse.move(x,y);
    assert.equal(await page.evaluate(([x,y])=>getComputedStyle(document.elementFromPoint(x,y)).cursor,[x,y]),"pointer");
  }
  for(const [width,height] of [[1280,800],[840,600],[390,844],[320,640]]){
    await page.setViewportSize({width,height});
    await page.waitForTimeout(300);
    const p=await play.boundingBox();
    const x=p.x+p.width/2,y=p.y+p.height/2;
    await page.mouse.move(x,y);await settle();
    const check=async()=>{
      const style=await control.evaluate(e=>{
        const line=getComputedStyle(e,"::before"),rect=e.getBoundingClientRect();
        return [getComputedStyle(e).boxShadow,getComputedStyle(e).backgroundColor,
          line.height,Math.round(rect.top+parseFloat(line.top)),Math.round(parseFloat(line.width))===Math.round(rect.width),
          line.backgroundImage.includes("repeating-linear-gradient")];
      });
      assert.deepEqual(style,["none","rgba(0, 0, 0, 0)","1px",Math.round(y),true,true]);
    };
    await check();
    await page.mouse.down();
    await page.mouse.move(x+23,y,{steps:5});await settle();
    await check();
    assert.ok(await control.evaluate(e=>e.hasAttribute("data-scrubbing")));
    await page.mouse.up();await settle();
    const slider=page.locator("#romb-frame-slider");
    await slider.evaluate(e=>{
      e.value=String(Math.round(+e.max*(+e.value>+e.max/2 ? .1 : .9)));
      e.dispatchEvent(new Event("input",{bubbles:true}));
    });
    const second=page.locator("#romb-brand-actual-frame");
    await second.waitFor({state:"visible"});
    assert.ok(Math.abs((await second.boundingBox()).y-y)<.1,"second tip meets the guide");
    console.log("OK",width,"×",height,"guide Y",y);
  }
  assert.deepEqual(errors,[]);
});
