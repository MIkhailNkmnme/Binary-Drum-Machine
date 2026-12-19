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
  const frameBox=()=>el("field").evaluate(c=>{
    const ctx=c.getContext("2d"),w=c.width,h=c.height,r=c.getBoundingClientRect();
    const px=ctx.getImageData(0,0,w,h).data;
    let x=w,y=h,R=0,B=0;
    for(let i=0;i<px.length;i+=4)if(px[i]===255 && px[i+1]===203 && px[i+2]===114){
      const col=(i/4)%w,row=Math.floor(i/4/w);
      x=Math.min(x,col);R=Math.max(R,col);y=Math.min(y,row);B=Math.max(B,row);
    }
    if(R<=x||B<=y)throw Error("yellow frame missing");
    return {x:r.x+x*r.width/w,y:r.y+y*r.height/h,width:(R-x+1)*r.width/w,height:(B-y+1)*r.height/h,
      bits:Array.from(ctx.getImageData(x+1,y+1,R-x-1,B-y-1).data)};
  });
  await click("manual-tab");
  await drag(mobile?130:-220,80);
  await click("manual-guides");
  await click("film-toggle");
  const a=await frameBox();
  const dx=mobile?-68:129,dy=mobile?-85:85;
  await drag(dx,dy,{boundingBox:frameBox});
  const b=await frameBox();
  console.log("motion",a.x,a.y,b.x,b.y);
  assert.ok(Math.abs(b.x-a.x-dx)<=1 && Math.abs(b.y-a.y-dy)<=1);
  assert.ok(JSON.stringify(a.bits)===JSON.stringify(b.bits),"source pixels changed on drag");
  assert.equal(await el("frame-slider").inputValue(),"1");
  await click("manual-7");
  const c=await frameBox();
  assert.equal(c.x,b.x);assert.equal(c.y,b.y);
  assert.ok(JSON.stringify(b.bits)!==JSON.stringify(c.bits),"pixels should advance");
  await click("film-toggle");await click("film-toggle");
  const d=await frameBox();assert.equal(d.x,c.x);assert.equal(d.y,c.y);
  assert.deepEqual(errors,[]);
  console.log("OK",mobile?"touch":"mouse","window retains screen position and field advances");
},{scene,...(mobile?{viewport:{width:390,height:844},hasTouch:true,isMobile:true}:{})});
