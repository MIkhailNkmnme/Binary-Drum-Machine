// Run with playwright-core and its Chromium installed. Pass the deployed
// site origin as the first argument to check a release instead of local files.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
const root=process.argv[2] || require('node:url').pathToFileURL(process.cwd()+'/').href;
(async()=>{
  const browser=await chromium.launch({headless:true,args:root.startsWith('file:')?['--allow-file-access-from-files']:[]});
  try {
    const page=await browser.newPage({viewport:{width:1500,height:920}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const q=id=>page.locator('#'+id);
    for(const [dir,shot] of [['n512/',254],['',34]]) {
      const url=new URL('issledovanie/romb-down-256/'+dir+'index.html?assembly=fold-square&shot='+shot+'&flips=9&swap=1&phases=1&levels=4',root);
      await page.goto(url.href,{waitUntil:'domcontentloaded'});
      const picture=q('foldMap');
      await picture.waitFor();
      const flips=()=>page.locator('.fold-flips button').evaluateAll(bs=>bs.map(b=>b.getAttribute('aria-pressed')));
      const before=await flips();
      const b=await picture.boundingBox();
      const x=Math.round(b.x+b.width*.67),y=Math.round(b.y+b.height*.35);
      await page.mouse.move(x,y);
      for(let i=0;i<14;i++)await page.mouse.wheel(0,-100);
      await page.waitForFunction(()=>!document.querySelector('.fold-digits').hidden);
      await page.waitForTimeout(120);
      const zoomed=await picture.boundingBox();
      assert(Math.abs((x-zoomed.x)/zoomed.width-(x-b.x)/b.width)*await picture.evaluate(c=>c.width)<.1);
      assert(Math.abs((y-zoomed.y)/zoomed.height-(y-b.y)/b.height)*await picture.evaluate(c=>c.height)<.1);
      await page.mouse.down();await page.mouse.move(x+65,y-52,{steps:4});await page.mouse.up();
      const moved=await picture.boundingBox();
      assert(Math.abs(moved.x-zoomed.x-65)<1 && Math.abs(moved.y-zoomed.y+52)<1);
      await page.mouse.dblclick(x,y);
      await page.waitForFunction(i=>!$('twoShot').textContent.startsWith('Снимок '+i+' ·'),shot);
      await page.mouse.dblclick(x,y);
      assert.match(await q('twoPlay').innerText(),/Плей/);
      assert.deepEqual(await picture.boundingBox(),moved);
      assert.deepEqual(await flips(),before);
      await q('foldHome').click();
      assert.deepEqual(await picture.boundingBox(),b);
      await q('ringSource').selectOption('raw');
      assert.equal(await q('foldFlip0').isVisible(),false);
      const result=await page.evaluate(()=>{
        const c=$('foldMap'),s=original.naturalWidth,e=diamondRings(s,15,4);
        const raw=document.createElement('canvas');raw.width=raw.height=s;
        const ctx=raw.getContext('2d');ctx.drawImage(original,0,0);
        const input=new Uint32Array(ctx.getImageData(0,0,s,s).data.buffer);
        const out=new Uint32Array(c.getContext('2d').getImageData(0,0,c.width,c.height).data.buffer);
        let errors=0;
        for(let i=0;i<out.length;i++) if(out[i] !== (e.index[i]<0?0:input[e.index[i]])) errors++;
        return {errors,width:c.width,stats:$('ringSummary').textContent};
      });
      assert.equal(result.errors,0);assert.equal(result.width,dir?1915:955);
      console.log(result);
      await q('twoLines').click();
      assert(await page.locator('svg.ring-grid').isVisible());
      await q('extendAll').click();
      assert.equal(await picture.evaluate(c=>c.width),dir?511:255);
      await q('extendAll').click();
      await q('ringSource').selectOption('grid');
      assert.equal(await picture.evaluate(c=>c.width),dir?1659:827);
      await q('foldDiamond').click();
      await picture.click();
      assert.deepEqual(await flips(),before);
      await q('foldFlip0').click();
      assert.notDeepEqual(await flips(),before);
      await q('foldMore').click();
      assert(await picture.evaluate(c=>c.clientWidth>c.width));
      await q('foldReset').click();
    }
    assert.deepEqual(errors,[]);
    console.log('Zoom, drag, double-click, reflections and two diamond sizes OK');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
