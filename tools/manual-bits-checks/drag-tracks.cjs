const assert=require("node:assert/strict");
const mobile=process.argv.includes("--mobile");
const scene={version:2,frame:1,lap:0,routes:[[[0,false]],[[0,false]],[[0,false]]],settings:{rows:64}};
require("../phase-drag-checks/browser.cjs")(async({page,settle,errors,tap})=>{
  const el=id=>page.locator("#romb-"+id);
  const menu=el("manual-menu"),grip=el("manual-grip"),paint=el("paint-group");
  const click=async id=>{await (mobile?el(id).tap():el(id).click());await settle();};
  const coords=async()=>{const {x,y}=await menu.boundingBox();return [x,y];};
  const hash=()=>el("field").evaluate(c=>c.toDataURL());
  const drag=async(dx,dy,target=grip)=>{
    const b=await target.boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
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
  const pos=()=>menu.locator("output").first().textContent();
  const height=()=>menu.locator('.rm-tabs [aria-pressed="true"]').getAttribute("data-height");
  const target=async sign=>{
    const box=await el("field").evaluate(c=>{
      const ctx=c.getContext("2d"),w=c.width,h=c.height,r=c.getBoundingClientRect();
      const px=ctx.getImageData(0,0,w,h).data;
      let x=w,y=h,R=0,B=0;
      for(let i=0;i<px.length;i+=4)if(px[i]===112 && px[i+1]===244 && px[i+2]===237){
        const col=(i/4)%w,row=Math.floor(i/4/w);
        x=Math.min(x,col);R=Math.max(R,col);y=Math.min(y,row);B=Math.max(B,row);
      }
      if(R<=x||B<=y)throw Error("missing cyan grips");
      return {x:r.x+(x+R+1)/2*r.width/w-visualViewport.offsetLeft,y:r.y+(y+B+1)/2*r.height/h-visualViewport.offsetTop,r:((B-y+1)/2-5)*r.height/h};
    });
    return {boundingBox:()=>({x:box.x,y:box.y+box.r*sign,width:0,height:0})};
  };
  await click("manual-tab");
  await drag(mobile?-130:-240,70);
  await click("track-add");await settle();
  assert.equal(await menu.locator('.rm-settings,#romb-track-height,#romb-track-x,#romb-track-y').count(),0);
  assert.equal(await pos(),"X 49 · Y 0");
  assert.equal(await height(),"31");
  await drag(37,3,await target(0));
  console.log("snapped",await pos(),await height(),errors);
  assert.equal(await pos(),"X 86 · Y 0");
  await drag(0,7,await target(1));
  console.log("resize",await pos(),await height());
  assert.equal(await height(),"38");
  await drag(0,-7,await target(-1));
  assert.equal(await height(),"45");
  await click("manual-record");await click("manual-7");await click("manual-record");
  const at=await el("frame-slider").inputValue();
  await drag(-15,42,await target(0));
  assert.equal(await el("frame-slider").inputValue(),at);
  assert.equal(await menu.locator(".rm-marks span").count(),1);
  assert.equal(await height(),"45");
  const final=await pos();
  await page.reload({timeout:30000});await menu.waitFor();await settle();
  assert.equal(await pos(),final);
  assert.equal(await height(),"45");
  assert.equal(await menu.locator(".rm-marks span").count(),1);
  await menu.locator(".rm-tabs button").first().click();await settle();
  assert.equal(await height(),"63");
  assert.equal(await pos(),"X 0 · Y 0");
  assert.deepEqual(errors,[]);
  console.log("OK",mobile?"touch":"mouse","snap, both handles, height, isolated move, preserved path and F5",final);
},{scene,...(mobile?{viewport:{width:390,height:844},hasTouch:true,isMobile:true}:{})});
