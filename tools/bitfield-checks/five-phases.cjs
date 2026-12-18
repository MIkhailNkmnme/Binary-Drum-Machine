// node tools/bitfield-checks/five-phases.cjs --capture
// node tools/bitfield-checks/five-phases.cjs https://1001100.online/
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const root='issledovanie/romb-down-256/five-phases/';
const {original,tiles,cells,groups,split,join}=require(path.resolve(root,'model.js'));
const key=st=>st.parts.map(p=>p.join('')).join(' ');
assert.equal(key(split(original)),'0010 0001 0010 1110 0100');
const flip=original.slice();flip[4]^=1;
console.log('E changed',key(split(flip)));
assert.deepEqual(groups.map(g=>g.map(i=>i+1)),[[6,8,14,16],[5,7,13,15],[2,4,10,12],[1,3,9,11]]);
const patterns=new Map(),withV=new Set(),fine=new Set();
let same=0;
for(let k=0;k<8192;k++){
 const bits=cells.map((c,i)=>(k>>i)&1),st=split(bits);
 assert.deepEqual(join(st.parts),bits);
 const equal=st.parts[0].join('')===st.parts[2].join('');
 assert.equal(equal,bits[1]===bits[6]&&bits[11]===0);same+=Number(equal);
 for(const t of tiles)assert.equal(st.large[t.i],t.corners.reduce((s,i)=>s^(i<0?0:bits[i]),0));
 const id=st.parts.slice(0,4).flat().join('');
 patterns.set(id,(patterns.get(id)||0)+1);
 withV.add(key(st));fine.add(st.small.join(''));
}
assert.equal(same,2048);
assert.equal(patterns.size,512);
assert([...patterns.values()].every(v=>v===16));
assert.equal(withV.size,8192);assert.equal(fine.size,8192);
console.log('8192 exact reconstructions, 512 x 16, all corner formulas checked');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--allow-file-access-from-files']});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:960},ignoreHTTPSErrors:true});
  const opt=process.argv[2]||'',live=opt.startsWith('https:');
  const base=live?new URL(root,opt).href:require('node:url').pathToFileURL(path.resolve(root,'index.html')).href;
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(8000);
  await page.goto(base);
  if(errors.length)throw Error(errors[0]);
  const q=id=>page.locator('#'+id);
  if(opt==='--capture'){
    const data=await page.evaluate(()=>phaseArt.map(fivePhases.split(fivePhases.original)));
    fs.writeFileSync(root+'map.svg',data+'\n');
    const shot=await browser.newPage({viewport:{width:1260,height:824},deviceScaleFactor:2});
    await shot.goto(require('node:url').pathToFileURL(path.resolve(root,'map.svg')).href);
    assert.equal(await shot.locator('parsererror').count(),0);
    await shot.screenshot({path:root+'map.png'});
    await shot.screenshot({path:root+'preview.png',scale:'css'});
    await shot.close();await page.reload();
  }
  assert(await page.evaluate(async()=>{
    for(const im of document.images){im.loading='eager';await im.decode()}
    return [...document.images].every(im=>im.naturalWidth>0)
  }));
  const values=()=>page.locator('#outputs figure').evaluateAll(figs=>figs.map(f=>[...f.querySelectorAll('[data-pick]')].map(t=>t.lastElementChild.textContent).join('')).join(' '));
  assert.equal(await values(),key(split(original)));
  const check=async()=>{
    assert.match(await q('verification').innerText(),/Расхождений 0/);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  };
  await check();
  await q('flip').click();
  assert.equal(await values(),'0010 0001 0010 1110 0110');
  await q('reset').click();
  const variants=new Set();
  for(let i=0;i<16;i++){
    await q('next').click();const v=await values();assert(v.startsWith('0010 0001 0010 1110 '));variants.add(v);await check();
  }
  assert.equal(variants.size,16);
  for(let i=0;i<20;i++){
    const target=page.locator('#outputs g[data-pick]').nth(i);
    await target.click();
    assert.equal(await target.getAttribute('opacity'),'1');
    await check();
  }
  for(let j=0;j<13;j++){
    await q('reset').click();
    await page.locator('#labMaps [data-pick="s'+j+'"]').press('Enter');
    await q('flip').click();
    const v=original.slice();v[j]^=1;assert.equal(await values(),key(split(v)));await check();
  }
  await q('again').click();await q('compareE').click();
  assert.equal(await values(),key(split(flip)));
  assert.equal(await values(),'0000 0011 0000 1100 0100');
  await q('compareG').click();
  assert.equal(await values(),'1010 0101 0000 1111 0100');
  await page.locator('#levels [data-slot="2"]').first().click();
  assert.equal(await page.locator('#levels [data-slot="2"][aria-pressed=true]').count(),5);
  await q('again').click();await q('verify').click();
  await page.waitForFunction(()=>document.querySelector('#report').textContent.includes('Расхождений 0'));
  console.log(await q('report').innerText());
  await page.setViewportSize({width:375,height:812});
  await check();await page.locator('#outputs [data-pick="t9"]').click();await check();
  assert.match(await q('route').innerText(),/№10/);
  assert.deepEqual(errors,[]);console.log('OK',base);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
