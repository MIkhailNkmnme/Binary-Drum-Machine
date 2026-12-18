// Run with the same playwright-core, NODE_PATH and CHROME_PATH as tools/salut-checks.
const assert = require("node:assert/strict");
const { chromium } = require("playwright-core");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
(async () => {
  const browser = await chromium.launch({ headless:true, executablePath:process.env.CHROME_PATH });
  try {
    const page = await browser.newPage({viewport:{width:1560,height:940},reducedMotion:"reduce"});
    const errors = [];
    page.on("pageerror",e => errors.push(e.message));
    const url = process.env.ROMB_URL || pathToFileURL(path.resolve("mayatnik/romb-2.html")).href;
    const tap = id => page.locator("#"+id).evaluate(el => el.click());
    const check = async () => {
      await page.evaluate(() => new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
      return page.locator("#romb-free-sides").evaluate(root => {
        const surface=root.querySelector(".romb-free-phase-surface").getBoundingClientRect();
        const labels=[...root.querySelectorAll(".romb-side-rhomb-number")].filter(e=>e.offsetWidth);
        const pieces=[...root.querySelectorAll(".romb-free-phase-handle")].filter(e=>e.offsetWidth);
        const boxes=[];
        // Test the drawn polygons at screen scale, including triangles after a cut.
        const canvas=document.createElement("canvas");
        canvas.width=innerWidth;
        canvas.height=innerHeight;
        const ctx=canvas.getContext("2d");
        for (const piece of pieces) {
          const polygon=piece.querySelector("svg > polygon");
          ctx.setTransform(polygon.getScreenCTM());
          ctx.beginPath();
          for (const pt of polygon.points) ctx.lineTo(pt.x,pt.y);
          ctx.fill();
        }
        ctx.resetTransform();
        const source=root.querySelector("#romb-side-origin-field");
        if (source.offsetWidth) {
          const r=source.getBoundingClientRect();
          ctx.fillRect(r.x,r.y,r.width,r.height);
        }
        for (const el of labels) {
          const r=el.getBoundingClientRect();
          const fail=reason => { throw Error(el.textContent+" "+reason); };
          if (!el.hasAttribute("data-side-leader") || parseFloat(el.style.getPropertyValue("--tip-length"))<5)
            fail("missing leader");
          if (r.x<surface.x || r.y<surface.y || r.right>surface.right || r.bottom>surface.bottom)
            fail("outside viewport");
          if (boxes.some(b=>b.left<r.right && b.right>r.left && b.top<r.bottom && b.bottom>r.top))
            fail("overlapping labels");
          if (ctx.getImageData(r.x-1,r.y-1,r.width+2,r.height+2).data.some(Boolean))
            fail("covers a piece");
          boxes.push(r);
        }
        return labels.length;
      });
    };
    for (const n of [512,64]) {
      await page.goto(url, {timeout:45000});
      await page.waitForSelector("#romb-side-frames-five",{state:"attached"});
      await page.locator("#romb-size").evaluate((el,n)=>{
        el.value=n;
        el.dispatchEvent(new Event("change",{bubbles:true}));
      },n);
      if (await page.locator("#romb-assembly-sides").getAttribute("aria-pressed")!=="true")
        await tap("romb-assembly-sides");
      await tap("romb-side-frames-five");
      await tap("romb-step");
      await page.waitForFunction(()=>document.querySelector("#romb-free-sides .romb-side-rhomb-number[data-side-frame]:not([hidden])"));
      const counts=[await check()];
      assert.ok(counts[0]>=4);
      await tap("romb-zoom-in");
      counts.push(await check());
      await tap("romb-zoom-out");
      await tap("romb-side-split");
      counts.push(await check());
      await tap("romb-side-source");
      counts.push(await check());
      await tap("romb-side-source");
      await tap("romb-side-split");
      await tap("romb-step");
      await tap("romb-step");
      await tap("romb-step");
      counts.push(await check());
      await page.setViewportSize({width:860,height:600});
      counts.push(await check());
      await page.setViewportSize({width:1560,height:940});
      console.log("N", n, "visible labels", counts);
      await page.evaluate(()=>localStorage.clear());
    }
    assert.deepEqual(errors,[]);
  } finally {
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
