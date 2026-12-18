const assert=require("node:assert/strict");
require("./browser.cjs")(async({page,errors,tap,settle})=>{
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
  await tap("phases-move");await settle();
  await tap("phases-fit");await settle();
  const original=await points(), base=await image();
  assert.equal(original.length,85);
  assert.ok(original.every(p=>p.every(Number.isSafeInteger)));
  const gapReport=await page.evaluate(()=>{
  const els=[...document.querySelectorAll('#romb-free-phases .romb-free-phase-handle:not([hidden])')];
  const boxes=els.map(e=>e.getBoundingClientRect()),nearest=[];
  for(const [i,r] of boxes.entries()) {
    const gaps=[];
    for(const [j,s] of boxes.entries()) if(i!==j) {
      const dx=(r.x+r.width/2)-(s.x+s.width/2),dy=(r.y+r.height/2)-(s.y+s.height/2);
      gaps.push((Math.abs(dx)+Math.abs(dy)-(r.width+s.width)/2)/Math.SQRT2);
    }
    nearest.push(Math.min(...gaps));
  }
  return [Math.min(...nearest),Math.max(...nearest),nearest[0],boxes[0].x+boxes[0].width/2-innerWidth/2];
});console.log('gaps',gapReport);
  assert.ok(gapReport[0]>0 && gapReport[1]<4 && Math.abs(gapReport[3])<1);
  const coords=await nodes.evaluateAll(els=>els.slice(0,5).map(e=>{const b=e.getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2];}));
  for(let i=0;i<4;i++)for(let k=0;k<2;k++)
    assert.equal(coords[i+1][k]>coords[0][k],!!(i&(1<<k)));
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
});
