// Запуск с установленным Playwright и Chrome. Аргументом можно передать URL опубликованной страницы.
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

async function check() {
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try {
    const p = await browser.newPage({viewport:{width:1848,height:911}});
    p.setDefaultTimeout(5000);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const base=process.argv[2]||pathToFileURL(path.join(__dirname,'excel-3d.html')).href;
    const load=async params=>{
      await p.goto(base+'?display=excel&n=34&excelMode=snakes&excelRow=snakes.35&excelMoves=0&'+params,{timeout:20000});
      await p.locator('[data-turn]').waitFor();
      assert.deepEqual(errors,[]);
    };
    const el=name=>p.locator('[data-'+name+']').first();
    const click=name=>el(name).click();
    async function state(rec,turn,open=true,single=false) {
      assert.equal(await el('turn').inputValue(),String(turn));
      assert.equal(await el('turn-slider').getAttribute('max'),rec?'5':'16');
      assert.equal(await el('rule-open').getAttribute('aria-expanded'),String(open));
      if(open) {
        assert.equal(await el('rules-apply').getAttribute('aria-pressed'),String(rec&&!single));
        assert.equal(await el('rules-single').getAttribute('aria-pressed'),String(rec&&single));
        assert.equal(await el('rules-default').getAttribute('aria-pressed'),String(!rec));
        assert.equal(await el('enabled').isEnabled(),rec);
      }
      assert.deepEqual(errors,[]);
    }
    async function move(turn) {
      await el('turn').fill(String(turn));
      await el('turn').press('Tab');
    }
    await load('v=1337&excelTurn=2');
    await click('cross-rows');
    await click('rule-open');
    await state(true,2);
    const strip=label=>p.waitForFunction(expected=>document.querySelector('.ls-strip-scroll canvas')?.getAttribute('aria-label')===expected,label);
    await strip('Ряд 34 · 8 1 8 0 8 1 8');
    const axes=async code=>{
      const active=await p.locator('[data-parity] [data-axis][aria-pressed=true]').allTextContents();
      assert.equal(active.join(''),code);
      assert.equal(new URL(p.url()).searchParams.get('excelRules'),'1'+code[0]+'1'+code[1]);
    };
    await axes('ZX');
    await click('rules-single');
    await state(true,2,true,true);
    await axes('ZZ');
    await strip('Ряд 34 · 8 1 8 0 8 1 8');
    await p.locator('[data-parity="1"] [data-axis="X"]').click();
    await axes('XX');
    await p.reload();
    await state(true,2,true,true);
    await axes('XX');
    await click('rules-apply');
    await axes('ZX');
    await move(5);
    await click('rules-default');
    await state(false,16);
    await click('rule-close');
    await state(false,16,false);
    await click('rule-open');
    await state(false,16);
    await click('rules-apply');
    await state(true,5);
    await move(0);
    await click('rules-default');
    await state(false,16);
    await move(12);
    await p.reload();
    await state(false,12);
    await click('rules-apply');
    await state(true,0);
    await move(3);
    await p.reload();
    await state(true,3);
    await click('rules-default');
    await state(false,12);
    await load('v=1335&excelCross=1&excelTurn=16&excelRulesOpen=1');
    await state(false,16);
    await click('rules-apply');
    await state(true,5);
    await click('rules-default');
    await state(false,16);
    await load('v=1336&excelCross=1&excelTurn=2&excelChess=127&excelRulesOff=1');
    await state(false,2,false);
    assert.match(await el('chess-legend').textContent(),/значение/);
    await strip('Ряд 34 · 1 0 15 0 1 0 1 0 15 0 1');
    await load('v=1336&excelCross=1&excelTurn=5&excelRulesOpen=1');
    await state(true,5);
    await p.locator('[data-parity="0"] [data-axis="Y"]').click();
    await p.reload();
    assert.equal(await p.locator('[data-parity="0"] [data-axis="Y"]').getAttribute('aria-pressed'),'true');
    await state(true,5);
    await p.setViewportSize({width:390,height:844});
    await click('rules-default');
    await state(false,16);
    await click('rules-apply');
    await state(true,5);
    await axes('YX');
    await click('rules-single');
    await axes('ZZ');
    await click('rules-default');
    await state(false,16);
    await p.reload();
    await click('rules-single');
    await state(true,5,true,true);
    await axes('ZZ');
    await click('rules-apply');
    await axes('YX');
    await load('v=1337&excelCross=1&excelTurn=5&excelRules=1Z1Z&excelRulesOpen=1');
    await state(true,5,true,true);
    await axes('ZZ');
    await click('rules-apply');
    await axes('ZX');
    await p.locator('[data-parity="0"] [data-axis="X"]').click();
    await state(true,5,true,true);
    await axes('XX');
    assert(await p.locator('.ls-cross-settings').evaluate(e=>e.scrollWidth<=e.clientWidth));
    console.log('OK · три режима, ход 0, F5, оси, старая ссылка, шахматка, ширина 390');
    await p.setViewportSize({width:1440,height:900});
    await load('v=1339&excelBits=10101.1010.00110.10011.11010&excelTurn=5&excelOnes=1&excelLayerOpen=0&excelBitNumbers=1');
    const settle=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    const images=()=>p.locator('.ls-depth-body > section > canvas:visible').evaluateAll(cs=>cs.map(c=>c.toDataURL()));
    const palette=sel=>p.locator(sel).evaluate(canvas=>{
      const rgba=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
      const found=new Set();
      for(let i=0;i<rgba.length;i+=4)found.add(rgba[i]*65536+rgba[i+1]*256+rgba[i+2]);
      return [0x3a6f7f,0x74defe,0x7f5639,0xfeac72].map(c=>found.has(c));
    });
    const axis=(group,name)=>p.locator('[data-bit-group="'+group+'"] [data-bit-axis="'+name+'"]').click();
    const selected=async expected=>{
      await settle();
      const buttons=p.locator('[data-bit-group]:visible button[aria-pressed=true]');
      assert.equal((await buttons.allTextContents()).join(''),expected);
      assert.equal(await el('turn').inputValue(),'5');
      assert.deepEqual(errors,[]);
    };
    await click('cross-rows');
    await click('rule-open');
    await selected('XZ');
    const original=await images();
    await axis(0,'Z');await axis(1,'Y');await selected('ZY');
    const changed=await images();
    assert.equal(changed[0],original[0]);
    assert.notEqual(changed[1],original[1]);
    await click('bit-single');await axis(2,'X');await selected('X');
    await p.reload();await selected('X');
    await click('bit-pair');await selected('ZY');
    await click('bit-single');await selected('X');
    await click('bit-pair');await axis(0,'X');await axis(1,'Z');await selected('XZ');
    await click('row-colors');await settle();
    const flat='.ls-depth-body > section:first-child > canvas',volume='.ls-depth-body > section:nth-child(2) > canvas';
    const four=[true,true,true,true];
    assert.deepEqual(await palette(flat),four);
    assert.deepEqual(await palette(volume),four);
    await click('xor-mode');await settle();
    assert.deepEqual(await palette(volume),four);
    await p.reload();await selected('XZ');
    assert.equal(await el('row-colors').getAttribute('aria-pressed'),'true');
    assert.deepEqual(await palette(flat),four);
    await click('xor-glasses');await click('row-colors');await settle();
    assert.deepEqual((await images()).map((v,i)=>v===original[i]),[true,true]);
    await click('rule-close');
    for(const width of [320,390,450,540,768,1280]){
      await p.setViewportSize({width,height:844});await settle();
      await click('rule-open');await selected('XZ');await click('rule-close');
      await click('row-colors');await click('row-colors');
    }
    assert.deepEqual(errors,[]);
    console.log('OK · Своя, оси по рядам и общая, F5, четыре оттенка, XOR, возврат пикселей и шесть ширин');
  } finally { await browser.close(); }
}
check().catch(e=>{console.error(e);process.exitCode=1});
