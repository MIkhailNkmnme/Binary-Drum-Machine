// node check-space.cjs [--live] [--cpu]
'use strict';
const {chromium}=require('playwright');
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:process.argv.includes('--cpu')?['--disable-webgl']:[]});
  try{
    const p=await browser.newPage({viewport:{width:1330,height:855},hasTouch:true});
    p.setDefaultTimeout(15000);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const base='https://1001100.online/issledovanie/six-crosses/';
    if(!process.argv.includes('--live'))await p.route(base+'**',route=>route.fulfill({path:path.join(__dirname,new URL(route.request().url()).pathname.split('/').at(-1)||'index.html')}));
    await p.goto(base+'?v=11&arms=12&figure=4&match=pair&n=5');
    await p.locator('#space[href*="mode=all"]').click();
    await p.waitForFunction(()=>document.querySelector('#stats')?.textContent);
    const read=()=>p.evaluate(()=>[n,mode,voxels.length/5]);
    assert.deepEqual(await read(),[5,'all',84]);
    await p.click('#home');await p.evaluate(()=>new Promise(requestAnimationFrame));
    const matrix=()=>p.evaluate(()=>axes.flat());
    const start=await matrix();
    const drag=async(x,y,a,b,button='left')=>{
      await p.mouse.move(x,y);await p.mouse.down({button});await p.mouse.move(a,b,{steps:5});await p.mouse.up({button});
      await p.waitForTimeout(120);
    };
    await drag(525,400,715,535);assert.notDeepEqual(await matrix(),start);
    await drag(450,250,500,300,'right');assert.deepEqual(await p.evaluate(()=>[panX,panY]),[50,50]);
    await p.mouse.wheel(0,-210);await p.waitForTimeout(120);
    assert(await p.evaluate(()=>zoom>1));
    await p.click('#home');await p.evaluate(()=>new Promise(requestAnimationFrame));
    for(let i=0;i<3;i++){
      const pt=await p.evaluate(axis=>{
        for(const path of document.querySelectorAll('[data-turn="'+axis+'"]')){
          for(let s=1;s<100;s++){
            const q=path.getPointAtLength(path.getTotalLength()*s/100).matrixTransform(path.getScreenCTM());
            if([[0,0],[-3,0],[3,0],[0,-3],[0,3]].every(([u,v])=>document.elementFromPoint(Math.floor(q.x)+u,Math.floor(q.y)+v)===path))return [q.x,q.y];
          }
        }
      },i);
      assert(pt);
      await drag(...pt,pt[0]+60,pt[1]+40);
      const after=await matrix();
      assert.notDeepEqual(after,start);
      for(let k=i*3;k<i*3+3;k++)assert(Math.abs(start[k]-after[k])<1e-10);
      await p.click('#home');await p.evaluate(()=>new Promise(requestAnimationFrame));
    }
    await p.click('[data-face="2"]');assert.equal(Math.abs((await matrix())[8]),1);
    await p.click('[data-axis="2"]');assert.equal((await matrix())[8],1);
    await p.click('#iso');
    await p.click('#spin');const before=await matrix();await p.waitForTimeout(300);await p.click('#spin');
    assert.notDeepEqual(await matrix(),before);
    await p.click('#full');await p.waitForFunction(()=>!!document.fullscreenElement);
    await p.click('#full');await p.waitForFunction(()=>!document.fullscreenElement);
    await p.click('#hide');assert.equal(await p.isVisible('#top'),false);await p.keyboard.press('h');
    await p.click('#gear');await p.check('#menger');await p.check('#frame');
    await p.waitForFunction(()=>mask?.side===27);await p.uncheck('#menger');await p.uncheck('#frame');
    await p.setInputFiles('#rayFile',path.join(__dirname,'ray-256.txt'));
    await p.waitForFunction(()=>n===256);
    assert.deepEqual(await read(),[256,'4',1458127]);
    const d=p.waitForEvent('download');await p.click('#saveRay');
    const txt=fs.readFileSync(await (await d).path(),'utf8').trim();
    assert.equal(txt,fs.readFileSync(path.join(__dirname,'ray-256.txt'),'utf8').trim());
    await p.setInputFiles('#rayFile',{name:'broken.txt',mimeType:'text/plain',buffer:Buffer.from('111')});
    await p.waitForFunction(()=>document.querySelector('#error').textContent);
    await p.click('#close');
    for(const [mode,count] of [['1',473107],['2',525715],['3',516571],['ray',1890],['all',34308]]){
      await p.click('[data-view="'+mode+'"]');assert.deepEqual(await read(),[256,mode,count]);
    }
    await p.waitForTimeout(250);await p.reload();
    await p.waitForFunction(()=>document.querySelector('#stats')?.textContent);
    assert.deepEqual(await read(),[256,'all',34308]);
    await p.setViewportSize({width:390,height:844});
    await p.fill('#n','6');await p.press('#n','Enter');
    await p.tap('[data-view="ray"]');assert.deepEqual(await read(),[6,'ray',10]);
    await p.tap('#gear');await p.tap('#close');
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
    assert.equal(await p.evaluate(()=>field.clientHeight),844);
    assert.deepEqual(errors,[]);
    console.log('OK · full screen, three rings, snap, pan, spin, zoom, ray, file, F5, touch');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
