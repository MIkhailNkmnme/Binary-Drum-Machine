// From the repository root, with Playwright installed, run node <this file> [N ...].
// CHROME_PATH can point to an installed Chromium. No traffic to the public site.
const {chromium}=require("playwright");
const path=require("node:path"),fs=require("node:fs"),assert=require("node:assert/strict");
const root=path.resolve(__dirname,"../../../..");
const sizes=process.argv.slice(2).map(Number);
if(!sizes.length)sizes.push(8,16,32,64,128,256,512,1024,2048,4096);
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH});
  try {
    const page=await browser.newPage({viewport:{width:+process.env.WIDTH||1792,height:900},
      deviceScaleFactor:+process.env.DPR||1,hasTouch:!!process.env.TOUCH});
    const errors=[];
    page.on("pageerror",error=>{errors.push(error.message);console.error(error)});
    await page.route("**/*",async route=>{
      const url=new URL(route.request().url());
      const file=path.resolve(root,"."+decodeURIComponent(url.pathname));
      if(url.origin!=="http://localhost"||!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return route.abort();
      if(file===path.join(__dirname,"player.js")){
        const script=fs.readFileSync(file,"utf8").replace("document.body.append(host);",
          "window.probe=()=>({field,phaseField,sideWindows,sidePaths,current,busy,chain,board,palette,inverted});document.body.append(host);");
        return route.fulfill({contentType:"text/javascript",body:script});
      }
      return route.fulfill({path:file});
    });
    for(const n of sizes){
      const at=Number(process.env.AT??Math.min(2*n+1,65));
      await page.goto("http://localhost/player.html?n="+n+"&at="+at+"&phases="+(process.env.PHASES||64));
      await page.waitForFunction(at=>window.probe?.().field&&!probe().busy&&probe().current===at,at,{timeout:120000});
      const result=await page.evaluate(()=>{
        const {field,phaseField,sideWindows,sidePaths,board,palette,inverted}=probe();
        const {bits,width:w,height:h,pixels}=field;
        const all=[board.main,...board.tiles],d=devicePixelRatio;
        let minGap=Infinity,checked=0;
        const boxes=all.map(({button,r,region,empty,path})=>{
          const rect=button.getBoundingClientRect(),canvas=button.firstElementChild;
          if(Math.abs(rect.width*d-2*r)>.1||Math.abs(rect.height*d-2*r)>.1||getComputedStyle(button).clipPath==="none")
            throw Error("Diamond dimensions "+path+" "+rect.width+"x"+rect.height+" vs "+2*r);
          const bounds=canvas.getBoundingClientRect();
          if(!empty&&(Math.abs(bounds.width*d-canvas.width)>.1||Math.abs(bounds.height*d-canvas.height)>.1))
            throw Error("Scaled bitmap "+path);
          let dx=0,dy=0,stride=1;
          for(const p of path){if(p===2||p===4)dx+=stride;if(p>=3)dy+=stride;stride*=2}
          const W=Math.ceil((w-dx)/stride),H=Math.ceil((h-dy)/stride);
          const left=r-Math.floor(W/2),top=r-Math.floor(H/2);
          const image=empty?null:new Uint32Array(canvas.getContext("2d").getImageData(0,0,canvas.width,canvas.height).data.buffer);
          for(let y=0;y<H;y++)for(let x=0;x<W;x++){
            const pos=(y*stride+dy)*w+x*stride+dx;
            if(!bits||bits[pos]<0)continue;
            const X=left+x,Y=top+y;
            if(Math.abs(X+.5-r)+Math.abs(Y+.5-r)+1>r)throw Error("Clipped cell "+path+" "+x+","+y);
            const px=X-region.left,py=Y-region.top;
            if(!image||px<0||py<0||px>=canvas.width||py>=canvas.height||!(pixels[pos]>>>24))continue;
            const color=((palette.get(pixels[pos])??pixels[pos])^(inverted?0xffffff:0))>>>0;
            if(image[py*canvas.width+px]!==color)throw Error("Incorrect color "+path+" "+x+","+y);
            checked++;
          }
          return {x:(rect.left+rect.width/2)*d,y:(rect.top+rect.height/2)*d,r};
        });
        for(const [i,a] of boxes.entries())for(const b of boxes.slice(i+1)){
          minGap=Math.min(minGap,Math.abs(a.x-b.x)+Math.abs(a.y-b.y)-a.r-b.r);
        }
        const stats=[];
        for(const [button,seq] of sidePaths){
          if(seq.length!==1)continue;
          const i=seq[0]-1,dx=i%2,dy=i>>1;
          const sample=phaseField(field,seq);
          let hash=0,ones=0,filled=0,k=0,wrong=0;
          for(let y=dy;y<h;y+=2)for(let x=dx;x<w;x+=2){
            const p=y*w+x,b=bits?.[p]??-1;
            if(b>=0)filled++;
            if(b===1)ones++;
            hash=Math.imul(hash^b,16777619);
            if(sample.pixels[k++]!==pixels[p])wrong++;
          }
          const win=sideWindows.get(button);
          stats.push({i:i+1,ones,filled,hash,wrong,shown:win?.W+"x"+win?.H});
        }
        return {w,h,stats,checked,minGap,tiles:boxes.length};
      });
      console.log(n,JSON.stringify(result));
      assert.equal(result.w,n-1);
      assert.equal(result.stats.length,4);
      assert.ok(Math.abs(result.minGap-2)<.15);
      for(const s of result.stats){
        assert.equal(s.wrong,0);
        assert.equal(s.shown,Math.ceil((result.w-(s.i-1)%2)/2)+"x"+Math.ceil((result.h-((s.i-1)>>1))/2));
      }
      if(at)assert.ok(result.checked>0);
      if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,"phases-"+n+".png")});
      const before=await page.evaluate(()=>({x:probe().board.centerX,y:probe().board.centerY,
        limitX:probe().board.limitX,limitY:probe().board.limitY}));
      if(before.limitX||before.limitY){
        const rect=await page.locator("#pictures").boundingBox();
        const x=rect.x+rect.width/2,y=rect.y+rect.height/2-130;
        if(process.env.TOUCH){
          const input=await page.context().newCDPSession(page);
          const touch=(type,x,y)=>input.send("Input.dispatchTouchEvent",{type,touchPoints:x?[{x,y}]:[]});
          await touch("touchStart",x,y);
          for(let i=1;i<=4;i++)await touch("touchMove",x+20*i,y+16*i);
          await touch("touchEnd");
          await input.detach();
        }else{
          await page.mouse.move(x,y);await page.mouse.down();
          await page.mouse.move(x+80,y+64,{steps:3});await page.mouse.up();
        }
        const after=await page.evaluate(()=>({x:probe().board.centerX,y:probe().board.centerY}));
        const d=+process.env.DPR||1;
        assert.ok(Math.abs(after.x-before.x-Math.min(before.limitX,80*d))<2,"horizontal pan");
        assert.ok(Math.abs(after.y-before.y-Math.min(before.limitY,64*d))<2,"vertical pan");
      }
      if(n===256||n===512){
        for(const depth of [0,1,2,3,1]){
          await page.locator('#phaseCount [data-depth="'+depth+'"]').evaluate(b=>b.click());
          assert.equal(await page.evaluate(()=>probe().board.tiles.length),[0,4,20,84][depth]);
          assert.equal(await page.locator("#pictures .phaseDiamond:visible").count(),[1,5,21,85][depth]);
        }
        await page.locator('#views [data-view="1"]').evaluate(b=>b.click());
        await page.locator('[data-shape="rectangle"]').evaluate(b=>b.click());
        assert.equal(await page.evaluate(()=>probe().board),null);
        await page.locator("#more").evaluate(b=>b.click());
        assert.equal(await page.locator("#more").getAttribute("data-level"),"1");
        await page.locator('[data-shape="diamond"]').evaluate(b=>b.click());
        assert.equal(await page.locator("#more").getAttribute("data-level"),null);
        assert.ok(await page.locator("#more").isDisabled());
        await page.locator('#views [data-view="paper"]').evaluate(b=>b.click());
        assert.equal(await page.locator("#pictures.paper").count(),1);
        await page.locator('#views [data-view="1"]').evaluate(b=>b.click());
        if(!process.env.WIDTH){
          const tile=await page.locator('[data-pic="1"]').boundingBox();
          await page.mouse.move(tile.x+tile.width/2,tile.y+tile.height/2);
          await page.locator(".phaseGo").first().click({timeout:3000});
          assert.deepEqual(await page.evaluate(()=>probe().chain),[1]);
          await page.locator("#root").evaluate(b=>b.click());
          assert.deepEqual(await page.evaluate(()=>probe().chain),[]);
        }
      }
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
