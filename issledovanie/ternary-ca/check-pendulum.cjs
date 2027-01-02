// node check-pendulum.cjs [--live] · Playwright, Chrome
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const {chromium}=require('playwright');
const Mirror=require('../../mayatnik/mirror-pendulum.js');
const grid=require('./grid'),model=require('./overlay');
const {seed,codes}=model;
const source=new Mirror(729,32);
for(const n of [1,2,17,32]){
  source.seek(n,Infinity);
  assert.deepEqual(model.frame(seed.length,729,n).val,source.field.val);
}
const expected=[417264,294827,2525,32301,401989,245807,174358];
for(const [j,n] of codes.entries()){
  const {cells,w}=grid(n,seed,729);
  assert.equal(w,1488);
  const original=source.field.val.slice();
  for(const mask of [1,2,4,6]){
    const {color,bits,counts,up,down}=model.combine(original,cells,mask);
    assert.deepEqual(original,source.field.val);
    assert.equal(counts.reduce((a,b)=>a+b),554040);
    if(mask===6)assert.equal(up+down,expected[j]);
    for(let i=0;i<original.length;i++){
      const b=original[i],t=cells[i],flip=mask===6?t!==0:mask===2?t===1:mask===4?t===2:t===0;
      if(b<0?bits[i]!==-1||color[i]!==-1:
        (color[i]&1)!==b||(color[i]>>1)!==t||bits[i]!==Number(flip!==Boolean(b)))throw Error([n,mask,i]);
    }
    assert.deepEqual(model.combine(bits,cells,mask).bits,original);
  }
}
console.log('OK · 4 frames, 7 rules × 4 masks, bit, trit, empty, inverse');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const p=await browser.newPage({viewport:{width:1440,height:940}});
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    const base='https://1001100.online/issledovanie/ternary-ca/';
    if(!process.argv.includes('--live'))await p.route('https://1001100.online/**',route=>{
      let file=new URL(route.request().url()).pathname;
      if(file.endsWith('/'))file+='index.html';
      return route.fulfill({path:path.join(__dirname,'../..',file)});
    });
    await p.goto(base+'?code=588&seed='+seed+'&rows=729');
    await p.click('#pendulum',{timeout:6000});
    await p.waitForSelector('#gallery canvas',{timeout:8000});
    assert.equal(await p.locator('#gallery canvas').count(),21);
    assert.equal(await p.inputValue('#seed'),seed);
    assert.equal(await p.inputValue('#frame'),'32');
    assert.equal(await p.evaluate(()=>mode),'color');
    for(const [j,n] of codes.entries()){
      await p.click('#rules [value="'+n+'"]');
      assert.equal(await p.evaluate(()=>active.up+active.down),expected[j]);
    }
    await p.click('#zoom [value="2"]');
    await p.click('#masks [value="4"]');
    await p.reload();
    assert.deepEqual(await p.evaluate(()=>[code,frame,mode,mask,view.offsetWidth,active.up+active.down]),[588,32,'bits',4,2976,85152]);
    await p.click('#zoom [value="0"]');
    await p.click('#view');
    assert.match(await p.textContent('#inspect'),/Трит/);
    for(const id of ['txt','png']){
      const done=p.waitForEvent('download');await p.click('#'+id);
      const data=fs.readFileSync(await (await done).path());
      if(id==='png')assert.deepEqual([data.readUInt32BE(16),data.readUInt32BE(20)],[1488,729]);
      else{
        const bits=model.combine(source.field.val,grid(588,seed,729).cells,4).bits;
        assert.equal(data.toString().split('\n').length,729);
        assert.equal(data.toString().replaceAll('\n',''),bits.join('').replaceAll('-1','.'));
      }
    }
    await p.setViewportSize({width:390,height:844});
    await p.locator('.trio').first().locator('a').nth(1).click();
    assert.deepEqual(await p.evaluate(()=>[document.documentElement.scrollWidth,code,mode]),[390,1635,'color']);
    await p.fill('#seed','102');await p.fill('#rows','27');await p.fill('#frame','3');
    await p.click('#settings button');
    assert.deepEqual(await p.evaluate(()=>[frame,field.W,field.H]),[3,57,27]);
    await p.goto(base+'pendulum.html?seed=2&code=47&rows=1');
    assert.deepEqual(await p.evaluate(()=>[codes.length,code,field.W,field.H]),[8,47,3,1]);
    assert.deepEqual(errors,[]);
    console.log('OK · gallery, seed, zoom, F5, TXT, PNG, mobile, odd grid, extra rule');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
