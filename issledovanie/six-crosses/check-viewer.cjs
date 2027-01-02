// node issledovanie/six-crosses/check-viewer.cjs · Playwright и Chrome.
// --live — опубликованные файлы, --cpu — отключить WebGL.
'use strict';
const {chromium}=require('playwright');
const path=require('node:path');
const assert=require('node:assert/strict');
(async()=>{
  const args=process.argv.includes('--cpu')?['--disable-webgl']:[];
  const browser=await chromium.launch({channel:'chrome',args});
  try{
    const page=await browser.newPage({viewport:{width:1350,height:885}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const base='https://1001100.online/issledovanie/six-crosses/';
    if(!process.argv.includes('--live'))await page.route(base+'**',route=>{
      const name=new URL(route.request().url()).pathname.split('/').at(-1)||'index.html';
      return route.fulfill({path:path.join(__dirname,name)});
    });
    const pick=(name,v)=>page.locator('label:has(input[name="'+name+'"][value="'+v+'"])').click();
    const state=()=>page.evaluate(()=>[selected('figure'),rows,voxels?.length/5,yaw,pitch,zoom]);
    const ready=()=>page.waitForFunction(()=>document.querySelector('#all').textContent==='48 / 48');
    await page.goto(base+'range.html?v=2&n=32');
    await page.waitForFunction(()=>document.querySelector('#open2').href.includes('n=32'));
    await page.click('#open2');
    await ready();
    assert.deepEqual((await state()).slice(0,3),['2',32,8311]);
    await page.locator('#cube').press('ArrowUp');
    await page.click('#in');
    const camera=(await state()).slice(3);
    await pick('figure',1);
    assert.deepEqual(await state(),['1',32,7255,...camera]);
    await page.fill('#n','256');await page.press('#n','Enter');
    assert.equal((await state())[2],473107);
    await pick('figure',2);
    assert.deepEqual(await state(),['2',256,525715,...camera]);
    await page.waitForTimeout(250);
    const hasPixels=await page.evaluate(()=>{
      const rgba=ctx.getImageData(0,0,canvas.width,canvas.height).data;
      let count=0;
      for(let i=0;i<rgba.length;i+=4)if(rgba[i+1]>120&&rgba[i+2]>120&&rgba[i+3]>200)count++;
      return count>10000;
    });
    assert(hasPixels);
    await pick('view','shared');assert.equal((await state())[2],1627);
    await pick('view','diff');assert.equal((await state())[2],0);
    await pick('view','after');assert.equal((await state())[2],525715);
    await pick('figure',3);
    assert.deepEqual(await state(),['3',256,516571,...camera]);
    assert.equal(await page.evaluate(()=>cubeSide),12611);
    assert.match(await page.getAttribute('#singleLink','href'),/excelRules=1X1Y/);
    await pick('view','shared');assert.equal((await state())[2],10771);
    await pick('view','diff');assert.equal((await state())[2],0);
    await pick('view','before');
    await page.reload();await ready();
    assert.deepEqual(await state(),['3',256,516571,...camera]);
    await page.fill('#n','32');await page.press('#n','Enter');
    assert.equal((await state())[2],7771);
    assert.equal(await page.evaluate(()=>cubeSide),423);
    await page.press('#slider','Home');await page.waitForFunction(()=>rows===1);
    assert.equal((await state())[2],1);
    await page.click('#next');assert.equal((await state())[2],19);
    await pick('arms',6);assert.match(await page.textContent('#score'),/5\s?952/);
    await pick('arms',12);assert.equal((await state())[2],19);
    await page.fill('#n','64');await page.press('#n','Tab');
    const saved=await state();
    await page.setViewportSize({width:390,height:844});
    await page.reload();await ready();
    assert.deepEqual(await state(),saved);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
    assert.deepEqual(errors,[]);
    console.log('OK · 3D · три фигуры · N=1, 2, 32, 64, 256 · 6/12 · F5 · 390');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
