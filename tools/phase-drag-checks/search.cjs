const assert=require("node:assert/strict");
require("./browser.cjs")(async({page,errors,tap,settle})=>{
  const find=async word=>{
    await tap("sequence-source");
    await page.locator("#romb-sequence-text").fill(word);
    await tap("sequence-apply");
  };
  const status=()=>page.evaluate(()=>[...["scope","status-state","status-count","status-error"].map(id=>document.getElementById("romb-sequence-"+id).textContent),document.querySelectorAll(".romb-sequence-hit").length,document.querySelector("#romb-sequence-journal-rows")?.innerText.slice(0,132)]);
  const complete=async capacity=>{
    await page.waitForFunction(n=>document.querySelector("#romb-sequence-status-count").textContent.endsWith("/"+n) &&
      document.querySelector("#romb-sequence-status-percent").textContent==="100%",capacity,{timeout:14000});
    await settle();
    const [scope,state,counter,error,num]=await status();
    assert.equal(error,"");
    assert.equal(counter,num+"/"+capacity);
    const checks=await page.evaluate(()=>{
      const expected=[],marked=[];
      for(const tile of window.testFrame.tiles) {
        if(!(window.testFrame.treeMask&tile.factor))continue;
        const path=[];
        for(let f=1;f<tile.factor;f*=2)path.push(1+Number(!!(tile.dx&f))+2*Number(!!(tile.dy&f)));
        const id=path.join("·")||"Оригинал";
        if(tile.freeCells.some(v=>(v&3)===2))expected.push(id);
        const hits=tile.freeCells.filter(v=>v&4);
        if(hits.length)marked.push([id,hits.length]);
      }
      const labels=[...document.querySelectorAll("#romb-sequence-journal-rows a")].map(e=>e.textContent.split(" · ").at(-1));
      return {expected,marked,labels};
    });
    assert.deepEqual(checks.labels.sort(),checks.expected.sort());
    assert.deepEqual(checks.marked.sort(),checks.expected.map(x=>[x,1]).sort());
    console.log(scope.split(".")[0],counter);
  };
  await find("11");await complete(85);
  for(const id of ["2·3·1","Оригинал","2","3·1"]){
    const path=id==="Оригинал" ? "" : id.replaceAll("·","");
    const link=page.locator("#romb-sequence-journal-rows a").filter({hasText:new RegExp(" · "+id+"$")}).first();
    await link.evaluate(e=>e.click());
    await page.waitForFunction(path=>document.querySelector("#romb-free-phases [aria-pressed=true][data-phase-path]")?.dataset.phasePath===path,path);
    await settle();
    const selected=await page.evaluate(()=>testFrame.tiles.filter(t=>t.freeCells.some(v=>v&8)).map(t=>t.factor));
    assert.deepEqual(selected,[2**path.length]);
  }
  await tap("phases-move");await settle();
  await page.locator('[data-phase-turn="1"]').evaluate(e=>e.click());await settle();await complete(85);
  for(const [id,capacity] of [["original",84],[4,80],[16,64],["original",65],[64,1],[4,5],[16,21],[64,85]]){
    await tap("phases-"+id);await settle();await complete(capacity);
  }
  assert.deepEqual(errors,[]);
  console.log("OK: level-specific matches, marks, journal focus, hidden levels, rotation");
});
