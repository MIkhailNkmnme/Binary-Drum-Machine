// node tools/bitfield-checks/xor-border-grid.cjs
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright-core');
const {read,grid,empty}=require('../../issledovanie/romb-down-256/diamond-xor/grid.js');
const rows=read('diamond'),edges=grid(rows);
const dirs=[[0,-1],[1,0],[0,1],[-1,0]];
const outer=[];
for(let y=-3;y<=3;y++)for(let x=-3;x<=3;x++){
 if(Math.abs(x)+Math.abs(y)!==3)continue;
 const adjacent=edges.filter(e=>Math.abs(e.x-4-2*x)+Math.abs(e.y-4-2*y)===1 && e.keep!==empty);
 const bit=adjacent.reduce((s,e)=>s^e.keep,0);
 outer.push({x,y,bit,marked:(x===2&&y===1)||(x===0&&y===3)});
}
assert.equal(outer.length,12);
assert.equal(outer.reduce((s,e)=>s+e.bit,0),5);
// Each of the four triangles from the centre to a side has area 1/4.
// Their centroids have offsets of 1/3. All diamond edges follow triangle sides.
const counts=[0,0,0,0,0];
for(let x=-4;x<=4;x++)for(let y=-4;y<=4;y++){
 const quarters=dirs.filter(([i,j])=>Math.abs(3*x+i)+Math.abs(3*y+j)<12).length;
 counts[quarters]++;
}
assert.deepEqual(counts.slice(1),[4,12,0,25]);
assert.equal(counts.reduce((s,n,k)=>s+n*k,0),128);
console.log('quarters, halves, three quarters, full',counts.slice(1));
const W=800,H=850,d=90;
const p=(x,y)=>[400+d*x,416+d*y];
const diamond=(x,y,r)=>dirs.map(([i,j])=>p(x+i*r,y+j*r)).join(' ');
const svg=['<svg xmlns="http://www.w3.org/2000/svg" width="800" height="850" viewBox="0 0 800 850" role="img"><title>Исходная квадратная сетка внутри двенадцати ромбов периметра</title><rect width="800" height="850" fill="#08141e"/><g font-family="Segoe UI,Arial,sans-serif" font-weight="600" text-anchor="middle">'];
function text(x,y,s,size,color='#e6f3fa'){
 svg.push('<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+color+'">'+s+'</text>');
}
function shape(points,fill,stroke='none',w=1){
 svg.push('<polygon points="'+points+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'" stroke-linejoin="round"/>');
}
text(400,34,'Исходная сетка внутри 12 ромбов',27);
shape(diamond(0,0,4),'#1a3d50');
svg.push('<defs><clipPath id="inner"><polygon points="'+diamond(0,0,2)+'"/></clipPath></defs><g clip-path="url(#inner)">');
for(let x=-2;x<=2;x++)for(let y=-2;y<=2;y++){
 const [a,b]=p(x,y),v=rows[y+2][x+2];
 if(v===empty)continue;
 svg.push('<rect x="'+(a-45)+'" y="'+(b-45)+'" width="90" height="90" fill="'+(v?'#79e1d5':'#1a3d50')+'"/>');
 svg.push('<path d="M'+(a-45)+' '+(b-45)+'l90 90m0 -90l-90 90" stroke="#366373" opacity=".72" stroke-width="1.25"/>');
}
svg.push('</g>');
for(const e of outer)shape(diamond(e.x,e.y,1),e.bit?'#79e1d5':'#1a3d50');
let lines='';
for(let i=-7;i<=7;i+=2){
 const q=i/2,t=4-Math.abs(q);
 for(const [a,b] of [[p(q,-t),p(q,t)],[p(-t,q),p(t,q)]]){
   for(const [x,y] of [a,b])assert.equal(Math.abs(x-400)+Math.abs(y-416),4*d);
   lines+='M'+a+'L'+b;
 }
}
svg.push('<path d="'+lines+'" fill="none" stroke="#061822" stroke-width="2.8"/><path d="'+lines+'" fill="none" stroke="#8bb7c6" stroke-width="1.25"/>');
for(const e of outer)shape(diamond(e.x,e.y,1),'none','#badfe5',2.6);
for(const e of outer.filter(e=>e.marked))shape(diamond(e.x,e.y,1),'none','#ff6254',5);
for(const e of outer){
 const [x,y]=p(e.x,e.y);
 text(x,y+10,e.bit,30,e.bit?'#07131d':'#e6f3fa');
}
text(400,813,'25 целых квадратов  ·  12 половин  ·  4 четверти',23,'#ffcf82');
svg.push('</g></svg>');
const base=__filename.slice(0,-4);
fs.writeFileSync(base+'.svg',svg.join('\n')+'\n');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:W,height:H},deviceScaleFactor:2});
  await page.goto(require('node:url').pathToFileURL(base+'.svg').href);
  assert.equal(await page.locator('parsererror').count(),0);
  await page.screenshot({path:base+'.png'});
  if(process.env.PREVIEW)await page.screenshot({path:'../_scratch/rd256/xor-border-grid.png',scale:'css'});
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
