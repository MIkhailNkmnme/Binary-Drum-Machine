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
    await p.setViewportSize({width:1440,height:900});
    const finalText=p.locator('.ls-final-line input');
    const finalRow=async (row,text)=>{
      await settle();
      assert.equal(await finalText.getAttribute('aria-label'),'Последний ряд '+row);
      assert.equal(await finalText.inputValue(),text);
      assert(await finalText.isEditable()===false);
      await finalText.click();
      assert.equal(await finalText.evaluate(el=>el.value.slice(el.selectionStart,el.selectionEnd)),text);
    };
    // Записываем подписи прямо в момент рисования, включая закрытые кубиками.
    await p.addInitScript(()=>{
      const proto=CanvasRenderingContext2D.prototype;
      const {clearRect,fillText}=proto;
      proto.clearRect=function(...args){
        this.canvas.testLabels=[];
        return clearRect.apply(this,args);
      };
      proto.fillText=function(text,x,y,...args){
        const m=/^ *(\d+)  ([01]+)$/.exec(text);
        if(m)this.canvas.testLabels?.push([m[1],m[2],y]);
        return fillText.call(this,text,x,y,...args);
      };
    });
    const labels=()=>p.locator(flat).evaluate(c=>c.testLabels);
    const lines=async()=>(await labels()).map(([id,bits])=>[id,bits]);
    const field=()=>p.locator(flat).evaluate(c=>{
      const ctx=c.getContext('2d'),data=ctx.getImageData(0,0,c.width,c.height).data;
      let cells=0,grey=0;
      for(let k=0;k<data.length;k+=4){
        if(data[k]===115&&data[k+1]===119&&data[k+2]===123)grey++;
        if(data[k]>140||data[k+1]>140||data[k+2]>140)cells=(Math.imul(cells,31)+k+data[k])|0;
      }
      return {cells,grey};
    });
    await load('v=1340&excelBits=0110.00101.010001&excelTurn=4&excelCross=1&excelOnes=1&excelRowColors=1&excelLayerOpen=0');
    await finalRow(5,'0001');
    const hasEdge=sel=>p.locator(sel).evaluate(c=>{
      const bytes=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      for(let i=0;i<bytes.length;i+=4)if(bytes[i]===255&&bytes[i+1]===131&&bytes[i+2]===219)return true;
      return false;
    });
    assert(await hasEdge(flat));assert(await hasEdge(volume));
    await click('spiral-ones');await finalRow(5,'0001');
    await click('spiral-ones');await move(3);await finalRow(6,'001');
    await el('numbers').fill('2');await el('numbers').press('Tab');await finalRow(4,'101');
    await p.reload();await finalRow(4,'101');
    await click('xor-mode');await settle();assert(await hasEdge(volume));
    await p.setViewportSize({width:390,height:844});
    const long='00101'.repeat(50);
    await load('v=1340&excelBits='+long+'&excelTurn=250&excelStripOpen=0&excelLayerOpen=0');
    await finalRow(1,long);
    await move(5);await finalRow(50,'00101');
    await load('v=1340&excelBits=11.00&excelTurn=2&excelFlatZoom=20&excelLayerOpen=0');
    await finalRow(2,'00');
    await load('v=1340&excelCross=1&excelTurn=2&excelRules=1Z1X');
    await finalRow(34,'8 1 8 0 8 1 8');
    await move(5);assert.match(await finalText.inputValue(),/^[01]{63}$/);
    assert.deepEqual(errors,[]);
    console.log('OK · последний ряд, текст, выделение, перенос, счётчик, фильтры, F5 и XOR');
    await p.setViewportSize({width:1440,height:900});
    await load('v=1340&excelBits=0110.00101.010001&excelTurn=4&excelCross=1&excelOnes=1&excelRowColors=1&excelLayerOpen=0');
    await settle();const unlabelled=await field();
    await click('row-text');await settle();
    const withText=await field();
    assert.equal(withText.cells,unlabelled.cells);
    assert(withText.grey>unlabelled.grey);
    const expected=[['1','0110'],['2','00101'],['3','010001']];
    assert.deepEqual(await lines(),expected);
    await click('spiral-ones');await settle();assert.deepEqual(await lines(),expected);
    await p.reload();await settle();assert.deepEqual(await lines(),expected);
    await click('spiral-ones');await click('row-text');await settle();
    assert.deepEqual(await lines(),[]);
    const plane=()=>p.locator(volume).evaluate(c=>{
      const rgba=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      let min=c.height,max=-1;
      for(let k=0;k<rgba.length;k+=4)if(rgba[k]===101&&rgba[k+1]===238&&rgba[k+2]===250){
        const y=Math.floor(k/4/c.width);
        min=Math.min(min,y);max=Math.max(max,y);
      }
      return max<0?null:(min+max)/2;
    });
    assert.equal(await plane(),null);
    await click('layer-toggle');await settle();
    const topY=await plane();assert.notEqual(topY,null);
    await click('slice-side');await settle();assert((await plane())>topY);
    await click('layer-toggle');await settle();assert.equal(await plane(),null);
    const zoom=p.locator('.depth-scale');
    const area=await p.locator(volume).boundingBox(),control=await zoom.boundingBox();
    assert(Math.abs(area.y+area.height/2-control.y-control.height/2)<1);
    assert(Math.abs(area.x+area.width-control.x-control.width-5)<1);
    await p.locator('[data-zoom="-1"]').click();await settle();
    assert.equal(await el('home').textContent(),'83%');
    await p.reload();await settle();assert.equal(await el('home').textContent(),'83%');
    await p.locator('[data-zoom="1"]').click();await settle();
    assert.equal(await el('home').textContent(),'100%');
    await p.locator(volume).hover();await p.mouse.wheel(0,100);
    await p.waitForFunction(()=>document.querySelector('[data-home]').textContent==='83%');
    await p.locator('[data-zoom="-1"]').evaluate(b=>{for(let i=0;i<20;i++)b.click()});
    await settle();assert.equal(await el('home').textContent(),'10%');
    await p.reload();await settle();assert.equal(await el('home').textContent(),'10%');
    await click('home');await settle();assert.equal(await el('home').textContent(),'100%');
    assert.deepEqual(errors,[]);
    console.log('OK · текст рядов, плоскость сверху и снизу, масштаб кнопками и колесом, 10%, F5');
    await load('v=1341&excelBits=001.110.111.100.001100&excelTurn=6&excelCross=1&excelOnes=1&excelRowText=1&excelLayerOpen=0');
    await settle();
    const edge=p.locator('.ls-row-boundary');
    const green=()=>p.locator(flat).evaluate(c=>{
      const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      let count=0;
      for(let i=0;i<data.length;i+=4)if(data[i]===83&&data[i+1]===255&&data[i+2]===147)count++;
      return count;
    });
    const edgeState=async(n,bits,pattern)=>{
      await settle();
      assert.equal(await edge.getAttribute('aria-valuenow'),String(n));
      assert.equal(await finalText.inputValue(),bits);
      assert.equal((await lines()).length,n);
      assert.match(await finalText.getAttribute('title'),pattern);
      assert.equal(await el('numbers').inputValue(),'5');
    };
    const pull=async delta=>{
      const box=await edge.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
      const rows=await labels(),step=rows[1][2]-rows[0][2];
      await p.mouse.move(x,y);await p.mouse.down();
      await p.mouse.move(x,y+step*delta,{steps:5});await p.mouse.up();await settle();
    };
    await edgeState(5,'001100',/Последний ряд 5/);
    const complete=await images();
    assert.equal(await green(),0);
    await pull(-1);
    await edgeState(4,'001100',/Следующий ряд 5 · 2 × 3 .*1\.1 → 4\.1/);
    assert((await green())>20);
    assert.notEqual((await images())[1],complete[1]);
    await p.reload();await edgeState(4,'001100',/2 × 3/);
    await edge.press('ArrowUp');await edgeState(3,'100',/3 × 1 .*3\.1 → 2\.3 → 1\.1/);
    await edge.press('Home');await edgeState(1,'110',/Не удалось/);
    assert.equal(await green(),0);
    await edge.press('ArrowDown');await pull(3);
    await edgeState(5,'001100',/Последний ряд 5/);
    assert.deepEqual((await images()).map((s,i)=>s===complete[i]),[true,true]);
    assert(!new URL(p.url()).searchParams.has('excelOpenRows'));
    await load('v=1341&excelBits=010010.010.010&excelTurn=3&excelOpenRows=3&excelRowText=1&excelOnes=1&excelLayerOpen=0');
    await settle();
    assert.equal(await edge.getAttribute('aria-valuemax'),'4');
    assert.match(await finalText.getAttribute('title'),/Следующий ряд 4 · 1 × 3 .*3\.1/);
    await edge.dblclick();await finalRow(4,'010');
    await load('v=1343&excelBits=0010101110.0101&excelTurn=3&excelOpenRows=2&excelRowText=1&excelOnes=1&excelLayerOpen=0');
    async function checkBreak(count,preview){
      await settle();
      assert.equal(await edge.getAttribute('aria-valuenow'),String(count));
      assert.equal(await finalText.getAttribute('aria-label'),'Следующий ряд '+(count+1));
      assert.equal(await finalText.inputValue(),preview);
      assert.deepEqual(await lines(),[['1','0010101110']]);
    }
    // До границы ровно 0010. Остаток 101110 не попадает в открытые кубики.
    await checkBreak(2,'101');
    await click('next');await checkBreak(1,'10');
    await p.reload();await checkBreak(1,'10');
    await click('back');await checkBreak(2,'101');
    await move(10);await checkBreak(1,'101110');
    await click('play');await checkBreak(4,'1');
    await p.waitForFunction(()=>document.querySelector('[data-turn]').value==='2');
    await click('play');await checkBreak(2,'10');
    await el('turn-slider').evaluate(slider=>{
      slider.value='5';
      for(const type of ['input','change'])slider.dispatchEvent(new Event(type,{bubbles:true}));
    });
    await checkBreak(1,'1');
    await edge.press('End');await finalRow(3,'0101');
    assert.deepEqual(await lines(),[['1','0010101110'],['2','0101']]);
    await load('v=1343&excelBits=10011.110.10001&excelTurn=5&excelOpenRows=2&excelRowText=1&excelMoves=0');
    await move(2);await settle();
    assert.equal(await edge.getAttribute('aria-valuenow'),'5');
    assert.deepEqual(await lines(),[['1','10011'],['2','110']]);
    await move(5);await settle();
    assert.equal(await edge.getAttribute('aria-valuenow'),'2');
    assert.equal(await finalText.inputValue(),'10001');
    console.log('OK · исходные подписи на фоне и граница по битам при смене ширины и при воспроизведении');
    await load('v=1341&excelTurn=5');
    assert(await edge.isHidden());
    assert.deepEqual(errors,[]);
    console.log('OK · граница, перетаскивание, клавиши, точная сборка, подсветка, F5, возврат в 2D и 3D');
  } finally { await browser.close(); }
}
check().catch(e=>{console.error(e);process.exitCode=1});
