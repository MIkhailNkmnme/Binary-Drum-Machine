// Run with playwright-core. Pass the published origin for a live check.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
const root=process.argv[2] || require('node:url').pathToFileURL(process.cwd()+'/').href;
(async()=>{
 const browser=await chromium.launch({headless:true,args:root.startsWith('file:')?['--allow-file-access-from-files']:[]});
 try {
  const page=await browser.newPage({viewport:{width:1500,height:920}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(new URL('issledovanie/romb-down-256/phase-split/index.html#experiment',root).href,{waitUntil:'domcontentloaded'});
  const q=id=>page.locator('#'+id);
  await page.locator('#steps tr').first().waitFor();
  assert.match(await q('trace').innerText(),/№10 .*III · II$/);
  for(const width of [1500,390]) {
    await page.setViewportSize({width,height:920});
    for(let k=0;k<=3;k++) {
      await q('stages').locator('button').nth(k).click();
      const stats=await page.evaluate(k=>{
        const grid=document.querySelector('#cells'),tiles=grid.querySelectorAll('.tile'),box=grid.getBoundingClientRect();
        if(k>=2) {
          const families=grid.querySelectorAll('.family');
          if(families.length!==4)throw Error('Expected 4 parents');
          for(const node of grid.querySelectorAll('.cluster,.leaves')){
            const parent=[...node.children].find(el=>el.classList.contains('tile'));
            if(node.classList.contains('cluster')){
              const p=parent.getBoundingClientRect();
              const parts=[...node.querySelectorAll('.child')];
              if(parts.length!==4)throw Error('Expected four subphases');
              parts.forEach((part,j)=>{
                const b=part.getBoundingClientRect();
                if(j<2?b.bottom>p.top:b.top<p.bottom)throw Error('Wrong row');
                if(j%2?b.left<p.right:b.right>p.left)throw Error('Wrong column');
              });
            }
            const ids=el=>[...el.querySelectorAll('button')].map(b=>+b.textContent).sort((a,b)=>a-b);
            const children=[...node.children].filter(el=>el!==parent).flatMap(el=>ids(el.classList.contains('tile')?el:el.querySelector('.tile'))).sort((a,b)=>a-b);
            assertSame(ids(parent),children);
          }
          function assertSame(a,b){if(a.join()!=b.join())throw Error('Child belongs to different parent');}
        }
        const hits=new Array(64).fill(0),occupied=new Set();
        for(const tile of tiles){
          const level=Number(tile.dataset.level),n=8>>level,stride=1<<level;
          const a=Number(tile.firstChild.textContent);
          if(a%8>=stride || (a>>3)>=stride || tile.children.length!==n*n)throw Error('Phase size');
          const r=tile.getBoundingClientRect();
          if(r.left<box.left-1||r.top<box.top-1||r.right>box.right+1||r.bottom>box.bottom+1)throw Error('Out of bounds');
          const tag=level+'/'+a;if(occupied.has(tag))throw Error('Duplicate');occupied.add(tag);
          Array.from(tile.children).forEach((b,i)=>{
            const id=Number(b.textContent);
            if(id!==a+stride*(i%n+8*Math.floor(i/n))) throw Error('Wrong phase');
            hits[id]++;
          });
        }
        for(const id of [0,10,28,63]){
          grid.querySelector('[data-id="'+id+'"]').click();
          if(grid.querySelectorAll('.chosen[data-id="'+id+'"]').length!==k+1)throw Error('Selection');
        }
        return [hits.every(n=>n===k+1),tiles.length,document.documentElement.scrollWidth<=innerWidth];
      },k);
      assert.deepEqual(stats,[true,[1,5,21,85][k],true]);
    }
    await q('inside').click();
    assert.equal(await q('cells').locator('button').count(),64);
    await q('around').click();
    assert.equal(await q('cells').locator('.chosen').count(),4);
    console.log(width,'4, 16, 64 OK');
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
