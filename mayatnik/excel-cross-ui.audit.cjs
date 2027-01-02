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
  } finally { await browser.close(); }
}
check().catch(e=>{console.error(e);process.exitCode=1});
