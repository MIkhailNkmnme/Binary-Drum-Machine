// Run with the same playwright-core, NODE_PATH and CHROME_PATH as tools/side-label-checks.
const assert = require("node:assert/strict");
const {chromium} = require("playwright-core");
const {pathToFileURL} = require("node:url");
const path = require("node:path");

(async () => {
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_PATH});
  try {
    const page = await browser.newPage({viewport:{width:1560,height:940}, reducedMotion:"reduce"});
    const errors = [];
    page.on("pageerror",e=>errors.push(e.message));
    const dest = process.env.ROMB_URL || pathToFileURL(path.resolve("mayatnik/romb-2.html")).href;
    const settle = () => page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
    const color = page.locator('button[title*="Раскрасить заново"]').first();
    const snapshot = async () => {
      await settle();
      return page.locator("#romb-free-sides").evaluate(root=>{
        const ctx = root.querySelector("canvas").getContext("2d");
        const tiles = [...root.querySelectorAll(".romb-free-phase-handle")].filter(el=>el.offsetWidth);
        return tiles.map(tile=>{
          const pixels = ctx.getImageData(tile.offsetLeft,tile.offsetTop,tile.offsetWidth,tile.offsetHeight).data;
          let hash = 0, colored = 0;
          for (const pixel of new Uint32Array(pixels.buffer)) {
            hash = (Math.imul(hash,31) + pixel)|0;
            if (pixel === 0xff0000ff || pixel === 0xff00ffff) colored++;
          }
          return {hash,colored};
        });
      });
    };
    async function scene(dx,dy,step,freeSideBlend="xor",scale=3,extra={}) {
      const settings = {rows:64,factor:2,step:1,selectedAssembly:"sides",sideAssemblyLayout:"free",
        freeSidePositions:[[0,0],[step,32],[dx,dy],[dx+step,dy+32]],freeSideBlend,sideRecolor:true,
        patternColors:true,patternArea:"sides",patternPalette:["#ff0000","#ffff00"],
        bitPalette:["#3188ac","#ddffee"],sideFrameMode:"all",showOverview:false,...extra};
      const state = {version:2,settings,frame:3,lap:0,routes:Array.from({length:3},()=>[[0,false]]),
        cameras:[{x:97,y:64,scale}]};
      // Force a document load so the shared scene replaces any local settings.
      await page.goto("about:blank");
      await page.goto(dest+"#romb="+Buffer.from(JSON.stringify(state)).toString("base64url"));
      await page.waitForSelector("#romb-free-sides .romb-free-phase-handle:visible");
      assert.equal(await color.getAttribute("aria-pressed"),"true");
      const result = await snapshot();
      assert.equal(result.length,4);
      return result;
    }
    const aligned = await scene(130,0,31);
    assert.ok(aligned.every(tile=>tile.colored>0));
    const shifted = await scene(130,27,31);
    assert.deepEqual(shifted,aligned,"Moving one pair changed the colors");
    await color.evaluate(el=>el.click());
    assert.equal(await color.getAttribute("aria-pressed"),"false");
    assert.notDeepEqual(await snapshot(),shifted);
    await color.evaluate(el=>el.click());
    assert.deepEqual(await snapshot(),shifted);
    const joined = await scene(94,32,31);
    assert.notDeepEqual(joined,shifted,"Pairs should share axes after joining");
    // Overlap inside each pair. The reductions must remain distinct.
    const blends = new Set();
    for (const mode of ["xor","and","xnor"]) {
      const a = await scene(130,0,20,mode);
      const b = await scene(130,27,20,mode);
      assert.deepEqual(a,b,mode);
      blends.add(JSON.stringify(a));
    }
    assert.equal(blends.size,3);
    const small = await scene(130,0,30,"xor",0.5,{plainReducedZoom:true});
    assert.deepEqual(await scene(130,28,30,"xor",0.5,{plainReducedZoom:true}),small);
    assert.deepEqual(errors,[]);
    console.log("OK: independent pairs, color toggle, contact, XOR/AND/XNOR, reduced zoom",shifted);
  } finally {
    await browser.close();
  }
})().catch(e=>{console.error(e); process.exitCode=1});
