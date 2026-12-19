const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const run=require("./browser.cjs");
const scene=JSON.parse(Buffer.from(fs.readFileSync(path.join(__dirname,"../../issledovanie/animatrix-192/scene.txt"),"utf8").trim().split("#romb=")[1],"base64url"));
Object.assign(scene.settings,{allowReducedZoom:true,halfPhaseLayout:"free",phaseEditing:true,samplePhaseFactor:2});
run(async({page,errors,settle,tap})=>{
  await page.waitForFunction(()=>window.testFrame?.waveTree,null,{timeout:65000});
  await settle();
  const points=()=>page.evaluate(()=>testEditor.capture());
  const state=()=>page.evaluate(()=>testFrame.treeMask);
  const handle=f=>page.locator('#romb-free-phases .romb-free-phase-handle[data-phase-level="'+f+'"]').first();
  const menu=page.locator('[data-romb-phase-menu="depth"] .zgh-title');
  const press=async id=>{await tap(id);await settle();};
  assert.equal(await state(),15);
  assert.equal(await page.locator("#romb-wave-phase-list").isVisible(),false);
  assert.equal(await page.locator("#romb-free-phases .romb-free-phase-handle:visible").count(),85);
  const verify=()=>page.evaluate(()=>{
    const {tiles}=testFrame, root=tiles[0], pos=testEditor.capture();
    const w=1023,h=511;
    if(root.width!==w || root.height!==2*h) throw Error("Bad center");
    const boxes=tiles.map(({width,height},i)=>[...pos[i].slice(0,2),pos[i][0]+width,pos[i][1]+height]);
    let gap=Infinity;
    for(const [i,a] of boxes.entries()) for(const b of boxes.slice(i+1)){
      gap=Math.min(gap,Math.max(a[0]-b[2],b[0]-a[2],a[1]-b[3],b[1]-a[3]));
    }
    const result=[];
    for(const f of [2,4,8]){
      const restored=new Uint8Array(w*h).fill(255);
      let count=0,errors=0;
      for(const t of tiles.filter(t=>t.factor===f)){
        for(let y=0;y<t.height;y++) for(let x=0;x<t.width;x++){
          const i=(y*f+t.dy)*w+x*f+t.dx;
          restored[i]=t.freeCells[y*t.pitch+x]&3;
          count++;
        }
      }
      for(let i=0;i<restored.length;i++) if(restored[i]!==root.freeCells[i]) errors++;
      result.push([count,errors]);
    }
    return {gap,result};
  });
  const exact=await verify();
  assert.equal(exact.gap,1);
  assert.deepEqual(exact.result,[[522753,0],[522753,0],[522753,0]]);
  console.log("OK",exact);
  const toggle=async n=>{await page.locator("#romb-phases-"+n).click();await settle();};
  if(!await page.locator("#romb-phases-move").isVisible()) await menu.click();
  for(const [n,m] of [[16,11],[4,9],[64,1],[4,3],[16,7],[64,15]]){
    await toggle(n);assert.equal(await state(),m);
  }
  await menu.click();
  await settle();
  const before=await points();
  const box=await handle(2).boundingBox();
  const x=box.x+box.width*.24,y=box.y+box.height*.5;
  await page.mouse.move(x,y);await page.mouse.down();
  await page.mouse.move(x+55,y+31,{steps:6});await page.mouse.up();await settle();
  const moved=await points();
  assert.notDeepEqual(before[1],moved[1]);
  assert.deepEqual(before[0],moved[0]);assert.deepEqual(before.slice(2),moved.slice(2));
  await press("phases-4");await press("phases-4");assert.deepEqual(await points(),moved);
  await press("phases-original");assert.equal(await state(),14);
  await press("phases-original");assert.equal(await state(),15);
  await press("phases-move");assert.ok(await page.evaluate(()=>testFrame.viewOnly));
  await press("phases-move");assert.deepEqual(await points(),moved);
  await press("wave-unfold-original");
  assert.equal(await page.evaluate(()=>testFrame.height),511);
  await press("wave-unfold-original");
  assert.deepEqual(await verify().then(r=>r.result),exact.result);
  await press("step");
  await page.waitForFunction(()=>document.querySelector("#romb-wave-status").textContent.includes("193"));
  assert.deepEqual(await points(),moved);
  console.log("OK independent toggles, source visibility, single drag, view mode and next pass");
  await page.setViewportSize({width:390,height:844});await page.waitForTimeout(400);
  await press("phases-fit");
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
  const mobile=await handle(2).boundingBox();
  const cdp=await page.context().newCDPSession(page);
  const send=(type,dx)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:dx==null?[]:[{x:mobile.x+mobile.width/2+dx,y:mobile.y+mobile.height/2}]});
  await send("touchStart",0);
  for(const dx of [8,16,25,35])await send("touchMove",dx);
  await send("touchEnd");await settle();
  const touch=await points();
  assert.notDeepEqual(moved[1],touch[1]);assert.deepEqual(moved.slice(2),touch.slice(2));
  assert.deepEqual(errors,[]);
  console.log("OK mobile touch 390x844");
  const share=page.locator("#romb-library-share");
  assert.equal(await share.textContent(),"S");
  const btn=await share.boundingBox(),search=await page.locator("#romb-side-search summary").boundingBox();
  assert.equal(btn.y,search.y);
  assert.equal(btn.height,search.height);
  assert.equal(btn.width,search.width);
  assert.ok(btn.x>=search.x+search.width && btn.x+btn.width<=page.viewportSize().width);
  await press("phases-16");
  const [download]=await Promise.all([page.waitForEvent("download"),share.click()]);
  const url=fs.readFileSync(await download.path(),"utf8").trim();
  const linked=JSON.parse(Buffer.from(url.split("#romb=")[1],"base64url"));
  assert.equal(linked.settings.waveLevels,11);
  assert.deepEqual(linked.settings.wavePhasePositions,touch);
  const saved=page.url().split("#")[0];
  await page.goto(saved+"#romb="+url.split("#romb=")[1]);
  await page.reload({timeout:30000});
  await page.waitForFunction(()=>window.testFrame?.waveTree,null,{timeout:65000});
  assert.equal(await state(),11);
  assert.deepEqual(await points(),touch);
  assert.deepEqual(errors,[]);
  console.log("OK S downloads a link, restores levels and positions");
},{scene,viewport:{width:1280,height:800},hasTouch:true});
