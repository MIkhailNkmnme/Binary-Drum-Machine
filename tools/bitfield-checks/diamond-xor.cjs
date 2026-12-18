// node tools/bitfield-checks/diamond-xor.cjs [--capture | https://1001100.online/]
const assert=require('node:assert/strict'), path=require('node:path');
const {chromium}=require('playwright-core');
const root='issledovanie/romb-down-256/diamond-xor/';
const {grid,read,empty:E,recover}=require(path.resolve(root,'grid.js'));
function test(rows) {
  const mask=rows.map(row=>row.map(v=>v!==E));
  const edges=grid(rows), n=rows.length;
  const at=(x,y)=>rows[y]?.[x]??E;
  const ids=new Set();
  for(const e of edges){
    const id=e.x+','+e.y;
    assert(!ids.has(id));ids.add(id);
    const a=at(Math.floor(e.x/2),Math.floor(e.y/2)),b=at(Math.ceil(e.x/2),Math.ceil(e.y/2));
    assert.equal(e.a,a);assert.equal(e.b,b);
    const one=(a===1)!==(b===1);
    assert.equal(e.keep,one?1:(a===E&&b===E?E:0));
    assert.equal(e.drop,one?1:(a===E||b===E?E:0));
    assert.equal(e.keep!==e.drop,(a===E&&b===0)||(a===0&&b===E));
  }
  assert.equal(ids.size,2*n*(n+1));
  for(const mode of ['keep','drop'])assert.deepEqual(recover(edges,mask,mode),rows);
  return edges;
}
function enumerate(template,values){
  const count=values.length**template.flat().filter(v=>v!==E).length;
  let same=0;
  for(let seq=0;seq<count;seq++){
    let k=seq;
    const rows=template.map(row=>row.map(v=>{
      if(v===E)return E;
      const result=values[k%values.length];k=Math.floor(k/values.length);return result;
    }));
    const edges=test(rows);
    if(edges.every(e=>e.keep===e.drop))same++;
  }
  console.log('Cases',count,'same output',same);
  return same;
}
assert.equal(enumerate(read('diamond'),[0,1]),32);
enumerate(Array.from({length:3},()=>[0,0,0]),[0,1,E]);
for(const key of ['five','diamond','square'])test(read(key));
function ambiguous(mode,neighbor){
  const board=[[E,neighbor,E],[neighbor,0,neighbor],[E,neighbor,E]];
  const before=test(board).map(e=>e[mode]);
  board[1][1]=E;
  assert.deepEqual(before,test(board).map(e=>e[mode]));
}
ambiguous('keep',0);ambiguous('drop',E);
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--allow-file-access-from-files']});
 try{
  const page=await browser.newPage({viewport:{width:1210,height:900},ignoreHTTPSErrors:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const url=process.argv[2]?.startsWith('https:')?new URL(root,process.argv[2]).href:require('node:url').pathToFileURL(path.resolve(root,'index.html')).href;
  page.setDefaultTimeout(9000);
  await page.goto(url);
  const q=id=>page.locator('#'+id);
  const check=async()=>{
    assert.match(await q('check').innerText(),/Расхождений 0/);
    const contours=await page.evaluate(()=>{
      const expected=grid(rows).filter(e=>(e.a===empty)!==(e.b===empty)).length;
      const tris=[...document.querySelectorAll('#source polygon')];
      const fill=document.getElementById('fillExtras').getAttribute('aria-pressed')==='true'?'rgb(243, 170, 78)':'none';
      return [expected,tris.length,tris.every(t=>getComputedStyle(t).fill===fill&&t.points.length===3),
        document.querySelectorAll('#source rect[fill="none"]').length,rows.flat().filter(v=>v===empty).length];
    });
    assert.equal(contours[0],contours[1]);assert(contours[2]);assert.equal(contours[3],contours[4]);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  };
  await check();
  assert.match(await q('diff').innerText(),/11 из 36/);
  assert.equal(await page.locator('#keep g').count(),36);
  assert.equal(await page.locator('#source polygon').count(),20);
  assert.equal(await page.locator('#source .contours text').count(),13);
  assert.equal(await page.locator('#source .vacancy[stroke-dasharray]').count(),16);
  assert.equal(await page.locator('#source .unused[stroke-width="0.7"]').count(),4);
  assert.equal(await page.locator('#source .unused + path[stroke-width="0.5"]').count(),4);
  await q('c0').click();
  assert.equal(await page.locator('#source .unused').count(),3);
  await q('reset').click();
  assert.equal(await page.locator('#source .unused').count(),4);
  assert.equal(await page.locator('#drop g path[stroke-dasharray]').count(),11);
  assert.equal(await q('fillExtras').getAttribute('aria-pressed'),'true');
  await q('fillExtras').click();await check();
  assert.equal(await q('fillExtras').getAttribute('aria-pressed'),'false');
  await q('fillExtras').click();await check();
  if(process.argv[2]==='--capture'){
    await q('compare').screenshot({path:root+'example.png'});
    const style=await page.addStyleTag({content:'html,body,#compare{background:transparent!important;color-scheme:light}#source .contours>path{display:none}#source{width:768px;max-width:none;margin:0;position:fixed;top:0;left:0}body *:not(:has(#source),#source,#source *){visibility:hidden}'});
    await q('source').screenshot({path:root+'filled.png',omitBackground:true});
    await q('fillExtras').evaluate(b=>b.click());
    await q('source').screenshot({path:root+'outline.png',omitBackground:true});
    await q('fillExtras').evaluate(b=>b.click());
    await style.evaluate(t=>t.remove());
  }
  await q('k2').click();assert.match(await q('inspect').innerText(),/А 1/);
  await q('c12').click();await check();
  assert.equal(await page.locator('#source polygon').count(),24);
  await q('c12').press('Enter');await check();
  await q('invert').click();await check();
  await q('reset').click();await check();
  await page.setViewportSize({width:375,height:812});
  for(const key of ['five','square','diamond']){
    await page.locator('[data-key="'+key+'"]').click();await check();
    await q('c0').click();await check();
    await q('reset').click();await check();
  }
  assert.deepEqual(errors,[]);
  console.log(url,'passed');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
