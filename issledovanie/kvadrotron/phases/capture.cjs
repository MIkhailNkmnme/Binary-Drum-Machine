// Serve the repository root locally and run node capture.cjs [base URL].
const {chromium}=require('playwright');
const base=process.argv[2]||'http://127.0.0.1:18781/issledovanie/kvadrotron/';
const {views}=require('./views.js');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome'});
 try{
  const page=await browser.newPage();
  page.on('pageerror',e=>{throw e});
  for(const [id,link] of Object.entries(views)){
   if(process.env.ONLY&&!process.env.ONLY.split(',').includes(id))continue;
   const space=link.endsWith('#abcdef'),wide=id==='frame'||id==='tight';
   await page.setViewportSize(space?{width:1210,height:840}:wide?{width:1420,height:840}:{width:820,height:660});
   await page.goto(new URL(link,base).href);
   await page.locator(space?'#sq-py-four':'#spiral [data-pane=a] canvas').first().waitFor();
   await page.mouse.move(7,700);
   await page.waitForTimeout(550);
   console.log(id,await page.locator(space?'#sq-abcdef-pieces':'#sp-abcd-panel output').first().textContent());
   const clip=space?{x:324,y:298,width:562,height:392}:null;
   await page.screenshot({path:__dirname+'/'+id+'.png',...(clip?{clip}:{})});
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
