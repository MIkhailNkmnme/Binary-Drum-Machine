// node check-volume-browser.cjs [--live]
'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
  const b=await chromium.launch({channel:'chrome',headless:true});
  try{
    const p=await b.newPage({viewport:{width:1100,height:960}});
    p.setDefaultTimeout(10000);
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    const url='https://1001100.online/issledovanie/six-crosses/';
    if(!process.argv.includes('--live'))await p.route('https://1001100.online/**',route=>{
      const src=path.join(__dirname,'../..',new URL(route.request().url()).pathname);
      return route.fulfill({path:src});
    });
    await p.goto(url+'pairs-2d.html?v=2&n=6');
    await p.click('#volume');await p.waitForSelector('.picked');
    const shot=id=>p.screenshot({path:path.join(process.env.TEMP,'zk-cross1337-'+id+'.png')});
    await shot('volume');
    const picked=()=>p.locator('.picked').allTextContents();
    const total=async()=>Number((await p.textContent('#total')).replace(/\s/g,''));
    assert.equal(await total(),5852);assert.match(await p.textContent('#length'),/23 бита/);
    const a=await picked();assert.notEqual(a[0],a[1]);
    await p.selectOption('#stage','before');
    const before=await p.textContent('main');
    assert.deepEqual(await picked(),['·','·']);
    await p.selectOption('#stage','after');
    assert.equal(await p.textContent('main'),before);
    await p.selectOption('#stage','full');
    await p.fill('#word','0');assert.deepEqual(await picked(),['1','0']);
    await p.fill('#word','1');assert.deepEqual(await picked(),['0','1']);
    await p.fill('#n','1');assert.equal(await total(),0);assert.deepEqual(await picked(),['1','1']);
    await p.fill('#n','2');assert.equal(await total(),4);
    await p.click('a[href*="n=39"]');await p.waitForSelector('.picked');
    assert.equal(await total(),67486042);assert.equal(await p.textContent('#side'),'513');
    assert((await p.textContent('#radius')).includes('256 + 1 + 256 = 513'));
    await p.fill('#n','256');assert.equal(await total(),1002809098502);assert.match(await p.textContent('#length'),/12\s611 бит/);assert.match(await p.textContent('#lengths'),/3\s779 бит/);
    await p.fill('#bit','1002809098502');
    assert((await p.textContent('#high')).includes('(6305, 6305, 6305)'));
    await p.setViewportSize({width:360,height:815});await shot('volmob');
    assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth));
    assert.deepEqual(errors,[]);console.log('OK · N = 1, 2, 6, 39, 256 · обратное чтение · последний бит · 360 px');
  }finally{await b.close()}
})();
