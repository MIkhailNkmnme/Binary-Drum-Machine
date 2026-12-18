// From the repository root: node tools/bitfield-checks/rhomb-centers.cjs
const fs = require('node:fs');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const {chromium} = require('playwright-core');
const name = __filename.slice(0, -4);
const width=1200, height=848, pitch=30, counts=[];
const svg = ['<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="848" viewBox="0 0 1200 848" role="img" aria-labelledby="title desc">',
 '<title id="title">Два положения центра ромба</title>',
 '<desc id="desc">Ромбы высотой 1, 3, 5, 7 имеют центр в середине одного бита. При высоте 2, 4, 6, 8 центр в общей вершине четырёх клеток. Масштаб одинаковый.</desc>',
 '<rect width="1200" height="848" fill="#08141e"/>',
 '<g font-family="Segoe UI,Arial,sans-serif" font-weight="600" fill="#ecf6fb">'];
function text(x,y,px,s,color='#ecf6fb',align='start'){
 svg.push('<text x="'+x+'" y="'+y+'" font-size="'+px+'" text-anchor="'+align+'" fill="'+color+'">'+s+'</text>');
}
for(let row=0;row<2;row++){
 const top=row*424, cy=top+215;
 text(40,top+52,32,row?'Центр между четырьмя битами':'Центр внутри одного бита');
 text(1160,top+50,21,row?'Чётная высота':'Нечётная высота','#85e6dc','end');
 svg.push('<path stroke="#264451" d="M40 '+(top+73)+'h1120"/>');
 for(let k=0;k<4;k++){
   const n=2*k+1+row, cx=168+288*k;
   let bits=0, near=0;
   // Cell centres are measured in half-cells relative to the geometric centre.
   for(let j=0;j<n;j++)for(let i=0;i<n;i++){
     const dx=2*i-(n-1), dy=2*j-(n-1);
     if(Math.abs(dx)+Math.abs(dy)>n-1+row)continue;
     const central=Math.abs(dx)<=1 && Math.abs(dy)<=1;
     const x=cx+pitch*(dx-1)/2, y=cy+pitch*(dy-1)/2;
     svg.push('<rect x="'+x+'" y="'+y+'" width="30" height="30" fill="'+(central?'#ffcd73':'#6adad0')+'" stroke="#08141e" stroke-width="2"/>');
     bits++;
     near+=Number(central);
   }
   assert.equal(near,row?4:1);
   assert.equal(bits,row?n*(n+2)/2:(n*n+1)/2);
   counts[n-1]=bits;
   svg.push('<path stroke="#ffbd56" stroke-width="2" stroke-dasharray="4 5" d="M'+(cx-131)+' '+cy+'h262M'+cx+' '+(cy-131)+'v262"/>');
   svg.push('<circle cx="'+cx+'" cy="'+cy+'" r="6" fill="#08141e" stroke="#fff" stroke-width="2"/>');
   text(cx,top+386,23,n+' × '+n+'   ·   '+bits+' '+(bits===1?'бит':(bits===4||bits===24)?'бита':'бит'),'#e1eff6','middle');
 }
}
assert.deepEqual(counts,[1,4,5,12,13,24,25,40]);
svg.push('</g></svg>');
fs.writeFileSync(name+'.svg',svg.join('\n')+'\n');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
   const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:2});
   await page.goto(pathToFileURL(name+'.svg').href);
   assert.equal(await page.locator('parsererror').count(),0);
   assert.equal(await page.locator('circle').count(),8);
   await page.screenshot({path:name+'.png'});
   console.log(counts);
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
