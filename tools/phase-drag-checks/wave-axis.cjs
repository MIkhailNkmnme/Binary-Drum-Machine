const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const run=require("./browser.cjs");
const scene=JSON.parse(Buffer.from(fs.readFileSync(path.join(__dirname,"../../issledovanie/animatrix-192/scene.txt"),"utf8").trim().split("#romb=")[1],"base64url"));
Object.assign(scene.settings,{allowReducedZoom:false,showWaveOriginal:true,showWaveUnfold:true,waveUnfoldUp:true,samplePhaseFactor:0,phaseEditing:false,phaseTree:false});
scene.animatrix.pass=0;scene.animatrix.sources[0].frame=256;scene.scrollTop=-130;
scene.cameras[0]={x:511.5,y:255.5,scale:1};
run(async({page,errors,tap,settle})=>{
  const check=async()=>{
    const state=await page.evaluate(()=>{
      const root=document.querySelector("#romb-wave-labels");
      const label=root.querySelector("span"),r=label.getBoundingClientRect();
      const p=document.querySelector("#romb-play").getBoundingClientRect();
      return {text:root.innerText,off:r.left+r.width/2-p.left-p.width/2,y:r.top,
        height:label.parentElement.offsetHeight,interactive:root.contains(document.elementFromPoint(r.left+r.width/2,5))};
    });
    assert.equal(state.text,"Оригинал");
    assert.ok(Math.abs(state.off)<.1);
    assert.equal(state.y,0);
    assert.equal(state.interactive,false);
    return state.height;
  };
  await page.waitForSelector("#romb-wave-labels span");
  const start=await check();
  assert.ok(start>50);
  await page.evaluate(()=>scrollBy(0,35));await settle();
  assert.equal(await check(),start-35);
  await page.locator("#romb-zen").click();
  await page.waitForFunction(()=>document.fullscreenElement?.id==="romb-board");
  await settle();await check();
  await page.evaluate(()=>document.exitFullscreen());await settle();await check();
  assert.deepEqual(errors,[]);
  console.log("OK: original caption, axis through Play, scrolling, fullscreen, click-through");
},{scene,viewport:{width:1280,height:800}});
