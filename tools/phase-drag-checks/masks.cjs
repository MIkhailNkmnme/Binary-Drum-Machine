const assert=require("node:assert/strict");
require("./browser.cjs")(async({page,errors})=>{
  const opened=page.waitForEvent("popup");
  await page.locator("#romb-side-search > summary").click();
  const popup=await opened;
  popup.on("pageerror",e=>errors.push(e.message));
  popup.setDefaultTimeout(5500);
  const modes=popup.locator(".romb-sequence-read-modes button");
  const check=async expected=>{
    await popup.mouse.move(1,1);
    const state=await modes.evaluateAll(buttons=>buttons.map(button=>{
      const css=getComputedStyle(button);
      const edge=getComputedStyle(button,"::after");
      const pressed=button.getAttribute("aria-pressed")==="true";
      return [pressed,css.getPropertyValue("--read-inset").trim(),
        edge.backgroundColor,button.getAttribute("aria-disabled")==="true"];
    }));
    assert.deepEqual(state.map(([on])=>Number(on)).join(""),expected);
    for(const [on,inset,color,locked] of state){
      assert.equal(inset,on?"2px":"1px");
      assert.equal(locked,on && expected.indexOf("1")===expected.lastIndexOf("1"));
      for(const [other,,otherColor] of state) if(on!==other)
        assert.notEqual(color,otherColor,"selected outline must be visible");
    }
  };
  await modes.first().waitFor();
  await check("100");
  for(const [index,bits] of [[1,"110"],[0,"010"],[2,"011"],[1,"001"],[0,"101"],[1,"111"],[0,"011"],[2,"010"]]){
    await modes.nth(index).click();
    await check(bits);
  }
  const box=await modes.nth(1).boundingBox();
  await popup.mouse.click(box.x+box.width/2,box.y+box.height/2);
  await check("010");
  await popup.waitForFunction(()=>document.querySelector("#romb-sequence-status-percent").textContent==="100%");
  assert.equal(await popup.locator("#romb-sequence-status-error").isVisible(),false);
  await popup.close();
  await page.reload({timeout:30000});
  await page.waitForSelector('[data-sequence-option="mask01"][aria-pressed="true"]',{state:"attached"});
  assert.deepEqual(errors,[]);
  console.log("OK: 7 reading combinations, visible selection, last active mode, scan, reload");
});
