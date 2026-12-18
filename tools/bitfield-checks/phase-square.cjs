// node tools/bitfield-checks/phase-square.cjs [https://1001100.online/]
// Compare browser output to the two full-size prints and check navigation.
const {chromium}=require('playwright-core'),assert=require('node:assert/strict'),fs=require('node:fs');
const root=process.argv[2] || require('node:url').pathToFileURL(process.cwd()+'/').href;
(async()=>{
 const browser=await chromium.launch({headless:true,args:root.startsWith('file:')?['--allow-file-access-from-files']:[]});
 try{
 const page=await browser.newPage({viewport:{width:1500,height:920}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(20000);
 const q=s=>page.locator('#'+s), click=s=>q(s).click();
 const open=async f=>{
   await page.goto(new URL(f,root).href,{waitUntil:'domcontentloaded'});
   await q('foldMap').waitFor();
 };
 const url='issledovanie/romb-down-256/n512/index.html?assembly=fold-square&shot=6&cut=8&flips=9&swap=1&phases=1&levels=4&repeat=';
 await open(url+'16');
 assert.equal(await q('wing16').getAttribute('aria-pressed'),'true');
 for(const count of [4,16]) {
  await click('wing'+count);
  const ref=fs.readFileSync('tools/youtube/phase-square-512-2026-12-18/full-'+count+'.png').toString('base64');
  const result=await page.evaluate(async ref=>{
    const img=new Image();img.src='data:image/png;base64,'+ref;await img.decode();
    const raw=document.createElement('canvas');raw.width=img.width;raw.height=img.height;
    const ctx=raw.getContext('2d');ctx.drawImage(img,0,0);
    const a=new Uint32Array(ctx.getImageData(0,0,img.width,img.height).data.buffer);
    const b=new Uint32Array($('foldMap').getContext('2d').getImageData(0,0,img.width,img.height).data.buffer);
    let diff=0,first=null;
    for(let i=0;i<a.length;i++) if(a[i]!==b[i]){diff++;first??=[i,a[i].toString(16),b[i].toString(16)];}
    return {diff,first,total:a.length};
  },ref);
  console.log(count,result);assert.equal(result.diff,0);
}
 for(const small of [false,true]) {
   if(small)await open(url.replace('n512/','')+'4');
   const width=small?1920:3840;
   const picture=q('foldMap');
   assert.equal(await picture.evaluate(c=>c.width),width);
   const d=page.waitForEvent('download');await click('wingSave');
   const file=await d;
   assert.equal(await file.failure(),null);
   const png=fs.readFileSync(await file.path());
   assert.equal(png.readUInt32BE(16),width);assert.equal(png.readUInt32BE(20),width*9/16);
   const b=await picture.boundingBox(),x=b.x+b.width*.12,y=b.y+b.height*.29;
   await page.mouse.move(x,y);
   assert.match(await q('ringDetail').innerText(),/Весь квадрат/);
   await click('twoLines');
   assert(await page.locator('svg.ring-grid').isVisible());
   await click('twoLines');
   await q('wingPalette').selectOption('original');
   await page.mouse.move(x,y);
   for(let i=0;i<15;i++)await page.mouse.wheel(0,-100);
   await page.waitForFunction(()=>!document.querySelector('.fold-digits').hidden);
   await page.waitForTimeout(120);
   const zoom=await picture.boundingBox();
   await page.mouse.dblclick(x,y);
   await page.waitForFunction(()=>!$('twoShot').textContent.startsWith('Снимок 6 ·'));
   await click(small?'wing16':'wing4');
   await click('twoPlay');
   assert.match(await q('twoPlay').innerText(),/Плей/);
   assert.equal((await picture.boundingBox()).width,zoom.width);
   await click('foldHome');
   await click('foldSquare');
   assert.equal(await picture.evaluate(c=>c.width),small?827:1659);
   await click('foldFlip0');
   await click('foldRepeat');
   assert.equal(await picture.evaluate(c=>c.width),width);
   const mismatch=await page.evaluate(()=>{
     const s=original.naturalWidth;
     const c=$('foldMap'),ctx=c.getContext('2d');
     const a=new Uint32Array(ctx.getImageData(0,0,c.width,c.height).data.buffer);
     const step=$('wing4').getAttribute('aria-pressed')==='true'?2:4;
     const e=phaseSquare(s,4,step);
     const seen=new Uint8Array(e.core.w*e.core.h);
     let bad=0;
     for(const tile of e.wings) for(let j=0;j<tile.h;j++) for(let i=0;i<tile.w;i++){
       const x=tile.a+i*step,y=tile.b+j*step;
       if(a[(tile.y+j)*e.w+tile.x+i]!==a[(e.y0+y)*e.w+e.x0+x])bad++;
       seen[y*e.core.w+x]++;
     }
     return {bad,once:seen.every(k=>k===1)};
   });
   console.log(width,mismatch);assert.deepEqual(mismatch,{bad:0,once:true});
 }
 for(const small of [false,true]) {
   const wide=small?2592:5184, picture=q('foldMap');
   await open((small?url.replace('n512/',''):url)+'both');
   assert.equal(await q('wingBoth').getAttribute('aria-pressed'),'true');
   const test=async mono=>page.evaluate(mono=>{
     const e=phaseSquare(original.naturalWidth,4,'both');
     const c=$('foldMap'),ctx=c.getContext('2d');
     const data=new Uint32Array(ctx.getImageData(0,0,c.width,c.height).data.buffer);
     const seen=new Uint8Array(e.core.w*e.core.h);
     const ink=new Set();
     if(e.w!==c.width || e.h!==c.height)throw Error('Wrong canvas size');
     for(const t of e.wings) {
       if(t.step===4) {
         const parent=e.wings.find(p=>p.path===t.path.split('·')[0]);
         if(!(t.x<parent.x?t.x+t.w<parent.x:parent.x+parent.w<t.x) ||
            t.y+t.h/2<parent.y || t.y+t.h/2>parent.y+parent.h) throw Error('Misplaced child');
       }
       for(let j=0;j<t.h;j++)for(let i=0;i<t.w;i++){
         const x=t.a+i*t.step,y=t.b+j*t.step;
         const p=data[(t.y+j)*e.w+t.x+i];
         if(p!==data[(e.y0+y)*e.w+e.x0+x])throw Error('Incorrect sample');
         if(mono)ink.add(p);
         seen[y*e.core.w+x]+=t.step;
       }
     }
     if(!seen.every(v=>v===6))throw Error('Missed cell');
     return [e.w,e.h,e.wings.length,...Array.from(ink).sort()];
   },mono);
   assert.deepEqual(await test(false),[wide,wide/3,20]);
   await click('wingMono');
   assert.deepEqual(await test(true),[wide,wide/3,20,0xff000000,0xffffffff]);
   const download=page.waitForEvent('download');await click('wingSave');
   const file=await download;assert.match(file.suggestedFilename(),/4-16-bw/);
   const png=fs.readFileSync(await file.path());
   assert.equal(png.readUInt32BE(16),wide);assert.equal(png.readUInt32BE(20),wide/3);
   await click('phaseMap');assert(!await q('wingMono').isVisible());
   await click('phaseMap');assert.equal(await q('wingMono').getAttribute('aria-pressed'),'true');
   await click('wingMono');assert(await q('wingPalette').isEnabled());
   await click('wing4');assert.equal(await picture.evaluate(c=>c.width),small?1920:3840);
   await click('wingBoth');assert.equal(await picture.evaluate(c=>c.width),wide);
   console.log(wide,'4 + 16, monochrome, map and PNG OK');
 }
 assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
