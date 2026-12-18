// node tools/bitfield-checks/phase-turn-stages.cjs [https://1001100.online/]
const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
const base=process.argv[2] || require('node:url').pathToFileURL(process.cwd()+'/').href;
const study='issledovanie/romb-down-256/';
(async()=>{
 const browser=await chromium.launch({headless:true,args:base.startsWith('file:')?['--allow-file-access-from-files']:[]});
 try{
  const page=await browser.newPage({viewport:{width:1180,height:1100}});
  const errors=[];page.on('pageerror',err=>errors.push(err.message));
  const go=path=>page.goto(new URL(study+path,base).href,{waitUntil:'domcontentloaded'});
  const q=id=>page.locator('#'+id);
  const digest=id=>q(id).evaluate(async c=>{
    const rgba=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',rgba)));
  });
  await go('phase-split/index.html#turn45');
  await q('turnDemo').waitFor({timeout:9000});
  assert.equal(await q('turnPick').locator('option').count(),340);
  const before=await digest('gridBefore'),ccw=await digest('gridAfter');
  const initial=await digest('partBefore'),middle=await digest('partTurn');
  await q('turnRight').click();
  const cw=await digest('gridAfter');
  assert.notDeepEqual(cw,ccw);assert.notDeepEqual(await digest('partTurn'),middle);
  assert.deepEqual(await digest('partBefore'),initial);
  await q('turnLeft').click();
  assert.deepEqual(await digest('gridAfter'),ccw);
  await q('turnPick').selectOption({index:339});
  assert.match(await q('turnCells').innerText(),/IV·IV·IV·IV/);
  for(const id of ['gridBefore','gridTurn','gridAfter']){
    const box=await q(id).boundingBox();
    await q(id).click({position:{x:box.width*.7,y:box.height*.4}});
    assert.equal(await q('turnPick').inputValue(),'I');
    await q('turnPick').selectOption('II');
  }
  for(const width of [375,1280]){
    await page.setViewportSize({width,height:840});
    assert(await q('turn45').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  }
  for(const [angle,expected] of [[0,before],[-45,ccw],[45,cw]]){
    await go('n512/index.html?assembly=fold-square&shot=42&flips=9&swap=1&phases=grid&levels=4&angle='+angle);
    await q('foldMap').waitFor();
    await page.waitForFunction(()=>document.querySelector('#foldMap').width===1659 && document.querySelector('#twoShot').textContent.includes('42 ·'));
    assert.deepEqual(await digest('foldMap'),expected);
    console.log(angle,'degrees, 1659 × 1659 RGBA identical to player');
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
