// node check-axis-browser.cjs [--live]
'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const p=await browser.newPage({viewport:{width:1040,height:890}});
    p.setDefaultTimeout(10000);
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    const root='https://1001100.online/issledovanie/six-crosses/';
    if(!process.argv.includes('--live'))await p.route(root+'**',r=>r.fulfill({path:path.join(__dirname,new URL(r.request().url()).pathname.split('/').at(-1))}));
    await p.goto(root+'minimum.html?v=2&n=256');
    await p.click('#inside');await p.waitForSelector('#total');
    const value=id=>p.inputValue('#'+id);
    const total=async()=>Number((await p.textContent('#total')).replace(/\s/g,''));
    const shot=async id=>p.screenshot({path:path.join(process.env.TEMP,'zk-cross1337-'+id+'.png')});
    const download=async()=>{
      const ready=p.waitForEvent('download');await p.click('#download');
      return fs.readFileSync(await (await ready).path());
    };
    const upload=buffer=>p.setInputFiles('#file',{name:'xyz.txt',mimeType:'text/plain',buffer});
    assert.equal(await total(),13248);
    await shot('axis');
    await p.click('#fill');
    const bits=await value('message');
    assert.equal(bits.length,13248);
    const packed=await download();
    assert.match(packed.toString(),/^[01]{12611}\n[01]{12611}\n[01]{12611}$/);
    await p.fill('#n','5');assert.equal(await total(),0);
    assert(await p.isHidden('#download'));assert.equal(await value('message'),bits);
    await p.click('#clear');await upload(packed);await p.waitForFunction(()=>document.querySelector('#n').value==='256');
    assert.equal(await value('message'),bits);
    await p.click('#clear');await p.selectOption('#mode','text');
    const message='Зеркалиус 1001100 🌐';await p.fill('#message',message);
    await p.fill('#n','38');const file=await download();
    await p.fill('#n','39');assert.equal(await total(),264);
    assert.equal(await value('message'),message);
    await p.click('#clear');await upload(file);
    await p.waitForFunction(()=>document.querySelector('#n').value==='38');
    await p.selectOption('#mode','text');assert.equal(await value('message'),message);
    await upload(Buffer.from('01\n10\n01'));await p.waitForSelector('#error:not(:empty)');
    assert.equal(await value('message'),message);
    await p.setViewportSize({width:360,height:825});await p.fill('#n','256');
    assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth));
    await shot('axesmob');
    await p.fill('#n','6');await p.click('#fill');assert.equal((await value('message')).length,6);
    await p.fill('#n','1');await p.click('#clear');assert.equal((await download()).toString(),'1\n1\n1');
    assert.deepEqual(errors,[]);console.log('OK · Три оси · N = 1, 5, 6, 38, 39, 256 · UTF-8 · TXT · 360 px');
  }finally{await browser.close()}
})();
