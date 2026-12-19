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
    await settle();
    assert.equal(await pressed(),state);
    assert.equal(page.context().pages().length,1);
    assert.equal(await diamond.getAttribute("aria-expanded"),"false");
  }
  if (fallback) await page.evaluate(()=>window.open=()=>null);
  const target=fallback ? (await open(),page) : (await Promise.all([page.waitForEvent("popup"),open()]))[0];
  const table=target.locator("#romb-level-table"), quantity=table.locator(".level-range input");
  const at=async n=>{
    await table.locator(".level-head").getByText(kind+" "+n,{exact:true}).waitFor({timeout:6000});
    await settle();
    assert.deepEqual(await table.locator("thead th[colspan]").allTextContents(),[String(n)]);
  };
  async function download(count){
    await quantity.fill(count);
    const [file]=await Promise.all([target.waitForEvent("download"),table.locator(".level-range button").click()]);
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
  await table.locator('[data-palette=ice]').click();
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
  const swatch=table.locator('input[type=color]').nth(2);
  await swatch.fill('#ffc033');
  await on.nth(2).uncheck();await on.nth(2).check();
  assert.equal(await swatch.inputValue(),'#ffc033');
  target.once("dialog",d=>d.accept('Проба'));
  await table.locator('.level-palettes button').last().click();
  await table.locator('[data-palette=fire]').click();
  await filter.locator('button').last().click();
  await table.locator('.level-auto').click();
  await table.locator('.level-saved button').first().click();
  assert.deepEqual((await saved()).hiddenLevels,[[1,1],[3,3]]);
  assert.equal((await saved()).levelPalette,'ice');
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
  assert.equal(await pressed(),"false");
  assert.deepEqual(errors,[]);
  console.log("OK",kind,last,"→ 0, 5 columns, palettes, visibility, CSV, last 3, zero, bounds",fallback?"inline":"popup");
},{scene});
