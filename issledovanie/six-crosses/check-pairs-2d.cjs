// node check-pairs-2d.cjs [--live]
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-accelerated-2d-canvas']});
  try{
    const p=await browser.newPage({viewport:{width:1280,height:880}});
    p.setDefaultTimeout(9000);
    const errors=[];p.on('pageerror',e=>errors.push(e.message));
    const root='https://1001100.online/issledovanie/six-crosses/';
    const dir=__dirname;
    if(!process.argv.includes('--live'))await p.route('https://1001100.online/**',r=>r.fulfill({path:path.join(dir,'../..',new URL(r.request().url()).pathname)}));
    await p.goto(root+'pairs-2d.html?v=1&n=6');
    const shot=async id=>p.screenshot({path:path.join(process.env.TEMP,'zk-cross1337-'+id+'.png'),fullPage:true});
    await shot('2d');
    const value=id=>p.inputValue('#'+id),txt=id=>p.textContent('#'+id);
    const verify=async()=>{
      assert.equal(await txt('out'),'100110'.slice(0,Number(await value('step')))||'—');
      const i=Number(await value('index'))-1;
      assert((await value('plane')).includes('XYZ'[i%3]));
    };
    await verify();
    const field=p.locator('#field');
    const pixelsOfField=()=>field.evaluate(el=>el.toDataURL());const initial=await pixelsOfField();
    await p.selectOption('#layer','before');const blank=await pixelsOfField();
    await p.selectOption('#layer','after');assert(blank===await pixelsOfField(),'Срезы до записи и после извлечения не совпали');
    assert(blank!==initial);
    const images=new Set();
    for(const l of ['1','2','3','4']){
      await p.selectOption('#layer',l);images.add((await pixelsOfField()).toString('base64'));
    }
    assert(images.size>=3);
    const m=require('./axis-pairs.js'),rev=require('./reversible.js'),min=require('./minimum.js');
    const base=rev.decodeRay(min.ray(6)),file=m.encode(m.layout(base),'100110');
    for(const plane of ['XY','XZ','YZ']){
      await p.selectOption('#plane',plane);
      const pixels=await field.evaluate(c=>{
        const ctx=c.getContext('2d'),s=(Math.min(c.width,c.height)-42)/23,colors=[];
        for(let y=-11;y<=11;y++)for(let x=-11;x<=11;x++){
          const a=ctx.getImageData(Math.floor(c.width/2+s*(x-.32)),Math.floor(c.height/2-s*(y+.29)),1,1).data;
          colors.push([...a].slice(0,3).map(z=>z.toString(16).padStart(2,'0')).join(''));
        }
        return colors;
      });
      let j=0;
      for(let y=-11;y<=11;y++)for(let x=-11;x<=11;x++){
        const b=base.cube.get(rev.canonical(x,y,0));
        const fill=b===1?'89c9ed':b===0?'24455a':(!x||!y)?((x||y)>0?'ffcf7d':'73ecda'):'0a1d29';
        assert.equal(pixels[j++],fill,[plane,x,y].join(' '));
      }
    }
    for(let i=0;i<6;i++){
      await p.click('[data-i="'+i+'"]');await verify();
      const d=i<3?9:11,line=file.split('\n')[i%3];
      assert.deepEqual(await p.locator('.strip').nth(1).locator('.active').allTextContents(),[line[11-d],line[11+d]]);
    }
    for(const id of ['prev','next'])for(let i=0;i<6;i++){await p.click('#'+id);await verify()}
    await p.fill('#n','1');assert(await p.isHidden('#save'));
    await p.fill('#bits','');assert.equal(await txt('out'),'—');
    await p.fill('#n','256');await p.fill('#bits','101');
    await p.fill('#index','13248');await p.press('#index','Enter');await p.click('#focus');await p.click('#fit');
    assert((await txt('detail')).includes('Z('));
    await p.setInputFiles('#file',{name:'xyz.txt',mimeType:'text/plain',buffer:Buffer.from(file)});
    await p.waitForFunction(()=>document.querySelector('#n').value==='6');
    await verify();
    await p.click('#back');await p.fill('#message','010011');await p.click('#flat');
    await p.waitForSelector('#bits');assert.equal(await value('bits'),'010011');
    await p.click('#demo');await verify();
    await p.setViewportSize({width:360,height:800});await shot('2dm');assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth));console.log('OK · XY XZ YZ · шаги, срезы, TXT, переход, 360 px');
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})();
