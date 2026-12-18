// Run from repository root with playwright-core and CHROME_PATH.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const dir=path.resolve(__dirname,'../../issledovanie/animatrix-192');
const original=fs.readFileSync(path.join(dir,'scene.txt'),'utf8').trim();
const scene=JSON.parse(Buffer.from(original.split('#romb=')[1],'base64url'));
// The saved camera leaves the last 97 rows outside the canvas at this viewport.
// Change only the camera for capture and verify the result against the actual block.
scene.cameras[0].y=521;
scene.scrollTop=0;
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    const page=await browser.newPage({viewport:{width:1280,height:800},deviceScaleFactor:1});
    await page.addInitScript(()=>{let a; Object.defineProperty(window,'MayatnikRhombAnimatrix',{configurable:true,get:()=>a,set(api){a={...api,mount(...args){return window.anim=api.mount(...args)}}}});});
    const file=require('node:url').pathToFileURL(path.resolve(dir,'../../mayatnik/romb-2.html'));
    file.hash='romb='+Buffer.from(JSON.stringify(scene)).toString('base64url');
    await page.goto(file.href);
    await page.waitForFunction(()=>window.anim?.pass===192 && document.querySelector('#romb-field').height===1022,null,{timeout:90000});
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    const result=await page.evaluate(()=>{
      const {W,H,val}=anim.blocks[0].source;
      if(W!==1023||H!==511||val.some(v=>v!==1&&v!==-1))throw Error('Unexpected frame or palette');
      const field=document.querySelector('#romb-field'), ctx=field.getContext('2d');
      const pixels=ctx.getImageData(129,0,W,2*H);
      const out=document.createElement('canvas');out.width=W;out.height=H*2;
      let total=0;
      for(let x=0;x<W;x++){
        let first=H;
        for(let y=0;y<2*H;y++){
          const i=y*W+x;
          if(y<H && val[i]===1 && first===H)first=y;
          const r=y<H?y:y-H+first;
          const on=r<H&&val[r*W+x]===1;
          const p=i*4,d=pixels.data;
          if(on!==(d[p+3]===255)||on&&(d[p]!==225||d[p+1]!==242||d[p+2]!==236))throw Error('Pixel mismatch '+x+','+y);
          if(on)total++;
        }
      }
      out.getContext('2d').putImageData(pixels,0,0);
      return {total,png:out.toDataURL().split(',')[1]};
    });
    assert.equal(result.total,313456);
    fs.writeFileSync(path.join(dir,'field.png'),Buffer.from(result.png,'base64'));
    console.log('OK: 1023 x 1022, 313456 ones, all pixels match original and downward unfolding');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
