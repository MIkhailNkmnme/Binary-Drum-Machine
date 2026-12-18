// From repository root with playwright-core, Chromium, Python, numpy and Pillow.
// Pass a published page URL for a live check. The full archive is compared locally.
const {chromium}=require('playwright-core');
const {resolve}=require('node:path');
const {pathToFileURL}=require('node:url');
const {execFileSync}=require('node:child_process');
const assert=require('node:assert/strict');
const path=resolve(__dirname,'../../issledovanie/romb-down-256/n512');
const local=!process.argv[2],url=process.argv[2]||pathToFileURL(path+'/index.html').href;
const tests=[0,1,2,510,511,512,3065,3066,3067,65535,65536,68602,131064,131065,131066,131067];
const refs=JSON.parse(execFileSync('python',['-c',`
from PIL import Image
import hashlib,numpy as np,json,sys
im=Image.open('trail.png')
rgb=np.asarray(im.convert('RGB'))
r,c=np.indices((511,511))
inside=abs(r-255)+abs(c-255)<=255
out={}
for t in json.loads(sys.argv[1]):
    a=np.zeros((511,511,4),dtype=np.uint8)
    a[inside,:3]=rgb[(r[inside]+t-511)%131068,c[inside]]
    a[inside,3]=255
    out[t]=hashlib.sha256(a.tobytes()).hexdigest()
print(json.dumps(out))
`,JSON.stringify(tests)],{cwd:path,encoding:'utf8'}));
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--allow-file-access-from-files']});
 try{
   const p=await browser.newPage({viewport:{width:1280,height:900}});
   const errors=[];
   p.on('pageerror',e=>errors.push(e.message));
   await p.goto(url+'?tick=3066#ticks',{waitUntil:'domcontentloaded'});
   await p.waitForSelector('#tickNext:enabled');
   const value=async()=>Number(await p.inputValue('#tickIndex'));
   const bits=async()=>p.textContent('#tickBits');
   const set=async t=>{await p.fill('#tickIndex',String(t));await p.press('#tickIndex','Enter')};
   assert.equal(await bits(),'00000101111111010');
   if(process.env.PREVIEW)await p.locator('#ticks').screenshot({path:resolve(path,'../../../../_scratch/rd256/ticks-512.png')});
   for(const t of tests){
     await set(t);
     assert.equal(await bits(),t.toString(2).padStart(17,'0'));
     const hash=await p.evaluate(async()=>{
       const buf=document.getElementById('tickImage').getContext('2d').getImageData(0,0,511,511).data;
       const digest=await crypto.subtle.digest('SHA-256',buf);
       return Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
     });
     assert.equal(hash,refs[t],'RGBA tick '+t);
   }
   await p.click('#tickNext');assert.equal(await value(),0);
   await p.click('#tickPrev');assert.equal(await value(),131067);
   assert(await p.isDisabled('[data-order="2"]'));
   await p.click('[data-order="2"]',{force:true});assert.equal(await value(),131067);
   await set(131068);assert.equal(await value(),131067);
   await p.click('#tickFirst');
   for(let i=0;i<17;i++){
     await p.click('[data-order="'+i+'"]');assert.equal(await value(),2**i);
     await p.click('[data-order="'+i+'"]');assert.equal(await value(),0);
   }
   await p.click('#tickExample');
   await p.press('#tickExample','ArrowRight');
   assert.equal(await value(),3067);
   await p.click('#tickPlay');await p.waitForFunction(()=>Number(document.getElementById('tickIndex').value)>3067);
   await p.dblclick('#tickImage');assert.equal(await p.getAttribute('#tickPlay','aria-pressed'),'false');
   const download=p.waitForEvent('download');await p.click('#tickSave');assert.match((await download).suggestedFilename(),/^romb-f\d+-[01]{17}\.png$/);
   await p.locator('#rail button').nth(4).click();
   await p.click('#tickFromShot');
   assert.equal(await value(),2555);
   assert.equal(await p.getAttribute('#tickLink','href'),'?tick=2555#ticks');
   for(const width of [375,320,820,900,1280]){
     await p.setViewportSize({width,height:860});
     const hasSpace=await p.evaluate(()=>{
       const panel=document.querySelector('#ticks');
       return panel.scrollWidth<=panel.clientWidth+1;
     });
     assert(hasSpace,'overflow at '+width);
   }
   if(local){
     const count=await p.evaluate(async()=>{
       const canvas=document.getElementById('tickImage');
       const reference=document.createElement('canvas');
       reference.width=reference.height=511;
       const g=reference.getContext('2d',{willReadFrequently:true});
       const input=document.getElementById('tickIndex');
       const files=document.querySelectorAll('#rail img');
       for(const [i,img] of files.entries()){
         const shot=new Image();shot.src=img.src;await shot.decode();
         g.clearRect(0,0,511,511);g.drawImage(shot,0,0);
         input.value=String((i+1)*511);input.dispatchEvent(new Event('change'));
         const a=new Uint32Array(g.getImageData(0,0,511,511).data.buffer);
         const b=new Uint32Array(canvas.getContext('2d').getImageData(0,0,511,511).data.buffer);
         if(a.some((v,j)=>v!==b[j]))throw Error('Mismatch at shot '+(i+1));
       }
       return files.length;
     });
     assert.equal(count,256);
   }
   assert.deepEqual(errors,[]);
   console.log('OK',url,tests.length,'full RGBA digests, 17 bit flips both ways, wrap, invalid address, playback, PNG, rail, link, widths',local?'and all 256 shots':'');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
