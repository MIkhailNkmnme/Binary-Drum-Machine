const {chromium}=require("playwright-core");
const path=require('node:path');
module.exports=async function run(check,{scene,...options}={}){
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
  try {
    const page=await browser.newPage({viewport:{width:1560,height:940},reducedMotion:'reduce',...options});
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
    const hash=scene?'#romb='+Buffer.from(JSON.stringify(scene)).toString('base64url'):'';
    await page.goto(dest+hash,{timeout:30000});
    await page.waitForSelector("#romb-reduced-zoom",{state:"attached"});
    if (!scene) await tap("reduced-zoom");
    await settle();await page.waitForTimeout(200);
    await check({page,errors,tap,settle});
  } catch(error) {
    console.error(error);
    process.exitCode=1;
  } finally { await browser.close(); }
};
