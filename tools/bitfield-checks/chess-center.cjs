// From the repository root with playwright-core and Chromium installed.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const dir=resolve(__dirname,'../../issledovanie/romb-down-256/chess-center');
const url=process.argv[2]||pathToFileURL(dir+'/index.html').href;
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
   const page=await browser.newPage({viewport:{width:1200,height:920}});
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   await page.goto(url);
   await page.waitForFunction(()=>document.querySelector('#tally')?.textContent);
   if(process.env.PREVIEW){
     await page.locator('#comparison').screenshot({path:dir+'/preview.png'});
   }
   const hit=async(x,y)=>page.locator('#board').click({position:{x,y}});
   const state=()=>page.evaluate(()=>[field[r*n+r],field[r],field[partner(r)],$('result').textContent.replace(/\s/g,''),moves.length]);
   await hit(280,40);
   assert.deepEqual(await state(),[0,2,1,'Центр∅·итог1',1]);
   await hit(280,520);
   assert.deepEqual(await state(),[0,2,2,'Центр∅·итог0',2]);
   await page.click('#undo');
   assert.deepEqual(await state(),[0,2,1,'Центр∅·итог1',1]);
   await page.click('#reset');
   await page.selectOption('#pair','both');
   await hit(280,40);
   assert.deepEqual(await state(),[0,2,2,'Центр∅·итог0',1]);
   await hit(280,280);
   assert.deepEqual(await state(),[1,2,2,'Центр1·итог1',2]);
   await page.locator('#board').press('Space');
   assert.deepEqual(await state(),[2,2,2,'Центр0·итог0',3]);
   await page.selectOption('#mode','count');
   await page.selectOption('#action','-1');
   await hit(280,280);
   await hit(280,280);
   await hit(280,280);
   assert.deepEqual(await state(),[0,2,2,'Центр∅·итог0',5]);
   const download=page.waitForEvent('download');
   await page.click('#save');
   assert.equal((await download).suggestedFilename(),'chess-7.png');
   await page.fill('#size','1');await page.press('#size','Enter');await page.press('#size','Tab');
   await hit(280,280);
   assert.equal((await state())[3],'Центр∅·итог∅');
   await page.selectOption('#mode','bit');
   const stats=await page.evaluate(()=>{
     let checked=0;
     for(let size=1;size<=256;size++){
       init(size);
       let ones=0,empty=0;
       for(let y=0;y<n;y++)for(let x=0;x<n;x++){
         const delta=Math.abs(r-y),index=y*n+x;
         const expected=x<delta||x>=n-delta?-1:Number((x-delta)%2===0);
         if(field[index]!==expected||field[index]!==field[partner(index)])throw Error('Граница или пара '+size);
         ones+=Number(expected===1);empty+=Number(expected===0);checked++;
       }
       if(ones!==size*size||empty!==(size-1)**2||field[r*n+r]!==size%2)throw Error('Центр '+size);
     }
     return [checked,$('tally').textContent.replace(/\s/g,'')];
   });
   assert.equal(stats[1],'1×655360×0∅×65025');
   assert(await page.isVisible('#detail'));
   await page.selectOption('#action','0');
   await hit(280,280);
   assert.equal(await page.evaluate(()=>moves.length),0);
   await page.locator('#board').press('ArrowUp');
   assert.equal(await page.evaluate(()=>cursor),255*511+255-511);
   await page.click('[data-size="3"]');
   assert.equal((await state())[3],'Центр1·итог1');
   for(const width of [375,320,768,900,1280]){
     await page.setViewportSize({width,height:860});
     await page.click('[data-size="256"]');
     assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow at '+width);
     if(width===375&&process.env.PREVIEW)await page.locator('.lab').screenshot({path:resolve(dir,'../../../../_scratch/rd256/cc-phone.png')});
   }
   await page.goto(url+'?m=256#experiment');
   assert.equal(await page.inputValue('#size'),'256');
   assert.deepEqual(errors,[]);
   console.log('OK',url,stats);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
