const assert=require("node:assert/strict");
const mobile=process.argv.includes("--mobile");
const scene={version:2,frame:5,lap:0,routes:[[[0,false]],[[0,false]],[[0,false]]],settings:{rows:64,horizontalMotion:"pendulum",verticalMotion:"off"}};
require("./browser.cjs")(async({page,errors,tap,settle})=>{
  const control=name=>page.locator("#romb-"+name);
  const click=async name=>{
    if (mobile) await control(name).tap();
    else await control(name).click();
    await settle();
  };
  const frame=()=>control("frame-slider").inputValue();
  const shot=()=>control("field").evaluate(c=>{
    const data=new Uint32Array(c.getContext("2d").getImageData(0,0,c.width,c.height).data.buffer);
    const cols=[],rows=[];
    let left=c.width,right=-1;
    for(let y=0;y<c.height;y++) {
      const row=[];
      for(let x=0;x<c.width;x++) {
        const color=data[y*c.width+x];
        if(!color) continue;
        left=Math.min(left,x);right=Math.max(right,x);
        row.push(color);
        cols[x]=((cols[x]||0)*31+color+y)>>>0;
      }
      if(row.length) rows.push(row);
    }
    return {left,right,cols,rows:rows.slice(0,3).map(row=>row.slice(0,6))};
  });
  const pair=async()=>{
    const {cols,left,right}=await shot();
    const scale=Math.round((right-left+1)/(127*2+68));
    assert.ok(scale>0);
    const pitch=127*scale;
    return [cols.slice(left,right-2*pitch+1),cols.slice(left+pitch,right-pitch+1),cols.slice(left+2*pitch,right+1)];
  };
  if(!mobile) {
    await click("side-live");
    const a=await pair();
    assert.deepEqual(a[0],a[1]);assert.deepEqual(a[1],a[2]);
    await tap("step");await settle();
    const b=await pair();
    assert.deepEqual(b[0],b[1]);assert.deepEqual(b[1],b[2]);
    assert.notDeepEqual(a,b);
    await click("side-trail");
    const old=await shot();
    assert.equal(await control("side-trail").textContent(),"След 1");
    await tap("step");await settle();
    assert.equal(await control("side-trail").textContent(),"След 2");
    const next=await shot();
    const pitch=127*Math.round((old.right-old.left+1)/322);
    assert.deepEqual(next.cols.slice(old.left,old.left+pitch/2),old.cols.slice(old.left,old.left+pitch/2));
    assert.ok(next.left<old.left && next.right>old.right);
    const first=next.left,stop=next.right-4*pitch+1;
    for (const offset of [2,4]) assert.deepEqual(next.cols.slice(first,stop),
      next.cols.slice(first+offset*pitch,stop+offset*pitch));
    assert.deepEqual(next.cols.slice(old.left,old.right-2*pitch+1),
      old.cols.slice(old.left,old.right-2*pitch+1));
    await page.waitForTimeout(150);
    assert.equal(await control("side-trail").textContent(),"След 2");
    await click("side-trail");
  }
  await click("seed-open");
  const input=control("seed-input");
  await input.fill("110a");
  assert.ok(await control("seed-play").isDisabled());
  await input.fill("1 01");
  await click("seed-xor");
  await click("seed-show");
  assert.equal(await frame(),"0");
  const {rows}=await shot(),one=rows[2][0],zero=rows[2][1];
  assert.notEqual(one,zero);
  assert.deepEqual(rows,[[zero],[one,one],[one,zero,one]]);
  await tap("step");await settle();assert.equal(await frame(),"1");
  await tap("step-back");await settle();
  assert.deepEqual((await shot()).rows,rows);
  await click("seed-open");await click("seed-xnor");await click("seed-show");
  assert.deepEqual((await shot()).rows,[[one],[zero,zero],[one,zero,one]]);
  await click("seed-open");await click("seed-tip");await input.fill("10");await click("seed-show");
  assert.deepEqual((await shot()).rows,[[one,zero],[one,zero,zero],[one,zero,one,zero]]);
  await click("seed-open");await click("seed-xor");await input.fill("1");await click("seed-show");
  assert.deepEqual((await shot()).rows,[[one],[one,one],[one,zero,one]]);
  await click("seed-open");await click("seed-play");
  await page.waitForFunction(()=>Number(document.querySelector("#romb-frame-slider").value)>0);
  await tap("play");
  assert.deepEqual(errors,[]);
  console.log("OK",mobile?"mobile":"desktop","seed, XOR/XNOR, replay, start",mobile?"":"and live/frozen pairs");
},{scene,...(mobile?{viewport:{width:390,height:844},hasTouch:true,isMobile:true}:{})});
