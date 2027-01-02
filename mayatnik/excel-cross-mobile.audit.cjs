// Playwright и Chrome с сенсорным вводом. Необязательный аргумент — URL Excel · 3D.
'use strict';
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');
const base=process.argv[2]||pathToFileURL(path.join(__dirname,'excel-3d.html')).href;

async function check(browser,width,height){
  const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  p.setDefaultTimeout(5000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  const client=await p.context().newCDPSession(p);
  const edge=p.locator('.ls-row-boundary'),input=p.locator('.ls-final-line input');
  const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  async function drag(direction){
    const box=await edge.boundingBox();
    // Начинаем за пределами тонкой линии, внутри захвата для пальца.
    const x=15,y=box.y+box.height/2-10;
    const unit=await p.locator('.ls-row-text div').evaluateAll(nodes=>
      nodes[1].getBoundingClientRect().y-nodes[0].getBoundingClientRect().y);
    const touch=(type,dy)=>client.send('Input.dispatchTouchEvent',{type,
      touchPoints:type==='touchEnd'?[]:[{x,y:y+dy,radiusX:4,radiusY:4,id:0}]});
    await touch('touchStart',0);
    for(let i=1;i<=5;i++)await touch('touchMove',i*direction*unit/5);
    await touch('touchEnd',0);
    await settle();
  }
  await p.goto(base+'?v=1342&excelMode=snakes&excelBits=001.110.111.100.001100&excelTurn=6&excelRow=snakes.2&excelRowText=1&excelCross=1&excelOnes=1&excelMoves=0&excelLayerOpen=1',{timeout:25000});
  await edge.waitFor();await settle();
  await drag(-1);
  assert.equal(await edge.getAttribute('aria-valuenow'),'4');
  assert.match(await input.getAttribute('title'),/Следующий ряд 5 · 2 × 3 .*1\.1 → 4\.1/);
  assert.equal(await p.locator('.ls-row-text div').count(),4);
  const label=await input.boundingBox(),pos=await edge.boundingBox();
  assert(label.y>=pos.y+pos.height/2-1&&label.y+label.height<=height);
  assert(await input.evaluate(el=>{
    const r=el.getBoundingClientRect();
    return document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===el;
  }));
  const player=await p.locator('.ls-depth-player').boundingBox();
  for(const selector of ['.ls-strip-scroll','.ls-row-slices']){
    const rect=await p.locator(selector).boundingBox();
    assert(rect.y+rect.height<=player.y||rect.x+rect.width<=player.x,selector);
  }
  await p.reload({timeout:25000});await edge.waitFor();await settle();
  assert.equal(await edge.getAttribute('aria-valuenow'),'4');
  await drag(1);
  assert.equal(await edge.getAttribute('aria-valuenow'),'5');
  for(const [key,percent] of [[-1,'83%'],[1,'100%']]){
    await p.locator('[data-zoom="'+key+'"]').tap();
    await settle();
    assert.equal(await p.locator('.depth-scale [data-home]').textContent(),percent);
  }
  await p.locator('[data-layer-toggle]').tap();await settle();
  assert(await p.locator('.ls-row-slices').isHidden());
  assert.deepEqual(errors,[]);
  console.log('OK · сенсорное управление',width,height);
  await p.close();
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    for(const [width,height] of [[320,640],[360,800],[390,844],[430,932],[844,390]])await check(browser,width,height);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
