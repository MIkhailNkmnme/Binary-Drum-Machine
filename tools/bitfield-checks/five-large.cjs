// node tools/bitfield-checks/five-large.cjs [https://1001100.online/]
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict'),path=require('node:path');
const root='issledovanie/romb-down-256/five-phases/';
const {run}=require(path.resolve(root,'big.js'));
const {cells,split,empty}=require(path.resolve(root,'model.js'));
for(let k=0;k<8192;k++){
 const small=split(cells.map((_,i)=>(k>>i)&1));
 const input=Uint8Array.from(small.rows.flat(),x=>x===empty?2:x);
 const {raw,cases:[p,q]}=run(input,5);
 assert.deepEqual([...raw],small.small.filter(v=>v!==empty));
 assert.deepEqual([...p.large],small.large);
 assert.deepEqual([...p.V],small.parts[4]);
 assert.equal(p.errors+q.errors,0);
}
(async()=>{
 const b=await chromium.launch({headless:true,args:['--allow-file-access-from-files']});
 try{
  const page=await b.newPage({viewport:{width:1280,height:920},ignoreHTTPSErrors:true});
  const opt=process.argv[2]||'',live=opt.startsWith('https:');
  const base=live?new URL(root,opt).href:require('node:url').pathToFileURL(path.resolve(root,'index.html')).href;
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base);
  if(opt==='--compute')await page.addScriptTag({path:root+'big.js'});
  const total=await page.evaluate(async(live)=>{
   const stats={shots:0,errors:[0,0],one:[]};
   const samples=live?[1,6,42,256]:Array.from({length:256},(_,i)=>i+1);
   for(const id of samples){
     const {input}=await largeTest.readShot(id);
     const {raw,cases}=largeTest.run(input,511);
     stats.shots++;
     if(!input.every((v,i)=>v===input[i+510-2*(i%511)]))throw Error('Source symmetry');
     for(const parts of [cases[1].layers,cases[1].eight])for(const [x,y] of [[0,0],[1,2],[3,3]]){
       if(!parts[x].every((v,i)=>v===parts[y][128*(i%128)+(i>>7)]))throw Error('Transpose');
     }
     for(const [k,v] of cases.entries()){
       const {large,V,w,side,pad,errors}=v;
       stats.errors[k]+=errors;
       if(w!==257-k||side!==255+k)throw Error('Dimensions');
       const vertex=(x,y)=>x<0||y<0||x>510||y>510?0:Number(input[511*y+x]===1);
       for(let j=0;j<w;j++)for(let i=0;i<w;i++){
         const x=255+i-j,y=i+j-pad;
         if(large[j*w+i] !== (vertex(x,y-1)^vertex(x+1,y)^vertex(x,y+1)^vertex(x-1,y)))throw Error('Corner parity');
       }
     }
     if(id===6)stats.one=[input,raw,cases[0].large,cases[0].V,...cases[1].layers,...cases[1].eight].map(a=>a.reduce((s,v)=>s+Number(v===1),0));
   }
   return stats;
  },live);
  console.log(total);
  assert.deepEqual(total.errors,[0,0]);assert.equal(total.one[1],24080);
  assert.equal(total.shots,live?4:256);
  assert.deepEqual(errors,[]);
  if(opt==='--compute')return;
  const q=id=>page.locator('#'+id);
  const ready=i=>page.waitForFunction(k=>document.querySelector('#result511').dataset.shot===String(k),i,{timeout:30000});
  await ready(6);
  if(opt==='--capture')await q('scene511').screenshot({path:root+'shot6.png'});
  await q('prev511').click();await ready(5);
  await q('next511').click();await ready(6);
  await page.setViewportSize({width:375,height:812});
  await q('shot511').fill('256');await q('shot511').press('Enter');await ready(256);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await q('shot511').fill('42');await q('shot511').press('Enter');await ready(42);
  assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
