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
  async function swipe(x,y,dx,dy){
    const touch=(type,t)=>client.send('Input.dispatchTouchEvent',{type,
      touchPoints:type==='touchEnd'?[]:[{x:x+dx*t,y:y+dy*t,radiusX:4,radiusY:4,id:0}]});
    await touch('touchStart',0);
    for(let i=1;i<=6;i++)await touch('touchMove',i/6);
    await touch('touchEnd',1);
    await settle();
  }
  async function drag(direction){
    const box=await edge.boundingBox();
    // Начинаем за пределами тонкой линии, внутри захвата для пальца.
    await swipe(15,box.y+box.height/2-10,0,direction*24);
  }
  await p.goto(base+'?v=1344&excelMode=snakes&excelBits=001.110.111.100.001100&excelTurn=6&excelRow=snakes.2&excelRowText=1&excelCross=1&excelOnes=1&excelMoves=0&excelLayerOpen=1',{timeout:25000});
  await edge.waitFor();await settle();
  await drag(-1);
  assert.equal(await edge.getAttribute('aria-valuenow'),'4');
  assert.match(await input.getAttribute('title'),/Следующий ряд 5 · 2 × 3 .*1\.1 → 4\.1/);
  assert.equal(await p.locator('.ls-row-text').count(),0);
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
    await p.waitForFunction(value=>document.querySelector('.depth-scale [data-home]').textContent===value,percent);
  }
  await p.locator('[data-layer-toggle]').tap();await settle();
  assert(await p.locator('.ls-row-slices').isHidden());
  const divider=p.locator('.ls-field-divider:visible').first();
  const flat=p.locator('.ls-depth-body > section:first-child');
  const volume=p.locator('.ls-depth-body > section:nth-child(2)');
  async function resize(to){
    const r=await divider.boundingBox(),middle=r.x+r.width/2;
    // Захват справа от видимой рукоятки.
    await swipe(middle+9,r.y+r.height/2,to-middle,0);
  }
  const oldWidth=(await flat.boundingBox()).width;
  await resize(148);
  assert(Math.abs((await flat.boundingBox()).width-148)<2);
  const head=flat.locator('.ls-flat-heading');
  assert(await head.evaluate(el=>el.scrollWidth>el.clientWidth));
  const strip=await head.boundingBox();
  await swipe(strip.x+122,strip.y+strip.height/2,-110,0);
  await p.waitForFunction(()=>document.querySelector('.ls-flat-heading').scrollLeft>0);
  await resize(12);
  assert.equal((await flat.boundingBox()).width,34);
  assert.equal((await volume.boundingBox()).width,width-35);
  assert(await head.isHidden());
  assert(await input.isHidden());
  await p.reload({timeout:25000});await divider.waitFor();await settle();
  assert.equal((await flat.boundingBox()).width,34);
  await resize(oldWidth+1);
  assert(Math.abs((await flat.boundingBox()).width-oldWidth)<2);
  assert(await input.isVisible());
  assert(await flat.locator('[data-seq-edit]').isVisible());
  assert.equal(await edge.getAttribute('aria-valuenow'),'5');
  assert.equal(await input.inputValue(),'001100');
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
