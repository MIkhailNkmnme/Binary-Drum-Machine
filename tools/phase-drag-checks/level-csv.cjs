const assert=require("node:assert/strict"), fs=require("node:fs"), path=require("node:path");
const wave=process.argv.includes("--wave"), fallback=process.argv.includes("--inline");
const last=wave ? 4 : 25, kind=wave ? "Проход" : "Кадр";
const scene={version:2,frame:last,lap:0,routes:[[[0,false]],[[0,false]],[[0,false]]],settings:{rows:64}};
if (wave) {
  const url=fs.readFileSync(path.join(__dirname,"../../issledovanie/animatrix-192/scene.txt"),"utf8");
  Object.assign(scene,JSON.parse(Buffer.from(url.trim().split("#romb=")[1],"base64url")));
  Object.assign(scene.settings,{rows:64,showWaveOriginal:true,showWaveUnfold:false,samplePhaseFactor:0});
  scene.animatrix.pass=last;
  scene.animatrix.sources[0].frame=25;
}
require("./browser.cjs")(async({page,errors,settle})=>{
  const colors=page.locator("#romb-one-levels"), diamond=page.locator("#romb-level-table-toggle");
  const pressed=()=>colors.getAttribute('aria-pressed');
  const open=async()=>{await colors.hover();await diamond.click();};
  assert.equal(await diamond.isVisible(),false);
  for (const state of ["true","false","true"]) {
    await colors.click();
    await page.locator('#romb-one-levels[aria-pressed="'+state+'"]').waitFor();
    assert.equal(await pressed(),state);
    assert.equal(page.context().pages().length,1);
    assert.equal(await diamond.getAttribute("aria-expanded"),"false");
  }
  if (fallback) await page.evaluate(()=>window.open=()=>null);
  const target=fallback ? (await open(),page) : (await Promise.all([page.waitForEvent("popup"),open()]))[0];
  const table=target.locator("#romb-level-table"), quantity=table.locator(".level-range input");
  assert.equal(await table.locator(".level-zeros [data-zero-palette]").count(),8);
  assert.equal(await table.locator(".level-palettes [data-palette]").count(),6);
  assert.ok(await table.locator(".level-groups button").evaluateAll(buttons=>
    buttons.every(b=>b.offsetWidth===120 && b.offsetHeight===24 && b.scrollWidth<=b.clientWidth)));
  const at=async n=>{
    await table.locator(".level-head").getByText(kind+" "+n,{exact:true}).waitFor({timeout:6000});
    await settle();
    assert.deepEqual(await table.locator("thead th[colspan]").allTextContents(),[String(n)]);
  };
  async function download(count){
    await quantity.fill(count);
    const [file]=await Promise.all([target.waitForEvent("download"),table.locator(".level-range button[type=submit]").click()]);
    const data=fs.readFileSync(await file.path(),"utf8").trim().split(/\r?\n/);
    assert.equal(data.shift(),kind+";Уровень;0;1");
    return data;
  }
  await at(last);
  const all=await download("");
  const number=row=>Number(row.split(";")[0]);
  assert.deepEqual([...new Set(all.map(number))],Array.from({length:last+1},(_,i)=>last-i));
  assert.deepEqual(await download("3"),all.filter(row=>number(row)>last-3));
  await at(last);
  const five=table.locator('.level-five');
  await five.click();
  await target.waitForFunction(()=>!document.querySelector('#romb-level-table tbody').innerText.includes('…'));
  await settle();
  assert.deepEqual(await table.locator('thead th[colspan]').allTextContents(),Array.from({length:5},(_,i)=>String(last-i)));
  const paired=await table.locator("tbody tr").evaluateAll(rows=>rows.map(row=>[0,4,5,6,7,8,9,10,11,12,13].map(i=>Number(row.cells[i].textContent)||0)));
  for(let i=0;i<5;i++) {
    const recorded=paired.filter(r=>r[1+2*i] || r[2+2*i]).map(r=>[last-i,r[0],r[1+2*i],r[2+2*i]].join(';'));
    assert.deepEqual(recorded,all.filter(row=>number(row)===last-i));
  }
  const shown=async()=>{
    await settle();
    return page.locator('#romb-field').evaluate(c=>{
      const data=c.getContext("2d").getImageData(0,0,c.width,c.height).data;
      return new Uint32Array(data.buffer).reduce((s,v)=>s+Number(!!(v>>>24)),0);
    });
  };
  const filter=table.locator('.level-filter'), on=table.locator('.level-on');
  const visible=await shown();
  assert.ok(visible>0);
  const zeroPalette=key=>table.locator('[data-zero-palette='+key+']');
  const zeros=table.locator('.level-zero'),ones=table.locator('.level-one');
  const brightness=table.locator('.level-brightness input');
  const swatches=list=>list.evaluateAll(es=>es.map(e=>e.value));
  async function checkPixels() {
    await settle();
    const expected=await table.locator('tbody tr').evaluateAll(rows=>{
      const counts={};
      for (const row of rows) {
        if (!row.querySelector('.level-on').checked) continue;
        row.querySelectorAll('input[type=color]').forEach((e,i)=>{
          const n=Number(row.cells[4+i].textContent)||0;
          if (n) counts[e.value]=(counts[e.value]||0)+n;
        });
      }
      return counts;
    });
    const actual=await page.locator('#romb-field').evaluate(c=>{
      const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      const counts={};
      for(let k=0;k<data.length;k+=4) if(data[k+3]) {
        const key='#'+((1<<24)+data[k]*65536+data[k+1]*256+data[k+2]).toString(16).slice(1);
        counts[key]=(counts[key]||0)+1;
      }
      return counts;
    });
    assert.deepEqual(actual,expected);
  }
  const initial=await swatches(ones);
  const masks=table.locator('.level-visibility');
  for (const n of [119,79,1,-1]) {
    const button=masks.locator('[data-hide-through="'+n+'"]');
    await button.click();
    assert.equal(await button.getAttribute('aria-pressed'),'true');
    assert.deepEqual(await on.evaluateAll(items=>items.map(e=>e.checked)),paired.map(r=>r[0]>n));
    assert.deepEqual(await swatches(ones),initial);
    await checkPixels();
    if (n===1) {
      await on.first().check();
      assert.equal(await masks.locator('[aria-pressed=true]').count(),0);
    }
  }
  const highlight=key=>table.locator('[data-age='+key+']');
  for(const rule of ['flip','incoming']) {
    await table.locator('[data-rule='+rule+']').click();
    await highlight('ageOnly').click();
    const fresh=await shown();
    await highlight('old').click();
    assert.equal(await shown(),visible);
    await highlight('fresh').click();
    assert.equal(await shown(),visible-fresh);
    await highlight('old').click();
    assert.equal(await shown(),visible);
    assert.ok(await highlight('ageOnly').isDisabled());
    const alpha=table.locator('.level-steady input'), only=table.locator('.level-steady button');
    await alpha.evaluate(e=>{e.value=40;e.dispatchEvent(new Event('input',{bubbles:true}));});
    await settle();
    const faint=await page.locator('#romb-field').evaluate(c=>{
      const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      return new Uint32Array(data.buffer).reduce((n,v)=>n+Number((v>>>24)===102),0);
    });
    assert.equal(faint,visible-fresh);
    await only.click();
    assert.equal(await shown(),fresh);
    assert.equal(await alpha.inputValue(),'0');
    const zero=table.locator('[data-fresh=freshZero] select'),one=table.locator('[data-fresh=freshOne] select');
    await zero.selectOption('ice');
    await one.selectOption('fire');
    assert.equal(await highlight('fresh').getAttribute('aria-pressed'),'true');
    assert.equal(await shown(),fresh);
    const colors=await page.locator('#romb-field').evaluate(c=>{
      const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      const visible=new Set();
      for(let k=0;k<data.length;k+=4) if(data[k+3]) visible.add(data[k]*65536+data[k+1]*256+data[k+2]);
      return [...visible];
    });
    const ice=[0x7ffbff,0x3dadf5,0x8276fb,0xb7dafa,0x43cfbc,0x4678dc];
    const fire=[0xfff29b,0xffc04b,0xff8333,0xec4641,0xb72466,0xff9383];
    assert.ok(colors.every(color=>ice.includes(color)||fire.includes(color)));
    if (!wave && rule==='flip') {
      assert.ok(colors.some(color=>ice.includes(color)) && colors.some(color=>fire.includes(color)));
      assert.deepEqual(await download('1'),all.filter(row=>number(row)===last));
    }
    assert.deepEqual(await swatches(ones),initial);
    const oldZero=table.locator('[data-old=oldZero] select'),oldOne=table.locator('[data-old=oldOne] select');
    const field=page.locator('#romb-field');
    const snapshot=()=>field.evaluateHandle(c=>new Uint32Array(c.getContext('2d').getImageData(0,0,c.width,c.height).data.buffer));
    const changed=await snapshot();
    await oldZero.selectOption('gray');
    await oldOne.selectOption('rainbow');
    assert.equal(await highlight('old').getAttribute('aria-pressed'),'true');
    assert.equal(await shown(),fresh);
    assert.equal(await zero.inputValue(),'ice');
    assert.equal(await one.inputValue(),'fire');
    await only.click();
    assert.equal(await alpha.inputValue(),'40');
    await alpha.evaluate(e=>{e.value=100;e.dispatchEvent(new Event('input',{bubbles:true}));});
    assert.equal(await shown(),visible);
    const combined=await snapshot();
    await highlight('old').click();
    await highlight('fresh').click();
    // Compare each old cell to the ordinary palettes, keeping changed pixels intact.
    await zeroPalette('gray').click();
    await table.locator('[data-palette=rainbow]').click();
    await settle();
    assert.equal(await field.evaluate((c,{combined,changed})=>{
      const base=new Uint32Array(c.getContext('2d').getImageData(0,0,c.width,c.height).data.buffer);
      return base.findIndex((pixel,i)=>combined[i] !== (changed[i] || pixel));
    },{combined,changed}),-1);
    await combined.dispose();
    await changed.dispose();
    await zeroPalette('solid').click();
    await table.locator('[data-palette=classic]').click();
    await checkPixels();
  }
  await table.locator('.level-zero-color').fill('#125678');
  assert.ok((await swatches(zeros)).every(c=>c==='#125678'));
  await checkPixels();
  for(const key of ['bw','gray','rainbow']) {
    await zeroPalette(key).click();
    assert.deepEqual(await swatches(ones),initial);
    const colors=await swatches(zeros);
    if(key==='bw')assert.deepEqual(new Set(colors),new Set(['#000000','#ffffff']));
    if(key==='gray')assert.ok(colors.every(c=>c.slice(1,3)===c.slice(3,5)&&c.slice(3,5)===c.slice(5)));
    await checkPixels();
  }
  await zeros.nth(2).fill('#aabbcc');
  await checkPixels();
  await zeroPalette('linked').click();
  await table.locator('[data-palette=ice]').click();
  await ones.nth(2).fill('#ffcc66');
  assert.equal(await zeros.nth(2).inputValue(),'#806633');
  await checkPixels();
  await brightness.evaluate(el=>{el.value=25;el.dispatchEvent(new Event('input',{bubbles:true}));});
  assert.equal(await zeros.nth(2).inputValue(),'#40331a');
  await checkPixels();
  await filter.locator('button').first().click();
  assert.equal(await shown(),0);
  await on.nth(1).check();
  assert.equal(await shown(),paired[1][1]+paired[1][2]);
  await filter.locator('button').last().click();
  assert.equal(await shown(),visible);
  await filter.locator("input").first().fill('1');
  await filter.locator("input").last().fill('3');
  await filter.locator('button').first().click();
  assert.deepEqual(await on.evaluateAll(list=>list.slice(0,5).map(e=>e.checked)),[true,false,false,false,true]);
  await on.nth(2).check();
  const saved=()=>page.evaluate(()=>JSON.parse(localStorage['zerk.romb2.ink.v1']));
  assert.deepEqual((await saved()).hiddenLevels,[[1,1],[3,3]]);
  const swatch=ones.nth(2);
  await swatch.fill('#ffc033');
  await on.nth(2).uncheck();await on.nth(2).check();
  assert.equal(await swatch.inputValue(),'#ffc033');
  target.once("dialog",d=>d.accept('Проба'));
  await table.locator('.level-save').click();
  await table.locator('[data-tint=old]').fill('#132435');
  assert.deepEqual(await swatches(table.locator('[data-old] input')),['#132435','#132435']);
  assert.deepEqual(await swatches(table.locator('[data-old] select')),['solid','solid']);
  assert.deepEqual(await swatches(table.locator('[data-fresh] select')),['ice','fire']);
  await table.locator('[data-fresh=freshZero] input').fill('#123abc');
  assert.equal(await table.locator('[data-fresh=freshZero] select').inputValue(),'solid');
  await table.locator('.level-steady button').click();
  await zeroPalette('solid').click();
  await table.locator('[data-palette=fire]').click();
  await filter.locator('button').last().click();
  await table.locator('.level-auto').click();
  await table.locator('.level-saved button').first().click();
  assert.deepEqual((await saved()).hiddenLevels,[[1,1],[3,3]]);
  assert.equal((await saved()).levelPalette,'ice');
  assert.equal((await saved()).zeroPalette,'linked');
  assert.equal((await saved()).zeroBrightness,25);
  assert.equal((await saved()).freshZeroPalette,'ice');
  assert.equal((await saved()).freshOnePalette,'fire');
  assert.equal((await saved()).oldZeroPalette,'gray');
  assert.equal((await saved()).oldOnePalette,'rainbow');
  assert.equal((await saved()).steadyOpacity,100);
  await checkPixels();
  assert.equal(await swatch.inputValue(),'#ffc033');
  assert.deepEqual(await download(''),all);
  await table.locator('.level-auto').click();
  await five.click();await at(last);
  for(let n=last;n>=0;n--){
    if(n!==last) {
      await page.locator("#romb-frame-slider").evaluate((el,n)=>{
        el.value=n;
        el.dispatchEvent(new Event("input",{bubbles:true}));
      },n);
      await at(n);
    }
    const values=await table.locator("tbody tr").evaluateAll(rows=>rows.map(row=>[0,4,5].map(i=>Number(row.cells[i].textContent)||0)));
    const expected=values.length ? values.map(v=>[n,...v].join(";")) : [n+";;0;0"];
    assert.deepEqual(all.filter(row=>number(row)===n),expected);
  }
  await quantity.fill("2");
  assert.equal(await quantity.evaluate(el=>el.checkValidity()),false);
  assert.deepEqual(await download(""),all.filter(row=>!number(row)));
  assert.equal(await diamond.getAttribute('aria-expanded'),'true');
  await diamond.click();
  await diamond.waitFor({state:"hidden"});
  assert.equal(await pressed(),"true");
  await colors.click();
  await page.locator('#romb-one-levels[aria-pressed="false"]').waitFor();
  assert.equal(await pressed(),"false");
  if (fallback) {
    // Opening from the diamond with colouring off must not trigger outside-click dismissal.
    await open();
    await table.waitFor();
    assert.equal(await pressed(),"true");
    await diamond.click();
    await table.waitFor({state:"hidden"});
  }
  assert.deepEqual(errors,[]);
  console.log("OK",kind,last,"→ 0, 5 columns, palettes, visibility, CSV, last 3, zero, bounds",fallback?"inline":"popup");
},{scene});
