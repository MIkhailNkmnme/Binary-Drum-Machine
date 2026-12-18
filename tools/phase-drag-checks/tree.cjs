const {chromium}=require("playwright-core"),assert=require("node:assert/strict");
const path=require('node:path');
(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  try {
    const page=await browser.newPage({viewport:{width:1560,height:940},reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>{console.log(e.stack);errors.push(e.message)});
    const dest=process.env.ROMB_URL || require("node:url").pathToFileURL(path.resolve("mayatnik/romb-2.html")).href;
    page.setDefaultTimeout(5500);
    const tap=id=>page.locator("#romb-"+id).evaluate(e=>e.click());
    const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    // Observe the actual inputs to the renderer, without replacing its logic.
    await page.addInitScript(()=>{
      let api;
      Object.defineProperty(window,"MayatnikRhombFreePhases",{
        configurable:true,get:()=>api,set(value){
          api=value;
          const mount=api.mount;
          api.mount=function(...args){
            const editor=mount(...args);
            if (args[0]?.id==="romb-free-phases") {
              window.testEditor=editor;
              const paint=editor.paint;
              editor.paint=function(input){window.testFrame=input;return paint.call(editor,input);};
            }
            return editor;
          };
        }
      });
    });
    await page.goto(dest,{timeout:30000});
    await page.waitForSelector("#romb-reduced-zoom",{state:"attached"});
    await tap("reduced-zoom");await settle();await page.waitForTimeout(200);
    const target=id=>page.locator('[data-romb-phase-menu="'+id+'"]');
    const layout=name=>page.locator('[data-phase-option="'+name+'"]').first().evaluate(e=>e.click());
    const panel=page.locator("#romb-free-phases");
    const nodes=panel.locator(".romb-free-phase-handle:visible");
    const node=id=>panel.locator('[data-phase-path="'+id+'"]');
    const count=async n=>{
      await settle();
      assert.equal(await nodes.count(),n);
    };
    const press=async (id,n)=>{await tap("phases-"+id);await count(n);};
    const points=()=>page.evaluate(()=>window.testEditor.capture());
    const turn=async d=>{await page.locator('[data-phase-turn="'+d+'"]').evaluate(e=>e.click());await settle();};
    const image=()=>panel.locator("canvas").first().evaluate(el=>el.toDataURL());
    const drag=async (id,dx,dy)=>{
      const box=await node(id).boundingBox(), x=box.x+box.width/2, y=box.y+box.height/2;
      await page.keyboard.down("Alt");
      await page.mouse.move(x,y);await page.mouse.down();
      await page.mouse.move(x+dx,y+dy,{steps:5});await page.mouse.up();
      await page.keyboard.up("Alt");await settle();
    };
    await count(85);
    const checkBits=async()=>page.evaluate(()=>{
      const {tiles,width,height}=window.testFrame,root=tiles[0];
      const counts=[];
      for(const f of [2,4,8]) {
        let diff=0,n=0;
        const used=new Uint8Array(width*height);
        for(const t of tiles.filter(t=>t.factor===f)) {
          for(let y=0;y<t.height;y++)for(let x=0;x<t.width;x++){
            const q=(y*f+t.dy)*width+x*f+t.dx,k=y*t.pitch+x;
            if (used[q]++ || t.freeCells[k]!==root.freeCells[q] || t.words[k]!==root.words[q])diff++;
            n++;
          }
        }
        if (n!==width*height || used.includes(0) || diff)throw Error([width,height,f,n,diff].join('/'));
        counts.push(n);
      }
      return [width,height,counts,new Set(root.freeCells).size];
    });
    console.log("Zero differences, including empty cells",await checkBits());
    await tap("step");await settle();
    console.log("After step",await checkBits());
    const original=await points(), base=await image();
    assert.equal(original.length,85);
    assert.ok(original.every(p=>p.every(Number.isSafeInteger)));
    const checkLayout=await nodes.evaluateAll(els=>{
      const map=new Map(els.map(e=>[e.dataset.phasePath,e.getBoundingClientRect()]));
      return [...map].every(([path,r])=>{
        if(!path)return Math.abs(r.x+r.width/2-innerWidth/2)<1;
        const p=map.get(path.slice(0,-1)), pos=Number(path.at(-1));
        return (pos%2 ? r.right<p.left : r.left>p.right) && (pos>2 ? r.top>p.bottom : r.bottom<p.top);
      });
    });
    assert.ok(checkLayout);
    await turn(1);
    assert.equal((await points())[0][2],5);
    assert.ok(await image()!==base);
    await turn(1);await turn(1);await turn(1);
    assert.deepEqual(await points(),original);
    assert.ok(await image()===base);
    for(const id of ["","2","23","231"]){
      const before=await points();
      await drag(id,10,-7);
      const after=await points();
      assert.equal(after.filter((p,i)=>p[0]!==before[i][0]||p[1]!==before[i][1]).length,1,"drag "+id);
      assert.equal(await node(id).getAttribute("aria-pressed"),"true");
      await turn(-1);
      const rotated=await points();
      assert.equal(rotated.filter((p,i)=>p[2]!==after[i][2]).length,1);
    }
    const result=await points();
    await press("original",84);await press(4,80);await press(16,64);
    await press("original",65);await press(64,1);
    assert.deepEqual(await points(),result);
    await press(4,5);await press(16,21);
    await page.reload({timeout:30000});await page.waitForSelector("#romb-free-phases[data-phase-tree]");
    await count(21);assert.deepEqual(await points(),result);
    await press(64,85);
    await press("tree",4);
    await press(16,16);
    await press("tree",85);
    assert.deepEqual(await points(),result);
    assert.deepEqual(errors,[]);
    console.log("OK: 85 items, centre and quadrants, rotation, drag, layers, reload, single level and back");
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
