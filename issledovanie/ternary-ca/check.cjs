// node check.cjs [--live] с Playwright и Chrome
'use strict';
const {chromium}=require('playwright'),path=require('node:path');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
(async()=>{
  const base='https://1001100.online/issledovanie/ternary-ca/';
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const p=await browser.newPage({viewport:{width:1370,height:895}});
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    if(!process.argv.includes('--live'))await p.route(base+'**',route=>route.fulfill({path:path.join(__dirname,new URL(route.request().url()).pathname.split('/').at(-1)||'index.html')}));
    await p.goto(base+'?code=1635&seed=1&rows=729');
    await p.waitForFunction(()=>document.querySelector('#center').textContent==='600 / 729');
    assert(await p.evaluate(async()=>{
      const img=new Image();img.src='ca_code_1635_steps_729.png';await img.decode();
      const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
      const context=c.getContext('2d');context.drawImage(img,0,0);
      const rgb=context.getImageData(0,0,c.width,c.height).data;
      return ctx.getImageData(0,0,canvas.width,canvas.height).data.every((v,i)=>v===rgb[i]);
    }));
    if(process.env.CA_SHOT)await p.screenshot({path:process.env.CA_SHOT});
    const expected=JSON.parse(execFileSync('python',['-B','-c',`
from totalistic import *
import hashlib,json
print(json.dumps([[code,seed,hashlib.sha256(evolve(code,729,seed).tobytes()).hexdigest()]
    for code in CODES+(0,1,2186) for seed in SEEDS]))`],{cwd:__dirname}));
    for(const [code,seed,hash] of expected){
      const actual=await p.evaluate(async([code,seed])=>{
        el('code').value=code;el('seed').value=seed;form.requestSubmit();
        const bytes=await crypto.subtle.digest('SHA-256',cells);
        return Array.from(new Uint8Array(bytes),v=>v.toString(16).padStart(2,'0')).join('');
      },[code,seed]);
      assert.equal(actual,hash,code+' '+seed);
    }
    await p.setViewportSize({width:390,height:844});
    await p.getByRole('button',{name:'1749',exact:true}).click();
    await p.reload();
    assert.equal(await p.textContent('#center'),'729 / 729');
    assert.equal(await p.textContent('#dual'),'Да');
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
    await p.selectOption('#zoom','4');
    assert.equal(await p.evaluate(()=>canvas.offsetWidth),4*1473);
    await p.fill('#rows','1');await p.click('#run');
    assert.equal(await p.textContent('#size'),'17 × 1');
    const done=p.waitForEvent('download');await p.click('#save');
    const file=await done;assert.equal(await file.failure(),null);
    assert.deepEqual(errors,[]);
    console.log('OK · 60 grids, 1635 PNG, mobile, F5, zoom, download');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
