// Render shot 6 as one pixel per output diamond. No interpolation or rotation of a bitmap.
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright-core');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--allow-file-access-from-files']});
 try{
  const page=await browser.newPage();
  await page.goto(require('url').pathToFileURL(path.resolve('issledovanie/romb-down-256/diamond-xor/index.html')).href);
  const result=await page.evaluate(async()=>{
    const {empty,grid,recover}=diamondXor;
    const image=new Image();
    image.src='../n512/shots/romb-00006-f3833.png';
    await image.decode();
    if(image.width!==511||image.height!==511)throw Error('Unexpected size');
    const c=document.createElement('canvas');c.width=c.height=511;
    const g=c.getContext('2d');g.drawImage(image,0,0);
    const pixels=new Uint32Array(g.getImageData(0,0,511,511).data.buffer);
    const rows=Array.from({length:511},(_,y)=>Array.from({length:511},(_,x)=>{
      const value=pixels[y*511+x], inside=Math.abs(x-255)+Math.abs(y-255)<=255;
      if(inside!==!!(value>>>24))throw Error('Unexpected mask');
      return inside?Number(!!(value&0x808080)):empty;
    }));
    const edges=grid(rows),mask=rows.map(row=>row.map(v=>v!==empty));
    const seen=new Uint8Array(512*512);
    for(const e of edges){
      if(e.keep===empty)continue;
      // The doubled origin is (510,510). Project onto the two diagonal axes.
      const X=e.x-510,Y=e.y-510;
      const u=(X+Y+511)/2,v=(Y-X+511)/2;
      if(!Number.isInteger(u)||!Number.isInteger(v)||u<0||u>511||v<0||v>511)throw Error('Invalid coordinates');
      if(u-v!==X||u+v-511!==Y)throw Error('Inverse mismatch');
      e.index=v*512+u;
      if(seen[e.index]++)throw Error('Duplicate');
      if(e.keep!==e.drop&&!(u===0||v===0||u===511||v===511))throw Error('Internal difference');
    }
    if(seen.some(v=>v!==1))throw Error('Missing site');
    c.width=c.height=512;
    return ['keep','drop'].map(mode=>{
      const reconstructed=recover(edges,mask,mode);
      if(JSON.stringify(reconstructed)!==JSON.stringify(rows))throw Error('Recovery failed');
      const frame=g.createImageData(512,512);
      const count=[0,0];
      for(const e of edges){
        const v=e[mode];if(v===empty)continue;
        count[v]++;
        frame.data.set(v?[121,225,213,255]:[8,20,30,255],e.index*4);
      }
      g.putImageData(frame,0,0);
      return {count,png:c.toDataURL().split(',')[1]};
    });
  });
  assert.deepEqual(result.map(v=>v.count),[[238064,24080],[236610,24080]]);
  result.forEach(({png,count},i)=>{
    console.log(i,count);
    fs.writeFileSync(path.join(__dirname,'diamond-xor-6-'+(i?'b':'a')+'.png'),Buffer.from(png,'base64'));
  });
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
