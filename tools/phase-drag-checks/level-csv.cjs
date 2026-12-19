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
  const open=()=>page.locator("#romb-one-levels").click();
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
  for(let n=last;n>=0;n--){
    if(n!==last) {
      await page.locator("#romb-frame-slider").evaluate((el,n)=>{
        el.value=n;
        el.dispatchEvent(new Event("input",{bubbles:true}));
      },n);
      await at(n);
    }
    const values=await table.locator("tbody tr").evaluateAll(rows=>rows.map(row=>[0,3,4].map(i=>Number(row.cells[i].textContent)||0)));
    const expected=values.length ? values.map(v=>[n,...v].join(";")) : [n+";;0;0"];
    assert.deepEqual(all.filter(row=>number(row)===n),expected);
  }
  await quantity.fill("2");
  assert.equal(await quantity.evaluate(el=>el.checkValidity()),false);
  assert.deepEqual(await download(""),all.filter(row=>!number(row)));
  assert.deepEqual(errors,[]);
  console.log("OK",kind,last,"→ 0, all rows, last 3, zero, bounds",fallback?"inline":"popup");
},{scene});
