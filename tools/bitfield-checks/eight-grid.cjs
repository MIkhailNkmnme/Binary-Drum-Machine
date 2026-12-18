// Run with Node and playwright-core. The small example has eight distinct patterns.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
const {chromium}=require('playwright-core');
const study=resolve(__dirname,'../../issledovanie/romb-down-256/five-phases');
const test=require(study+'/big.js');
const base=__filename.slice(0,-4);
const input=Uint8Array.from(['2221222','2210122','2000102','0010101','2101102','2201022','2220222'].join(''),Number);
const z=test.run(input,7).cases[1];
const vertices=Uint8Array.from({length:9},(_,p)=>input[(1+p%3+Math.floor(p/3))*7+3+p%3-Math.floor(p/3)]);
const cyan='#74ded3',amber='#ffcb75',white='#e3eef6',dim='#a4bbc9',ink='#08141e',red='#ff615c';
const colors=[cyan,'#a6c2ff','#e99dbe',amber],names=['I','II','III','IV'];
const W=1120,H=968;
let svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="Segoe UI,Arial,sans-serif">
<rect width="100%" height="100%" fill="${ink}"/>`;
function label(x,y,t,size=20,c=white,anchor='middle',weight=600){
 svg+=`<text x="${x}" y="${y}" fill="${c}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}">${t}</text>`;
}
function line(x,y,w){svg+=`<path d="M${x} ${y}h${w}" stroke="#324c5b" stroke-width="1.5"/>`;}
function grid(data,n,x,y,s,color){
 data.forEach((bit,p)=>{
   if(bit===2)return;
   const i=p%n,j=Math.floor(p/n),px=x+i*s,py=y+j*s;
   svg+=`<rect x="${px+1}" y="${py+1}" width="${s-2}" height="${s-2}" rx="2" fill="${color(i,j)}"/>`;
   label(px+s/2,py+.68*s,bit,Math.round(s*.52),ink);
 });
}
label(30,45,'1   Разбираем ромб по шахматке',32,white,'start',700);
label(30,80,'Читаем ромб по диагоналям. Из бирюзовых клеток получается один квадрат, из жёлтых — другой.',20,dim,'start',400);
grid(input,7,40,115,38,(x,y)=>(x+y)%2?cyan:amber);
label(173,414,'25 битов',22);
label(342,254,'→',38,dim);
label(476,125,'Центры',22,cyan);
grid(z.V,4,396,166,40,()=>cyan);
label(476,367,'16 битов',20,cyan);
label(476,398,'как в исходнике',18,dim);
label(599,254,'+',32,dim);
label(708,125,'Вершины',22,amber);
grid(vertices,3,648,186,40,()=>amber);
label(708,367,'9 битов',20,amber);
label(708,398,'как в исходнике',18,dim);
label(840,215,'XOR',18,amber);
label(840,254,'→',38,dim);
label(986,125,'Поле XOR',22,amber);
grid(z.large,4,906,166,40,()=>amber);
label(986,367,'16 значений',20,amber);
label(986,398,'7 можно убрать',18,dim);
line(30,438,1060);
label(30,484,'2   Каждый квадрат делим на четыре фазы',32,white,'start',700);
label(30,519,'В центре ставим I и II сверху, III и IV снизу. Повторяем блок 2 × 2 по всей сетке.',20,dim,'start',400);
const phase=test.merge([0,1,2,3].map(k=>new Uint8Array(4).fill(k)),4);
const cut=new Uint8Array(16).map((_,p)=>Number(p%4===3||p>=12));
const splitCut=test.separate(cut,4);
function mark(x,y,s,mask,n){
 mask.forEach((v,p)=>{
   if(v)svg+=`<circle cx="${x+p%n*s+s-7}" cy="${y+7+Math.floor(p/n)*s}" r="4.6" fill="${red}" stroke="${ink}" stroke-width="1.2"/>`;
 });
}
for(const row of [0,1]){
 const y=553+181*row;
 label(30,y+77,row?'Центры':'XOR',24,row?cyan:amber,'start');
 grid(row?z.V:z.large,4,151,y,36,(i,j)=>colors[phase[4*j+i]]);
 if(!row)mark(151,y,36,cut,4);
 label(344,y+80,'→',36,dim);
 (row?z.eight:z.layers).forEach((part,i)=>{
   const x=408+i*181;
   label(x+46,y+22,(row?'Центры ':'XOR ')+names[i],20,colors[i]);
   grid(part,2,x,y+37,46,()=>colors[i]);
   if(!row)mark(x,y+37,46,splitCut[i],2);
 });
}
line(30,903,1060);
svg+=`<circle cx="40" cy="936" r="6" fill="${red}"/>`;
label(60,943,'Эти 7 значений можно вычислить заново. Храним 16 битов центров и 9 значений XOR.',21,white,'start');
fs.writeFileSync(base+'.svg',svg+'\n</svg>\n');
function verify(api,input,n){
 const {layers,eight,w,large,V}=api.run(input,n).cases[1];
 const a=api.merge(layers,w);
 const b=api.merge(eight,w);
 for(let j=0;j<w;j++)for(let i=0;i<w;i++){
   if(b[j*w+i]!==input[(i+j)*n+(n-1)/2+i-j])throw Error('Центры');
   let xor=0;
   for(const u of [i-1,i])for(const v of [j-1,j]){
     if(u>=0&&v>=0&&u<w-1&&v<w-1)xor^=input[(1+u+v)*n+(n-1)/2+u-v];
   }
   if(a[j*w+i]!==xor)throw Error('Вершины');
 }
 const mask=Uint8Array.from(a,(_,p)=>Number(p%w===w-1||p>=w*(w-1)));
 mask.forEach((v,p)=>{if(v)a[p]=0;});
 for(let j=0;j<w-1;j++)for(let i=0;i<w-1;i++)a[j*w+w-1]^=a[j*w+i];
 for(let i=0;i<w;i++)for(let j=0;j<w-1;j++)a[(w-1)*w+i]^=a[j*w+i];
 if(a.some((v,p)=>v!==large[p])||b.some((v,p)=>v!==V[p]))throw Error('Граница XOR');
 if(api.decode(n,0,a,b).some((v,p)=>v!==input[p]))throw Error('Сборка');
 return api.separate(mask,w).map(arr=>arr.reduce((s,v)=>s+v,0));
}
assert.deepEqual(verify(test,input,7),[3,2,2,0]);
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--allow-file-access-from-files']});
 try{
   const page=await browser.newPage({viewport:{width:W,height:H},deviceScaleFactor:2});
   await page.goto(pathToFileURL(base+'.svg').href);
   assert.equal(await page.locator('parsererror').count(),0);
   await page.screenshot({path:base+'.png',scale:'css'});
   await page.setViewportSize({width:1300,height:930});
   await page.goto(pathToFileURL(study+'/index.html').href);
   await page.waitForFunction(()=>document.querySelector('#result511').dataset.shot==='6');
   await page.addStyleTag({content:`
   #plain511{display:grid;grid-template-columns:repeat(4,256px);width:1152px;max-width:1152px;box-sizing:border-box;gap:16px 24px;padding:16px 28px;background:#08141e}
   #plain511 figure{width:256px;margin:0;text-align:center}
   #plain511 a{font-size:18px}
   #plain511 canvas{width:256px;height:256px;image-rendering:pixelated}
   #plain511 figcaption{font-size:16px}`});
   await page.locator('#plain511').screenshot({path:base+'-511.png',scale:'css'});
   await page.addScriptTag({content:verify.toString()});
   const checked=await page.evaluate(async()=>{
     for(let k=1;k<=256;k++){
       const {input}=await largeTest.readShot(k);
       if(verify(largeTest,input,511).join()!=='255,128,128,0')throw Error('Фазы снимка '+k);
     }
     return 256;
   });
   console.log('Полное восстановление после удаления 511 значений XOR. Проверено снимков',checked);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
