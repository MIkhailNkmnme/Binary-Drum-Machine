// node tools/bitfield-checks/xor-border-bits.cjs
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
const svg=['<svg xmlns="http://www.w3.org/2000/svg" width="800" height="850" viewBox="0 0 800 850" role="img"><title>13 исходных битов и 12 построенных битов XOR</title><rect width="800" height="850" fill="#08141e"/><g font-family="Segoe UI,Arial,sans-serif" font-weight="600" text-anchor="middle">'];
function text(x,y,s,size,color='#e6f3fa'){
 svg.push('<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+color+'">'+s+'</text>');
}
function shape(points,fill,stroke='none',w=1){
 svg.push('<polygon points="'+points+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'" stroke-linejoin="round"/>');
}
text(400,35,'Исходные и построенные биты',28);
const source=[];
const tone=(original,v)=>original?(v?'#75e4da':'#15535d'):(v?'#ffd084':'#75461c');
for(const e of outer)shape(diamond(e.x,e.y,1),tone(false,e.bit));
// Draw original bits over the ring, including all quarters shared with a perimeter diamond.
for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++){
 const [a,b]=p(x,y),v=rows[y+2][x+2];
 if(v===empty)continue;
 source.push({x,y,bit:v});
 svg.push('<rect x="'+(a-45)+'" y="'+(b-45)+'" width="90" height="90" fill="'+tone(true,v)+'"/>');
 svg.push('<path d="M'+(a-45)+' '+(b-45)+'l90 90m0 -90l-90 90" stroke="'+(v?'#248f86':'#58a2a2')+'" opacity=".6" stroke-width="1.25"/>');
}
assert.equal(source.length,13);
assert.equal(source.reduce((s,e)=>s+e.bit,0),6);
assert.equal(new Set([...source,...outer].map(e=>e.x+','+e.y)).size,25);
let lines='';
for(let i=-7;i<=7;i+=2){
 const q=i/2,t=4-Math.abs(q);
 for(const [a,b] of [[p(q,-t),p(q,t)],[p(-t,q),p(t,q)]]){
   for(const [x,y] of [a,b])assert.equal(Math.abs(x-400)+Math.abs(y-416),4*d);
   lines+='M'+a+'L'+b;
 }
}
svg.push('<path d="'+lines+'" fill="none" stroke="#061822" stroke-width="2.8"/><path d="'+lines+'" fill="none" stroke="#d5edf1" opacity=".55" stroke-width="1.1"/>');
for(const e of outer)shape(diamond(e.x,e.y,1),'none','#badfe5',2.6);
for(const e of outer.filter(e=>e.marked))shape(diamond(e.x,e.y,1),'none','#ff6254',5);
for(const e of [...source,...outer]){
 const [x,y]=p(e.x,e.y);
 const original=source.includes(e);
 svg.push('<circle cx="'+x+'" cy="'+y+'" r="20" fill="'+tone(original,e.bit)+'"/>');
 text(x,y+10,e.bit,31,e.bit?'#07131d':'#f6fafc');
}
for(const original of [true,false]){
 const l=original?72:405;
 for(const v of [0,1]){
   const x=l+v*38;
   svg.push('<rect x="'+x+'" y="793" width="34" height="34" fill="'+tone(original,v)+'"/>');
   text(x+17,817,v,20,v?'#07131d':'#f6fafc');
 }
 text(l+(original?182:211),817,original?'13 исходных':'12 построенных',23,tone(original,1));
}
svg.push('</g></svg>');
const base=__filename.slice(0,-4);
fs.writeFileSync(base+'.svg',svg.join('\n')+'\n');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:W,height:H},deviceScaleFactor:2});
  await page.goto(require('node:url').pathToFileURL(base+'.svg').href);
  assert.equal(await page.locator('parsererror').count(),0);
  assert.equal(await page.locator('circle').count(),25);
  await page.screenshot({path:base+'.png'});
  if(process.env.PREVIEW)await page.screenshot({path:'../_scratch/rd256/xor-border-bits.png',scale:'css'});
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
